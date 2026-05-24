import { Client } from "pg";

export interface ReplicationSlotStatus {
  slotName: string;
  plugin: string;
  exists: boolean;
  restartLsn: string | null;
}

export const REPLICATION_PLUGIN = "wal2json";

export async function ensureReplicationSlot(client: Client, slotName: string): Promise<ReplicationSlotStatus> {
  const existing = await client.query<{ slot_name: string; plugin: string; restart_lsn: string | null }>(
    "SELECT slot_name, plugin, restart_lsn FROM pg_replication_slots WHERE slot_name = $1",
    [slotName]
  );

  if (existing.rows.length > 0) {
    const slot = existing.rows[0];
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

