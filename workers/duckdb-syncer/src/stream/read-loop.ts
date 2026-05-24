import Redis from "ioredis";
import { telemetryStreamEventSchema, type TelemetryStreamEvent } from "@logipulse/types";
import { createLogger } from "@logipulse/logger";

const logger = createLogger("duckdb-syncer.read-loop");

export type ReadStreamEntry = {
  streamId: string;
  event: TelemetryStreamEvent;
};

export function parseStreamEntries(
  entries: Array<[string, string[]]> | ReadonlyArray<[string, string[]]>
): ReadStreamEntry[] {
  return entries.flatMap(([streamId, fields]) => {
    if (!Array.isArray(fields)) {
      return [];
    }
    const payloadIndex = fields.findIndex((value) => value === "payload");
    if (payloadIndex === -1) {
      logger.warn("stream.entry_missing_payload", { streamId });
      return [];
    }

    const payloadValue = fields[payloadIndex + 1];
    if (typeof payloadValue !== "string") {
      logger.warn("stream.payload_not_string", { streamId });
      return [];
    }

    try {
      const parsed = telemetryStreamEventSchema.safeParse(JSON.parse(payloadValue));
      if (!parsed.success) {
        logger.warn("stream.invalid_payload", {
          streamId,
          error: parsed.error.flatten().formErrors
        });
        return [];
      }
      return [{ streamId, event: parsed.data }];
    } catch (error) {
      logger.warn("stream.payload_parse_failed", {
        streamId,
        error: error instanceof Error ? error.message : "unknown_error"
      });
      return [];
    }
  });
}

export async function readStreamEvents(
  redis: Redis,
  streamName: string,
  groupName: string,
  consumerName: string,
  options: { count?: number; blockMs?: number } = {}
): Promise<ReadStreamEntry[]> {
  const count = options.count ?? 20;
  const blockMs = options.blockMs ?? 500;
  const raw = (await redis.xreadgroup(
    "GROUP",
    groupName,
    consumerName,
    "COUNT",
    String(count),
    "BLOCK",
    String(blockMs),
    "STREAMS",
    streamName,
    ">"
  )) as unknown;

  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }

  const [, entries] = raw[0] as [string, Array<[string, string[]]>];
  if (!Array.isArray(entries)) {
    return [];
  }

  return parseStreamEntries(entries);
}
