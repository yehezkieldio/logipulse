import type { PipelineHealth } from "@logipulse/types";
import { readFile, writeFile } from "node:fs/promises";

import { loadConfig } from "@logipulse/config";

export type PipelineHealthStatus = PipelineHealth;

export const pipelineHealthPath = loadConfig().PIPELINE_HEALTH_PATH;

export function emptyPipelineHealth(updatedAt = new Date().toISOString()): PipelineHealth {
  return {
    postgres: {
      status: "unknown",
      logicalReplication: false,
      publicationName: "logipulse_pub",
      slotName: "logipulse_slot"
    },
    cdc: {
      status: "unknown",
      lastLsn: null,
      lastEventTimestamp: null,
      errorCount: 0,
      lastError: null
    },
    dragonfly: {
      status: "unknown",
      streamName: "telemetry_stream",
      streamLength: 0,
      consumerGroup: "duckdb_syncers"
    },
    duckdbSync: {
      status: "unknown",
      lastProcessedStreamId: null,
      hotDeltaCount: 0,
      processedCount: 0,
      failedCount: 0,
      lastError: null
    },
    minio: {
      status: "unknown",
      bucketName: "analytics-cold-storage",
      parquetObjectCount: 0
    },
    updatedAt
  };
}

export async function readSharedPipelineHealth(): Promise<PipelineHealth> {
  try {
    const payload = await readFile(pipelineHealthPath, "utf8");
    return JSON.parse(payload) as PipelineHealth;
  } catch {
    return emptyPipelineHealth();
  }
}

export async function writeSharedPipelineHealth(health: PipelineHealth): Promise<void> {
  await writeFile(pipelineHealthPath, JSON.stringify(health), "utf8");
}
