import { Client } from "pg";
import Redis from "ioredis";
import { createLogger } from "@logipulse/logger";
import { loadConfig } from "@logipulse/config";
import { ensureReplicationSlot } from "./replication/slot";
import { readReplicationChanges } from "./replication/client";
import { appendTelemetryEvent } from "./dragonfly/stream";
import { markCdcError, markCdcReady, setCdcHealth } from "./health";

export interface RunCdcWorkerOptions {
  pollIntervalMs?: number;
  maxIterations?: number;
}

export async function runCdcWorker(options: RunCdcWorkerOptions = {}) {
  const { pollIntervalMs = 500, maxIterations } = options;
  const logger = createLogger("cdc");
  const config = loadConfig();
  const client = new Client({ connectionString: config.DATABASE_URL });
  const redis = new Redis(config.DRAGONFLY_URL);
  let iterations = 0;

  try {
    await client.connect();
    const slotStatus = await ensureReplicationSlot(client, config.POSTGRES_REPLICATION_SLOT);
    logger.info("cdc.slot_ready", {
      slotName: slotStatus.slotName,
      plugin: slotStatus.plugin,
      restartLsn: slotStatus.restartLsn
    });
    await setCdcHealth({ status: "degraded", lastLsn: slotStatus.restartLsn, lastEventTimestamp: null, lastError: null });

    while (maxIterations == null || iterations < maxIterations) {
      iterations += 1;
      let found = false;

      try {
        const batches = await readReplicationChanges(client, config.POSTGRES_REPLICATION_SLOT);
        for (const batch of batches) {
          found = true;
          for (const event of batch.events) {
            const streamId = await appendTelemetryEvent(redis, config.TELEMETRY_STREAM_NAME, event);
            await markCdcReady(batch.lsn, event.capturedAt);
            logger.info("cdc.event_appended", {
              streamId,
              eventId: event.eventId,
              streamName: config.TELEMETRY_STREAM_NAME,
              lsn: batch.lsn
            });
          }
        }

        if (!found) {
          await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
        }
      } catch (error) {
        await markCdcError(error);
        logger.error("cdc.read_failed", { error });
        await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
      }
    }
  } finally {
    await client.end().catch(() => undefined);
    redis.disconnect();
    await setCdcHealth({ status: "unknown" });
  }
}

if (import.meta.main) {
  runCdcWorker().catch((error) => {
    const logger = createLogger("cdc");
    logger.error("cdc.failed", { error: error instanceof Error ? error.message : error });
    process.exitCode = 1;
  });
}

