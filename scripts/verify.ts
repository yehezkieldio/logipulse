import { setTimeout as wait } from "node:timers/promises";
import { spawnSync } from "node:child_process";
import { simulateResponseSchema, pipelineHealthSchema } from "../packages/types/src/index";
import { loadConfig } from "../packages/config/src/index";
import { runDuckdbSyncer } from "../workers/duckdb-syncer/src/index";
import { readFleetAnalytics } from "../packages/duckdb/src";
import { runCdcWorker } from "../workers/cdc/src/index";
import Redis from "ioredis";

type VerifyResult = { name: string; error?: string; message: string };

const BASE_API = "http://localhost:4000";
const BASE_WEB = "http://localhost:3000";

function runCommand(name: string, command: string, args: string[]): void {
  const result = spawnSync("bun", ["run", command, ...args], {
    stdio: "inherit",
    encoding: "utf8"
  });

  if (result.error) {
    throw new Error(`${name} failed to start: ${result.error.message}`);
  }

  if (result.status !== 0) {
    const code = result.status ?? 1;
    throw new Error(`${name} failed with exit code ${code}`);
  }
}

async function ensureEndpoint(name: string, url: string, expectedStatus = 200): Promise<void> {
  const response = await fetch(url);
  if (response.status !== expectedStatus) {
    throw new Error(`${name} returned status ${response.status}`);
  }
}

async function fetchJson<T>(url: string, parser: (value: unknown) => T): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status} ${response.statusText}`);
  }
  const payload = await response.json();
  return parser(payload);
}

async function waitForCondition<T>(
  name: string,
  condition: () => Promise<T | null>,
  attempts = 16,
  delayMs = 500
): Promise<T> {
  let lastError: Error | undefined;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const value = await condition();
      if (value != null) {
        return value;
      }
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
    await wait(delayMs);
  }

  throw lastError ?? new Error(`Timed out waiting for ${name}`);
}

async function verifySeedAndColdAnalytics() {
  await runCommand("Seed dry run", "seed", ["--dry-run"]);
  await runCommand("Seed", "seed", []);
  await runCommand("Cold analytics check", "scripts/verify-cold-analytics.ts", []);
}

async function verifyMigrationAndSeed() {
  await runCommand("PostgreSQL migration", "db:migrate", []);
}

async function verifyPipelineAndRecovery() {
  await runCommand("Restart recovery", "scripts/verify-restart-recovery.ts", []);
}

async function verifySimulateAndHotPath() {
  const before = await readFleetAnalytics();
  const config = loadConfig();
  const beforeHealth = await fetchJson(`${BASE_API}/v1/pipeline-health`, pipelineHealthSchema.parse);
  const beforeSyncerProcessed = beforeHealth.duckdbSync.processedCount;
  const simulationPayload = {
    truckCount: 1,
    eventsPerTruck: 1,
    seed: Date.now()
  };

  const simulate = await fetch(`${BASE_API}/v1/simulate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(simulationPayload)
  });
  const simulatePayload = await simulate.json();
  if (!simulate.ok) {
    throw new Error(`Simulation request failed with ${simulate.status} ${simulate.statusText}`);
  }
  const simulationResult = simulateResponseSchema.parse(simulatePayload);
  const expectedTelemetryIncrease = simulationResult.insertedCount;
  if (expectedTelemetryIncrease <= 0) {
    throw new Error(`Simulation inserted no telemetry rows (payload: ${JSON.stringify(simulationResult)})`);
  }

  const redis = new Redis(config.DRAGONFLY_URL, { lazyConnect: true, maxRetriesPerRequest: 0 });
  await redis.connect();
  const beforeStreamLength = await redis.xlen(config.TELEMETRY_STREAM_NAME);
  let cdcError: Error | null = null;
  let syncerError: Error | null = null;

  const cdcWorker = runCdcWorker({ pollIntervalMs: 250, maxIterations: 60 }).catch((error) => {
    cdcError = error instanceof Error ? error : new Error(String(error));
  });
  const syncerWorker = runDuckdbSyncer({ pollTimeoutMs: 250, batchSize: 20, maxIterations: 60 }).catch((error) => {
    syncerError = error instanceof Error ? error : new Error(String(error));
  });

  const awaitWorkers = async () => {
    await Promise.all([cdcWorker, syncerWorker]);
    if (cdcError) {
      throw cdcError;
    }
    if (syncerError) {
      throw syncerError;
    }
  };

  try {
    await waitForCondition(
      "CDC stream growth",
      async () => {
        const streamLength = await redis.xlen(config.TELEMETRY_STREAM_NAME);
        return streamLength >= beforeStreamLength + expectedTelemetryIncrease ? streamLength : null;
      },
      20,
      250
    );
  } catch (error) {
    await awaitWorkers();
    await redis.disconnect();
    throw new Error(
      `Hot path failed to capture CDC stream entries. ` +
      `Before=${beforeStreamLength}, after-check error=${error instanceof Error ? error.message : String(error)}`
    );
  }

  await waitForCondition(
    "duckdb syncer to apply stream events",
    async () => {
      const health = await fetchJson(`${BASE_API}/v1/pipeline-health`, pipelineHealthSchema.parse);
      if (health.duckdbSync.status === "unavailable" && health.duckdbSync.lastError) {
        throw new Error(`duckdb syncer unavailable: ${health.duckdbSync.lastError}`);
      }
      const processedCount = health.duckdbSync.processedCount;
      const hotDeltaCount = health.duckdbSync.hotDeltaCount;
      if (processedCount >= beforeSyncerProcessed + expectedTelemetryIncrease || hotDeltaCount >= before.hotRowCount + expectedTelemetryIncrease) {
        return true;
      }
      return null;
    },
    30,
    500
  );

  await awaitWorkers();
  await redis.disconnect();

  const metrics = await readFleetAnalytics();
  if (metrics.hotRowCount < before.hotRowCount + expectedTelemetryIncrease) {
    throw new Error("Hot analytics did not reflect a restart-safe stream sync path");
  }
}

async function verifyWebAndHealth() {
  await ensureEndpoint("API /health", `${BASE_API}/health`);
  await ensureEndpoint("API /v1/pipeline-health", `${BASE_API}/v1/pipeline-health`);
  await ensureEndpoint("Web home", `${BASE_WEB}`);
  const dashboardBody = await fetch(BASE_WEB).then((response) => response.text());
  if (!dashboardBody.includes("Logipulse Fleet Telemetry")) {
    throw new Error("Dashboard response did not contain expected app title");
  }
  const health = await fetchJson(`${BASE_API}/v1/pipeline-health`, pipelineHealthSchema.parse);
  if (!health.postgres.publicationName || !health.postgres.slotName) {
    throw new Error("Pipeline health missing required publication/slot metadata");
  }
}

async function runAllChecks() {
  const checks: Array<[string, () => Promise<void>]> = [
    ["bootstrap checks", () => runCommand("Bootstrap checks", "scripts/verify-boot.ts", [])],
    ["migrate and seed", verifyMigrationAndSeed],
    ["cold analytics validation", verifySeedAndColdAnalytics],
    ["pipeline and restart recovery", verifyPipelineAndRecovery],
    ["simulate + sync path", verifySimulateAndHotPath],
    ["web and service health", verifyWebAndHealth]
  ];

  const outcomes: VerifyResult[] = [];
  let failed = false;

  for (const [name, check] of checks) {
    try {
      await check();
      outcomes.push({ name, message: "[PASS]" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      outcomes.push({ name, error: message, message: "[FAIL]" });
      failed = true;
      break;
    }
  }

  console.info("Verification report:");
  for (const item of outcomes) {
    if (item.error) {
      console.info(`- ${item.message} ${item.name}: ${item.error}`);
    } else {
      console.info(`- ${item.message} ${item.name}`);
    }
  }

  if (failed) {
    process.exitCode = 1;
    return;
  }

  console.info("All verification checks passed");
}

await runAllChecks();
