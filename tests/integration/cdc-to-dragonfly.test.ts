import { Client } from "pg";
import Redis from "ioredis";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../packages/config/src/index";
import { telemetryStreamEventSchema } from "../../packages/types/src/index";
import { runSimulation } from "../../workers/simulator/src/index";
import { runCdcWorker } from "../../workers/cdc/src/index";

async function waitFor(condition: () => Promise<boolean> | boolean, timeoutMs = 8000, intervalMs = 200) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("timed out waiting for condition");
}

describe("cdc-to-dragonfly", () => {
  it("appends schema-valid events to telemetry_stream", async () => {
    const config = loadConfig();
    const db = new Client({ connectionString: config.DATABASE_URL });
    const redis = new Redis(config.DRAGONFLY_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
    let worker: Promise<void> | null = null;

    const cleanup = async () => {
      if (worker) {
        await worker;
      }
      await db.end().catch(() => undefined);
      redis.disconnect();
    };

    try {
      await db.connect();
      await db.query("SELECT 1");
      await redis.connect();
      await redis.ping();
    } catch {
      console.info("Skipping CDC integration test: infrastructure unavailable");
      await cleanup();
      return;
    }

    try {
      await db.query("DELETE FROM telemetry_logs");
      const beforeLen = await redis.xlen(config.TELEMETRY_STREAM_NAME);
      worker = runCdcWorker({ pollIntervalMs: 300, maxIterations: 30 });

      await new Promise((resolve) => setTimeout(resolve, 400));
      await runSimulation({ truckCount: 1, eventsPerTruck: 1, seed: 20260524_01 });

      await waitFor(async () => {
        const afterLen = await redis.xlen(config.TELEMETRY_STREAM_NAME);
        return afterLen > beforeLen;
      }, 8000, 300);

      const events = await redis.xrevrange(config.TELEMETRY_STREAM_NAME, "+", "-", "COUNT", 1);
      if (!events[0]) {
        throw new Error("no stream events after CDC simulation");
      }

      const payloadFieldIndex = events[0]?.[1]?.findIndex((value) => value === "payload");
      if (typeof payloadFieldIndex !== "number" || payloadFieldIndex < 0 || !events[0]?.[1]?.[payloadFieldIndex + 1]) {
        throw new Error("stream payload field missing");
      }

      const parsed = JSON.parse(events[0][1][payloadFieldIndex + 1]);
      const result = telemetryStreamEventSchema.safeParse(parsed);
      expect(result.success).toBe(true);
    } finally {
      await cleanup();
    }
  }, 20_000);

});
