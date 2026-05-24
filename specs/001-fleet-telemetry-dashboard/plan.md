# Implementation Plan: Fleet Telemetry Dashboard

**Branch**: `001-fleet-telemetry-dashboard` | **Date**: 2026-05-24 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-fleet-telemetry-dashboard/spec.md`

## Summary

Build Logipulse as a local-first CQRS/Lambda telemetry system: deterministic
fleet data is written to PostgreSQL, captured through PostgreSQL logical
replication, appended to Dragonfly Streams, synced into DuckDB hot deltas,
merged with MinIO-backed Parquet cold snapshots, served through an Elysia API,
and displayed by a Next.js App Router dashboard. The implementation proceeds in
small vertical slices that keep the real data path visible and verifiable.

User-provided package-manager references are intentionally normalized to Bun in
this plan to honor the project-wide correction.

## Technical Context

**Language/Version**: TypeScript with strict mode; Bun runtime and package manager

**Primary Dependencies**: Next.js App Router, Elysia, Drizzle ORM, PostgreSQL,
Dragonfly Redis-compatible streams, DuckDB with HTTPFS, MinIO S3-compatible
object storage, Parquet, Zod, Vitest where useful, Turborepo, Docker Compose

**Storage**: PostgreSQL write model (`telemetry_logs`), Dragonfly stream
(`telemetry_stream`), MinIO bucket (`analytics-cold-storage`) holding Parquet,
DuckDB in-memory live delta table (`live_fleet_deltas`)

**Testing**: Bun-driven Turborepo scripts; Vitest for pure packages and service
units; integration verification through Docker Compose, health endpoints,
database checks, stream checks, MinIO object checks, and analytics responses

**Target Platform**: Local Docker Compose infrastructure plus Bun workspaces on
a developer machine

**Project Type**: Turborepo monorepo with Next.js web app, Elysia API, CDC
worker, DuckDB syncer worker, simulator worker, seed worker, and shared packages

**Performance Goals**: 50,000 cold telemetry rows, hundreds to thousands of
live rows, dashboard visible update target under 1 second during normal local
simulation, stream sync responsiveness around 500 ms using blocking reads or an
equivalent cadence

**Constraints**: Default mode must use real PostgreSQL logical replication; no
UI-to-storage coupling; no Dragonfly acknowledgement before DuckDB insertion;
no local-only Parquet path without MinIO upload; all service configuration
typed and validated at startup

**Scale/Scope**: Single local developer demo, one fleet telemetry domain,
historical seed for previous week, one dashboard page, three public API routes
plus health, and workers independently runnable

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Real architecture**: PASS. PostgreSQL is the write model; default CDC uses
  logical replication via `logipulse_pub` and `logipulse_slot`; Dragonfly
  carries structured JSON events; DuckDB merges MinIO Parquet and
  `live_fleet_deltas`.
- **Local reproducibility**: PASS. Docker Compose owns PostgreSQL, Dragonfly,
  and MinIO; Bun/Turborepo owns apps, workers, scripts, seed, simulate, and
  verification; docs record ports, credentials, buckets, publications, slots,
  stream keys, and consumer groups.
- **Service boundaries**: PASS. Next.js owns UI only; Elysia owns HTTP routes;
  workers own CDC, stream sync, seed, and simulation; packages own config,
  schemas, database access, DuckDB helpers, object storage, telemetry types, and
  logging.
- **Observability**: PASS. Each service exposes or contributes to health and
  structured logs; pipeline status includes CDC lag, stream length, syncer
  position, hot delta count, last event timestamp, processed count, failed
  count, and last error.
- **Vertical slice**: PASS. Implementation slices are ordered so each produces a
  runnable reviewable increment with explicit verification.
- **Production-minded local design**: PASS. Seed and setup are idempotent;
  stream acknowledgement follows DuckDB insertion; syncer tracks errors and
  unacknowledged work; replication slot lifecycle is visible and documented.
- **Module boundaries**: PASS. Database, CDC, stream, DuckDB, object storage,
  analytics, simulator, API, and UI are separate packages/apps/workers.
- **Performance discipline**: PASS. Shared telemetry event shape is compact and
  stable; worker loops use batch/blocking reads; dashboard polling uses 500 ms
  to 1 s cadence for v1.

## Project Structure

### Documentation (this feature)

```text
specs/001-fleet-telemetry-dashboard/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.yaml
│   └── telemetry-stream-event.schema.json
└── tasks.md
```

### Source Code (repository root)

```text
apps/
├── web/
│   ├── app/
│   │   └── page.tsx
│   ├── components/
│   └── lib/
└── api/
    └── src/
        ├── index.ts
        ├── routes/
        └── services/

workers/
├── cdc/
│   └── src/
│       ├── index.ts
│       ├── replication/
│       └── dragonfly/
├── duckdb-syncer/
│   └── src/
│       ├── index.ts
│       ├── duckdb/
│       └── stream/
├── simulator/
│   └── src/
│       └── index.ts
└── seed/
    └── src/
        └── index.ts

packages/
├── config/
│   └── src/
├── db/
│   └── src/
│       ├── schema/
│       ├── migrations/
│       └── client.ts
├── types/
│   └── src/
├── telemetry/
│   └── src/
├── object-storage/
│   └── src/
├── duckdb/
│   └── src/
└── logger/
    └── src/

docker/
├── postgres/
│   └── init/
└── minio/

docs/
├── architecture.md
├── local-dev.md
└── verification.md

docker-compose.yml
turbo.json
bunfig.toml
package.json
tsconfig.base.json
README.md
AGENTS.md
```

**Structure Decision**: Use the requested service-oriented monorepo structure
with Bun workspace configuration. Root package scripts only delegate to
`turbo run <task>`; task logic lives in apps, workers, and packages so
Turborepo can cache and parallelize package tasks.

## Implementation Slices

1. **Monorepo + infrastructure boots**: root workspace, Turborepo, Docker
   Compose services, health checks, typed config, structured logger.
2. **Schema + historical seed**: Drizzle schema/migration, PostgreSQL logical
   replication config, seed worker creates 50,000 deterministic rows as Parquet
   and uploads to MinIO idempotently.
3. **Cold analytics endpoint**: DuckDB HTTPFS/S3 configuration, cold Parquet
   query helpers, `GET /v1/fleet-analytics` returns historical metrics.
4. **Simulator write path**: deterministic simulator and `POST /v1/simulate`
   write realistic telemetry through the intended write model.
5. **CDC to Dragonfly**: logical replication worker, publication/slot checks,
   structured `TelemetryStreamEvent`, `XADD telemetry_stream`.
6. **Dragonfly to DuckDB hot deltas**: consumer group reads, insert before
   `XACK`, duplicate handling, lag/error metrics.
7. **Unified analytics**: `UNION ALL` cold Parquet and hot deltas, per-truck
   summaries, high-speed alerts, cold/hot row counts.
8. **Dashboard**: Next.js page with metrics, tables, pipeline status, simulate
   button, and 500 ms to 1 s polling.
9. **Docs + verification cleanup**: README, architecture, local dev,
   verification guide, `bun verify`, final lint/typecheck/test/build checks.

## Complexity Tracking

No constitution violations require exception tracking. Multiple apps, workers,
and packages are required by the constitution's service-boundary and no-god-file
rules.

## Post-Design Constitution Re-Check

- **Research**: PASS. Decisions preserve Bun, Docker Compose, real CDC,
  consumer groups, DuckDB HTTPFS/S3 secrets, Zod boundary validation, and
  polling-based dashboard refresh.
- **Data model**: PASS. `telemetry_logs`, `TelemetryStreamEvent`,
  `live_fleet_deltas`, historical snapshots, analytics results, and pipeline
  health metadata are explicitly modeled.
- **Contracts**: PASS. API routes and stream event schema define the boundaries
  needed by the web app, API, CDC worker, syncer, and verification scripts.
- **Quickstart**: PASS. Verification covers boot, migrations, seed, MinIO
  Parquet, health, simulation, stream length, hot row count, merged analytics,
  and dashboard refresh.

## Task Generation Guidance

Generate `/speckit-tasks` output by slice, in dependency order. Each slice must
end with a runnable verification task and avoid broad scaffolding without a
working path:

1. Workspace, Turborepo, TypeScript config, shared logger/config, and Docker
   Compose health checks.
2. Drizzle schema, migration, PostgreSQL publication, logical replication
   config, seed worker, MinIO bucket, and Parquet object verification.
3. DuckDB package, HTTPFS/S3 secret setup, cold analytics query, Elysia
   `/health` and `/v1/fleet-analytics` cold response.
4. Simulator package/worker and `POST /v1/simulate` write-path verification.
5. CDC worker with logical replication slot/publication checks and Dragonfly
   `XADD telemetry_stream` verification.
6. DuckDB syncer with consumer group reads, insert-before-ack behavior,
   duplicate handling, and hot row count verification.
7. Unified cold + hot analytics query with per-truck summaries, high-speed
   alerts, and pipeline metadata.
8. Next.js dashboard with API-only data access, simulate button, polling, metric
   cards, tables, and pipeline status.
9. README, docs, `bun verify`, final lint/typecheck/test/build, and Docker
   Compose boot verification.
