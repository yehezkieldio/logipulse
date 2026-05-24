# Local Development

## Stack Services

Start local dependencies with Docker Compose:

```bash
bun docker:up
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
