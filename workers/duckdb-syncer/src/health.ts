import type { PipelineHealth } from "@logipulse/types";
import { readSharedPipelineHealth, writeSharedPipelineHealth } from "@logipulse/telemetry";

type DuckdbSyncStatus = PipelineHealth["duckdbSync"];

function updatedAt() {
  return new Date().toISOString();
}

export async function getDuckdbSyncerHealthSnapshot(): Promise<DuckdbSyncStatus> {
  const snapshot = await readSharedPipelineHealth();
  return snapshot.duckdbSync;
}

export async function setDuckdbSyncerHealth(
  next: Partial<DuckdbSyncStatus> & { status: DuckdbSyncStatus["status"] }
): Promise<DuckdbSyncStatus> {
  const snapshot = await readSharedPipelineHealth();
  snapshot.duckdbSync = {
    ...snapshot.duckdbSync,
    ...next,
    status: next.status
  };
  snapshot.updatedAt = updatedAt();
  await writeSharedPipelineHealth(snapshot);
  return snapshot.duckdbSync;
}

export async function markDuckdbSyncerError(error: unknown): Promise<DuckdbSyncerStatusWithError> {
  const snapshot = await readSharedPipelineHealth();
  snapshot.duckdbSync = {
    ...snapshot.duckdbSync,
    status: "unavailable",
    failedCount: snapshot.duckdbSync.failedCount + 1,
    lastError: error instanceof Error ? error.message : "unknown error"
  };
  snapshot.updatedAt = updatedAt();
  await writeSharedPipelineHealth(snapshot);
  return snapshot.duckdbSync;
}

export type DuckdbSyncerStatusWithError = DuckdbSyncStatus & {
  lastError: DuckdbSyncStatus["lastError"];
};
