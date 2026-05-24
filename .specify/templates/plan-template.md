# Implementation Plan: [FEATURE]

**Branch**: `[###-feature-name]` | **Date**: [DATE] | **Spec**: [link]

**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: TypeScript / [version or NEEDS CLARIFICATION]

**Primary Dependencies**: [Next.js, Elysia, Drizzle, DuckDB, Dragonfly client, MinIO/S3 client, or NEEDS CLARIFICATION]

**Storage**: [PostgreSQL write model, Dragonfly Streams, MinIO Parquet, DuckDB analytical model, or N/A]

**Testing**: [bun test strategy, contract/integration/unit coverage, or NEEDS CLARIFICATION]

**Target Platform**: Local Docker Compose services plus local bun workspaces

**Project Type**: [Next.js app, Elysia API, worker, shared package, or NEEDS CLARIFICATION]

**Performance Goals**: [domain-specific, e.g., 1000 req/s, 10k lines/sec, 60 fps or NEEDS CLARIFICATION]

**Constraints**: [domain-specific, e.g., <200ms p95, <100MB memory, offline-capable or NEEDS CLARIFICATION]

**Scale/Scope**: [domain-specific, e.g., 10k users, 1M LOC, 50 screens or NEEDS CLARIFICATION]

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **Real architecture**: PostgreSQL write model, real logical replication CDC or isolated fallback, Dragonfly structured stream events, MinIO Parquet history, and DuckDB hot+cold analytics are preserved where relevant.
- **Local reproducibility**: Docker Compose and bun flow is documented, including ports, credentials, buckets, publications, replication slots, stream names, consumer groups, service names, seed data, and simulation parameters.
- **Service boundaries**: Next.js UI, Elysia API, workers, and shared packages remain independently runnable with no UI-to-storage coupling.
- **Observability**: Health checks, structured logs, CDC lag, Dragonfly stream length, syncer position, hot delta count, and last event timestamp are included when the pipeline is touched.
- **Vertical slice**: The plan delivers an independently reviewable slice with acceptance criteria and runnable verification.
- **Production-minded local design**: Restart behavior, idempotent seeding, duplicate event handling, stream acknowledgement after DuckDB insertion, replication slot lifecycle risks, and typed config validation are addressed.
- **Module boundaries**: Database, CDC, stream, DuckDB, object storage, analytics, simulator, API, and UI concerns are not collapsed into god files.
- **Performance discipline**: Telemetry event shapes and dashboard refresh goals support sub-second local simulation updates unless a justified target is documented.

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)
<!--
  ACTION REQUIRED: Replace the placeholder tree below with the concrete layout
  for this feature. Delete unused options and expand the chosen structure with
  real paths (e.g., apps/admin, packages/something). The delivered plan must
  not include Option labels.
-->

```text
apps/
├── web/                 # Next.js UI only
└── api/                 # Elysia HTTP API only

workers/
├── cdc/                 # PostgreSQL logical replication to Dragonfly
├── syncer/              # Dragonfly stream to DuckDB live deltas
├── snapshot/            # Parquet snapshot generation and MinIO upload
└── simulator/           # deterministic telemetry simulation

packages/
├── config/              # typed environment validation
├── db/                  # Drizzle schema, migrations, database access
├── telemetry/           # shared telemetry event schemas and types
├── object-storage/      # MinIO/S3 utilities
├── analytics/           # DuckDB query helpers
└── clients/             # shared service clients

tests/
├── contract/
├── integration/
└── unit/
```

**Structure Decision**: [Document the selected structure and reference the real
directories captured above]

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
