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
    const slot = await client.query<{ active: boolean; lag: string | null }>(
      `
        SELECT
          active,
          pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)::bigint AS lag
        FROM pg_replication_slots
        WHERE slot_name = $1
      `,
      [config.POSTGRES_REPLICATION_SLOT]
    );

    const walLevel = wal.rows[0]?.wal_level === "logical";
    const publicationReady = (pub.rowCount ?? 0) > 0;
    const slotRow = slot.rows[0];
    const slotLagBytes = slotRow?.lag == null ? 0 : Number(slotRow.lag);

    health.postgres = {
      status:
        walLevel && publicationReady && slotRow
          ? slotLagBytes > 100_000_000
            ? "degraded"
            : slotRow.active
              ? "ready"
              : "degraded"
          : "degraded",
      logicalReplication: walLevel,
      publicationName: "logipulse_pub",
      slotName: "logipulse_slot",
      slotLagBytes
    };

    if (!slotRow) {
      health.cdc.status = "unavailable";
      health.cdc.lastError = `Replication slot ${config.POSTGRES_REPLICATION_SLOT} is missing`;
    } else if (!slotRow.active) {
      health.cdc.status = "degraded";
      health.cdc.lastError = `Replication slot ${config.POSTGRES_REPLICATION_SLOT} is inactive`;
    } else if (slotLagBytes > 100_000_000) {
      health.cdc.status = health.cdc.status === "unavailable" ? "unavailable" : "degraded";
      health.cdc.lastError = `Replication slot ${config.POSTGRES_REPLICATION_SLOT} lag is ${slotLagBytes} bytes`;
    } else if (!health.cdc.lastError?.includes("slot") && !health.cdc.lastError?.includes("Replication slot")) {
      health.cdc.lastError = null;
    }

    if (!walLevel || !publicationReady) {
      health.postgres.status = "degraded";
      health.cdc.status = health.cdc.status === "unavailable" ? "unavailable" : "degraded";
    }
  } catch {
    health.postgres.status = "unavailable";
    health.postgres.slotLagBytes = 0;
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
