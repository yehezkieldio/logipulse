import { loadConfig } from "@logipulse/config";
import { listParquetObjects } from "@logipulse/object-storage";
import { readSharedPipelineHealth } from "@logipulse/telemetry";
import type { PipelineHealth } from "@logipulse/types";
import Redis from "ioredis";
import { Client } from "pg";

export async function getPipelineHealth(): Promise<PipelineHealth> {
  const config = loadConfig();
  const updatedAt = new Date().toISOString();
  const health = await readSharedPipelineHealth();
  health.updatedAt = updatedAt;

  const client = new Client({ connectionString: config.DATABASE_URL });
  try {
    await client.connect();
    const wal = await client.query("SHOW wal_level");
    const pub = await client.query("SELECT 1 FROM pg_publication WHERE pubname = $1", [config.POSTGRES_PUBLICATION]);
    const slot = await client.query("SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::bigint AS lag FROM pg_replication_slots WHERE slot_name = $1", [config.POSTGRES_REPLICATION_SLOT]);
    health.postgres = {
      status: wal.rows[0]?.wal_level === "logical" && pub.rowCount ? "ready" : "degraded",
      logicalReplication: wal.rows[0]?.wal_level === "logical",
      publicationName: "logipulse_pub",
      slotName: "logipulse_slot",
      slotLagBytes: Number(slot.rows[0]?.lag ?? 0)
    };
  } catch {
    health.postgres.status = "unavailable";
  } finally {
    await client.end().catch(() => undefined);
  }

  const redis = new Redis(config.DRAGONFLY_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
  try {
    await redis.connect();
    health.dragonfly.streamLength = await redis.xlen(config.TELEMETRY_STREAM_NAME);
    health.dragonfly.status = "ready";
  } catch {
    health.dragonfly.status = "unavailable";
  } finally {
    redis.disconnect();
  }

  try {
    health.minio.parquetObjectCount = (await listParquetObjects(config.MINIO_BUCKET)).length;
    health.minio.status = "ready";
  } catch {
    health.minio.status = "unavailable";
  }

  health.updatedAt = new Date().toISOString();
  return health;
}
