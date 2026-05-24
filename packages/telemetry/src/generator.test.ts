import { describe, expect, it } from "vitest";
import { generateTelemetryRows } from "./generator";

describe("generateTelemetryRows", () => {
  it("returns deterministic rows for the same seed", () => {
    const first = generateTelemetryRows({
      seed: 1337,
      truckCount: 2,
      eventsPerTruck: 2,
      startAt: new Date("2026-01-01T00:00:00.000Z")
    });
    const second = generateTelemetryRows({
      seed: 1337,
      truckCount: 2,
      eventsPerTruck: 2,
      startAt: new Date("2026-01-01T00:00:00.000Z")
    });

    expect(first).toEqual(second);
  });

  it("keeps values in expected ranges", () => {
    const rows = generateTelemetryRows({
      seed: 7,
      truckCount: 1,
      eventsPerTruck: 10,
      historicalWindowHours: 2
    });

    expect(rows).toHaveLength(10);
    for (const row of rows) {
      expect(row.latitude).toBeGreaterThanOrEqual(-90);
      expect(row.latitude).toBeLessThanOrEqual(90);
      expect(row.longitude).toBeGreaterThanOrEqual(-180);
      expect(row.longitude).toBeLessThanOrEqual(180);
      expect(row.speedMph).toBeGreaterThanOrEqual(0);
      expect(row.fuelLevelPct).toBeGreaterThanOrEqual(0);
      expect(row.fuelLevelPct).toBeLessThanOrEqual(100);
      expect(row.odometerMiles).toBeGreaterThan(0);
    }
  });
});
