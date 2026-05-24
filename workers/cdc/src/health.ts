import type { PipelineHealth } from "@logipulse/types";
import { readSharedPipelineHealth, writeSharedPipelineHealth } from "@logipulse/telemetry";

type CdcStatus = PipelineHealth["cdc"];

function updatedAt() {
  return new Date().toISOString();
}

export async function getCdcHealthSnapshot(): Promise<CdcStatus> {
  const current = await readSharedPipelineHealth();
  return current.cdc;
}

export async function setCdcHealth(next: Partial<CdcStatus> & { status: CdcStatus["status"] }): Promise<CdcStatus> {
  const snapshot = await readSharedPipelineHealth();
  snapshot.cdc = {
    ...snapshot.cdc,
    ...next,
    status: next.status,
    lastLsn: next.lastLsn ?? snapshot.cdc.lastLsn,
    lastEventTimestamp: next.lastEventTimestamp ?? snapshot.cdc.lastEventTimestamp,
    lastError: next.lastError ?? snapshot.cdc.lastError
  };
  snapshot.updatedAt = updatedAt();

  await writeSharedPipelineHealth(snapshot);
  return snapshot.cdc;
}

export async function markCdcError(error: unknown): Promise<CdcStatus> {
  const snapshot = await readSharedPipelineHealth();
  snapshot.cdc = {
    ...snapshot.cdc,
    status: "unavailable",
    errorCount: snapshot.cdc.errorCount + 1,
    lastError: error instanceof Error ? error.message : "unknown error"
  };
  snapshot.updatedAt = updatedAt();

  await writeSharedPipelineHealth(snapshot);
  return snapshot.cdc;
}

export async function markCdcReady(lastLsn: string | null, lastEventTimestamp: string): Promise<CdcStatus> {
  return setCdcHealth({
    status: "ready",
    lastLsn,
    lastEventTimestamp,
    lastError: null
  });
}

export async function markCdcSlotWarning(
  status: "degraded" | "unavailable",
  message: string
): Promise<CdcStatus> {
  const snapshot = await readSharedPipelineHealth();
  snapshot.cdc = {
    ...snapshot.cdc,
    status,
    lastError: message
  };
  snapshot.updatedAt = updatedAt();

  await writeSharedPipelineHealth(snapshot);
  return snapshot.cdc;
}

export async function clearCdcSlotWarning(): Promise<CdcStatus> {
  return setCdcHealth({
    status: "ready",
    lastError: null
  });
}
