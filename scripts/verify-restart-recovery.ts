import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Redis from "ioredis";
import { loadConfig } from "../packages/config/src/index";
import { createConfiguredDuckDBConnection } from "../packages/duckdb/src/client";
import { createLiveFleetDeltasTable } from "../packages/duckdb/src/live-deltas";
import { TelemetryStreamEvent, telemetryStreamEventSchema } from "../packages/types/src/index";
import { runDuckdbSyncer } from "../workers/duckdb-syncer/src/index";

const config = loadConfig();
const LOCK_ERROR_PATTERNS = [
  /Could not set lock on file/i,
  /Conflicting lock is held/i,
  /Failed to acquire lock/i,
  /IO Error: Could not set lock/i
];

function isDuckDBLockError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return LOCK_ERROR_PATTERNS.some((pattern) => pattern.test(error.message));
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryWithBackoff<T>(operation: () => Promise<T>, maxAttempts = 8): Promise<T> {
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;
      if (attempt >= maxAttempts || !isDuckDBLockError(error)) {
        throw error;
      }
      const delayMs = 100 * Math.pow(2, attempt - 1);
      await sleep(delayMs);
    }
  }
}

async function createSafeConfiguredDuckDBConnection(databasePath: string, readOnly = false) {
  return retryWithBackoff(
    () => createConfiguredDuckDBConnection({ databasePath, readOnly })
  );
}

const streamEvent: TelemetryStreamEvent = {
  eventId: `restart-${randomUUID()}`,
  source: "postgres-cdc",
  operation: "insert",
  lsn: "0/restart-verify",
  streamVersion: 1,
  capturedAt: new Date().toISOString(),
  row: {
    id: randomUUID(),
    truckId: "truck-restart-verify",
    shipmentId: null,
    routeId: null,
    recordedAt: new Date().toISOString(),
    latitude: 0,
    longitude: 0,
    speedMph: 40,
    fuelLevelPct: 95,
    engineTempC: null,
    odometerMiles: 0,
    eventType: "ping",
    status: "active",
    createdAt: new Date().toISOString()
  }
};

function quote(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function ensureConsumerGroup(redis: Redis.Redis, streamName: string, groupName: string) {
  try {
    await redis.xgroup("CREATE", streamName, groupName, "$", "MKSTREAM");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("BUSYGROUP")) {
      throw error;
    }
  }
}

type ReservedStreamPayload = { streamId: string; event: TelemetryStreamEvent | null };

async function readStreamPayload(redis: Redis.Redis, streamName: string, group: string, consumer: string): Promise<ReservedStreamPayload> {
  const raw = (await redis.xreadgroup(
    "GROUP",
    group,
    consumer,
    "COUNT",
    "1",
    "BLOCK",
    "1000",
    "STREAMS",
    streamName,
    ">"
  )) as unknown;

  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("Failed to reserve candidate stream event for restart recovery check");
  }

  const entries = raw[0]?.[1];
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("No stream entries returned while reserving restart recovery candidate");
  }

  const payload = entries[0];
  if (!Array.isArray(payload) || payload.length < 2 || typeof payload[0] !== "string") {
    throw new Error("Unexpected stream reservation payload structure");
  }

  const streamId = payload[0];
  const streamFields = payload[1];
  const payloadIndex = Array.isArray(streamFields) ? streamFields.findIndex((value) => value === "payload") : -1;
  const rawPayload = payloadIndex === -1 ? null : streamFields[payloadIndex + 1];
  let parsedPayload = null;
  if (typeof rawPayload === "string") {
    try {
      parsedPayload = telemetryStreamEventSchema.safeParse(JSON.parse(rawPayload));
    } catch {
      parsedPayload = null;
    }
  }

  return {
    streamId,
    event: parsedPayload?.success ? parsedPayload.data : null
  };
}

async function acknowledgeStreamEntry(redis: Redis.Redis, streamName: string, group: string, streamId: string) {
  try {
    await redis.xack(streamName, group, streamId);
  } catch {
    // ignore
  }
}

async function waitForStreamReservation(
  redis: Redis.Redis,
  streamName: string,
  group: string,
  consumer: string,
  expectedEventId: string,
  attempts = 6
): Promise<string | null> {
  let last: string | null = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const { streamId, event } = await readStreamPayload(redis, streamName, group, consumer);
      last = streamId;
      if (event?.eventId === expectedEventId) {
        return streamId;
      }

      await acknowledgeStreamEntry(redis, streamName, group, streamId);
    } catch (error) {
      if (attempt + 1 >= attempts) {
        throw error;
      }
      await sleep(250);
    }
  }
  return last;
}

function closeDuckDbConnection(db: Awaited<ReturnType<typeof createConfiguredDuckDBConnection>> | null) {
  if (!db) return;
  try {
    db.close();
  } catch {
    // Ignore native DuckDB close errors in verification environment.
  }
}

async function rowCountForStreamId(db: Awaited<ReturnType<typeof createConfiguredDuckDBConnection>>, streamId: string): Promise<number> {
  const rows = await db.all<{ count: number | string }>(
    `SELECT COUNT(*) AS count FROM live_fleet_deltas WHERE stream_id = ${quote(streamId)}`
  );
  return Number(rows[0]?.count ?? 0);
}

async function waitForRecoveredRow(streamId: string, databasePath: string): Promise<number> {
  let lastCount = 0;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const verificationDb = await createSafeConfiguredDuckDBConnection(databasePath, true);
    try {
      lastCount = await rowCountForStreamId(verificationDb, streamId);
    } finally {
      verificationDb.close();
    }

    if (lastCount > 0) {
      return lastCount;
    }

    await sleep(500);
  }

  return lastCount;
}

async function run() {
  const redis = new Redis(config.DRAGONFLY_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
  const recoveryDbDir = mkdtempSync(join(tmpdir(), "logipulse-restart-check-"));
  const recoveryDbPath = join(recoveryDbDir, "live_fleet_deltas.duckdb");

  await redis.connect();
  const db = await createSafeConfiguredDuckDBConnection(recoveryDbPath, false);

  try {
    await createLiveFleetDeltasTable(db);
    await ensureConsumerGroup(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP);

    const streamId = await redis.xadd(config.TELEMETRY_STREAM_NAME, "*", "payload", JSON.stringify(streamEvent));
    if (!streamId) {
      throw new Error("Failed to append verification stream entry");
    }

    const placeholderConsumer = `${config.DUCKDB_CONSUMER_NAME}-restart-test`;
    const reservedId = await waitForStreamReservation(
      redis,
      config.TELEMETRY_STREAM_NAME,
      config.DUCKDB_CONSUMER_GROUP,
      placeholderConsumer,
      streamEvent.eventId
    );
    if (reservedId !== streamId) {
      throw new Error(`Unexpected stream id mismatch while setting restart scenario for event ${streamEvent.eventId}: expected ${streamId}, got ${reservedId ?? "none"}`);
    }

    // Give the reservation time to become recoverable by pending reclaim logic.
    await sleep(600);

    await runDuckdbSyncer({
      pollTimeoutMs: 250,
      batchSize: 10,
      maxIterations: 10,
      databasePath: recoveryDbPath
    });

    const byStream = await waitForRecoveredRow(streamId, recoveryDbPath);

    if (byStream < 1) {
      throw new Error("Restart recovery check failed: restart-pending stream entry was not recovered");
    }

    console.info("Restart recovery verification succeeded");
    console.info(`Recovered stream entry ${streamId}`);
  } finally {
    await redis.quit().catch(() => undefined);
    closeDuckDbConnection(db);
    rmSync(recoveryDbDir, { recursive: true, force: true });
  }
}

await run();
