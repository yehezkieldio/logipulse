<!--
Sync Impact Report
Version change: template -> 1.0.0
Modified principles:
- Template placeholders -> I. Real Architecture Over Fake Demos
- Template placeholders -> II. Local Reproducibility
- Template placeholders -> III. Strong Service Boundaries
- Template placeholders -> IV. Observability By Default
- Template placeholders -> V. Testable Vertical Slices
- Template placeholders -> VI. Production-Minded Local Design
- Template placeholders -> VII. No God Files
- Template placeholders -> VIII. Performance Discipline
Added sections:
- Architecture Constraints
- Delivery And Verification
Removed sections:
- Placeholder sections only
Templates requiring updates:
- updated: .specify/templates/plan-template.md
- updated: .specify/templates/spec-template.md
- updated: .specify/templates/tasks-template.md
- pending: .specify/templates/commands/*.md (directory not present)
- updated: AGENTS.md
Follow-up TODOs:
- None
-->
# Logipulse Constitution

## Core Principles

### I. Real Architecture Over Fake Demos
PostgreSQL MUST be the write model for telemetry records. CDC MUST use real
PostgreSQL logical replication, publications, and replication slots unless a
clearly named fallback mode is isolated from the primary pipeline. Dragonfly
Streams MUST carry structured telemetry change events. DuckDB MUST serve
analytical queries by combining cold Parquet snapshots with live deltas. MinIO
MUST hold historical Parquet data.

Rationale: Logipulse exists to demonstrate a production-shaped CQRS/Lambda
pipeline locally, not a mock dashboard that bypasses the hardest integration
points.

### II. Local Reproducibility
The complete system MUST run locally with Docker Compose and bun. Ports,
credentials, buckets, publications, replication slots, stream names, consumer
groups, and service names MUST be documented with defaults. Seeding and
simulation MUST be deterministic or explicitly parameterized so runs are
repeatable.

Rationale: Any contributor must be able to reproduce the same pipeline behavior
on a local machine without hidden services or manual state.

### III. Strong Service Boundaries
Next.js MUST own UI concerns only. Elysia MUST own HTTP API endpoints. Worker
processes MUST own CDC ingestion, Dragonfly stream consumption, DuckDB sync,
seeding, and simulation. Shared packages MUST own typed config, schemas, shared
types, database access, and utility clients. The web UI MUST NOT talk directly
to PostgreSQL, Dragonfly, MinIO, or DuckDB.

Rationale: Boundaries keep each service independently runnable, reviewable, and
replaceable.

### IV. Observability By Default
Each service MUST expose health checks and structured logs. Pipeline status MUST
surface CDC lag, Dragonfly stream length, syncer position, hot delta count, and
last event timestamp where the feature touches the telemetry flow. Failure logs
MUST include enough context to identify the failed service boundary and event.

Rationale: A real-time data system cannot be trusted without visible freshness,
backlog, and failure signals.

### V. Testable Vertical Slices
Every major feature MUST define acceptance criteria and an independently
reviewable verification path. Work MUST prefer small complete slices over broad
incomplete scaffolding. Each slice MUST include the minimum real infrastructure,
service boundary, observability, and test or scripted verification needed to
prove it works.

Rationale: The project advances through demonstrable pipeline behavior, not
disconnected framework setup.

### VI. Production-Minded Local Design
Workers MUST tolerate restarts, duplicate events, partial failures, and repeated
seed runs. Dragonfly stream events MUST NOT be acknowledged until DuckDB
insertion succeeds. PostgreSQL replication slot lifecycle and lag risks MUST be
handled or explicitly documented. Configuration MUST be typed and validated at
service startup.

Rationale: Local-first does not excuse designs that would lose data, hide
failure, or require manual cleanup after common operational events.

### VII. No God Files
Unrelated concerns MUST NOT be collapsed into a single giant script. Modules and
packages MUST separate database, CDC, stream, DuckDB, object storage, analytics,
simulator, API, and UI responsibilities. Cross-cutting utilities MUST stay small
and focused.

Rationale: Clear module ownership is required for safe review and future
extension of a multi-service telemetry system.

### VIII. Performance Discipline
Designs MUST choose efficient telemetry event shapes and avoid needless
allocations in tight worker loops where practical. Dashboard refresh during
local simulation MUST remain sub-second unless a feature documents a stricter
or justified alternative target. Performance optimizations SHOULD be applied
when they reduce avoidable work without adding disproportionate complexity.

Rationale: Real-time fleet telemetry is only credible when the local system can
keep up with its own simulation.

## Architecture Constraints

The intended data flow is:

```text
Simulator / API write path
  -> PostgreSQL telemetry_logs
  -> logical replication slot / publication
  -> CDC worker
  -> Dragonfly stream telemetry_stream
  -> DuckDB sync worker
  -> hot DuckDB live delta table
  -> analytical API query
  -> Next.js dashboard
```

PostgreSQL MUST run with `wal_level=logical`. Historical Parquet snapshots MUST
be uploaded to MinIO and queryable by DuckDB. Any fallback CDC mode MUST be
named as fallback, configured separately, and excluded from claims that the real
CDC pipeline is complete.

## Delivery And Verification

Plans MUST include a Constitution Check covering architecture authenticity,
local reproducibility, service boundaries, observability, restart and duplicate
handling, module boundaries, and performance targets. Specs MUST include
acceptance criteria for each major user story. Tasks MUST be grouped into
independently testable vertical slices and include verification commands.

Before work is considered complete, relevant bun scripts MUST pass for changed
apps and packages: lint, typecheck, test where applicable, and build. Changes
that affect infrastructure MUST include a Docker Compose boot or health-check
verification path.

## Governance

This constitution supersedes conflicting project guidance. Amendments MUST
update this file, include a Sync Impact Report, and propagate required changes
to Spec Kit templates and runtime guidance docs. Reviewers MUST reject specs,
plans, or tasks that bypass the core pipeline, weaken service boundaries, omit
observability for telemetry flow changes, or leave verification undefined.

Versioning follows semantic versioning:

- MAJOR for incompatible governance changes or removed/redefined principles.
- MINOR for new principles, new governance sections, or materially expanded
  requirements.
- PATCH for clarifications, wording changes, and non-semantic corrections.

Compliance review is required during spec creation, implementation planning,
task generation, and final review. Any approved exception MUST be explicit in
the feature plan with the reason, risk, and follow-up path.

**Version**: 1.0.0 | **Ratified**: 2026-05-24 | **Last Amended**: 2026-05-24
