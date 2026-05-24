import { loadConfig } from "@logipulse/config";
import { writeTelemetrySnapshotParquet } from "@logipulse/duckdb";
import { generateTelemetryRows } from "@logipulse/telemetry";
import { getWeekKey, previousWeekReferenceDate, uploadSeedSnapshot } from "./minio";

const TARGET_ROW_COUNT = 50_000;
const DEFAULT_TRUCK_COUNT = 100;

export interface SeedSummary {
  periodStart: string;
  periodEnd: string;
  objectKey: string;
  rowCount: number;
  generatedAt: string;
  checksum: string;
  bucket: string;
  dryRun: boolean;
}

function resolveSeedConfig() {
  const totalRows = TARGET_ROW_COUNT;
  const truckCount = DEFAULT_TRUCK_COUNT;
  const eventsPerTruck = totalRows / truckCount;
  if (!Number.isInteger(eventsPerTruck)) {
    throw new Error("TARGET_ROW_COUNT must be divisible by DEFAULT_TRUCK_COUNT.");
  }
  return { totalRows, truckCount, eventsPerTruck };
}

export function buildSeedWindow(now = new Date()) {
  const periodStart = previousWeekReferenceDate(now);
  const periodEnd = new Date(periodStart);
  periodEnd.setUTCHours(periodEnd.getUTCHours() + 24 * 7);
  const key = getWeekKey(periodStart);
  return {
    periodStart: periodStart.toISOString(),
    periodEnd: periodEnd.toISOString(),
    objectKey: key.objectKey
  };
}

export async function runSeed(options: { dryRun?: boolean } = {}): Promise<SeedSummary> {
  const { dryRun = false } = options;
  const config = loadConfig();
  const now = new Date();
  const { periodStart, periodEnd, objectKey } = buildSeedWindow(now);
  const generatedAt = now.toISOString();
  const { totalRows, truckCount, eventsPerTruck } = resolveSeedConfig();
  const rows = generateTelemetryRows({
    seed: 2026_000,
    truckCount,
    eventsPerTruck,
    startAt: new Date(periodStart),
    historicalWindowHours: 24 * 7
  });
  if (rows.length !== totalRows) {
    throw new Error(`Expected ${totalRows} generated rows, got ${rows.length}`);
  }
  const body = dryRun ? new TextEncoder().encode("seed skipped in dry-run") : await writeTelemetrySnapshotParquet(rows);
  const upload = dryRun ? null : await uploadSeedSnapshot(objectKey, body);
  return {
    periodStart,
    periodEnd,
    objectKey,
    rowCount: rows.length,
    generatedAt,
    checksum: upload?.checksum ?? "",
    bucket: config.MINIO_BUCKET,
    dryRun
  };
}

if (import.meta.main) {
  const isDryRun = process.argv.includes("--dry-run");
  runSeed({ dryRun: isDryRun })
    .then((summary) => {
      console.info(JSON.stringify(summary, null, 2));
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : "seed failed");
      process.exitCode = 1;
    });
}
