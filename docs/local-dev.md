# Local Development

## Stack Services

Start local dependencies with Docker Compose:

```bash
bun docker:up
```
If this is your first run after cloning, or after changing the custom Postgres image,
rebuild the service once so the wal2json package is installed:

```bash
docker compose build postgres
```

Service defaults:

- PostgreSQL on `localhost:5432` (`logipulse`/`logipulse`)
- Dragonfly on `localhost:6379`
- MinIO API on `localhost:9000`
- MinIO Console on `localhost:9001`

## Environment

Run API and web from the repository root:

```bash
bun dev
```

The API listens on port `4000`, web on port `3000` by default.

## First Boot Check

- `curl http://localhost:4000/health`
- `curl http://localhost:4000/v1/pipeline-health`
- `curl http://localhost:3000`

## Required Logical-Replication Settings

- PostgreSQL publication: `logipulse_pub`
- Replication slot: `logipulse_slot`
- Dragonfly stream: `telemetry_stream`
- Consumer group: `duckdb_syncers`
- MinIO bucket: `analytics-cold-storage`

## CDC Plugin Requirement

- PostgreSQL runs from a local image `logipulse-postgres:wal2json` (built from
  `docker/postgres/Dockerfile`) so the wal2json logical decoding output plugin is
  available.
- The CDC startup path now validates wal2json by creating a temporary logical slot.
