import { describe, expect, it } from "vitest";
import { transformWal2JsonPayload } from "./client";

describe("wal2json transform", () => {
  it("maps insert telemetry rows into TelemetryStreamEvent", () => {
    const payload = JSON.stringify([
      {
        change: [
          {
            kind: "insert",
            table: "telemetry_logs",
            columnnames: [
              "id",
              "truck_id",
              "shipment_id",
              "route_id",
              "recorded_at",
              "latitude",
              "longitude",
              "speed_mph",
              "fuel_level_pct",
              "engine_temp_c",
              "odometer_miles",
              "event_type",
              "status",
              "created_at"
            ],
            columnvalues: [
              "11111111-1111-4111-8111-111111111111",
              "TRUCK-1",
              null,
              null,
              "2026-05-24T00:00:00.000Z",
              0,
              0,
              55,
              77,
              null,
              12,
              "ping",
              "active",
              "2026-05-24T00:00:00.000Z"
            ]
          }
        ]
      }
    ]);

    const events = transformWal2JsonPayload("0/1", payload);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      source: "postgres-cdc",
      operation: "insert",
      eventId: expect.stringContaining("0/1-insert-"),
      row: {
        id: "11111111-1111-4111-8111-111111111111",
        truckId: "TRUCK-1",
        speedMph: 55
      }
    });
  });
});

