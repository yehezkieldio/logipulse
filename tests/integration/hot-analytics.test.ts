import { Client } from "pg";
import Redis from "ioredis";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../../packages/config/src/index";
import { readFleetAnalytics } from "../../packages/duckdb/src/index";
import { runSimulation } from "../../workers/simulator/src/index";
import { runCdcWorker } from "../../workers/cdc/src/index";
import { runDuckdbSyncer } from "../../workers/duckdb-syncer/src/index";

async function waitFor(
  condition: () => Promise<boolean> | boolean,
  timeoutMs = 12000,
  intervalMs = 250
) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error("timed out waiting for hot analytics merge");
}

describe("duckdb syncer hot analytics", () => {
  it("merges CDC stream events into hot deltas", async () => {
    const config = loadConfig();
    const db = new Client({ connectionString: config.DATABASE_URL });
    const redis = new Redis(config.DRAGONFLY_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
    let cdcWorker: Promise<void> | null = null;
    let syncerWorker: Promise<void> | null = null;

    const cleanup = async () => {
      const joins: Promise<void>[] = [];
      if (cdcWorker) {
        joins.push(cdcWorker);
      }
      if (syncerWorker) {
        joins.push(syncerWorker);
      }
      await Promise.all(joins);
      await db.end().catch(() => undefined);
      redis.disconnect();
    };

    try {
      await db.connect();
      await db.query("SELECT 1");
      await redis.connect();
      await redis.ping();
    } catch {
      console.info("Skipping hot-analytics integration test: infrastructure unavailable");
      await cleanup();
      return;
    }

    const before = await readFleetAnalytics();
    cdcWorker = runCdcWorker({ pollIntervalMs: 300, maxIterations: 60 });
    syncerWorker = runDuckdbSyncer({ pollTimeoutMs: 300, batchSize: 20, maxIterations: 60 });

    await new Promise((resolve) => setTimeout(resolve, 500));
    await runSimulation({ truckCount: 1, eventsPerTruck: 2, seed: 20260524_04 });

    await waitFor(async () => {
      const next = await readFleetAnalytics();
      return next.hotRowCount > before.hotRowCount && next.totalTelemetryEvents >= before.totalTelemetryEvents + 2;
    }, 14000, 300);

    const after = await readFleetAnalytics();
    expect(after.totalTelemetryEvents).toBeGreaterThan(before.totalTelemetryEvents);
    expect(after.hotRowCount).toBeGreaterThan(before.hotRowCount);
    expect(after.perTruckSummary).toBeDefined();
  }, 30000);
});
