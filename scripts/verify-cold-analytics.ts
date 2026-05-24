import { fleetAnalyticsSchema } from "../packages/types/src/index";

function isRetryableStatus(status: number) {
  return status >= 500 || status === 429 || status === 408;
}

async function ensureColdRows() {
  const maxAttempts = 12;
  const delayMs = 500;

  let lastError: Error | undefined;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const response = await fetch("http://localhost:4000/v1/fleet-analytics");
      if (!response.ok) {
        if (isRetryableStatus(response.status)) {
          lastError = new Error(`Fleet analytics not reachable: ${response.status} ${response.statusText}`);
          if (attempt + 1 < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            continue;
          }
        }
        throw new Error(`Fleet analytics not reachable: ${response.status} ${response.statusText}`);
      }

      const payload = await response.json();
      const metrics = fleetAnalyticsSchema.parse(payload);

      if (typeof metrics.coldRowCount !== "number" || metrics.coldRowCount <= 0) {
        throw new Error(`Unexpected cold row count: ${String(metrics.coldRowCount)}`);
      }

      return metrics;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt + 1 < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
    }
  }

  throw lastError ?? new Error("Cold analytics validation did not succeed after retries");
}

try {
  const metrics = await ensureColdRows();
  console.info(`Cold rows available: ${metrics.coldRowCount}`);
  console.info("Cold analytics verification succeeded");
} catch (error) {
  console.error(error instanceof Error ? error.message : "verify-cold-analytics failed");
  process.exitCode = 1;
}
