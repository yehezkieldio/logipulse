# Quickstart: Fleet Telemetry Dashboard

This quickstart is the expected verification path for the first implementation
of Logipulse. Commands use Bun consistently.

## Prerequisites

- Docker
- Docker Compose
- Node-compatible shell environment
- Bun

## 1. Install Dependencies

```bash
bun install
```

## 2. Start Local Infrastructure

```bash
bun docker:up
```

Expected local defaults:

| Service | Host Port | Container / Service Name | Notes |
|---------|-----------|--------------------------|-------|
| PostgreSQL | `5432` | `postgres` | database `logipulse`, logical replication enabled |
| Dragonfly | `6379` | `dragonfly` | Redis-compatible stream API |
| MinIO API | `9000` | `minio` | access key `minioadmin`, secret key `minioadmin` |
| MinIO Console | `9001` | `minio` | local object inspection |
| API | `4000` | `api` or local process | Elysia app |
| Web | `3000` | `web` or local process | Next.js dashboard |

Required names:

- PostgreSQL publication: `logipulse_pub`
- PostgreSQL replication slot: `logipulse_slot`
- Dragonfly stream: `telemetry_stream`
- Dragonfly consumer group: `duckdb_syncers`
- MinIO bucket: `analytics-cold-storage`
- DuckDB hot table: `live_fleet_deltas`

## 3. Run Migrations

```bash
bun db:migrate
```

Verify `telemetry_logs` exists and PostgreSQL is configured for logical
replication:

```bash
docker compose exec postgres psql -U logipulse -d logipulse -c "SHOW wal_level;"
docker compose exec postgres psql -U logipulse -d logipulse -c "\\d telemetry_logs"
docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT pubname FROM pg_publication WHERE pubname = 'logipulse_pub';"
```

## 4. Seed Historical Parquet

```bash
bun seed
```

Expected result:

- 50,000 previous-week telemetry rows are generated.
- A Parquet object exists in MinIO bucket `analytics-cold-storage`.
- Re-running `bun seed` reports an idempotent outcome and keeps analytics valid.

Inspect objects:

```bash
docker compose exec minio mc ls local/analytics-cold-storage --recursive
```

## 5. Start Apps and Workers

```bash
bun dev
```

The dev task should start or coordinate:

- Elysia API
- Next.js dashboard
- CDC worker
- DuckDB syncer
- Simulator and seed commands available on demand

## 6. Check Health

```bash
curl http://localhost:4000/health
curl http://localhost:4000/v1/pipeline-health
```

Expected status:

- PostgreSQL reachable
- Publication `logipulse_pub` visible
- Replication slot `logipulse_slot` created or ready
- Dragonfly reachable with stream metadata
- MinIO bucket reachable with Parquet object count
- DuckDB syncer status visible

## 7. Confirm Initial Cold Analytics

```bash
curl http://localhost:4000/v1/fleet-analytics
```

Expected response:

- `coldRowCount` is at least 50,000
- `hotRowCount` may be 0 before simulation
- total miles, average fuel level, active trucks, total events, per-truck
  summaries, and pipeline status are present

## 8. Simulate Live Telemetry

Use either the dashboard button or the command/API:

```bash
bun simulate
curl -X POST http://localhost:4000/v1/simulate \
  -H "content-type: application/json" \
  -d '{"truckCount":10,"eventsPerTruck":5}'
```

Verify writes reached PostgreSQL:

```bash
docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT count(*) FROM telemetry_logs;"
```

## 9. Verify CDC and Stream Sync

Check Dragonfly stream growth:

```bash
docker compose exec dragonfly redis-cli XLEN telemetry_stream
docker compose exec dragonfly redis-cli XINFO GROUPS telemetry_stream
```

Check analytics hot count:

```bash
curl http://localhost:4000/v1/fleet-analytics
```

Expected result:

- `hotRowCount` increases after sync.
- `pipeline.dragonfly.streamLength` reports stream size.
- `pipeline.duckdbSync.lastProcessedStreamId` advances.
- `pipeline.duckdbSync.failedCount` remains 0 for healthy runs.

## 10. Verify Dashboard

Open:

```text
http://localhost:3000
```

Expected dashboard sections:

- Total Miles Driven
- Average Fuel Level
- High-Speed Alerts
- Active Trucks
- Total Events
- Pipeline status panel
- Recent telemetry table
- High-speed alerts table
- "Simulate Truck Telemetry Pings" button

After clicking the button, metrics should update without a page reload in under
1 second in the normal local case.

## 11. Full Verification Command

```bash
bun verify
```

The verification script should run the repeatable checks from
`docs/verification.md`, including infrastructure readiness, migration presence,
seed output, MinIO Parquet, health, simulation, stream length, hot row count,
merged analytics, and dashboard reachability.
