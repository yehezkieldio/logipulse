import type { TelemetryStreamEvent } from "@logipulse/types";
import { countLiveDeltas } from "@logipulse/duckdb";
import type { DuckDBConnection } from "@logipulse/duckdb";
import { LIVE_FLEET_DELTAS_TABLE } from "../duckdb/schema";
import { isDuplicateStreamEvent } from "./dedupe";

export interface InsertResult {
  inserted: boolean;
  duplicate: boolean;
}

export async function insertStreamEvent(
  db: DuckDBConnection,
  streamId: string,
  event: TelemetryStreamEvent
): Promise<InsertResult> {
  const duplicate = await isDuplicateStreamEvent(db, streamId, event);
  if (duplicate) {
    return { inserted: false, duplicate: true };
  }

  const quote = (value: unknown) => typeof value === "string" ? `'${value.replace(/'/g, "''")}'` : `${value}`;
  // The table is created during syncer startup.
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
      ${quote(event.eventId)},
      ${quote(streamId)},
      ${quote(event.source)},
      ${quote(event.operation)},
      ${event.lsn ? quote(event.lsn) : "NULL"},
      ${quote(event.capturedAt)},
      ${quote(event.row.id)},
      ${quote(event.row.truckId)},
      ${event.row.shipmentId == null ? "NULL" : `${quote(event.row.shipmentId)}`},
      ${event.row.routeId == null ? "NULL" : `${quote(event.row.routeId)}`},
      ${quote(event.row.recordedAt)},
      ${event.row.latitude == null ? "NULL" : event.row.latitude},
      ${event.row.longitude == null ? "NULL" : event.row.longitude},
      ${event.row.speedMph},
      ${event.row.fuelLevelPct},
      ${event.row.engineTempC == null ? "NULL" : event.row.engineTempC},
      ${event.row.odometerMiles},
      ${quote(event.row.eventType)},
      ${quote(event.row.status)},
      ${quote(event.row.createdAt)}
    )
  `);

  const rows = await db.all<{ inserted: number }>(
    `SELECT COUNT(*) AS inserted FROM ${LIVE_FLEET_DELTAS_TABLE} WHERE event_id = '${event.eventId}'`
  );
  const inserted = Number(rows[0]?.inserted ?? 0) > 0;
  return { inserted, duplicate: false };
}

export async function getSyncerHotRowCount(db: DuckDBConnection): Promise<number> {
  return countLiveDeltas(db);
}
