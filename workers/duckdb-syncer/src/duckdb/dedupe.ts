import type { TelemetryStreamEvent } from "@logipulse/types";
import type { DuckDBConnection } from "@logipulse/duckdb";

function quote(value: string | number | null): string {
  if (value === null) {
    return "NULL";
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "NULL";
  }
  return `'${value.replace(/'/g, "''")}'`;
}

export async function isDuplicateStreamEvent(
  db: DuckDBConnection,
  streamId: string,
  event: TelemetryStreamEvent
): Promise<boolean> {
  const streamCheck = await db.all<{ duplicates: number }>(`
    SELECT COUNT(*) AS duplicates
    FROM live_fleet_deltas
    WHERE stream_id = ${quote(streamId)}
       OR event_id = ${quote(event.eventId)}
  `);

  if (Number(streamCheck[0]?.duplicates ?? 0) > 0) {
    return true;
  }

  if (event.lsn == null) {
    return false;
  }

  const rowCheck = await db.all<{ duplicates: number }>(`
    SELECT COUNT(*) AS duplicates
    FROM live_fleet_deltas
    WHERE lsn = ${quote(event.lsn)}
      AND id = ${quote(event.row.id)}
      AND operation = ${quote(event.operation)}
  `);

  return Number(rowCheck[0]?.duplicates ?? 0) > 0;
}

