# Data Model: Fleet Telemetry Dashboard

## Telemetry Log

Write-model row in PostgreSQL table `telemetry_logs`.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `id` | UUID | Yes | Primary key; generated for each telemetry ping |
| `truck_id` | text | Yes | Non-empty truck identifier |
| `shipment_id` | text | No | Nullable shipment identifier |
| `route_id` | text | No | Nullable route identifier |
| `recorded_at` | timestamptz | Yes | Timestamp when telemetry was recorded |
| `latitude` | double precision | No | Nullable; valid range -90 to 90 when present |
| `longitude` | double precision | No | Nullable; valid range -180 to 180 when present |
| `speed_mph` | double precision | Yes | Non-negative; high-speed alert threshold defaults to 75 mph |
| `fuel_level_pct` | double precision | Yes | Range 0 to 100 |
| `engine_temp_c` | double precision | No | Nullable; realistic simulator range |
| `odometer_miles` | double precision | Yes | Non-negative, monotonically plausible per truck |
| `event_type` | text | Yes | Fixed domain string such as `ping`, `speed_alert`, `idle`, `fuel_low` |
| `status` | text | Yes | Fixed domain string such as `active`, `idle`, `maintenance`, `delayed` |
| `created_at` | timestamptz | Yes | Defaults to current timestamp |

Indexes:

- `telemetry_logs_recorded_at_idx` on `recorded_at`
- `telemetry_logs_truck_id_idx` on `truck_id`
- `telemetry_logs_shipment_id_idx` on `shipment_id`
- `telemetry_logs_truck_recorded_at_idx` on `(truck_id, recorded_at)`

Relationships:

- Source row for `TelemetryStreamEvent.row`
- Source for deterministic simulator writes
- Publication member for `logipulse_pub`

## Telemetry Stream Event

Structured JSON event stored in Dragonfly stream `telemetry_stream` as the
`payload` field.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `eventId` | string | Yes | Stable unique event ID; used for de-dupe |
| `source` | literal | Yes | Must be `postgres-cdc` |
| `operation` | enum | Yes | `insert`, `update`, or `delete`; v1 processes inserts |
| `lsn` | string | No | PostgreSQL log sequence number when available |
| `streamVersion` | number | Yes | Must be `1` |
| `capturedAt` | ISO datetime string | Yes | CDC capture timestamp |
| `row` | object | Yes | Camel-cased telemetry row payload |

State transitions:

1. Created by CDC worker from logical replication message.
2. Appended to Dragonfly using `XADD telemetry_stream * payload <json>`.
3. Read by DuckDB syncer consumer group `duckdb_syncers`.
4. Inserted into `live_fleet_deltas`.
5. Acknowledged with `XACK` only after insertion succeeds.

## Historical Snapshot

Immutable cold analytics object stored in MinIO bucket
`analytics-cold-storage`.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `objectKey` | string | Yes | Deterministic seed path, e.g. `snapshots/week=<iso-week>/telemetry.parquet` |
| `rowCount` | number | Yes | Must be 50,000 for v1 seed |
| `generatedAt` | ISO datetime string | Yes | Seed run timestamp |
| `periodStart` | ISO datetime string | Yes | Previous week start |
| `periodEnd` | ISO datetime string | Yes | Previous week end |
| `checksum` | string | Recommended | Used to verify idempotent seed output |

Relationships:

- Queried by DuckDB using S3-compatible HTTPFS configuration.
- Contributes `coldRowCount` and cold metrics to analytics.

## Live Fleet Delta

Hot analytical row held in DuckDB in-memory table `live_fleet_deltas`.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `event_id` | text | Yes | Unique source event ID where practical |
| `stream_id` | text | Yes | Dragonfly stream ID |
| `truck_id` | text | Yes | From telemetry event row |
| `shipment_id` | text | No | Nullable |
| `route_id` | text | No | Nullable |
| `recorded_at` | timestamp | Yes | From telemetry event row |
| `latitude` | double | No | Nullable |
| `longitude` | double | No | Nullable |
| `speed_mph` | double | Yes | Non-negative |
| `fuel_level_pct` | double | Yes | 0 to 100 |
| `engine_temp_c` | double | No | Nullable |
| `odometer_miles` | double | Yes | Non-negative |
| `event_type` | text | Yes | From telemetry event row |
| `status` | text | Yes | From telemetry event row |
| `created_at` | timestamp | Yes | Original write timestamp |
| `ingested_at` | timestamp | Yes | Syncer insertion timestamp |

State transitions:

1. Inserted from an unacknowledged stream event.
2. De-duped by `event_id` or source row ID where practical.
3. Used in analytics `UNION ALL` with cold Parquet rows.
4. Recreated on worker/API process restart from pending or replayed stream
   events as needed for local v1 behavior.

## Fleet Analytics Result

API response from `GET /v1/fleet-analytics`.

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `totalMilesDriven` | number | Yes | Merged cold + hot mileage aggregate |
| `averageFleetFuelLevel` | number | Yes | Percentage 0 to 100 |
| `highSpeedAlertCount` | number | Yes | Speed over threshold, default 75 mph |
| `activeTrucks` | number | Yes | Count of recently active trucks |
| `totalTelemetryEvents` | number | Yes | Cold + hot event count |
| `latestTelemetryTimestamp` | ISO datetime string or null | Yes | Null when no data |
| `coldRowCount` | number | Yes | Rows read from MinIO Parquet |
| `hotRowCount` | number | Yes | Rows in `live_fleet_deltas` |
| `perTruckSummary` | array | Yes | Summary rows per truck |
| `recentHighSpeedAlerts` | array | Yes | Recent high-speed events |
| `recentTelemetry` | array | Yes | Recent telemetry rows for dashboard table |
| `pipeline` | object | Yes | Pipeline health metadata |

## Per-Truck Summary

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `truckId` | string | Yes | Truck identifier |
| `totalMilesDriven` | number | Yes | Aggregated odometer delta or mileage metric |
| `averageFuelLevel` | number | Yes | Percentage |
| `maxSpeedMph` | number | Yes | Maximum observed speed |
| `eventCount` | number | Yes | Merged event count |
| `latestTelemetryTimestamp` | ISO datetime string or null | Yes | Latest event for truck |
| `status` | string | Yes | Most recent status |

## Pipeline Health Status

| Field | Type | Required | Validation / Notes |
|-------|------|----------|--------------------|
| `postgres` | object | Yes | Reachability, logical replication config, publication, slot |
| `cdc` | object | Yes | Running status, lag, last LSN, last event timestamp, errors |
| `dragonfly` | object | Yes | Reachability, stream length, consumer group status |
| `duckdbSync` | object | Yes | Running status, last stream ID, hot delta count, processed/failed counts |
| `minio` | object | Yes | Reachability, bucket status, parquet object count |
| `updatedAt` | ISO datetime string | Yes | Health snapshot timestamp |

## Validation Rules

- Zod schemas live in shared packages and validate all API input/output and
  worker boundary payloads.
- User-provided input uses `safeParse` at the boundary and returns structured
  errors.
- Unknown event payload fields are rejected for stream events to keep the
  contract stable.
- Optional and nullable fields are modeled distinctly: omitted means absent
  request value; `null` means known empty telemetry attribute.
