import Redis from "ioredis";

export async function acknowledgeStreamEntry(
  redis: Redis,
  streamName: string,
  groupName: string,
  streamId: string
): Promise<void> {
  await redis.xack(streamName, groupName, streamId);
}
