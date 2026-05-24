import { describe, expect, it } from "vitest";
import { fleetAnalyticsSchema } from "../../packages/types/src/index";

describe("fleet analytics contract", () => {
  it("accepts a valid analytics payload", () => {
    const example = {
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
      pipeline: {
        postgres: { status: "unknown", logicalReplication: false, publicationName: "logipulse_pub", slotName: "logipulse_slot", slotLagBytes: 0 },
        cdc: { status: "unknown", lastLsn: null, lastEventTimestamp: null, errorCount: 0 },
        dragonfly: { status: "unknown", streamName: "telemetry_stream", streamLength: 0, consumerGroup: "duckdb_syncers" },
        duckdbSync: { status: "unknown", lastProcessedStreamId: null, hotDeltaCount: 0, processedCount: 0, failedCount: 0 },
        minio: { status: "unknown", bucketName: "analytics-cold-storage", parquetObjectCount: 0 },
        updatedAt: new Date().toISOString()
      }
    };

    expect(() => fleetAnalyticsSchema.parse(example)).not.toThrow();
  });
});
