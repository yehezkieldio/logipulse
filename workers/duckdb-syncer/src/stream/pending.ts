import Redis from "ioredis";
import { createLogger } from "@logipulse/logger";
import type { ReadStreamEntry } from "./read-loop";
import { parseStreamEntries } from "./read-loop";

const logger = createLogger("duckdb-syncer.pending");

export type PendingStreamReadOptions = {
  count?: number;
  minIdleMs?: number;
  startId?: string;
};

function isRawPendingEntry(value: unknown): value is [string, string, string, number] {
  return (
    Array.isArray(value) &&
    typeof value[0] === "string" &&
    typeof value[1] === "string" &&
    typeof value[2] === "string" &&
    typeof value[3] === "number"
  );
}

function isRawReadEntry(value: unknown): value is [string, string[]] {
  return Array.isArray(value) && typeof value[0] === "string" && Array.isArray(value[1]);
}

async function fallbackClaimPending(
  redis: Redis,
  streamName: string,
  groupName: string,
  consumerName: string,
  minIdleMs: number,
  count: number
): Promise<ReadStreamEntry[]> {
  const pending = (await redis.xpending(streamName, groupName, "-", "+", count)) as unknown;
  if (!Array.isArray(pending) || pending.length === 0) {
    return [];
  }

  const ids = pending.filter(isRawPendingEntry).map((entry) => entry[0]).slice(0, count);
  if (ids.length === 0) {
    return [];
  }

  const claimed = (await redis.xclaim(streamName, groupName, consumerName, minIdleMs, ...ids)) as unknown;
  if (!Array.isArray(claimed)) {
    return [];
  }

  const items = claimed.flatMap((value) => {
    if (isRawReadEntry(value)) {
      return [value];
    }
    return [];
  });

  return parseStreamEntries(items);
}

export async function readPendingStreamEntries(
  redis: Redis,
  streamName: string,
  groupName: string,
  consumerName: string,
  options: PendingStreamReadOptions = {}
): Promise<ReadStreamEntry[]> {
  const count = options.count ?? 20;
  const minIdleMs = options.minIdleMs ?? 1_000;
  const startId = options.startId ?? "0-0";

  try {
    const raw = (await redis.xautoclaim(
      streamName,
      groupName,
      consumerName,
      String(minIdleMs),
      startId,
      "COUNT",
      String(count)
    )) as unknown;
    if (!Array.isArray(raw) || raw.length < 2) {
      return [];
    }

    const payload = raw[1];
    if (!Array.isArray(payload)) {
      return [];
    }

    const items = payload.flatMap((value) => {
      if (isRawReadEntry(value)) {
        return [value];
      }
      return [];
    });

    return parseStreamEntries(items);
  } catch (error) {
    logger.warn("stream.pending_claim_fallback", {
      streamName,
      groupName,
      consumerName,
      error: error instanceof Error ? error.message : "unknown_error"
    });
    return fallbackClaimPending(redis, streamName, groupName, consumerName, minIdleMs, count);
  }
}
