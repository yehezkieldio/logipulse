import { randomUUID } from "node:crypto";
import { Client } from "pg";

export interface ReplicationSlotStatus {
  slotName: string;
  plugin: string;
  exists: boolean;
  restartLsn: string | null;
}

export const REPLICATION_PLUGIN = "wal2json";

async function assertWal2JsonPluginAvailable(client: Client): Promise<void> {
  const probeSlotName = `wal2json_probe_${randomUUID().replace(/-/g, "").slice(0, 16)}`;

  try {
    await client.query("SELECT * FROM pg_create_logical_replication_slot($1, $2, true)", [probeSlotName, REPLICATION_PLUGIN]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `PostgreSQL wal2json output plugin is not available with this slot creation path. ` +
        `Build postgres using docker/postgres/Dockerfile and ensure the wal2json package is installed. ` +
        `Original error: ${message}`
    );
  }
}

export async function ensureReplicationSlot(client: Client, slotName: string): Promise<ReplicationSlotStatus> {
  await assertWal2JsonPluginAvailable(client);

  const existing = await client.query<{ slot_name: string; plugin: string; restart_lsn: string | null }>(
    "SELECT slot_name, plugin, restart_lsn FROM pg_replication_slots WHERE slot_name = $1",
    [slotName]
  );

  if (existing.rows.length > 0) {
    const slot = existing.rows[0];
    if (slot.plugin !== REPLICATION_PLUGIN) {
      throw new Error(
        `Replication slot ${slotName} exists with plugin '${slot.plugin}'. ` +
          `Remove or recreate it with plugin '${REPLICATION_PLUGIN}'.`
      );
    }

    return {
      slotName,
      plugin: slot.plugin,
      exists: true,
      restartLsn: slot.restart_lsn ?? null
    };
  }

  const created = await client.query<{ slot_name: string; plugin: string; lsn: string }>(
    "SELECT * FROM pg_create_logical_replication_slot($1, $2)",
    [slotName, REPLICATION_PLUGIN]
  );

  const row = created.rows[0];
  if (!row) {
    throw new Error(`Failed to create replication slot ${slotName}`);
  }

  return {
    slotName,
    plugin: row.plugin,
    exists: true,
    restartLsn: row.lsn ?? null
  };
}
