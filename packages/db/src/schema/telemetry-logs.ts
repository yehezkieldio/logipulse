import { doublePrecision, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const telemetryLogs = pgTable(
  "telemetry_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    truckId: text("truck_id").notNull(),
    shipmentId: text("shipment_id"),
    routeId: text("route_id"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    speedMph: doublePrecision("speed_mph").notNull(),
    fuelLevelPct: doublePrecision("fuel_level_pct").notNull(),
    engineTempC: doublePrecision("engine_temp_c"),
    odometerMiles: doublePrecision("odometer_miles").notNull(),
    eventType: text("event_type").notNull(),
    status: text("status").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull()
  },
  (table) => [
    index("telemetry_logs_recorded_at_idx").on(table.recordedAt),
    index("telemetry_logs_truck_id_idx").on(table.truckId),
    index("telemetry_logs_shipment_id_idx").on(table.shipmentId),
    index("telemetry_logs_truck_recorded_at_idx").on(table.truckId, table.recordedAt)
  ]
);
