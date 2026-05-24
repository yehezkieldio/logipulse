# Verification

## Boot

1. `bun docker:up`
2. `bun dev`
3. Confirm:
   - `curl http://localhost:4000/health`
   - `curl http://localhost:4000/v1/pipeline-health`
   - `curl http://localhost:3000`

## Scripted checks

- `bun run scripts/verify-boot.ts`

## Cold analytics check

- `bun verify:cold-analytics`

## Historical seed verification

1. Ensure MinIO is running:

   - `bun docker:up`
   - `curl -f http://localhost:9000/minio/health/live`

2. Generate a deterministic snapshot without writing:

   - `bun seed --dry-run`

3. Generate and upload the Parquet snapshot:

   - `bun seed`

4. Confirm the deterministic object key exists:

   ```bash
   docker compose exec minio mc ls local/analytics-cold-storage --recursive
   ```

5. Run seed again to validate idempotent overwrite:

   - `bun seed`

   Re-run should produce the same deterministic object key and replace the same object.

## Simulator verification

1. Ensure PostgreSQL is running:

   - `bun docker:up`

2. Trigger simulation (or run with defaults):

   - `bun simulate`

3. Verify rows were inserted into `telemetry_logs`:

   - `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT count(*) FROM telemetry_logs;"`

4. Verify API simulation route accepts the same request shape:

   - `curl -X POST http://localhost:4000/v1/simulate -H "content-type: application/json" -d '{"truckCount":2,"eventsPerTruck":3}' -w "\n%{http_code}\n"`

## CDC and Dragonfly verification

1. Ensure infrastructure services are running:

   - `bun docker:up`

2. Validate wal2json plugin path is usable:

   - `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT * FROM pg_create_logical_replication_slot('verify_wal2json', 'wal2json', true);"`

   This should return a slot row; it will be temporary and removed when the command exits.

   If this fails, rebuild the Postgres image from `docker/postgres/Dockerfile`.

3. Start CDC worker (or start all dev services):

   - `bun dev --filter @logipulse/cdc`

4. Generate one simulation batch while CDC is running:

   - `curl -X POST http://localhost:4000/v1/simulate -H "content-type: application/json" -d '{"truckCount":1,"eventsPerTruck":1}'`

5. Confirm Dragonfly stream growth:

   - `docker compose exec dragonfly redis-cli XLEN telemetry_stream`

6. Confirm latest stream entry is schema-valid:

   - `docker compose exec dragonfly redis-cli XREVRANGE telemetry_stream + - COUNT 1`
   - Validate the `payload` JSON matches `telemetry-stream-event.schema.json`.

7. Confirm API health surfaces CDC metadata:

   - `curl http://localhost:4000/v1/pipeline-health`

## DuckDB Syncer + Hot Analytics verification

1. Ensure infrastructure services are running:

   - `bun docker:up`

2. Start CDC worker and DuckDB syncer (or run dev services):

   - `bun dev --filter @logipulse/cdc`
   - `bun dev --filter @logipulse/duckdb-syncer`

3. Trigger a small simulation:

   - `curl -X POST http://localhost:4000/v1/simulate -H "content-type: application/json" -d '{"truckCount":1,"eventsPerTruck":2}'`

4. Confirm hot deltas appear in merged analytics:

   - `curl http://localhost:4000/v1/fleet-analytics | jq '.hotRowCount,.coldRowCount,.totalTelemetryEvents'`

5. Confirm syncer health is updated:

   - `curl http://localhost:4000/v1/pipeline-health | jq .duckdbSync`

## Restart Recovery

1. Ensure infrastructure services are running:

   - `bun docker:up`

2. Run the automated restart recovery verifier:

   - `bun verify:restart`

3. If the check fails, inspect stream and recovery state:

   - `docker compose exec dragonfly redis-cli XINFO GROUPS telemetry_stream`
   - `docker compose exec dragonfly redis-cli XPENDING telemetry_stream duckdb_syncers`

## Failure handling diagnostics

1. PostgreSQL replication lifecycle:

   - `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT slot_name, active, restart_lsn FROM pg_replication_slots WHERE slot_name='logipulse_slot';"`
   - `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) AS slot_lag_bytes FROM pg_replication_slots WHERE slot_name='logipulse_slot';"`

2. Stream backlog and group health:

   - `docker compose exec dragonfly redis-cli XLEN telemetry_stream`
   - `docker compose exec dragonfly redis-cli XINFO GROUPS telemetry_stream`
   - `docker compose exec dragonfly redis-cli XPENDING telemetry_stream duckdb_syncers`

3. Pipeline health status:

   - `curl http://localhost:4000/v1/pipeline-health`
