# Tasks: Fleet Telemetry Dashboard

**Input**: Design documents from `/specs/001-fleet-telemetry-dashboard/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Include Vitest unit/contract tests where useful and scripted/manual
verification for each vertical slice. Every slice ends with a runnable check.

**Organization**: Tasks are grouped by vertical slice mapped to user stories so
each slice can be reviewed and verified independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel after its phase prerequisites are complete.
- **[Story]**: User story label for story-phase tasks only.
- Each task line includes a likely primary file path; task details list
  additional files, implementation notes, acceptance criteria, and verification.

---

## Phase 1: Setup - Monorepo Skeleton and Tooling

**Purpose**: Establish Bun workspace, Turborepo task orchestration, TypeScript
strictness, and exact project directories before service implementation starts.

- [X] T001 Create Bun workspace manifest and root scripts in package.json
  - Goal: Provide root commands for `dev`, `build`, `lint`, `typecheck`, `test`, `db:generate`, `db:migrate`, `seed`, `simulate`, `docker:up`, `docker:down`, and `verify`.
  - Files likely touched: `package.json`, `bunfig.toml`
  - Implementation notes: Root scripts must delegate to `turbo run <task>` where task logic belongs to packages, apps, or workers.
  - Acceptance criteria: `bun install` recognizes all workspaces and root scripts are present.
  - Verification: `bun install && bun pm ls`

- [X] T002 Configure Turborepo task graph in turbo.json
  - Goal: Define reusable `build`, `dev`, `lint`, `typecheck`, `test`, `seed`, `simulate`, and `verify` pipelines.
  - Files likely touched: `turbo.json`
  - Implementation notes: Mark long-running dev tasks as persistent and avoid root-only task logic.
  - Acceptance criteria: `turbo.json` references package tasks and declares outputs for build artifacts.
  - Verification: `bunx turbo run lint --dry=json`

- [X] T003 [P] Configure shared TypeScript settings in tsconfig.base.json
  - Goal: Enforce strict TypeScript across apps, workers, and packages.
  - Files likely touched: `tsconfig.base.json`
  - Implementation notes: Include path aliases for internal packages only if they match workspace package names.
  - Acceptance criteria: Packages can extend the base config without duplicating strict compiler options.
  - Verification: `bun typecheck`

- [X] T004 [P] Create monorepo directory skeleton with placeholder package manifests in apps/web/package.json
  - Goal: Materialize the planned `apps/`, `workers/`, `packages/`, `docker/`, and `docs/` structure.
  - Files likely touched: `apps/web/package.json`, `apps/api/package.json`, `workers/cdc/package.json`, `workers/duckdb-syncer/package.json`, `workers/simulator/package.json`, `workers/seed/package.json`, `packages/config/package.json`, `packages/db/package.json`, `packages/types/package.json`, `packages/telemetry/package.json`, `packages/object-storage/package.json`, `packages/duckdb/package.json`, `packages/logger/package.json`
  - Implementation notes: Package names should be stable internal names such as `@logipulse/config`.
  - Acceptance criteria: All planned apps, workers, and packages have independent package manifests.
  - Verification: `bun pm ls | grep @logipulse`

- [X] T005 [P] Configure linting and formatting entry points in eslint.config.js
  - Goal: Provide repository-wide lint behavior that package scripts can call.
  - Files likely touched: `eslint.config.js`, `package.json`
  - Implementation notes: Keep rules practical for early implementation; do not block on stylistic churn.
  - Acceptance criteria: `bun lint` runs through Turborepo without missing script failures after package scripts are added.
  - Verification: `bun lint`

- [X] T006 [P] Add base package scripts to each workspace in packages/config/package.json
  - Goal: Make every app, worker, and package independently runnable for build, lint, typecheck, and test where applicable.
  - Files likely touched: `packages/config/package.json`, `packages/db/package.json`, `packages/types/package.json`, `packages/telemetry/package.json`, `packages/object-storage/package.json`, `packages/duckdb/package.json`, `packages/logger/package.json`, `apps/api/package.json`, `apps/web/package.json`, `workers/cdc/package.json`, `workers/duckdb-syncer/package.json`, `workers/simulator/package.json`, `workers/seed/package.json`
  - Implementation notes: Use no-op scripts only when a package truly has no implementation yet, and replace them within the relevant slice.
  - Acceptance criteria: Turborepo can discover package tasks without root script hacks.
  - Verification: `bunx turbo run typecheck --dry=json`

---

## Phase 2: Foundational - Shared Contracts, Config, Logging, and Infrastructure

**Purpose**: Build the typed boundaries and local infrastructure required before
any vertical slice can safely touch the data path.

**Critical**: No user story implementation begins until these tasks are complete.

- [X] T007 Define typed environment schemas in packages/config/src/index.ts
  - Goal: Validate all ports, credentials, bucket names, publication names, slot names, stream names, consumer group names, and service URLs at startup.
  - Files likely touched: `packages/config/src/index.ts`, `packages/config/src/env.ts`, `packages/config/package.json`
  - Implementation notes: Use Zod `safeParse`; distinguish host MinIO endpoint from container MinIO endpoint.
  - Acceptance criteria: Invalid or missing required environment values produce clear structured errors.
  - Verification: `bun test --filter @logipulse/config`

- [X] T008 [P] Implement structured logger package in packages/logger/src/index.ts
  - Goal: Provide consistent JSON logs for API and workers.
  - Files likely touched: `packages/logger/src/index.ts`, `packages/logger/package.json`
  - Implementation notes: Include service name, event, level, timestamp, and contextual fields without hiding errors.
  - Acceptance criteria: Logger can emit info, warn, and error entries with typed metadata.
  - Verification: `bun test --filter @logipulse/logger`

- [X] T009 [P] Define telemetry and API shared schemas in packages/types/src/index.ts
  - Goal: Centralize Zod schemas and inferred types for telemetry rows, stream events, analytics responses, pipeline health, and simulation requests.
  - Files likely touched: `packages/types/src/index.ts`, `packages/types/package.json`, `specs/001-fleet-telemetry-dashboard/contracts/api.yaml`, `specs/001-fleet-telemetry-dashboard/contracts/telemetry-stream-event.schema.json`
  - Implementation notes: Match the OpenAPI and JSON Schema contracts; reject unknown stream event fields.
  - Acceptance criteria: Types export both schemas and `z.infer` aliases.
  - Verification: `bun test --filter @logipulse/types`

- [X] T010 Configure Docker Compose PostgreSQL logical replication in docker-compose.yml
  - Goal: Boot PostgreSQL locally with `wal_level=logical`, `max_replication_slots=4`, and `max_wal_senders=4`.
  - Files likely touched: `docker-compose.yml`, `docker/postgres/init/001-logical-replication.sql`
  - Implementation notes: Use database `logipulse` and local dev credentials; include health check with `pg_isready`.
  - Acceptance criteria: `SHOW wal_level;` returns `logical` and the service is healthy.
  - Verification: `bun docker:up && docker compose exec postgres psql -U logipulse -d logipulse -c "SHOW wal_level;"`

- [X] T011 [P] Configure Dragonfly service and health check in docker-compose.yml
  - Goal: Provide Redis-compatible local stream infrastructure on port `6379`.
  - Files likely touched: `docker-compose.yml`
  - Implementation notes: Use service name `dragonfly`; keep persistence settings simple for local v1.
  - Acceptance criteria: `redis-cli PING` returns `PONG`.
  - Verification: `docker compose exec dragonfly redis-cli PING`

- [X] T012 [P] Configure MinIO service and local bucket bootstrap in docker-compose.yml
  - Goal: Run MinIO locally with `minioadmin` credentials and make bucket bootstrap possible.
  - Files likely touched: `docker-compose.yml`, `docker/minio/.gitkeep`
  - Implementation notes: Expose API port `9000` and console port `9001`; bucket creation is owned by the seed/object-storage package.
  - Acceptance criteria: MinIO health endpoint responds and credentials work from local scripts.
  - Verification: `curl -f http://localhost:9000/minio/health/live`

- [X] T013 [P] Implement object storage client in packages/object-storage/src/index.ts
  - Goal: Provide typed helpers to ensure `analytics-cold-storage` exists and list/upload Parquet objects.
  - Files likely touched: `packages/object-storage/src/index.ts`, `packages/object-storage/package.json`
  - Implementation notes: Use S3-compatible configuration from `@logipulse/config`; no hard-coded credentials outside defaults.
  - Acceptance criteria: Bucket ensure/list operations work against local MinIO.
  - Verification: `bun test --filter @logipulse/object-storage`

- [X] T014 [P] Implement shared health status model in packages/telemetry/src/health.ts
  - Goal: Standardize service readiness, lag, counts, last timestamps, and error metadata.
  - Files likely touched: `packages/telemetry/src/health.ts`, `packages/telemetry/src/index.ts`
  - Implementation notes: Align with `PipelineHealth` in `contracts/api.yaml`.
  - Acceptance criteria: API and workers can import a common health shape without circular dependencies.
  - Verification: `bun typecheck --filter @logipulse/telemetry`

**Checkpoint**: Foundation supports typed config, logs, health shapes, and local stateful services.

---

## Phase 3: Slice 1 / User Story 1 - Boot the Local System (Priority: P1)

**Goal**: A developer can start local infrastructure and see API/web health
report readiness or actionable degraded states.

**Independent Test**: Run `bun docker:up`, start dev services, and call
`GET /health` plus `GET /v1/pipeline-health`.

- [X] T015 [P] [US1] Create Elysia API shell and health route in apps/api/src/index.ts
  - Goal: Start the API on the configured port and expose `GET /health`.
  - Files likely touched: `apps/api/src/index.ts`, `apps/api/src/routes/health.ts`, `apps/api/package.json`
  - Implementation notes: Use Zod response schemas and structured logger; route should report degraded dependencies instead of throwing opaque errors.
  - Acceptance criteria: API starts and returns JSON health.
  - Verification: `bun dev --filter @logipulse/api` then `curl http://localhost:4000/health`

- [X] T016 [P] [US1] Add dependency health probes in apps/api/src/services/health-service.ts
  - Goal: Check PostgreSQL, Dragonfly, MinIO, and basic DuckDB package readiness from the API.
  - Files likely touched: `apps/api/src/services/health-service.ts`, `apps/api/src/routes/health.ts`
  - Implementation notes: Bound latency; return `degraded` for unavailable dependencies with messages.
  - Acceptance criteria: Missing dependency appears in response without crashing the API.
  - Verification: `curl http://localhost:4000/health | jq .services`

- [X] T017 [P] [US1] Create Next.js App Router shell in apps/web/app/page.tsx
  - Goal: Render a minimal root page that calls the API only for readiness data.
  - Files likely touched: `apps/web/app/page.tsx`, `apps/web/lib/api.ts`, `apps/web/package.json`
  - Implementation notes: Use no direct PostgreSQL, Dragonfly, MinIO, or DuckDB access.
  - Acceptance criteria: Page loads at `/` and shows initial service readiness.
  - Verification: `bun dev --filter @logipulse/web` then open `http://localhost:3000`

- [X] T018 [US1] Implement pipeline health route in apps/api/src/routes/pipeline-health.ts
  - Goal: Expose `GET /v1/pipeline-health` with placeholder-safe real probes for all known services.
  - Files likely touched: `apps/api/src/routes/pipeline-health.ts`, `apps/api/src/services/pipeline-health-service.ts`
  - Implementation notes: Include PostgreSQL publication/slot fields as unknown or degraded until later slices implement them.
  - Acceptance criteria: Contract fields from `contracts/api.yaml` are present.
  - Verification: `curl http://localhost:4000/v1/pipeline-health | jq '.postgres,.dragonfly,.minio'`

- [X] T019 [US1] Document boot flow in docs/local-dev.md
  - Goal: Capture local prerequisites, ports, credentials, service names, and first boot commands.
  - Files likely touched: `docs/local-dev.md`, `README.md`
  - Implementation notes: Use Bun commands only; document Docker Compose service names.
  - Acceptance criteria: A developer can boot infrastructure from the doc without hidden steps.
  - Verification: Manually follow `docs/local-dev.md` on a clean checkout.

- [X] T020 [US1] Add boot verification script in scripts/verify-boot.ts
  - Goal: Automate checks for Docker services, API health, and web reachability.
  - Files likely touched: `scripts/verify-boot.ts`, `package.json`, `turbo.json`
  - Implementation notes: Fail with clear messages for each missing dependency.
  - Acceptance criteria: `bun verify:boot` confirms infrastructure readiness.
  - Verification: `bun verify:boot`

**Checkpoint**: User Story 1 is complete when Docker Compose boots and health endpoints identify all service states.

---

## Phase 4: Slice 2 / User Story 2 - Seed Historical Analytics (Priority: P1)

**Goal**: A deterministic seed command creates 50,000 previous-week telemetry
rows as Parquet in MinIO and can be rerun safely.

**Independent Test**: Run `bun db:migrate`, run `bun seed` twice, list MinIO
objects, and confirm cold analytics row availability once Slice 3 is complete.

- [X] T021 [P] [US2] Define Drizzle telemetry_logs schema in packages/db/src/schema/telemetry-logs.ts
  - Goal: Model the PostgreSQL write table and indexes.
  - Files likely touched: `packages/db/src/schema/telemetry-logs.ts`, `packages/db/src/schema/index.ts`
  - Implementation notes: Use UUID primary key, timestamptz timestamps, double precision telemetry fields, and required indexes from `data-model.md`.
  - Acceptance criteria: Schema matches FR-003 and FR-004.
  - Verification: `bun typecheck --filter @logipulse/db`

- [X] T022 [US2] Configure Drizzle migrations in packages/db/drizzle.config.ts
  - Goal: Enable `bun db:generate` and `bun db:migrate` for PostgreSQL.
  - Files likely touched: `packages/db/drizzle.config.ts`, `packages/db/src/client.ts`, `packages/db/package.json`
  - Implementation notes: Read database URL from typed config; keep migrations under `packages/db/src/migrations/`.
  - Acceptance criteria: Migration generation creates SQL for `telemetry_logs`.
  - Verification: `bun db:generate`

- [X] T023 [US2] Add PostgreSQL publication setup in docker/postgres/init/002-publication.sql
  - Goal: Create `logipulse_pub` for `telemetry_logs` idempotently after migration is available.
  - Files likely touched: `docker/postgres/init/002-publication.sql`, `docs/local-dev.md`
  - Implementation notes: If publication creation depends on table presence, document migration order or move creation into migration/setup script.
  - Acceptance criteria: `pg_publication` contains `logipulse_pub`.
  - Verification: `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT pubname FROM pg_publication WHERE pubname='logipulse_pub';"`

- [X] T024 [P] [US2] Implement deterministic telemetry generator in packages/telemetry/src/generator.ts
  - Goal: Generate realistic historical and live telemetry rows from a seed.
  - Files likely touched: `packages/telemetry/src/generator.ts`, `packages/telemetry/src/index.ts`, `packages/telemetry/src/generator.test.ts`
  - Implementation notes: Include truck ID, shipment ID, route ID, timestamps, coordinates, speed, fuel, engine temperature, odometer, event type, and status.
  - Acceptance criteria: Same seed produces the same row sequence and valid ranges.
  - Verification: `bun test --filter @logipulse/telemetry`

- [X] T025 [US2] Implement seed worker Parquet writer in workers/seed/src/index.ts
  - Goal: Generate 50,000 previous-week rows and write a deterministic Parquet snapshot.
  - Files likely touched: `workers/seed/src/index.ts`, `workers/seed/package.json`, `packages/duckdb/src/parquet.ts`
  - Implementation notes: Prefer DuckDB or a focused Parquet writer through shared package; avoid leaving cold data only on local filesystem.
  - Acceptance criteria: Seed command produces one valid Parquet object payload for upload.
  - Verification: `bun seed --dry-run`

- [X] T026 [US2] Upload seeded Parquet to MinIO in workers/seed/src/minio.ts
  - Goal: Ensure bucket `analytics-cold-storage` exists and upload snapshot idempotently.
  - Files likely touched: `workers/seed/src/minio.ts`, `packages/object-storage/src/index.ts`
  - Implementation notes: Use deterministic object key and checksum or overwrite-safe semantics.
  - Acceptance criteria: Re-running `bun seed` does not corrupt or duplicate the active dataset.
  - Verification: `bun seed && bun seed && docker compose exec minio mc ls local/analytics-cold-storage --recursive`

- [X] T027 [P] [US2] Add seed tests in workers/seed/src/seed.test.ts
  - Goal: Cover deterministic row count, idempotent object key, and telemetry value ranges.
  - Files likely touched: `workers/seed/src/seed.test.ts`, `packages/telemetry/src/generator.test.ts`
  - Implementation notes: Mock MinIO for unit tests; keep full MinIO verification in integration docs.
  - Acceptance criteria: Tests fail on nondeterministic output or invalid telemetry fields.
  - Verification: `bun test --filter @logipulse/seed`

- [X] T028 [US2] Document historical seed verification in docs/verification.md
  - Goal: Show how to prove Parquet exists in MinIO and seed reruns are safe.
  - Files likely touched: `docs/verification.md`, `README.md`
  - Implementation notes: Include exact `mc ls` and expected bucket/object names.
  - Acceptance criteria: Verification guide proves `analytics-cold-storage` contains Parquet.
  - Verification: Manually follow the seed section in `docs/verification.md`.

**Checkpoint**: User Story 2 is complete when `bun seed` creates an idempotent MinIO Parquet snapshot.

---

## Phase 5: Slice 3 / Cold Analytics Endpoint (Supports User Stories 2 and 5)

**Goal**: The API can query MinIO-backed Parquet through DuckDB and return
historical fleet analytics before live telemetry exists.

**Independent Test**: After seed, call `GET /v1/fleet-analytics` and confirm
`coldRowCount >= 50000` and `hotRowCount == 0`.

- [X] T029 [P] [US5] Initialize DuckDB helpers and HTTPFS secret setup in packages/duckdb/src/client.ts
  - Goal: Create reusable DuckDB connection helpers that can load HTTPFS and configure S3-compatible MinIO access.
  - Files likely touched: `packages/duckdb/src/client.ts`, `packages/duckdb/src/s3.ts`, `packages/duckdb/package.json`
  - Implementation notes: Use DuckDB secrets with endpoint, `USE_SSL false`, and path URL style.
  - Acceptance criteria: Helper can read from `s3://analytics-cold-storage/...` locally.
  - Verification: `bun test --filter @logipulse/duckdb`

- [X] T030 [US5] Implement cold Parquet analytics query in packages/duckdb/src/analytics.ts
  - Goal: Compute metrics from cold Parquet snapshots only.
  - Files likely touched: `packages/duckdb/src/analytics.ts`, `packages/duckdb/src/schema.ts`
  - Implementation notes: Return total miles, average fuel, high-speed alert count, active trucks, total events, latest timestamp, per-truck summary, recent alerts, and cold row count.
  - Acceptance criteria: Query returns contract-compatible analytics with `hotRowCount` set to 0 when no hot table is present.
  - Verification: `bun test --filter @logipulse/duckdb`

- [X] T031 [P] [US5] Add analytics response schemas in packages/types/src/analytics.ts
  - Goal: Validate API analytics responses against `contracts/api.yaml`.
  - Files likely touched: `packages/types/src/analytics.ts`, `packages/types/src/index.ts`
  - Implementation notes: Use Zod schemas and exported inferred types.
  - Acceptance criteria: API can import response schema without duplicating contract types.
  - Verification: `bun test --filter @logipulse/types`

- [X] T032 [US5] Implement Elysia fleet analytics route in apps/api/src/routes/fleet-analytics.ts
  - Goal: Serve `GET /v1/fleet-analytics` from the shared DuckDB analytics service.
  - Files likely touched: `apps/api/src/routes/fleet-analytics.ts`, `apps/api/src/services/analytics-service.ts`, `apps/api/src/index.ts`
  - Implementation notes: Validate response shape and return `503` with structured error when dependencies are unavailable.
  - Acceptance criteria: API returns cold metrics after seed.
  - Verification: `curl http://localhost:4000/v1/fleet-analytics | jq '.coldRowCount,.hotRowCount'`

- [X] T033 [P] [US5] Add contract tests for analytics API in tests/contract/fleet-analytics.test.ts
  - Goal: Verify `GET /v1/fleet-analytics` matches the OpenAPI response shape.
  - Files likely touched: `tests/contract/fleet-analytics.test.ts`, `apps/api/src/routes/fleet-analytics.ts`
  - Implementation notes: Use Vitest and the shared Zod response schema.
  - Acceptance criteria: Test fails if required analytics fields are missing.
  - Verification: `bun test tests/contract/fleet-analytics.test.ts`

- [X] T034 [US5] Add cold analytics verification script in scripts/verify-cold-analytics.ts
  - Goal: Automate seed-to-cold-query verification.
  - Files likely touched: `scripts/verify-cold-analytics.ts`, `package.json`
  - Implementation notes: Check bucket object count and API cold row count.
  - Acceptance criteria: Script exits nonzero if MinIO Parquet cannot be queried by DuckDB.
  - Verification: `bun verify:cold-analytics`

**Checkpoint**: Cold analytics are reviewable when seeded Parquet is queryable through the API.

---

## Phase 6: Slice 4 / User Story 3 - Simulate Live Telemetry (Priority: P1)

**Goal**: The dashboard/API or CLI can insert realistic live telemetry through
the intended PostgreSQL write path.

**Independent Test**: Trigger simulation and confirm `telemetry_logs` row count
increases with valid telemetry fields.

- [X] T035 [P] [US3] Implement simulator write service in workers/simulator/src/index.ts
  - Goal: Insert realistic generated telemetry rows into PostgreSQL.
  - Files likely touched: `workers/simulator/src/index.ts`, `workers/simulator/package.json`, `packages/db/src/client.ts`
  - Implementation notes: Use shared generator and Drizzle client; do not write directly from the web UI.
  - Acceptance criteria: `bun simulate` inserts configured row counts into `telemetry_logs`.
  - Verification: `bun simulate && docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT count(*) FROM telemetry_logs;"`

- [X] T036 [P] [US3] Add simulation request schemas in packages/types/src/simulate.ts
  - Goal: Validate `truckCount`, `eventsPerTruck`, and optional seed input.
  - Files likely touched: `packages/types/src/simulate.ts`, `packages/types/src/index.ts`
  - Implementation notes: Enforce safe local bounds from `contracts/api.yaml`.
  - Acceptance criteria: Invalid request values return validation errors.
  - Verification: `bun test --filter @logipulse/types`

- [X] T037 [US3] Implement POST /v1/simulate route in apps/api/src/routes/simulate.ts
  - Goal: Let dashboard trigger simulation through the API.
  - Files likely touched: `apps/api/src/routes/simulate.ts`, `apps/api/src/services/simulator-service.ts`, `apps/api/src/index.ts`
  - Implementation notes: API may call shared simulator logic but must not implement CDC logic.
  - Acceptance criteria: Route returns `202` with inserted count and writes rows through the intended path.
  - Verification: `curl -X POST http://localhost:4000/v1/simulate -H "content-type: application/json" -d '{"truckCount":2,"eventsPerTruck":3}'`

- [X] T038 [P] [US3] Add simulator tests in workers/simulator/src/simulator.test.ts
  - Goal: Cover deterministic simulation payloads and insert count behavior.
  - Files likely touched: `workers/simulator/src/simulator.test.ts`, `apps/api/src/routes/simulate.test.ts`
  - Implementation notes: Mock database for unit tests; use integration check for real PostgreSQL.
  - Acceptance criteria: Tests catch invalid payload generation and bad request validation.
  - Verification: `bun test --filter @logipulse/simulator`

- [X] T039 [US3] Add simulator verification docs in docs/verification.md
  - Goal: Document how to prove simulator writes reached PostgreSQL.
  - Files likely touched: `docs/verification.md`
  - Implementation notes: Include SQL row count and sample row inspection.
  - Acceptance criteria: Verification section proves Postgres write path independently of CDC.
  - Verification: Manually follow the simulator section in `docs/verification.md`.

**Checkpoint**: User Story 3 is complete when API/CLI simulation increases valid PostgreSQL telemetry rows.

---

## Phase 7: Slice 5 / User Story 4 - Capture CDC and Append to Dragonfly (Priority: P1)

**Goal**: PostgreSQL inserts are captured by real logical replication and
appended as structured JSON events to `telemetry_stream`.

**Independent Test**: Simulate telemetry, run CDC worker, and verify Dragonfly
stream length increases with schema-valid event payloads.

- [X] T040 [P] [US4] Implement replication slot setup in workers/cdc/src/replication/slot.ts
  - Goal: Ensure `logipulse_slot` exists idempotently and report lifecycle status.
  - Files likely touched: `workers/cdc/src/replication/slot.ts`, `workers/cdc/src/index.ts`
  - Implementation notes: Never hide slot creation errors; document risks around existing slots.
  - Acceptance criteria: Worker creates or confirms the slot and logs slot status.
  - Verification: `docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT slot_name FROM pg_replication_slots WHERE slot_name='logipulse_slot';"`

- [X] T041 [US4] Implement logical replication reader in workers/cdc/src/replication/client.ts
  - Goal: Read inserts from publication `logipulse_pub` using a real logical replication client.
  - Files likely touched: `workers/cdc/src/replication/client.ts`, `workers/cdc/src/replication/pgoutput.ts`
  - Implementation notes: Isolate protocol parsing; if a plugin is required, document its image requirement before use.
  - Acceptance criteria: Worker receives insert changes without polling `telemetry_logs`.
  - Verification: Start worker and inspect logs for LSN and insert event IDs after `bun simulate`.

- [X] T042 [P] [US4] Implement stream event transformer in workers/cdc/src/replication/transform.ts
  - Goal: Convert CDC row changes into `TelemetryStreamEvent`.
  - Files likely touched: `workers/cdc/src/replication/transform.ts`, `packages/types/src/telemetry-stream-event.ts`
  - Implementation notes: Include `eventId`, source `postgres-cdc`, operation, optional LSN, stream version 1, captured timestamp, and row payload.
  - Acceptance criteria: Transformed event validates against shared Zod and JSON Schema contract.
  - Verification: `bun test --filter @logipulse/cdc`

- [X] T043 [US4] Append CDC events to Dragonfly in workers/cdc/src/dragonfly/stream.ts
  - Goal: Write events with `XADD telemetry_stream * payload <json>`.
  - Files likely touched: `workers/cdc/src/dragonfly/stream.ts`, `workers/cdc/src/index.ts`
  - Implementation notes: Log LSN, event ID, and resulting stream ID.
  - Acceptance criteria: Dragonfly `XLEN telemetry_stream` increases after Postgres writes.
  - Verification: `docker compose exec dragonfly redis-cli XLEN telemetry_stream`

- [X] T044 [US4] Expose CDC health snapshot in workers/cdc/src/health.ts
  - Goal: Track running status, last LSN, last event timestamp, error count, and last error.
  - Files likely touched: `workers/cdc/src/health.ts`, `apps/api/src/services/pipeline-health-service.ts`
  - Implementation notes: API can read worker health from a lightweight shared status source or local endpoint.
  - Acceptance criteria: `/v1/pipeline-health` includes CDC lag/status fields.
  - Verification: `curl http://localhost:4000/v1/pipeline-health | jq .cdc`

- [X] T045 [US4] Add CDC integration verification in tests/integration/cdc-to-dragonfly.test.ts
  - Goal: Prove Postgres write -> CDC capture -> Dragonfly append.
  - Files likely touched: `tests/integration/cdc-to-dragonfly.test.ts`, `docs/verification.md`
  - Implementation notes: Require Docker Compose; skip with clear message if infrastructure is not running.
  - Acceptance criteria: Test fails if stream does not receive schema-valid events.
  - Verification: `bun test tests/integration/cdc-to-dragonfly.test.ts`

**Checkpoint**: User Story 4 is complete when real CDC appends structured events to Dragonfly.

---

## Phase 8: Slice 6 / User Story 5 - Sync Hot Deltas and Merge Analytics (Priority: P1)

**Goal**: The DuckDB syncer consumes unread Dragonfly stream events, inserts hot
deltas before acknowledgement, and analytics merge cold and hot data.

**Independent Test**: Simulate telemetry, verify hot row count increases, and
call `GET /v1/fleet-analytics` to see merged metrics.

- [ ] T046 [P] [US5] Initialize live_fleet_deltas table in workers/duckdb-syncer/src/duckdb/schema.ts
  - Goal: Create the in-memory DuckDB hot delta table.
  - Files likely touched: `workers/duckdb-syncer/src/duckdb/schema.ts`, `packages/duckdb/src/live-deltas.ts`
  - Implementation notes: Include event ID and stream ID for de-dupe and observability.
  - Acceptance criteria: Table is created at syncer startup.
  - Verification: `bun test --filter @logipulse/duckdb-syncer`

- [ ] T047 [US5] Create Dragonfly consumer group in workers/duckdb-syncer/src/stream/group.ts
  - Goal: Ensure consumer group `duckdb_syncers` exists for `telemetry_stream`.
  - Files likely touched: `workers/duckdb-syncer/src/stream/group.ts`, `workers/duckdb-syncer/src/index.ts`
  - Implementation notes: Treat BUSYGROUP as success and report missing stream setup clearly.
  - Acceptance criteria: `XINFO GROUPS telemetry_stream` shows `duckdb_syncers`.
  - Verification: `docker compose exec dragonfly redis-cli XINFO GROUPS telemetry_stream`

- [ ] T048 [US5] Implement blocking stream read loop in workers/duckdb-syncer/src/stream/read-loop.ts
  - Goal: Read unread stream events with short blocking timeout and configurable consumer name.
  - Files likely touched: `workers/duckdb-syncer/src/stream/read-loop.ts`, `workers/duckdb-syncer/src/index.ts`
  - Implementation notes: Avoid busy looping; surface pending count and last processed stream ID.
  - Acceptance criteria: Sync loop receives events within roughly 500 ms to 1 s in normal local runs.
  - Verification: Start syncer, run `bun simulate`, inspect syncer logs for stream IDs.

- [ ] T049 [US5] Insert stream events before XACK in workers/duckdb-syncer/src/duckdb/insert-delta.ts
  - Goal: Enforce insert-before-acknowledge semantics.
  - Files likely touched: `workers/duckdb-syncer/src/duckdb/insert-delta.ts`, `workers/duckdb-syncer/src/stream/ack.ts`
  - Implementation notes: Validate payload with shared schema; de-dupe by event ID or source row ID where practical.
  - Acceptance criteria: Failed DuckDB insertion leaves the stream message unacknowledged.
  - Verification: `bun test --filter @logipulse/duckdb-syncer -- insert-before-ack`

- [ ] T050 [US5] Track syncer lag and errors in workers/duckdb-syncer/src/health.ts
  - Goal: Maintain last processed stream ID, processed count, failed count, hot delta count, last event timestamp, and last error.
  - Files likely touched: `workers/duckdb-syncer/src/health.ts`, `apps/api/src/services/pipeline-health-service.ts`
  - Implementation notes: Health must make stream backlog and sync progress visible.
  - Acceptance criteria: `/v1/pipeline-health` reports syncer position and hot delta count.
  - Verification: `curl http://localhost:4000/v1/pipeline-health | jq .duckdbSync`

- [ ] T051 [US5] Merge cold Parquet and hot deltas in packages/duckdb/src/merged-analytics.ts
  - Goal: Query cold snapshots and `live_fleet_deltas` using `UNION ALL`.
  - Files likely touched: `packages/duckdb/src/merged-analytics.ts`, `packages/duckdb/src/analytics.ts`
  - Implementation notes: Include `coldRowCount`, `hotRowCount`, per-truck summaries, recent high-speed events, and threshold 75 mph.
  - Acceptance criteria: Analytics response changes after hot deltas are synced.
  - Verification: `curl http://localhost:4000/v1/fleet-analytics | jq '.coldRowCount,.hotRowCount,.highSpeedAlertCount'`

- [ ] T052 [P] [US5] Add syncer and merged analytics tests in tests/integration/hot-analytics.test.ts
  - Goal: Prove Dragonfly event -> DuckDB hot delta -> merged analytics response.
  - Files likely touched: `tests/integration/hot-analytics.test.ts`, `workers/duckdb-syncer/src/duckdb/insert-delta.ts`
  - Implementation notes: Use real Dragonfly and DuckDB; skip with clear message when Docker is unavailable.
  - Acceptance criteria: Test fails if event is acknowledged before successful insertion or hot count does not increase.
  - Verification: `bun test tests/integration/hot-analytics.test.ts`

**Checkpoint**: User Story 5 is complete when merged analytics include live hot rows after simulation.

---

## Phase 9: Slice 7 / User Story 6 - Dashboard Systems Demo (Priority: P2)

**Goal**: The root dashboard displays metrics, tables, pipeline status, a
simulate button, and near-real-time refresh without direct storage access.

**Independent Test**: Open `/`, click simulate, and observe metric updates
within the local target without a page reload.

- [ ] T053 [P] [US6] Build API client for dashboard polling in apps/web/lib/api.ts
  - Goal: Fetch analytics and simulation routes through the Elysia API only.
  - Files likely touched: `apps/web/lib/api.ts`, `apps/web/lib/schemas.ts`
  - Implementation notes: Use shared response schemas or local narrow validation; no storage clients in web app.
  - Acceptance criteria: Client handles loading, errors, and stale pipeline state.
  - Verification: `bun test --filter @logipulse/web`

- [ ] T054 [US6] Implement dashboard page composition in apps/web/app/page.tsx
  - Goal: Render root page with initial analytics data.
  - Files likely touched: `apps/web/app/page.tsx`, `apps/web/components/dashboard-shell.tsx`
  - Implementation notes: Server component may fetch initial data with no-store; interactive polling belongs in client components.
  - Acceptance criteria: Page shows historical metrics before live simulation.
  - Verification: Open `http://localhost:3000`

- [ ] T055 [P] [US6] Create metric cards in apps/web/components/metric-cards.tsx
  - Goal: Display Total Miles Driven, Average Fuel Level, High-Speed Alerts, Active Trucks, and Total Events.
  - Files likely touched: `apps/web/components/metric-cards.tsx`, `apps/web/components/empty-state.tsx`
  - Implementation notes: Use stable dimensions to avoid layout shift during polling.
  - Acceptance criteria: Cards render values and empty/error states cleanly.
  - Verification: Manual responsive check at desktop and mobile widths.

- [ ] T056 [P] [US6] Create pipeline status panel in apps/web/components/pipeline-status.tsx
  - Goal: Show Postgres, CDC worker, Dragonfly stream length, DuckDB sync status, and MinIO/Parquet status.
  - Files likely touched: `apps/web/components/pipeline-status.tsx`
  - Implementation notes: Surface stale timestamps and degraded states without verbose explanatory copy.
  - Acceptance criteria: Panel displays CDC lag, stream length, syncer position, hot delta count, and last event timestamp.
  - Verification: `curl http://localhost:4000/v1/pipeline-health` and compare visible fields in UI.

- [ ] T057 [P] [US6] Create recent telemetry and high-speed alert tables in apps/web/components/telemetry-tables.tsx
  - Goal: Render recent telemetry and high-speed alert rows.
  - Files likely touched: `apps/web/components/telemetry-tables.tsx`
  - Implementation notes: Include empty states for no alerts and keep table columns readable on small screens.
  - Acceptance criteria: Tables render real API rows and do not imply pipeline failure when alerts are empty.
  - Verification: Manual dashboard check after `bun seed` and after `bun simulate`.

- [ ] T058 [US6] Add simulate button and polling refresh in apps/web/components/dashboard-client.tsx
  - Goal: Trigger `POST /v1/simulate` and refresh analytics every 500 ms to 1 s.
  - Files likely touched: `apps/web/components/dashboard-client.tsx`, `apps/web/lib/api.ts`
  - Implementation notes: Avoid WebSockets for v1 unless polling fails; disable button while request is pending.
  - Acceptance criteria: Metrics update after simulation without manual reload.
  - Verification: Click "Simulate Truck Telemetry Pings" and observe updated metrics within target window.

- [ ] T059 [P] [US6] Add dashboard smoke test in tests/integration/dashboard-smoke.test.ts
  - Goal: Verify dashboard loads and simulate action reaches the API.
  - Files likely touched: `tests/integration/dashboard-smoke.test.ts`, `apps/web/app/page.tsx`
  - Implementation notes: Use a browser-capable test only if already configured; otherwise use HTTP smoke checks and document manual visual verification.
  - Acceptance criteria: Test or documented manual check proves visible dashboard update path.
  - Verification: `bun test tests/integration/dashboard-smoke.test.ts`

**Checkpoint**: User Story 6 is complete when the dashboard proves the full path visually.

---

## Phase 10: Slice 8 / User Story 7 - Failure Handling and Restart Recovery (Priority: P2)

**Goal**: Common local restarts and reruns do not silently lose stream events or
corrupt the demo dataset.

**Independent Test**: Restart CDC/sync workers during pending events and verify
pipeline health reports recovery or actionable failure.

- [ ] T060 [US7] Handle unacknowledged pending stream entries in workers/duckdb-syncer/src/stream/pending.ts
  - Goal: Recover pending entries for the syncer consumer group after restart.
  - Files likely touched: `workers/duckdb-syncer/src/stream/pending.ts`, `workers/duckdb-syncer/src/stream/read-loop.ts`
  - Implementation notes: Use consumer group pending inspection/claim behavior appropriate to Dragonfly compatibility.
  - Acceptance criteria: Pending unacknowledged events are not silently skipped after restart.
  - Verification: Restart syncer with pending entries and inspect `XINFO GROUPS telemetry_stream`.

- [ ] T061 [US7] Add duplicate event de-dupe handling in workers/duckdb-syncer/src/duckdb/dedupe.ts
  - Goal: Avoid double-counting repeated event IDs or source row IDs where practical.
  - Files likely touched: `workers/duckdb-syncer/src/duckdb/dedupe.ts`, `workers/duckdb-syncer/src/duckdb/insert-delta.ts`
  - Implementation notes: Prefer idempotent insert logic over deleting stream messages.
  - Acceptance criteria: Replayed duplicate event does not inflate hot analytics.
  - Verification: `bun test --filter @logipulse/duckdb-syncer -- duplicate`

- [ ] T062 [US7] Surface CDC slot lag and lifecycle warnings in workers/cdc/src/health.ts
  - Goal: Make replication slot risks visible in health and logs.
  - Files likely touched: `workers/cdc/src/health.ts`, `apps/api/src/services/pipeline-health-service.ts`
  - Implementation notes: Include slot lag bytes where available and clear error messages for inactive/missing slots.
  - Acceptance criteria: Pipeline health distinguishes ready, degraded, and unavailable CDC states.
  - Verification: `curl http://localhost:4000/v1/pipeline-health | jq '.postgres.slotLagBytes,.cdc'`

- [ ] T063 [US7] Add restart recovery verification script in scripts/verify-restart-recovery.ts
  - Goal: Automate a local check for pending stream events surviving syncer restart.
  - Files likely touched: `scripts/verify-restart-recovery.ts`, `docs/verification.md`, `package.json`
  - Implementation notes: Script should create or detect pending events, restart relevant worker, and verify no silent loss.
  - Acceptance criteria: `bun verify:restart` fails on lost pending events or missing health metadata.
  - Verification: `bun verify:restart`

- [ ] T064 [US7] Document failure handling procedures in docs/verification.md
  - Goal: Explain how to diagnose degraded health, seed reruns, CDC lag, stream backlog, and syncer failures.
  - Files likely touched: `docs/verification.md`, `docs/local-dev.md`
  - Implementation notes: Include commands for PostgreSQL slot inspection and Dragonfly consumer group inspection.
  - Acceptance criteria: A developer can reproduce and inspect common local failure states.
  - Verification: Manually follow the failure handling section.

**Checkpoint**: User Story 7 is complete when restarts and duplicates are observable and do not silently lose data.

---

## Phase 11: Polish and Cross-Cutting Verification

**Purpose**: Finish documentation, verification automation, and quality gates
after all desired vertical slices are implemented.

- [ ] T065 [P] Write architecture documentation in docs/architecture.md
  - Goal: Explain the CQRS/Lambda data path and service boundaries.
  - Files likely touched: `docs/architecture.md`
  - Implementation notes: Include the full path: simulator/API write -> PostgreSQL -> CDC -> Dragonfly -> syncer -> DuckDB -> API -> dashboard.
  - Acceptance criteria: Docs call out real CDC and default/fallback behavior clearly.
  - Verification: Manual review against `specs/001-fleet-telemetry-dashboard/plan.md`

- [ ] T066 [P] Complete README setup and verification guide in README.md
  - Goal: Give a new developer the shortest correct path to run and verify Logipulse.
  - Files likely touched: `README.md`, `docs/local-dev.md`, `docs/verification.md`
  - Implementation notes: Include ports, credentials, buckets, publications, slots, stream names, consumer groups, and service names.
  - Acceptance criteria: README covers setup, architecture, seed, simulation, verification, and troubleshooting.
  - Verification: Follow README from a clean checkout or fresh Docker volumes.

- [ ] T067 Implement full verification orchestrator in scripts/verify.ts
  - Goal: Run the end-to-end checks from `docs/verification.md`.
  - Files likely touched: `scripts/verify.ts`, `package.json`, `turbo.json`
  - Implementation notes: Check Docker boot, migration, seed, MinIO Parquet, health, cold analytics, simulation, stream length, hot rows, merged analytics, and dashboard reachability.
  - Acceptance criteria: `bun verify` provides a clear pass/fail report with actionable failure messages.
  - Verification: `bun verify`

- [ ] T068 [P] Add package-level unit test coverage in tests/unit/contracts.test.ts
  - Goal: Cover schema validation, event transformation, config parsing, and analytics helpers.
  - Files likely touched: `tests/unit/contracts.test.ts`, package-specific `*.test.ts` files
  - Implementation notes: Keep tests focused on shared contracts and failure behavior.
  - Acceptance criteria: Core shared packages have basic regression coverage.
  - Verification: `bun test`

- [ ] T069 Run final lint and typecheck cleanup in package.json
  - Goal: Ensure all package scripts pass under Turborepo.
  - Files likely touched: `package.json`, `turbo.json`, workspace package manifests
  - Implementation notes: Fix only task-related failures; avoid unrelated refactors.
  - Acceptance criteria: Lint and typecheck complete successfully.
  - Verification: `bun lint && bun typecheck`

- [ ] T070 Run final build and Docker Compose verification in docker-compose.yml
  - Goal: Prove changed apps/packages build and local infrastructure still boots.
  - Files likely touched: `docker-compose.yml`, package manifests, `README.md`
  - Implementation notes: Document any unavoidable local machine prerequisites if checks cannot run.
  - Acceptance criteria: Build passes and Compose health checks pass.
  - Verification: `bun build && bun docker:down && bun docker:up && bun verify`

---

## Do Not Implement Yet

- Authentication
- Cloud deployment
- Kubernetes
- Debezium
- WebSockets, unless polling proves insufficient for the v1 dashboard target
- Complex alert rule engine
- Long-term compaction

---

## Dependencies and Execution Order

### Phase Dependencies

- **Phase 1 Setup**: No dependencies.
- **Phase 2 Foundational**: Depends on Phase 1.
- **Phase 3 US1 Boot**: Depends on Phase 2.
- **Phase 4 US2 Seed**: Depends on Phase 2 and benefits from US1 health shell.
- **Phase 5 Cold Analytics**: Depends on US2 seed output.
- **Phase 6 US3 Simulation**: Depends on Drizzle schema and API shell.
- **Phase 7 US4 CDC**: Depends on simulation writes and PostgreSQL logical replication.
- **Phase 8 US5 Hot Sync/Merged Analytics**: Depends on Dragonfly stream events and cold analytics.
- **Phase 9 US6 Dashboard**: Depends on analytics and simulation API.
- **Phase 10 US7 Recovery**: Depends on CDC and syncer implementation.
- **Phase 11 Polish**: Depends on all selected slices.

### User Story Dependencies

- **US1 Boot the Local System**: MVP foundation for local readiness.
- **US2 Seed Historical Analytics**: Can start after foundation; required for cold analytics.
- **US3 Simulate Live Telemetry**: Can start after database schema and API shell.
- **US4 Verify CDC and Stream Propagation**: Requires US3 writes.
- **US5 Sync Hot Deltas and Serve Analytics**: Requires US2 cold data and US4 stream data.
- **US6 Use Dashboard as Systems Demo**: Requires US5 analytics and US3 simulate API.
- **US7 Recover From Common Local Failures**: Requires US4/US5 pipeline behavior.

### Parallel Opportunities

- T003-T006 can run in parallel after T001-T002.
- T007-T014 can split by package/service after workspace setup.
- T021, T024, and T027 can run in parallel within the seed slice.
- T029, T031, and T033 can run in parallel after contracts are stable.
- T040 and T042 can run in parallel before CDC integration.
- T046 and T047 can run in parallel before the sync loop.
- T053, T055, T056, T057, and T059 can run in parallel once API contracts are stable.
- T065, T066, and T068 can run in parallel during polish.

---

## Parallel Execution Examples

```bash
# Setup/package work
Task: "T003 Configure shared TypeScript settings in tsconfig.base.json"
Task: "T004 Create monorepo directory skeleton with placeholder package manifests in apps/web/package.json"
Task: "T005 Configure linting and formatting entry points in eslint.config.js"

# Seed slice
Task: "T021 Define Drizzle telemetry_logs schema in packages/db/src/schema/telemetry-logs.ts"
Task: "T024 Implement deterministic telemetry generator in packages/telemetry/src/generator.ts"
Task: "T027 Add seed tests in workers/seed/src/seed.test.ts"

# Dashboard slice
Task: "T053 Build API client for dashboard polling in apps/web/lib/api.ts"
Task: "T055 Create metric cards in apps/web/components/metric-cards.tsx"
Task: "T056 Create pipeline status panel in apps/web/components/pipeline-status.tsx"
Task: "T057 Create recent telemetry and high-speed alert tables in apps/web/components/telemetry-tables.tsx"
```

---

## Implementation Strategy

### MVP First

1. Complete Phase 1 and Phase 2.
2. Complete US1 boot health.
3. Complete US2 seed historical Parquet.
4. Complete cold analytics endpoint from MinIO Parquet.
5. Stop and validate: `bun docker:up && bun db:migrate && bun seed && bun verify:cold-analytics`.

### Full Real Data Path

1. Add US3 simulator write path.
2. Add US4 real CDC to Dragonfly.
3. Add US5 DuckDB syncer and merged analytics.
4. Stop and validate: `bun simulate`, `XLEN telemetry_stream`, `hotRowCount > 0`, and merged analytics response.

### Dashboard Completion

1. Add US6 dashboard UI and polling.
2. Add US7 recovery checks.
3. Complete docs and final verification.
4. Stop and validate: `bun verify`, `bun lint`, `bun typecheck`, `bun test`, `bun build`.

---

## Independent Test Criteria Summary

- **US1**: `bun docker:up`, API `/health`, API `/v1/pipeline-health`, and web `/` identify service readiness.
- **US2**: `bun seed` twice creates a valid MinIO Parquet dataset with 50,000 rows and no corruption.
- **US3**: `bun simulate` or `POST /v1/simulate` increases valid PostgreSQL `telemetry_logs` rows.
- **US4**: CDC worker captures new PostgreSQL inserts and appends schema-valid events to `telemetry_stream`.
- **US5**: Syncer inserts stream events into `live_fleet_deltas` before `XACK`, and analytics merge cold + hot rows.
- **US6**: Dashboard displays metrics, tables, status, simulate button, and visible update after simulation.
- **US7**: Restart and duplicate scenarios do not silently lose events and are visible through pipeline health.

## Notes

- Use Bun for all package and root commands.
- Default mode must use real PostgreSQL logical replication; polling fallback may only be added as an explicitly named, disabled fallback.
- Do not acknowledge Dragonfly stream messages before DuckDB insertion succeeds.
- Do not couple the web app directly to PostgreSQL, Dragonfly, MinIO, or DuckDB.
- Do not store cold analytics only on the local filesystem; MinIO Parquet is required.
