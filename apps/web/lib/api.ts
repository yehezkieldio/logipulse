import {
  fleetAnalyticsSchema,
  healthResponseSchema,
  pipelineHealthSchema,
  simulateRequestSchema,
  simulateResponseSchema,
  type FleetAnalytics,
  type HealthResponse,
  type PipelineHealth,
  type SimulateRequest,
  type SimulateResponse
} from "@logipulse/types";

const defaultApiBase = "http://localhost:4000";

async function getJson<T>(url: string, parse: (value: unknown) => T): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Request to ${url} failed: ${response.status} ${response.statusText}`);
  }
  const payload = await response.json();
  return parse(payload);
}

async function postJson<T>(url: string, body: unknown, parse: (value: unknown) => T): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  if (!response.ok) {
    const errorMessage = await extractErrorMessage(response);
    throw new Error(errorMessage);
  }
  const payload = await response.json();
  return parse(payload);
}

async function extractErrorMessage(response: Response): Promise<string> {
  try {
    const payload = await response.json();
    if (typeof payload === "object" && payload !== null && typeof (payload as { message?: unknown }).message === "string") {
      return `${response.status} ${response.statusText}: ${(payload as { message: string }).message}`;
    }
  } catch {
    // keep fallback below
  }
  return `${response.status} ${response.statusText}`;
}

export async function getHealth(apiBase = defaultApiBase): Promise<HealthResponse> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  return getJson(`${base}/health`, (value) => healthResponseSchema.parse(value));
}

export async function getPipelineHealth(apiBase = defaultApiBase): Promise<PipelineHealth> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  const response = await fetch(`${base}/v1/pipeline-health`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(
      `Request to ${base}/v1/pipeline-health failed: ${response.status} ${response.statusText}`
    );
  }
  const payload = await response.json();
  return pipelineHealthSchema.parse(payload);
}

export async function getFleetAnalytics(apiBase = defaultApiBase): Promise<FleetAnalytics> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  return getJson(`${base}/v1/fleet-analytics`, (value) => fleetAnalyticsSchema.parse(value));
}

export async function triggerSimulation(
  request: Partial<SimulateRequest> = {},
  apiBase = defaultApiBase
): Promise<SimulateResponse> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? apiBase;
  const payload = simulateRequestSchema.parse(request);
  return postJson(`${base}/v1/simulate`, payload, (value) => simulateResponseSchema.parse(value));
}
