import { describe, expect, it } from "vitest";
import { loadConfig } from "../../packages/config/src/index";
import { emptyPipelineHealth } from "../../packages/telemetry/src/health";
import { transformWal2JsonPayload } from "../../workers/cdc/src/replication/client";
import {
  fleetAnalyticsSchema,
  pipelineHealthSchema,
  simulateRequestSchema,
  simulateResponseSchema,
  telemetryStreamEventSchema
} from "../../packages/types/src/index";

describe("shared configuration and contracts", () => {
  it("loads configuration defaults", () => {
    const config = loadConfig({
      NODE_ENV: "development"
    });

    expect(config.API_PORT).toBe(4000);
    expect(config.WEB_PORT).toBe(3000);
    expect(config.POSTGRES_PUBLICATION).toBe("logipulse_pub");
    expect(config.POSTGRES_REPLICATION_SLOT).toBe("logipulse_slot");
    expect(config.TELEMETRY_STREAM_NAME).toBe("telemetry_stream");
  });

  it("validates configuration", () => {
    expect(() => loadConfig({ DATABASE_URL: "not-a-url" })).toThrow();
  });

  it("rejects extra fields on telemetry stream events", () => {
    const payload = {
      eventId: "evt-1",
      source: "postgres-cdc",
      operation: "insert",
      streamVersion: 1,
      capturedAt: "2026-05-24T12:00:00.000Z",
      unexpected: "not-allowed",
      row: {
        id: "11111111-1111-4111-8111-111111111111",
        truckId: "TRUCK-1",
        shipmentId: null,
        routeId: null,
        recordedAt: "2026-05-24T12:00:00.000Z",
        latitude: 0,
        longitude: 0,
        speedMph: 55,
        fuelLevelPct: 75,
        engineTempC: null,
        odometerMiles: 10,
        eventType: "ping",
        status: "active",
        createdAt: "2026-05-24T12:00:00.000Z"
      }
    };

    expect(() => telemetryStreamEventSchema.parse(payload)).toThrow();
  });

  it("parses valid CDC payloads", () => {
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
              "2026-05-24T12:00:00.000Z",
              1,
              2,
              60,
              50,
              10,
              7,
              "ping",
              "active",
              "2026-05-24T12:00:00.000Z"
            ]
          }
        ]
      }
    ]);

    const events = transformWal2JsonPayload("0/1", payload);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ source: "postgres-cdc", operation: "insert", row: { truckId: "TRUCK-1" } });
  });

  it("supports request/response simulation contracts", () => {
    const request = simulateRequestSchema.parse({});
    expect(request.truckCount).toBe(10);
    expect(request.eventsPerTruck).toBe(5);

    expect(
      simulateResponseSchema.safeParse({
        accepted: true,
        insertedCount: 5,
        requestedAt: "2026-05-24T12:00:00.000Z"
      }).success
    ).toBe(true);

    expect(simulateRequestSchema.safeParse({ truckCount: 200 }).success).toBe(false);
  });

  it("validates analytics and pipeline health schema shape", () => {
    const pipeline = emptyPipelineHealth();
    expect(() => pipelineHealthSchema.parse(pipeline)).not.toThrow();
    expect(() => fleetAnalyticsSchema.parse({
      totalMilesDriven: 0,
      averageFleetFuelLevel: 0,
      highSpeedAlertCount: 0,
      activeTrucks: 0,
      totalTelemetryEvents: 0,
      latestTelemetryTimestamp: null,
      coldRowCount: 0,
      hotRowCount: 0,
      perTruckSummary: [],
      recentHighSpeedAlerts: [],
      recentTelemetry: [],
      pipeline
    })).not.toThrow();
  });
});
