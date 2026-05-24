import Redis from "ioredis";
import { createLogger } from "@logipulse/logger";
import { loadConfig } from "@logipulse/config";
import { createConfiguredDuckDBConnection } from "@logipulse/duckdb";
import { getSyncerHotRowCount, initializeLiveFleetDeltaSchema, insertStreamEvent } from "./duckdb/insert-delta";
import { ensureConsumerGroup } from "./stream/group";
import { acknowledgeStreamEntry } from "./stream/ack";
import { readStreamEvents } from "./stream/read-loop";
import { setDuckdbSyncerHealth, markDuckdbSyncerError } from "./health";

const runLogger = createLogger("duckdb-syncer");
const healthLogger = createLogger("duckdb-syncer.health");

export interface RunDuckdbSyncerOptions {
  pollTimeoutMs?: number;
  batchSize?: number;
  maxIterations?: number;
}

export async function runDuckdbSyncer(options: RunDuckdbSyncerOptions = {}): Promise<void> {
  const config = loadConfig();
  const { pollTimeoutMs = 500, batchSize = 20, maxIterations } = options;
  const redis = new Redis(config.DRAGONFLY_URL, { maxRetriesPerRequest: 0, lazyConnect: true });
  const db = await createConfiguredDuckDBConnection();
  let iterations = 0;
  let processedCount = 0;
  let hotDeltaCount = 0;

  try {
    await redis.connect();
    await initializeLiveFleetDeltaSchema(db);
    await ensureConsumerGroup(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP);

    await setDuckdbSyncerHealth({
      status: "degraded",
      lastProcessedStreamId: null,
      processedCount: 0,
      failedCount: 0,
      hotDeltaCount
    });

    hotDeltaCount = await getSyncerHotRowCount(db);
    await setDuckdbSyncerHealth({ status: "ready", hotDeltaCount, processedCount, failedCount: 0, lastProcessedStreamId: null });

    while (maxIterations == null || iterations < maxIterations) {
      iterations += 1;
      const entries = await readStreamEvents(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP, config.DUCKDB_CONSUMER_NAME, {
        blockMs: pollTimeoutMs,
        count: batchSize
      });

      if (entries.length === 0) {
        continue;
      }

      for (const entry of entries) {
        try {
          await insertStreamEvent(db, entry.streamId, entry.event);
          await acknowledgeStreamEntry(redis, config.TELEMETRY_STREAM_NAME, config.DUCKDB_CONSUMER_GROUP, entry.streamId);
          processedCount += 1;
          hotDeltaCount = await getSyncerHotRowCount(db);
          await setDuckdbSyncerHealth({
            status: "ready",
            lastProcessedStreamId: entry.streamId,
            lastEventTimestamp: entry.event.capturedAt,
            hotDeltaCount,
            processedCount,
            failedCount: 0,
            lastError: null
          });
          runLogger.info("syncer.stream_event_inserted", {
            streamId: entry.streamId,
            eventId: entry.event.eventId,
            operation: entry.event.operation
          });
        } catch (error) {
          healthLogger.error("syncer.event_failed", {
            streamId: entry.streamId,
            error: error instanceof Error ? error.message : "unknown error"
          });
          await markDuckdbSyncerError(error);
        }
      }
    }
  } finally {
    await setDuckdbSyncerHealth({ status: "unknown", lastProcessedStreamId: null, processedCount, failedCount: 0, hotDeltaCount });
    redis.disconnect();
    db.close();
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
