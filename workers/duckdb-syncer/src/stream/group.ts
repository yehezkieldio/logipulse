import Redis from "ioredis";

export async function ensureConsumerGroup(
  redis: Redis,
  streamName: string,
  groupName: string
): Promise<void> {
  try {
    await redis.xgroup("CREATE", streamName, groupName, "$", "MKSTREAM");
  } catch (error) {
    if (!(error instanceof Error)) {
      throw error;
    }
    if (!error.message.includes("BUSYGROUP")) {
      throw error;
    }
  }
}
