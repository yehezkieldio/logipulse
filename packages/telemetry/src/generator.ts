import { type TelemetryRow } from "@logipulse/types";

type GeneratorSeedConfig = {
  seed: number;
  truckCount: number;
  eventsPerTruck: number;
  startAt?: Date;
};

type GeneratorInput = GeneratorSeedConfig & {
  historicalWindowHours?: number;
};

const eventTypes = ["ping", "speed_alert", "idle", "fuel_low"] as const;
const statuses = ["active", "idle", "maintenance", "delayed"] as const;

function normalizeSeed(seed: number) {
  return Math.floor(seed) >>> 0;
}

function mulberry32(seed: number) {
  let t = seed;
  return () => {
    t |= 0;
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function nextUuid(rng: () => number) {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i += 1) {
    bytes[i] = Math.floor(rng() * 256);
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10).join("")
  ].join("-");
}

function choose<T>(values: readonly T[], rng: () => number): T {
  return values[Math.floor(rng() * values.length)] as T;
}

export function createTelemetryGenerator(seed: number) {
  const rng = mulberry32(normalizeSeed(seed));
  return () => rng();
}

export function generateTelemetryRows(config: GeneratorInput): TelemetryRow[] {
  const {
    seed,
    truckCount,
    eventsPerTruck,
    startAt = new Date("2026-01-01T00:00:00.000Z"),
    historicalWindowHours = 24 * 7
  } = config;

  const rng = createTelemetryGenerator(seed);
  const totalRows = truckCount * eventsPerTruck;
  const windowMs = historicalWindowHours * 60 * 60 * 1000;
  const eventSpacingMs = totalRows > 0 ? windowMs / totalRows : 0;
  const events: TelemetryRow[] = [];
  const odometerByTruck: Record<string, number> = {};

  for (let index = 0; index < totalRows; index += 1) {
    const truckNumber = (index % truckCount) + 1;
    const truckId = `truck-${truckNumber.toString().padStart(3, "0")}`;
    const previousOdometer = odometerByTruck[truckId] ?? 1000 + truckNumber * 10;
    const speedMph = Number((Math.max(0, 80 * rng() + 1)).toFixed(2));
    const fuelLevelPct = Number(Math.max(0, 100 - (index / totalRows) * 20 - rng() * 2).toFixed(2));
    const engineTempC = Number((65 + rng() * 75).toFixed(2));
    const deltaOdometer = 0.3 + speedMph * 0.01 + rng() * 2;
    const nextOdometer = previousOdometer + deltaOdometer;

    const row: TelemetryRow = {
      id: nextUuid(rng),
      truckId,
      shipmentId: index % 3 === 0 ? `shipment-${truckNumber}-${Math.floor(index / 3)}` : null,
      routeId: index % 2 === 0 ? `route-${((index + truckNumber) % 12) + 1}` : null,
      recordedAt: new Date(startAt.getTime() + eventSpacingMs * index).toISOString(),
      latitude: Number((35 + (rng() - 0.5) * 4).toFixed(6)),
      longitude: Number((-80 + (rng() - 0.5) * 6).toFixed(6)),
      speedMph,
      fuelLevelPct,
      engineTempC,
      odometerMiles: Number(nextOdometer.toFixed(3)),
      eventType: choose(eventTypes, rng),
      status: choose(statuses, rng),
      createdAt: new Date(startAt.getTime() + eventSpacingMs * index + 500).toISOString()
    };

    events.push(row);
    odometerByTruck[truckId] = nextOdometer;
  }

  return events;
}
