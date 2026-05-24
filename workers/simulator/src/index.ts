import { telemetryLogs } from "@logipulse/db";
import { db } from "@logipulse/db";
import { generateTelemetryRows } from "@logipulse/telemetry";
import {
  simulateRequestSchema,
  type SimulateRequest,
  type SimulateResponse,
  type TelemetryRow
} from "@logipulse/types";
import { createLogger } from "@logipulse/logger";

const logger = createLogger("simulator");
const DEFAULT_SEED = 2026_000;
const EVENT_WINDOW_HOURS = 1;

export type SimulationInsertRow = typeof telemetryLogs.$inferInsert;
export interface SimulationResult extends SimulateResponse {}

export interface RunSimulationOptions {
  now?: Date;
  insertRows?: (rows: SimulationInsertRow[]) => Promise<void>;
}

export function buildSimulationRows(
  input: Pick<SimulateRequest, "truckCount" | "eventsPerTruck" | "seed"> & { now?: Date }
) {
  const rows = generateTelemetryRows({
    seed: input.seed ?? DEFAULT_SEED,
    truckCount: input.truckCount,
    eventsPerTruck: input.eventsPerTruck,
    startAt: input.now ?? new Date(),
    historicalWindowHours: EVENT_WINDOW_HOURS
  });
  return rows;
}

function telemetryRowsToDbRows(rows: TelemetryRow[]): SimulationInsertRow[] {
  return rows.map((row) => ({
    id: row.id,
    truckId: row.truckId,
    shipmentId: row.shipmentId,
    routeId: row.routeId,
    recordedAt: new Date(row.recordedAt),
    latitude: row.latitude,
    longitude: row.longitude,
    speedMph: row.speedMph,
    fuelLevelPct: row.fuelLevelPct,
    engineTempC: row.engineTempC,
    odometerMiles: row.odometerMiles,
    eventType: row.eventType,
    status: row.status,
    createdAt: new Date(row.createdAt)
  }));
}

async function defaultInsertRows(rows: SimulationInsertRow[]) {
  if (rows.length === 0) {
    return;
  }
  await db.insert(telemetryLogs).values(rows);
}

export async function runSimulation(
  input: Partial<SimulateRequest> = {},
  options: RunSimulationOptions = {}
): Promise<SimulationResult> {
  const parsed = simulateRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid simulation request: ${JSON.stringify(parsed.error.flatten())}`);
  }

  const now = options.now ?? new Date();
  const insertRows = options.insertRows ?? defaultInsertRows;
  const telemetryRows = buildSimulationRows({
    truckCount: parsed.data.truckCount,
    eventsPerTruck: parsed.data.eventsPerTruck,
    seed: parsed.data.seed,
    now
  });
  const rows = telemetryRowsToDbRows(telemetryRows);
  const requestedAt = now.toISOString();
  await insertRows(rows);
  logger.info("simulator.run", {
    insertedCount: rows.length,
    truckCount: parsed.data.truckCount,
    eventsPerTruck: parsed.data.eventsPerTruck,
    requestedAt
  });
  return {
    accepted: true,
    insertedCount: rows.length,
    requestedAt
  };
}

if (import.meta.main) {
  runSimulation()
    .then((result) => {
      console.info(JSON.stringify(result, null, 2));
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "simulation failed");
      process.exitCode = 1;
    });
}
