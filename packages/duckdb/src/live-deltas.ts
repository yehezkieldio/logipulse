import type { TelemetryStreamEvent, TelemetryRow } from "@logipulse/types";
import type { DuckDBConnection } from "./client";

export const LIVE_FLEET_DELTAS_TABLE = "live_fleet_deltas";

export interface LiveDeltaRow {
  eventId: string;
  streamId: string;
  source: string;
  operation: string;
  lsn: string | null;
  capturedAt: string;
  row: TelemetryRow;
}

function sqlQuote(value: unknown): string {
  if (value == null) {
    return "NULL";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "NULL";
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

export async function createLiveFleetDeltasTable(db: DuckDBConnection): Promise<void> {
  await db.run(`
    CREATE TABLE IF NOT EXISTS ${LIVE_FLEET_DELTAS_TABLE} (
      event_id TEXT PRIMARY KEY,
      stream_id TEXT UNIQUE,
      source TEXT NOT NULL,
      operation TEXT NOT NULL,
      lsn TEXT,
      captured_at TIMESTAMP WITH TIME ZONE NOT NULL,
      id TEXT NOT NULL,
      truck_id TEXT NOT NULL,
      shipment_id TEXT,
      route_id TEXT,
      recorded_at TIMESTAMP WITH TIME ZONE NOT NULL,
      latitude DOUBLE,
      longitude DOUBLE,
      speed_mph DOUBLE NOT NULL,
      fuel_level_pct DOUBLE NOT NULL,
      engine_temp_c DOUBLE,
      odometer_miles DOUBLE NOT NULL,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE NOT NULL
    )
  `);
  await db.run(`
    CREATE INDEX IF NOT EXISTS live_fleet_deltas_stream_idx
      ON ${LIVE_FLEET_DELTAS_TABLE} (stream_id)
  `);
  await db.run(`
    CREATE INDEX IF NOT EXISTS live_fleet_deltas_recorded_at_idx
      ON ${LIVE_FLEET_DELTAS_TABLE} (recorded_at)
  `);
}

export async function liveFleetDeltasExists(db: DuckDBConnection): Promise<boolean> {
  const rows = await db.all<{ table_name: string }>(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'main'
      AND table_name = '${LIVE_FLEET_DELTAS_TABLE}'
  `);
  return rows.length > 0;
}

export async function insertLiveDelta(
  db: DuckDBConnection,
  streamId: string,
  event: TelemetryStreamEvent
): Promise<boolean> {
  const row = event.row;
  await db.run(`
    INSERT OR IGNORE INTO ${LIVE_FLEET_DELTAS_TABLE} (
      event_id,
      stream_id,
      source,
      operation,
      lsn,
      captured_at,
      id,
      truck_id,
      shipment_id,
      route_id,
      recorded_at,
      latitude,
      longitude,
      speed_mph,
      fuel_level_pct,
      engine_temp_c,
      odometer_miles,
      event_type,
      status,
      created_at
    ) VALUES (
      ${sqlQuote(event.eventId)},
      ${sqlQuote(streamId)},
      ${sqlQuote(event.source)},
      ${sqlQuote(event.operation)},
      ${event.lsn ? sqlQuote(event.lsn) : "NULL"},
      ${sqlQuote(event.capturedAt)},
      ${sqlQuote(row.id)},
      ${sqlQuote(row.truckId)},
      ${sqlQuote(row.shipmentId)},
      ${sqlQuote(row.routeId)},
      ${sqlQuote(row.recordedAt)},
      ${sqlQuote(row.latitude)},
      ${sqlQuote(row.longitude)},
      ${sqlQuote(row.speedMph)},
      ${sqlQuote(row.fuelLevelPct)},
      ${sqlQuote(row.engineTempC)},
      ${sqlQuote(row.odometerMiles)},
      ${sqlQuote(row.eventType)},
      ${sqlQuote(row.status)},
      ${sqlQuote(row.createdAt)}
    )
  `);

  const insertedRows = await db.all<{ inserted: number }>(
    `SELECT COUNT(*) AS inserted FROM ${LIVE_FLEET_DELTAS_TABLE} WHERE event_id = ${sqlQuote(event.eventId)}`
  );
  return (insertedRows[0]?.inserted ?? 0) > 0;
}

export async function countLiveDeltas(db: DuckDBConnection): Promise<number> {
  const exists = await liveFleetDeltasExists(db);
  if (!exists) {
    return 0;
  }
  const rows = await db.all<{ hot_delta_count: number }>(`
    SELECT COUNT(*) AS hot_delta_count FROM ${LIVE_FLEET_DELTAS_TABLE}
  `);
  return Number(rows[0]?.hot_delta_count ?? 0);
}
