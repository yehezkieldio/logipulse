# Feature Specification: Fleet Telemetry Dashboard

**Feature Branch**: `001-fleet-telemetry-dashboard`

**Created**: 2026-05-24

**Status**: Draft

**Input**: User description: "Build Logipulse, a local-first real-time fleet telemetry analytics dashboard."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Boot the Local System (Priority: P1)

A software engineer starts the full local telemetry system and sees that every
required service is available and healthy.

**Why this priority**: Without a reproducible local boot path, none of the
analytics, simulation, or pipeline verification can be trusted.

**Independent Test**: On a clean machine with the documented prerequisites, run
the documented Docker Compose and bun commands, then verify that the web app,
API, storage services, workers, and health endpoints report ready.

**Acceptance Scenarios**:

1. **Given** the repository is freshly cloned, **When** the user follows the
   setup commands, **Then** all required local services start without external
   cloud dependencies.
2. **Given** the services are running, **When** the user checks health status,
   **Then** the dashboard and API show the system as ready or identify the
   unavailable component with a clear failure message.

**Pipeline/Boundary Acceptance**: The dashboard obtains readiness through the
API only; the UI does not connect directly to storage, streams, or analytical
engines.

---

### User Story 2 - Seed Historical Analytics (Priority: P1)

The user creates a repeatable historical telemetry dataset for the previous
week and confirms that the dashboard can show historical analytics before live
simulation begins.

**Why this priority**: The cold analytical layer is half of the Lambda-style
demonstration and must exist before merged hot-and-cold metrics are meaningful.

**Independent Test**: Run the documented seed command twice and verify that
50,000 historical telemetry rows are represented in cold storage, the dataset is
not corrupted by the second run, and the dashboard shows initial historical
metrics.

**Acceptance Scenarios**:

1. **Given** local storage services are healthy, **When** the user runs the seed
   command, **Then** the system creates historical fleet telemetry for the
   previous week and stores it as Parquet in the `analytics-cold-storage`
   bucket.
2. **Given** the seed command has already completed, **When** the user runs it
   again, **Then** the dataset remains valid and duplicate or partial seed
   output does not corrupt analytics.

**Pipeline/Boundary Acceptance**: Historical analytics are served through the
API and dashboard from the cold analytical path, not from UI-side file access.

---

### User Story 3 - Simulate Live Telemetry (Priority: P1)

The user starts truck telemetry simulation from the dashboard or a command and
sees realistic fleet pings enter the write path.

**Why this priority**: Live simulation is the entry point for proving the
real-time telemetry path end to end.

**Independent Test**: Trigger simulation from the dashboard button or command,
then verify that new telemetry records are written and include truck ID,
timestamp, latitude, longitude, speed, fuel level, engine temperature, odometer
miles, route ID, shipment ID, event type, and status.

**Acceptance Scenarios**:

1. **Given** the local system is healthy, **When** the user clicks "Simulate
   Truck Telemetry Pings", **Then** new realistic truck telemetry records are
   inserted through the intended write path.
2. **Given** the dashboard is unavailable, **When** the user runs the documented
   simulation command, **Then** the same class of telemetry records is created
   through the same write path.

**Pipeline/Boundary Acceptance**: Simulation writes through the API or approved
worker path and does not bypass the write model in default mode.

---

### User Story 4 - Verify CDC and Stream Propagation (Priority: P1)

The user confirms that new telemetry inserts are captured through change data
capture and appended as structured events to the telemetry stream.

**Why this priority**: Real CDC is the core architecture claim of Logipulse and
must be visible to a developer evaluating the system.

**Independent Test**: After simulating telemetry, verify that the publication
and replication slot exist, the CDC worker reports progress, and structured
events appear in the `telemetry_stream` stream.

**Acceptance Scenarios**:

1. **Given** new telemetry rows are inserted, **When** the CDC worker is
   running, **Then** insert changes are captured through logical replication and
   appended to `telemetry_stream`.
2. **Given** CDC cannot make progress, **When** health is checked, **Then** the
   system surfaces CDC lag, slot status, and a clear error message.

**Pipeline/Boundary Acceptance**: Default mode uses real logical replication.
Any fallback mode is clearly identified as fallback and is not presented as CDC.

---

### User Story 5 - Sync Hot Deltas and Serve Analytics (Priority: P1)

The user sees analytics that combine historical cold data with unread live
telemetry events synced into a hot analytical delta layer.

**Why this priority**: This story proves the complete Lambda-style read model,
including hot updates and cold snapshots.

**Independent Test**: Simulate telemetry, verify unread stream events are synced
into `live_fleet_deltas`, and call `GET /v1/fleet-analytics` to confirm merged
metrics include both historical and live rows.

**Acceptance Scenarios**:

1. **Given** live events exist in the stream, **When** the sync worker processes
   them, **Then** they are inserted into `live_fleet_deltas` and acknowledged
   only after successful insertion.
2. **Given** historical data and live deltas both exist, **When** the analytics
   endpoint is requested, **Then** it returns merged fleet metrics, per-truck
   summaries, recent high-speed alerts, and pipeline status metadata.

**Pipeline/Boundary Acceptance**: The API serves analytics from the analytical
read model and includes syncer lag, last processed stream ID, hot delta count,
error count, and latest telemetry timestamp.

---

### User Story 6 - Use the Dashboard as a Systems Demo (Priority: P2)

The user opens the dashboard and uses it to understand the current fleet state,
recent telemetry, high-speed alerts, and pipeline health.

**Why this priority**: The dashboard is the visible demonstration layer that
makes the system useful for exploration and review.

**Independent Test**: Open the root page, inspect the metric cards and pipeline
status, trigger simulation, and observe that displayed metrics update in
near-real time.

**Acceptance Scenarios**:

1. **Given** historical analytics are seeded, **When** the dashboard loads,
   **Then** it displays total miles, average fuel level, high-speed alerts,
   active trucks, total telemetry events, latest telemetry timestamp, per-truck
   summary, recent alerts, and pipeline status.
2. **Given** simulation is triggered, **When** live telemetry is processed,
   **Then** the dashboard visibly updates without a manual page reload.

**Pipeline/Boundary Acceptance**: The dashboard reads only from documented API
routes and displays enough pipeline health to prove the full data path.

---

### User Story 7 - Recover From Common Local Failures (Priority: P2)

The user can restart workers or rerun local commands without silently losing
events or corrupting the local demo dataset.

**Why this priority**: A local production-minded demo must remain inspectable
after common developer actions such as restarting workers or rerunning seed
commands.

**Independent Test**: Restart the CDC and sync workers during or after
simulation, then verify pending events are not silently lost, duplicate events
do not break analytics, and health metadata reports lag or recovery progress.

**Acceptance Scenarios**:

1. **Given** stream events are pending, **When** the sync worker restarts, **Then**
   unacknowledged events remain available and processing resumes.
2. **Given** duplicate or repeated telemetry events are encountered, **When**
   analytics are refreshed, **Then** the system handles them deterministically
   and reports any unrecoverable error clearly.

**Pipeline/Boundary Acceptance**: Stream acknowledgements occur only after
successful analytical insertion, and restart behavior is observable through API
health metadata.

### Edge Cases

- A service starts before a dependency is ready; health checks must report a
  pending or degraded state instead of hiding the problem.
- The seed command is interrupted or rerun; historical analytics must remain
  valid and the user must receive a clear outcome.
- The MinIO bucket does not exist; the system must create it idempotently or
  report the exact missing setup step.
- PostgreSQL is not configured for logical replication; CDC health must fail
  clearly and explain the required configuration.
- The publication or replication slot is missing or already exists; setup must
  handle creation idempotently where safe.
- The CDC worker is stopped while simulation continues; lag and last event
  metadata must reveal the backlog.
- Dragonfly stream length grows faster than the syncer can process; pipeline
  health must show stream backlog and syncer position.
- DuckDB insertion fails for a stream event; the event must not be acknowledged
  before the failure is resolved or explicitly handled.
- High-speed alert data is empty; the dashboard must show an empty state without
  implying the pipeline failed.
- Hundreds to thousands of live rows exist; the dashboard must remain usable and
  continue to refresh near real time.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST provide a documented local startup flow using
  Docker Compose and bun.
- **FR-002**: The system MUST expose health status for the web app, API,
  database, stream layer, object storage, CDC worker, sync worker, and analytics
  readiness.
- **FR-003**: The system MUST create the telemetry log write model through a
  migration-managed schema.
- **FR-004**: Telemetry records MUST include truck ID, timestamp, latitude,
  longitude, speed, fuel level, engine temperature, odometer miles, route ID,
  shipment ID, event type, and status.
- **FR-005**: The system MUST configure PostgreSQL with logical replication
  support, including logical WAL level, replication slots, and WAL senders.
- **FR-006**: The system MUST maintain a publication named `logipulse_pub` for
  the telemetry log write model.
- **FR-007**: The system MUST maintain a logical replication slot named
  `logipulse_slot` idempotently.
- **FR-008**: The CDC worker MUST capture insert changes from the telemetry log
  write model through logical replication in default mode.
- **FR-009**: The CDC worker MUST append structured telemetry change events to
  the Dragonfly stream named `telemetry_stream`.
- **FR-010**: The sync worker MUST read unread stream events and insert them
  into an in-memory analytical delta table named `live_fleet_deltas`.
- **FR-011**: The sync worker MUST acknowledge stream messages only after the
  corresponding analytical insertion succeeds.
- **FR-012**: The sync worker MUST track lag, last processed stream ID, last
  event timestamp, hot delta count, and error count.
- **FR-013**: The seed flow MUST generate 50,000 historical telemetry rows
  representing trips from the previous week.
- **FR-014**: The seed flow MUST store historical analytics as Parquet in the
  `analytics-cold-storage` bucket.
- **FR-015**: Re-running the seed flow MUST NOT corrupt the historical dataset.
- **FR-016**: The analytics API MUST expose `GET /v1/fleet-analytics`.
- **FR-017**: Fleet analytics MUST merge historical cold rows with live hot
  deltas and return total miles driven, average fleet fuel level, high-speed
  alert count, active trucks, total telemetry events, latest telemetry
  timestamp, per-truck summary, recent high-speed alerts, and pipeline status
  metadata.
- **FR-018**: The system MUST expose a simulation action available through the
  dashboard and a documented command or API route.
- **FR-019**: The system SHOULD expose `POST /v1/simulate` for dashboard-driven
  simulation unless the plan documents an equivalent route with the same user
  outcome.
- **FR-020**: The system SHOULD expose `GET /v1/pipeline-health` for pipeline
  status unless the same status is fully included in the analytics endpoint and
  health checks.
- **FR-021**: The dashboard root page MUST render a clean analytical interface
  with metric cards, fleet status, recent telemetry, high-speed alerts, pipeline
  health, and an interactive "Simulate Truck Telemetry Pings" control.
- **FR-022**: Dashboard metrics MUST visibly update after simulation without a
  manual page reload.
- **FR-023**: The system MUST use typed, validated configuration for service
  ports, credentials, bucket names, publication names, replication slot names,
  stream names, and service endpoints.
- **FR-024**: Services and workers MUST emit structured logs with enough context
  to diagnose dependency failures, event processing failures, lag, and recovery.
- **FR-025**: The README MUST explain local setup, architecture, service names,
  ports, credentials, buckets, publication and slot names, stream names, seed
  commands, simulation commands, verification steps, and troubleshooting.
- **FR-026**: The default mode MUST NOT fake the data path; mock-only behavior
  may exist only as explicitly named test fixtures or isolated fallback mode.
- **FR-027**: The system MUST tolerate worker restarts without silently losing
  unprocessed stream events.
- **FR-028**: The system MUST preserve Logipulse service boundaries: UI through
  API only, API through owned service abstractions, workers for pipeline
  processing, and shared packages for config, schemas, types, database access,
  and utility clients.

### Key Entities *(include if feature involves data)*

- **Telemetry Log**: A write-model record representing one truck telemetry ping,
  including vehicle identity, timestamp, location, speed, fuel, temperature,
  odometer, route, shipment, event type, and status.
- **Historical Snapshot**: An immutable cold analytics dataset representing
  previous-week fleet telemetry, stored as Parquet and used for baseline
  analytics.
- **Telemetry Change Event**: A structured stream event derived from an inserted
  telemetry log, carrying event identity, operation type, source timestamp, and
  telemetry payload needed by the hot analytical layer.
- **Live Fleet Delta**: A hot analytical row created from an unread stream event
  and held in the live delta table for near-real-time analytics.
- **Fleet Analytics Result**: The merged analytical response containing global
  metrics, per-truck summaries, recent high-speed alerts, latest telemetry
  timestamp, and pipeline status metadata.
- **Pipeline Health Status**: Readiness and freshness metadata for services,
  CDC lag, stream backlog, syncer position, hot delta count, last event
  timestamp, and error counts.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A developer can complete the documented local boot process and see
  all health checks report ready within 10 minutes on a clean machine with the
  documented prerequisites.
- **SC-002**: The seed flow produces a valid historical dataset containing
  50,000 previous-week telemetry rows and remains valid after the seed command
  is run a second time.
- **SC-003**: Before live simulation, the dashboard displays historical
  analytics including total miles, average fuel, active trucks, total events,
  and latest telemetry timestamp.
- **SC-004**: After the user triggers simulation, new telemetry is visible in the
  dashboard in under 1 second in the normal local case, with near-sub-second
  behavior accepted as best effort under constrained machines.
- **SC-005**: The analytics response includes merged historical and live data
  after simulation, including global metrics, per-truck summaries, recent
  high-speed alerts, and pipeline status metadata.
- **SC-006**: Pipeline status visibly reports CDC lag, stream length, syncer
  position, hot delta count, last event timestamp, and error count.
- **SC-007**: Restarting the sync worker while stream events are pending does
  not silently lose unprocessed events, and processing resumes or reports a
  clear actionable error.
- **SC-008**: The README enables a developer to verify the cold data path, live
  simulation path, CDC stream propagation, hot delta sync, merged analytics, and
  dashboard update path without undocumented steps.

## Assumptions

- The primary user is a software engineer comfortable running local services
  and inspecting logs, health endpoints, and dashboard state.
- The project uses bun workspaces and Turborepo tasks for local development
  commands.
- Docker, Docker Compose, Node-compatible tooling, and bun are acceptable local
  prerequisites for v1.
- Authentication, multi-user accounts, real fleet map integration, Kubernetes,
  cloud object storage, Debezium, full production hardening, complex alert rule
  engines, and long-term compaction are out of scope for v1.
- High-speed alerts use a deterministic threshold suitable for a local systems
  demo unless a later plan defines a richer rule model.
- The dashboard can use polling or another documented refresh mechanism as long
  as the user-visible update target is met and service boundaries are preserved.
