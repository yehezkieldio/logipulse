import type { HealthResponse } from "@logipulse/types";
import { getPipelineHealth } from "./pipeline-health-service";

export async function getHealth(): Promise<HealthResponse> {
  const pipeline = await getPipelineHealth();
  const services = {
    postgres: { status: pipeline.postgres.status },
    dragonfly: { status: pipeline.dragonfly.status },
    minio: { status: pipeline.minio.status },
    duckdb: { status: "unknown" as const, message: "DuckDB analytics initializes on query." }
  };
  const statuses = Object.values(services).map((service) => service.status);
  return {
    status: statuses.every((status) => status === "ready") ? "ready" : "degraded",
    services,
    updatedAt: new Date().toISOString()
  };
}
