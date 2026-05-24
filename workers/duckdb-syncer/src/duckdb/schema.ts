import type { DuckDBConnection } from "@logipulse/duckdb";
import { createLiveFleetDeltasTable as createSharedLiveFleetDeltasTable } from "@logipulse/duckdb";

export const LIVE_FLEET_DELTAS_TABLE = "live_fleet_deltas";

export async function initializeLiveFleetDeltaSchema(db: DuckDBConnection): Promise<void> {
  await createSharedLiveFleetDeltasTable(db);
  await db.run(`
    CREATE INDEX IF NOT EXISTS live_fleet_deltas_stream_idx
      ON ${LIVE_FLEET_DELTAS_TABLE} (stream_id)
  `);
}
