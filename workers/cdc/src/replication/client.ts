import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { telemetryRowSchema, type TelemetryStreamEvent } from "@logipulse/types";

type ChangePayload = {
  kind: "insert" | "update" | "delete";
  schema?: string;
  table?: string;
  columnnames?: string[];
  columnvalues?: unknown[];
  oldkeys?: {
    keynames?: string[];
    keyvalues?: unknown[];
  };
};

interface RawChangePayload {
  change?: Array<ChangePayload>;
}

export interface ReplicationReadBatch {
  lsn: string;
  events: TelemetryStreamEvent[];
}

export function transformWal2JsonPayload(lsn: string, data: string): TelemetryStreamEvent[] {
  let parsed: RawChangePayload[];

  try {
    const candidate = JSON.parse(data);
    parsed = Array.isArray(candidate) ? candidate : [candidate];
  } catch {
    return [];
  }

  return parsed.flatMap((entry) => {
    const changes = entry.change ?? [];
    return changes
      .map((change) => toCamelRow(change as ChangePayload, lsn))
      .filter((event): event is TelemetryStreamEvent => Boolean(event));
  });
}

function mapSnakeToRow(raw: Record<string, unknown>) {
  const toIsoDate = (value: unknown) => {
    if (typeof value !== "string") {
      return value;
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString();
  };

  return {
    id: raw.id,
    truckId: raw.truck_id,
    shipmentId: raw.shipment_id ?? null,
    routeId: raw.route_id ?? null,
    recordedAt: toIsoDate(raw.recorded_at),
    latitude: raw.latitude,
    longitude: raw.longitude,
    speedMph: raw.speed_mph,
    fuelLevelPct: raw.fuel_level_pct,
    engineTempC: raw.engine_temp_c,
    odometerMiles: raw.odometer_miles,
    eventType: raw.event_type,
    status: raw.status,
    createdAt: toIsoDate(raw.created_at)
  };
}

function toCamelRow(change: ChangePayload, eventLsn: string): TelemetryStreamEvent | null {
  if (!change || change.table !== "telemetry_logs" || (change.kind !== "insert" && change.kind !== "update" && change.kind !== "delete")) {
    return null;
  }

  const values =
    change.kind === "delete"
    ? change.oldkeys
      ? Object.fromEntries(
          (change.oldkeys.keynames ?? []).map((name: string, index: number) => [
            name,
            (change.oldkeys?.keyvalues ?? [])[index]
          ])
        )
      : null
    : change.columnnames && change.columnvalues
      ? Object.fromEntries(
          change.columnnames.map((name: string, index: number) => [
            name,
            (change.columnvalues ?? [])[index]
          ])
        )
      : null;

  if (!values) {
    return null;
  }

  const parsed = telemetryRowSchema.safeParse(mapSnakeToRow(values));
  if (!parsed.success) {
    return null;
  }

  return {
    eventId: `${eventLsn}-${change.kind}-${randomUUID()}`,
    source: "postgres-cdc",
    operation: change.kind,
    lsn: eventLsn,
    streamVersion: 1,
    capturedAt: new Date().toISOString(),
    row: parsed.data
  };
}

export async function readReplicationChanges(client: Client, slotName: string): Promise<ReplicationReadBatch[]> {
  const result = await client.query<{ lsn: string; data: string }>(
    "SELECT lsn::text AS lsn, data FROM pg_logical_slot_get_changes($1, NULL, NULL)",
    [slotName]
  );

  if (result.rows.length === 0) {
    return [];
  }

  return result.rows
    .map((row) => {
      const events = transformWal2JsonPayload(row.lsn, row.data);

      return {
        lsn: row.lsn,
        events
      };
    })
    .filter((batch) => batch.events.length > 0);
}
