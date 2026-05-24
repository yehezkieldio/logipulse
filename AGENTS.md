## Project Identity

This repository is Logipulse: a local-first, production-grade real-time fleet telemetry analytics dashboard.

Logipulse demonstrates a CQRS/Lambda-style architecture using:

- Next.js for the web UI
- Elysia for the API
- Drizzle ORM with PostgreSQL for the write model
- PostgreSQL logical replication / CDC for change capture
- Dragonfly as a Redis-compatible stream/cache layer
- MinIO as local S3-compatible object storage
- Parquet for immutable historical snapshots
- DuckDB as the analytical read model and serving query engine
- Turborepo for monorepo orchestration
- Docker Compose for local infrastructure

## Working Rules

- Build the smallest complete vertical slice first.
- Do not create mock-only flows unless explicitly marked as test fixtures.
- Do not fake CDC by polling the table unless a clearly named fallback mode is implemented separately.
- Prefer real local infrastructure through Docker Compose.
- Keep services independently runnable.
- Keep code modular. No god files.
- Keep boundaries explicit:
  - web UI should not talk directly to Postgres, Dragonfly, MinIO, or DuckDB.
  - API owns HTTP endpoints.
  - workers own CDC, stream processing, seeding, and sync loops.
  - packages own shared types, database schema, config, and utilities.
- Do not introduce large dependencies without clear justification.
- Every major feature needs a runnable verification path.
- Every service should have clear environment variables and documented defaults.
- Use TypeScript everywhere.
- Use bun workspaces.
- Use Turborepo tasks through bun for build, dev, lint, typecheck, test, seed, and simulate.

## Quality Bar

Before considering a task done, run the relevant checks:

- `bun lint`
- `bun typecheck`
- `bun test` where applicable
- `bun build` for changed apps/packages
- Docker Compose boot check for infrastructure-affecting changes

If a check cannot run because the repo is not fully bootstrapped yet, document why and add the missing script before continuing.

## Architecture Guardrails

The intended data flow is:

```txt
Simulator / API write path
  -> PostgreSQL telemetry_logs
  -> logical replication slot / publication
  -> CDC worker
  -> Dragonfly stream telemetry_stream
  -> DuckDB sync worker
  -> in-memory DuckDB table live_fleet_deltas
  -> GET /v1/fleet-analytics
  -> Next.js dashboard
```

PostgreSQL logical replication must use wal_level=logical, not replica.

## Implementation Preferences

- Prefer simple, inspectable code over clever abstractions.
- Prefer explicit service packages over hidden shared state.
- Prefer zod for runtime validation of environment variables and API payloads.
- Prefer Drizzle migrations for database schema.
- Prefer structured logging.
- Prefer idempotent seed scripts.
- Prefer deterministic simulation where possible.
- Prefer explicit health endpoints for local debugging.

## Forbidden Shortcuts

Do not:

- Replace CDC with setInterval(() => SELECT * FROM telemetry_logs) and call it CDC.
- Couple the Next.js page directly to database internals.
- Store generated Parquet files only on the local filesystem without uploading to MinIO.
- Use DuckDB only as a decorative dependency.
- Put all workers into one giant script.
- Hide errors from CDC, Dragonfly, DuckDB, or MinIO.
- Acknowledge Dragonfly stream entries before DuckDB insertion succeeds.
- Ignore replication slot lag or stream consumer lag.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read
`specs/001-fleet-telemetry-dashboard/plan.md`.
<!-- SPECKIT END -->
