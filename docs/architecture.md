# Logipulse Architecture

Logipulse is a local CQRS/Lambda-style telemetry pipeline with a typed, restart-safe
event path from PostgreSQL writes to a dashboard-facing API.

## Core Data Path

```txt
1) Simulator / API write path
   workers/simulator OR API -> PostgreSQL -> telemetry_logs

2) Capture
   PostgreSQL logical replication slot (`logipulse_slot`)
   + publication (`logipulse_pub`) -> CDC worker

3) Queue
   CDC worker -> Dragonfly stream (`telemetry_stream`)
   -> consumer group (`duckdb_syncers`)

4) Sync
   DuckDB syncer -> live_fleet_deltas (DuckDB in-memory table)
   with insert-before-ack semantics and duplicate checks

5) Serve
   DuckDB + MinIO Parquet -> GET /v1/fleet-analytics
   -> Next.js dashboard reads API only
```

## Service Boundaries

- **apps/web**:
  - UI only.
  - Calls API routes for analytics and simulation only.
  - No direct PostgreSQL/Dragonfly/MinIO/DuckDB access.

- **apps/api**:
  - Owns HTTP routes (`/health`, `/v1/pipeline-health`,
    `/v1/fleet-analytics`, `/v1/simulate`).
  - Combines shared telemetry query helpers, service status checks, and shared schemas.

- **workers/cdc**:
  - Owns logical replication setup and decoding.
  - Reads change feed and writes typed `TelemetryStreamEvent` payloads to Dragonfly.

- **workers/duckdb-syncer**:
  - Owns stream consumption (pending + unread), in-flight insert semantics, and
    duplicate handling before acknowledgement.
  - Updates sync health (`lastProcessedStreamId`, `hotDeltaCount`, errors).

- **workers/seed**:
  - Builds deterministic historical data and uploads cold snapshots to MinIO as Parquet.

- **workers/simulator**:
  - Inserts realistic telemetry through PostgreSQL as the intended write path.

- **packages**:
  - Own shared types, schema validation, DB/HTTPFS helpers, config loading, health
    snapshot persistence, and observability primitives.

## Storage and Durability Boundaries

- PostgreSQL is the write source of truth for live telemetry (`telemetry_logs`).
- MinIO stores immutable historical snapshots under `analytics-cold-storage`.
- Dragonfly stream stores ordered event payloads for hot-path fan-in.
- DuckDB in-memory hot table stores recent deltas for merged analytics.

## Failure and Recovery Behavior

- CDC and sync workers emit structured health for missing/inactive logical slots,
  slot lag, and unavailable dependencies.
- Syncer reads pending entries on restart and retries before treating messages as lost.
- Stream events are de-duped by event ID and source row identity before insertion.
- Hot path acknowledgements occur only after successful insertion into DuckDB.

## Health and Verification Surfaces

- Pipeline state is surfaced through:
  - `GET /health` for dependency reachability.
  - `GET /v1/pipeline-health` for CDC, stream, replication, syncer, and MinIO metadata.
- Default verification is in `docs/verification.md`; scripted checks are available in:
  - `bun verify:boot`
  - `bun verify:cold-analytics`
  - `bun verify:restart`
  - `bun verify`
