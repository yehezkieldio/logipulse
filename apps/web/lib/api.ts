import { healthResponseSchema } from "@logipulse/types";

const defaultApiBase = "http://localhost:4000";

async function getJson<T>(url: string, parse: (value: unknown) => T): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request to ${url} failed: ${response.status} ${response.statusText}`);
  }
  const payload = await response.json();
  return parse(payload);
}

export async function getHealth(apiBase = defaultApiBase) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  return getJson(`${base}/health`, (value) => healthResponseSchema.parse(value));
}

export async function getPipelineHealth(apiBase = defaultApiBase) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  const response = await fetch(`${base}/v1/pipeline-health`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(
      `Request to ${base}/v1/pipeline-health failed: ${response.status} ${response.statusText}`
    );
  }
  return response.json();
}
