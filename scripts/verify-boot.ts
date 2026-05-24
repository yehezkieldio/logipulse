async function ensure(message: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.info(`[OK] ${message}`);
  } catch (error) {
    console.error(`[FAIL] ${message}`);
    throw error;
  }
}

async function ping(url: string) {
  const response = await fetch(url, { method: "GET" });
  if (!response.ok) {
    throw new Error(`Status ${response.status} ${response.statusText}`);
  }
}

await ensure("API health is reachable", () => ping("http://localhost:4000/health"));
await ensure("Pipeline health is reachable", () => ping("http://localhost:4000/v1/pipeline-health"));
await ensure("Web frontend is reachable", () => ping("http://localhost:3000"));

console.info("Bootstrap verification completed");
