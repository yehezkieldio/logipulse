# Research: Fleet Telemetry Dashboard

## Decision: Use Bun Workspaces With Turborepo Package Tasks

**Rationale**: The project constitution and current `AGENTS.md` require Bun.
Turborepo will orchestrate package-level `build`, `dev`, `lint`, `typecheck`,
`test`, `seed`, `simulate`, and `verify` tasks. Root scripts delegate to
`turbo run <task>` so apps, workers, and packages remain independently
runnable and cacheable.

**Alternatives considered**:

- Other workspace package managers: rejected because the user's project-wide
  correction and the ratified constitution require Bun.
- Root-only scripts: rejected because they hide service boundaries and reduce
  Turborepo parallelism.

## Decision: Docker Compose Owns Local Infrastructure

**Rationale**: PostgreSQL, Dragonfly, and MinIO are stateful local dependencies
and must boot reproducibly. Compose health checks will gate dependent services.
PostgreSQL uses command/config settings for `wal_level=logical`,
`max_replication_slots=4`, and `max_wal_senders=4`. MinIO uses
`minioadmin`/`minioadmin` for local credentials. Dragonfly exposes the
Redis-compatible port used by stream clients.

**Alternatives considered**:

- In-process substitutes: rejected because they would weaken the real
  architecture guarantee.
- Cloud services: out of scope for local-first v1.

## Decision: Drizzle Owns the PostgreSQL Write Schema

**Rationale**: Drizzle provides TypeScript schema definitions and migration
generation for the `telemetry_logs` table. The table uses UUID primary keys,
timestamptz timestamps, text identifiers/status fields, double precision
numeric telemetry values, and indexes on `recorded_at`, `truck_id`,
`shipment_id`, and `(truck_id, recorded_at)`.

**Alternatives considered**:

- Raw SQL-only schema: rejected because the project requires Drizzle migrations.
- Letting the simulator create schema: rejected because migration ownership
  belongs in the database package.

## Decision: Default CDC Uses PostgreSQL Logical Replication

**Rationale**: The default CDC worker must connect to the `logipulse_slot`
replication slot, subscribe to `logipulse_pub`, and transform insert changes
into `TelemetryStreamEvent` JSON. Protocol parsing is isolated under
`workers/cdc/src/replication/`. If the selected client requires `pgoutput`,
that parser stays in the replication module. If a JSON decoding plugin is used,
the image/plugin requirement must be documented and containerized.

**Alternatives considered**:

- Polling the `telemetry_logs` table: rejected as default behavior by the
  constitution. A `LOGIPULSE_CDC_MODE=polling_fallback` mode may exist only if
  clearly isolated and disabled by default.
- Debezium: out of scope for v1 unless introduced later.

## Decision: Dragonfly Stream Uses Consumer Groups

**Rationale**: CDC appends events using `XADD telemetry_stream * payload <json>`.
The DuckDB syncer reads with consumer group `duckdb_syncers` and configurable
consumer name. Blocking reads with a short timeout keep latency near the 500 ms
to 1 s dashboard target while avoiding busy loops.

**Alternatives considered**:

- Simple `XREAD` without consumer group: rejected because restart recovery and
  pending event visibility are weaker.
- Acknowledge before analytics insertion: rejected because it can silently lose
  events.

## Decision: DuckDB Uses HTTPFS S3 Secrets for MinIO Parquet

**Rationale**: DuckDB documentation recommends configuring S3 access with
secrets and shows `httpfs` for Parquet import/export. The plan will load
`httpfs` and create or replace an S3 secret using local MinIO credentials,
`ENDPOINT`, `USE_SSL false`, and `URL_STYLE 'path'`. Queries read cold data from
`s3://analytics-cold-storage/...` and merge it with hot deltas using
`UNION ALL`.

Sources:

- DuckDB S3 API configuration: `/docs/lts/core_extensions/httpfs/s3api#configuration-and-authentication`
- DuckDB S3 Parquet import: `/docs/lts/guides/network_cloud_storage/s3_import#credentials-and-configuration`
- DuckDB S3 reading: `/docs/lts/core_extensions/httpfs/s3api#reading`

**Alternatives considered**:

- Local filesystem Parquet only: rejected because MinIO is part of the
  architecture promise.
- Legacy DuckDB S3 settings: rejected because DuckDB documentation describes
  secrets as the preferred approach.

## Decision: Elysia API Uses Zod Schemas at Boundaries

**Rationale**: Elysia supports Zod schemas directly in route configuration, so
the API can validate `POST /v1/simulate` requests and response contracts while
sharing schemas from `packages/types` or `packages/telemetry`. `GET /health`,
`GET /v1/pipeline-health`, and `GET /v1/fleet-analytics` remain thin route
layers over service modules.

Source:

- Elysia documentation for Zod route validation: `https://github.com/elysiajs/documentation/blob/main/docs/tutorial/getting-started/validation/index.md`

**Alternatives considered**:

- TypeBox only: compatible with Elysia but rejected because project preferences
  explicitly call for Zod.
- Validation only in services: rejected because external boundaries must reject
  invalid input early.

## Decision: Next.js Dashboard Uses App Router With Client Polling

**Rationale**: Next.js App Router supports server components for initial data
and client components for interactive polling. The dashboard will fetch initial
analytics with no-store semantics and use a small client component for polling
every 500 ms to 1 s and invoking the simulate action. This keeps WebSockets out
of v1 while meeting the visible refresh target.

Source:

- Next.js App Router dynamic fetching guidance: `https://github.com/vercel/next.js/blob/canary/docs/01-app/02-guides/migrating/app-router-migration.mdx`

**Alternatives considered**:

- WebSockets: deferred because polling is simpler and adequate for the v1 local
  demo.
- UI direct access to storage or streams: rejected by service boundaries.

## Decision: Verification Is Both Scripted and Manual

**Rationale**: Some correctness checks are easiest to automate (`bun lint`,
`bun typecheck`, `bun test`, `bun build`), while pipeline verification needs
local service inspection. `docs/verification.md` and `bun verify` cover Docker
boot, migrations, seed, MinIO Parquet, health endpoints, PostgreSQL rows,
Dragonfly stream length, DuckDB hot row count, merged analytics, and dashboard
refresh.

**Alternatives considered**:

- Unit tests only: rejected because they cannot prove the local data path.
- Manual-only verification: rejected because repeatable review requires scripts.
