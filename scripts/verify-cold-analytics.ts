import { fleetAnalyticsSchema } from "@logipulse/types";

async function ensureColdRows() {
  const response = await fetch("http://localhost:4000/v1/fleet-analytics");
  if (!response.ok) {
    throw new Error(`Fleet analytics not reachable: ${response.status} ${response.statusText}`);
  }
  const payload = await response.json();
  const metrics = fleetAnalyticsSchema.parse(payload);
  if (typeof metrics.coldRowCount !== "number" || metrics.coldRowCount < 0) {
    throw new Error(`Unexpected cold row count: ${String(metrics.coldRowCount)}`);
  }
  return metrics;
}

try {
  const metrics = await ensureColdRows();
  console.info(`Cold rows available: ${metrics.coldRowCount}`);
  console.info("Cold analytics verification succeeded");
} catch (error) {
  console.error(error instanceof Error ? error.message : "verify-cold-analytics failed");
  process.exitCode = 1;
}
