# Logipulse

Local-first fleet telemetry analytics dashboard built with a real event pipeline:
PostgreSQL -> logical replication -> Dragonfly -> DuckDB -> Next.js.

## What you get

- Deterministic historical seed data as MinIO-backed Parquet (`50,000` rows).
- Live telemetry simulation through PostgreSQL writes.
- Real CDC capture to Dragonfly stream events.
- DuckDB sync into hot deltas with pending recovery and duplicate handling.
- Unified cold + hot analytics endpoint and dashboard.

## Prerequisites

- Docker and Docker Compose
- Bun

## Quick Start

```bash
cd /path/to/logipulse
bun install
bun docker:up
bun db:migrate
bun seed
bun dev
```

Then open:

- API health: `http://localhost:4000/health`
- Pipeline health: `http://localhost:4000/v1/pipeline-health`
- Fleet analytics: `http://localhost:4000/v1/fleet-analytics`
- Dashboard: `http://localhost:3000`

## Environment Defaults

- PostgreSQL: `postgres://logipulse:logipulse@localhost:5432/logipulse`
- PostgreSQL replication publication: `logipulse_pub`
- Replication slot: `logipulse_slot`
- Dragonfly URL: `redis://localhost:6379`
- Dragonfly stream: `telemetry_stream`
- Dragonfly consumer group: `duckdb_syncers`
- MinIO API: `http://localhost:9000` (`minioadmin` / `minioadmin`)
- MinIO bucket: `analytics-cold-storage`
- DuckDB stream syncer consumer name: `local-syncer-1`
- Web port: `3000`
- API port: `4000`

## Verification

Run the verification flow from start to finish:

```bash
bun verify
```

Supporting checks:

- `bun verify:boot`
- `bun verify:cold-analytics`
- `bun verify:restart`

If needed, start services in separate terminals with `bun dev` and run each script one-by-one.

## Common Commands

```bash
bun docker:up                # Start PostgreSQL, Dragonfly, MinIO
bun docker:down              # Stop local services
bun db:migrate               # Run PostgreSQL migrations
bun seed                     # Seed deterministic historical snapshot to MinIO
bun seed --dry-run            # Validate deterministic seed run
bun simulate                 # Write demo live telemetry directly
```

## Failure Handling

- If CDC or syncer status is degraded:
  - check replication slot presence and activity
  - check Dragonfly stream length and group state
  - run `bun verify:restart` to validate pending recovery behavior

- Useful commands:

```bash
docker compose exec postgres psql -U logipulse -d logipulse -c "SELECT slot_name, active, restart_lsn FROM pg_replication_slots WHERE slot_name='logipulse_slot';"
docker compose exec dragonfly redis-cli XLEN telemetry_stream
docker compose exec dragonfly redis-cli XINFO GROUPS telemetry_stream
docker compose exec dragonfly redis-cli XPENDING telemetry_stream duckdb_syncers
```

## Related Docs

- [docs/local-dev.md](./docs/local-dev.md)
- [docs/verification.md](./docs/verification.md)
- [docs/architecture.md](./docs/architecture.md)
- [specs/001-fleet-telemetry-dashboard/spec.md](./specs/001-fleet-telemetry-dashboard/spec.md)
