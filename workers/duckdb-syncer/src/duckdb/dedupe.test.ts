import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createDuckDBConnection } from "@logipulse/duckdb/src/client";
import { createLiveFleetDeltasTable } from "@logipulse/duckdb/src/live-deltas";
import { type TelemetryStreamEvent } from "@logipulse/types";
import { isDuplicateStreamEvent } from "./dedupe";

async function createTemporaryTestDb() {
  const tempDir = await mkdtemp(join(tmpdir(), "logipulse-dupete-test-"));
  return {
    tempDir,
    db: createDuckDBConnection(join(tempDir, "live_fleet_deltas.duckdb"))
  };
}

function buildEvent(overrides: Partial<TelemetryStreamEvent> = {}, streamSuffix = "base"): { streamId: string; event: TelemetryStreamEvent } {
  const streamId = `stream-${streamSuffix}`;
  const now = new Date().toISOString();

  return {
    streamId,
    event: {
      eventId: `evt-${streamSuffix}`,
      source: "postgres-cdc",
      operation: "insert",
      lsn: "0/1",
      streamVersion: 1,
      capturedAt: now,
      row: {
        id: `row-${streamSuffix}`,
        truckId: "TRUCK-1",
        shipmentId: null,
        routeId: null,
        recordedAt: now,
        latitude: 0,
        longitude: 0,
        speedMph: 12,
        fuelLevelPct: 90,
        engineTempC: null,
        odometerMiles: 12,
        eventType: "ping",
        status: "active",
        createdAt: now
      },
      ...overrides
    }
  };
}

describe("duckdb syncer duplicate detection", () => {
  it("returns false for unseen stream entries", async () => {
    const { db, tempDir } = await createTemporaryTestDb();
    const { event, streamId } = buildEvent({}, "unseen");
    try {
      await createLiveFleetDeltasTable(db);
      await db.run("DELETE FROM live_fleet_deltas");
      const duplicate = await isDuplicateStreamEvent(db, streamId, event);
      expect(duplicate).toBe(false);
    } finally {
      db.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it("returns true when row id and LSN already exists for insert events", async () => {
    const { db, tempDir } = await createTemporaryTestDb();
    const { event, streamId } = buildEvent({}, "row-lsn");
    try {
      await createLiveFleetDeltasTable(db);
      await db.run("DELETE FROM live_fleet_deltas");
      await db.run(`
        INSERT INTO live_fleet_deltas (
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
          '${event.eventId}',
          '${streamId}',
          '${event.source}',
          '${event.operation}',
          '${event.lsn}',
          '${event.capturedAt}',
          '${event.row.id}',
          '${event.row.truckId}',
          ${event.row.shipmentId == null ? "NULL" : `'${event.row.shipmentId}'`},
          ${event.row.routeId == null ? "NULL" : `'${event.row.routeId}'`},
          '${event.row.recordedAt}',
          ${event.row.latitude},
          ${event.row.longitude},
          ${event.row.speedMph},
          ${event.row.fuelLevelPct},
          ${event.row.engineTempC == null ? "NULL" : event.row.engineTempC},
          ${event.row.odometerMiles},
          '${event.row.eventType}',
          '${event.row.status}',
          '${event.row.createdAt}'
        )
      `);

      const duplicate = await isDuplicateStreamEvent(db, `stream-different-${streamId}`, {
        ...event,
        eventId: "evt-duplicate"
      });
      expect(duplicate).toBe(true);
    } finally {
      db.close();
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});
