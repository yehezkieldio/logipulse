import { listParquetObjects } from "@logipulse/object-storage";
import { loadConfig } from "@logipulse/config";
import type { FleetAnalytics, PipelineHealth, TelemetryRow } from "@logipulse/types";
import { type DuckDBConnection, createConfiguredDuckDBConnection } from "./client";
import { countLiveDeltas, liveFleetDeltasExists, LIVE_FLEET_DELTAS_TABLE } from "./live-deltas";

const EMPTY_PIPELINE_METRICS: PipelineHealth = {
  postgres: { status: "unknown", logicalReplication: false, publicationName: "logipulse_pub", slotName: "logipulse_slot" },
  cdc: { status: "unknown", lastLsn: null, lastEventTimestamp: null, errorCount: 0, lastError: null },
  duckdbSync: { status: "unknown", lastProcessedStreamId: null, hotDeltaCount: 0, processedCount: 0, failedCount: 0, lastError: null },
  minio: { status: "unknown", bucketName: "analytics-cold-storage", parquetObjectCount: 0 },
  dragonfly: { status: "unknown", streamName: "telemetry_stream", streamLength: 0, consumerGroup: "duckdb_syncers" },
  updatedAt: new Date().toISOString()
};

const LOCK_ERROR_PATTERNS = [
  /Could not set lock on file/i,
  /Conflicting lock is held/i,
  /Failed to acquire lock/i,
  /IO Error: Could not set lock/i
];

function isDuckDBLockError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return LOCK_ERROR_PATTERNS.some((pattern) => pattern.test(error.message));
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryWithBackoff<T>(operation: () => Promise<T>, maxAttempts: number): Promise<T> {
  let attempt = 0;

  while (true) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;

      if (attempt >= maxAttempts || !isDuckDBLockError(error)) {
        throw error;
      }

      const baseDelayMs = 50 * Math.pow(2, attempt - 1);
      const jitterMs = 15 + Math.floor(Math.random() * 25);
      const delayMs = baseDelayMs + jitterMs;
      await sleep(delayMs);
    }
  }
}

function normalizeDate(value: unknown): string | null {
  if (value == null) {
    return null;
  }
  if (typeof value === "string") {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return String(value);
}

function quote(value: string) {
  return value.replace(/'/g, "''");
}

function toTelemetryRow(row: {
  id: string;
  truck_id: string;
  shipment_id: string | null;
  route_id: string | null;
  recorded_at: string | Date | null;
  latitude: number | null;
  longitude: number | null;
  speed_mph: number;
  fuel_level_pct: number;
  engine_temp_c: number | null;
  odometer_miles: number;
  event_type: string;
  status: string;
  created_at: string | Date | null;
}): TelemetryRow {
  return {
    id: row.id,
    truckId: row.truck_id,
    shipmentId: row.shipment_id,
    routeId: row.route_id,
    recordedAt: normalizeDate(row.recorded_at) ?? new Date(0).toISOString(),
    latitude: row.latitude,
    longitude: row.longitude,
    speedMph: row.speed_mph,
    fuelLevelPct: row.fuel_level_pct,
    engineTempC: row.engine_temp_c,
    odometerMiles: row.odometer_miles,
    eventType: row.event_type,
    status: row.status,
    createdAt: normalizeDate(row.created_at) ?? new Date(0).toISOString()
  };
}

function emptyResult(coldCount: number, hotCount: number): FleetAnalytics {
  return {
    totalMilesDriven: 0,
    averageFleetFuelLevel: 0,
    highSpeedAlertCount: 0,
    activeTrucks: 0,
    totalTelemetryEvents: 0,
    latestTelemetryTimestamp: null,
    coldRowCount: coldCount,
    hotRowCount: hotCount,
    perTruckSummary: [],
    recentHighSpeedAlerts: [],
    recentTelemetry: [],
    pipeline: EMPTY_PIPELINE_METRICS
  };
}

export async function readMergedAnalytics(): Promise<FleetAnalytics> {
  return retryWithBackoff(readMergedAnalyticsUnsafe, 5);
}

async function readMergedAnalyticsUnsafe(): Promise<FleetAnalytics> {
  const config = loadConfig();
  const objects = await listParquetObjects(config.MINIO_BUCKET);
  const snapshot = [...objects]
    .sort((a, b) => (a.Key ?? "").localeCompare(b.Key ?? ""))
    .pop();

  const db = await createConfiguredDuckDBConnection({ readOnly: true });
  try {
    const hasHotTable = await liveFleetDeltasExists(db);
    const hotCount = await countLiveDeltas(db);
    const coldCount = snapshot ? await getColdRowCount(db, config.MINIO_BUCKET, snapshot.Key) : 0;
    if (coldCount + hotCount === 0) {
      return emptyResult(coldCount, hotCount);
    }

    const fromCold = snapshot?.Key
      ? `
        SELECT
          id,
          "truckId" AS truck_id,
          "shipmentId" AS shipment_id,
          "routeId" AS route_id,
          "recordedAt" AS recorded_at,
          latitude,
          longitude,
          "speedMph" AS speed_mph,
          "fuelLevelPct" AS fuel_level_pct,
          "engineTempC" AS engine_temp_c,
          "odometerMiles" AS odometer_miles,
          "eventType" AS event_type,
          status,
          "createdAt" AS created_at,
          'cold' AS source,
          NULL AS lsn,
          NULL AS captured_at
        FROM read_parquet('s3://${quote(config.MINIO_BUCKET)}/${quote(snapshot.Key)}')
      `
      : "";
    const fromHot = hasHotTable
      ? `
        SELECT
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
          created_at,
          'hot' AS source,
          lsn,
          captured_at
        FROM ${LIVE_FLEET_DELTAS_TABLE}
      `
      : "";

    const sourceParts = [fromCold.trim(), fromHot.trim()].filter(Boolean);
    if (sourceParts.length === 0) {
      return emptyResult(coldCount, hotCount);
    }
    const source = sourceParts.join("\nUNION ALL\n");

    const metrics = await db.all<{
      total_events: number;
      total_miles_driven: number;
      avg_fuel: number;
      high_speed_alert_count: number;
      active_trucks: number;
      latest_timestamp: string | null;
      cold_row_count: number;
      hot_row_count: number;
    }>(`
      WITH source AS (${source})
      SELECT
        COUNT(*) AS total_events,
        COALESCE(SUM(odometer_miles), 0) AS total_miles_driven,
        COALESCE(AVG(fuel_level_pct), 0) AS avg_fuel,
        SUM(CASE WHEN speed_mph > ${config.FLEET_HIGH_SPEED_THRESHOLD_MPH} THEN 1 ELSE 0 END) AS high_speed_alert_count,
        COUNT(DISTINCT truck_id) AS active_trucks,
        MAX(recorded_at) AS latest_timestamp,
        COUNT(*) FILTER (WHERE source = 'cold') AS cold_row_count,
        COUNT(*) FILTER (WHERE source = 'hot') AS hot_row_count
      FROM source
    `);

    const summaries = await db.all<{
      truck_id: string;
      total_miles_driven: number;
      average_fuel_level: number;
      max_speed_mph: number;
      event_count: number;
      latest_telemetry_timestamp: string | null;
      status: string;
    }>(`
      WITH source AS (${source})
      SELECT
        truck_id,
        SUM(odometer_miles) AS total_miles_driven,
        COALESCE(AVG(fuel_level_pct), 0) AS average_fuel_level,
        MAX(speed_mph) AS max_speed_mph,
        COUNT(*) AS event_count,
        MAX(recorded_at) AS latest_telemetry_timestamp,
        arg_max(status, recorded_at) AS status
      FROM source
      GROUP BY truck_id
      ORDER BY total_miles_driven DESC
      LIMIT 200
    `);

    const recentTelemetry = await db.all<{
      id: string;
      truck_id: string;
      shipment_id: string | null;
      route_id: string | null;
      recorded_at: string | Date | null;
      latitude: number | null;
      longitude: number | null;
      speed_mph: number;
      fuel_level_pct: number;
      engine_temp_c: number | null;
      odometer_miles: number;
      event_type: string;
      status: string;
      created_at: string | Date | null;
    }>(`
      WITH source AS (${source})
      SELECT *
      FROM source
      ORDER BY recorded_at DESC
      LIMIT 20
    `);

    const highSpeedAlerts = await db.all<{
      id: string;
      truck_id: string;
      shipment_id: string | null;
      route_id: string | null;
      recorded_at: string | Date | null;
      latitude: number | null;
      longitude: number | null;
      speed_mph: number;
      fuel_level_pct: number;
      engine_temp_c: number | null;
      odometer_miles: number;
      event_type: string;
      status: string;
      created_at: string | Date | null;
    }>(`
      WITH source AS (${source})
      SELECT *
      FROM source
      WHERE speed_mph > ${config.FLEET_HIGH_SPEED_THRESHOLD_MPH}
      ORDER BY recorded_at DESC
      LIMIT 50
    `);

    const total = metrics[0];
    const mappedSummary = summaries.map((row) => ({
      truckId: row.truck_id,
      totalMilesDriven: Number(row.total_miles_driven) || 0,
      averageFuelLevel: Number(row.average_fuel_level) || 0,
      maxSpeedMph: Number(row.max_speed_mph) || 0,
      eventCount: Number(row.event_count) || 0,
      latestTelemetryTimestamp: normalizeDate(row.latest_telemetry_timestamp),
      status: row.status
    }));

    return {
      totalMilesDriven: Number(total.total_miles_driven) || 0,
      averageFleetFuelLevel: Number(total.avg_fuel) || 0,
      highSpeedAlertCount: Number(total.high_speed_alert_count) || 0,
      activeTrucks: Number(total.active_trucks) || 0,
      totalTelemetryEvents: Number(total.total_events) || 0,
      latestTelemetryTimestamp: normalizeDate(total.latest_timestamp),
      coldRowCount: Number(total.cold_row_count) || 0,
      hotRowCount: Number(total.hot_row_count) || 0,
      perTruckSummary: mappedSummary,
      recentHighSpeedAlerts: highSpeedAlerts.map(toTelemetryRow),
      recentTelemetry: recentTelemetry.map(toTelemetryRow),
      pipeline: EMPTY_PIPELINE_METRICS
    };
  } finally {
    db.close();
  }
}

async function getColdRowCount(db: DuckDBConnection, bucketName: string, objectKey: string | undefined) {
  if (!objectKey) {
    return 0;
  }
  const safeBucket = quote(bucketName);
  const safeObject = quote(objectKey);
  const rows = await db.all<{ total_events: number }>(`
    SELECT COUNT(*) AS total_events FROM read_parquet('s3://${safeBucket}/${safeObject}')
  `);
  return Number(rows[0]?.total_events ?? 0);
}
