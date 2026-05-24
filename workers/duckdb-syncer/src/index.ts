import Redis from "ioredis";
import { createLogger } from "@logipulse/logger";
import { loadConfig } from "@logipulse/config";
import { createConfiguredDuckDBConnection } from "@logipulse/duckdb";
import { getSyncerHotRowCount, insertStreamEvent } from "./duckdb/insert-delta";
import { initializeLiveFleetDeltaSchema } from "./duckdb/schema";
import { ensureConsumerGroup } from "./stream/group";
import { acknowledgeStreamEntry } from "./stream/ack";
import { readStreamEvents } from "./stream/read-loop";
import { readPendingStreamEntries } from "./stream/pending";
import { setDuckdbSyncerHealth, markDuckdbSyncerError } from "./health";

const runLogger = createLogger("duckdb-syncer");
const healthLogger = createLogger("duckdb-syncer.health");

export interface RunDuckdbSyncerOptions {
  pollTimeoutMs?: number;
  batchSize?: number;
  maxIterations?: number;
  databasePath?: string;
}

export async function runDuckdbSyncer(options: RunDuckdbSyncerOptions = {}): Promise<void> {
  const config = loadConfig();
  const { pollTimeoutMs = 500, batchSize = 20, maxIterations } = options;
  const redis = new Redis(config.DRAGONFLY_URL, { maxRetriesPerRequest: 0, lazyConnect: true });
  let db: Awaited<ReturnType<typeof createConfiguredDuckDBConnection>> | null = null;
  let iterations = 0;
  let processedCount = 0;
  let hotDeltaCount = 0;

  const openSyncerDb = async () => {
      if (db == null) {
      db = await createConfiguredDuckDBConnection({
        databasePath: options.databasePath
      });
      await initializeLiveFleetDeltaSchema(db);
    }
    return db;
  };

  const closeSyncerDb = () => {
    if (db != null) {
      db.close();
      db = null;
    }
  };

  try {
    await redis.connect();
    await ensureConsumerGroup(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP);

    await setDuckdbSyncerHealth({
      status: "degraded",
      lastProcessedStreamId: null,
      processedCount: 0,
      failedCount: 0,
      hotDeltaCount
    });

    hotDeltaCount = 0;
    await setDuckdbSyncerHealth({ status: "ready", hotDeltaCount, processedCount, failedCount: 0, lastProcessedStreamId: null });

    while (maxIterations == null || iterations < maxIterations) {
      iterations += 1;
      const pendingEntries = await readPendingStreamEntries(
        redis,
        config.TELEMETRY_STREAM_NAME,
        config.DUCKDB_CONSUMER_GROUP,
        config.DUCKDB_CONSUMER_NAME,
        {
          count: batchSize,
          minIdleMs: 250,
          startId: "0-0"
        }
      );

      const entries = pendingEntries.length > 0
        ? pendingEntries
        : await readStreamEvents(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP, config.DUCKDB_CONSUMER_NAME, {
          blockMs: pollTimeoutMs,
          count: batchSize
        });

      if (entries.length === 0) {
        closeSyncerDb();
        continue;
      }

      for (const entry of entries) {
        try {
          const activeDb = await openSyncerDb();
          const result = await insertStreamEvent(activeDb, entry.streamId, entry.event);
          await acknowledgeStreamEntry(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP, entry.streamId);
          processedCount += 1;
          hotDeltaCount = await getSyncerHotRowCount(activeDb);
          await setDuckdbSyncerHealth({
            status: "ready",
            lastProcessedStreamId: entry.streamId,
            hotDeltaCount,
            processedCount,
            failedCount: 0,
            lastError: null
          });
          if (result.inserted) {
            runLogger.info("syncer.stream_event_inserted", {
              streamId: entry.streamId,
              eventId: entry.event.eventId,
              operation: entry.event.operation
            });
          } else if (result.duplicate) {
            runLogger.warn("syncer.stream_event_duplicate", {
              streamId: entry.streamId,
              eventId: entry.event.eventId,
              operation: entry.event.operation
            });
          } else {
            runLogger.warn("syncer.stream_event_not_inserted", {
              streamId: entry.streamId,
              eventId: entry.event.eventId,
              operation: entry.event.operation
            });
          }
        } catch (error) {
          healthLogger.error("syncer.event_failed", {
            streamId: entry.streamId,
            error: error instanceof Error ? error.message : "unknown error"
          });
          await markDuckdbSyncerError(error);
        }
      }
      closeSyncerDb();
    }
  } finally {
    await setDuckdbSyncerHealth({ status: "unknown", lastProcessedStreamId: null, processedCount, failedCount: 0, hotDeltaCount });
    redis.disconnect();
    closeSyncerDb();
  }
}

if (import.meta.main) {
  runDuckdbSyncer().catch((error) => {
    runLogger.error("syncer.failed", {
      error: error instanceof Error ? error.message : "unknown error"
    });
    process.exitCode = 1;
  });
}
