import Redis from "ioredis";
import { type TelemetryStreamEvent } from "@logipulse/types";

export async function appendTelemetryEvent(
  client: Redis,
  streamName: string,
  payload: TelemetryStreamEvent
): Promise<string> {
  const streamId = await client.xadd(streamName, "*", "payload", JSON.stringify(payload));
  if (!streamId) {
    throw new Error("Failed to append CDC event to Dragonfly stream");
  }
  return streamId;
}

