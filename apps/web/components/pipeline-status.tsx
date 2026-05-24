import type { PipelineHealth } from "@logipulse/types";

function formatLag(bytes?: number | null) {
  if (bytes == null) {
    return "n/a";
  }
  return bytes.toLocaleString();
}

type DependencyStatus = "ready" | "degraded" | "unavailable" | "unknown";

function statusColor(status: DependencyStatus) {
  if (status === "ready") {
    return "#10b981";
  }
  if (status === "degraded") {
    return "#f59e0b";
  }
  if (status === "unavailable") {
    return "#ef4444";
  }
  return "#64748b";
}

export function PipelineStatus({ health }: { health: PipelineHealth }) {
  return (
    <section style={{ display: "grid", gap: "10px" }}>
      <h2 style={{ margin: 0, fontSize: "18px" }}>Pipeline Status</h2>
      <div style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px" }}>
        <div style={{ display: "grid", gap: "8px" }}>
          <div>
            <strong>PostgreSQL:</strong>{" "}
            <span style={{ color: statusColor(health.postgres.status) }}>{health.postgres.status}</span>{" "}
            {" logical=" + health.postgres.logicalReplication}
            {health.postgres.slotLagBytes !== undefined ? ` lag=${formatLag(health.postgres.slotLagBytes)} B` : ""}
          </div>
          <div>
            <strong>CDC:</strong> <span style={{ color: statusColor(health.cdc.status) }}>{health.cdc.status}</span>
            {` | last LSN: ${health.cdc.lastLsn ?? "n/a"}`}
            {health.cdc.lastError ? ` | error: ${health.cdc.lastError}` : ""}
          </div>
          <div>
            <strong>Dragonfly:</strong>{" "}
            <span style={{ color: statusColor(health.dragonfly.status) }}>{health.dragonfly.status}</span>
            {` | stream length: ${health.dragonfly.streamLength.toLocaleString()}`}
            {` | group: ${health.dragonfly.consumerGroup}`}
          </div>
          <div>
            <strong>DuckDB Sync:</strong>{" "}
            <span style={{ color: statusColor(health.duckdbSync.status) }}>{health.duckdbSync.status}</span>
            {` | hot rows: ${health.duckdbSync.hotDeltaCount.toLocaleString()}`}
            {` | processed: ${health.duckdbSync.processedCount.toLocaleString()}`}
            {` | failed: ${health.duckdbSync.failedCount.toLocaleString()}`}
            {` | last stream ID: ${health.duckdbSync.lastProcessedStreamId ?? "n/a"}`}
          </div>
          <div>
            <strong>MinIO:</strong>{" "}
            <span style={{ color: statusColor(health.minio.status) }}>{health.minio.status}</span>
            {` | parquet objects: ${health.minio.parquetObjectCount.toLocaleString()}`}
          </div>
        </div>
      </div>
    </section>
  );
}
