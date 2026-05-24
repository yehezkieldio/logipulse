import { z } from "zod";
import { tmpdir } from "node:os";
import { join } from "node:path";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url().default("postgres://logipulse:logipulse@localhost:5432/logipulse"),
  POSTGRES_PUBLICATION: z.string().min(1).default("logipulse_pub"),
  POSTGRES_REPLICATION_SLOT: z.string().min(1).default("logipulse_slot"),
  DRAGONFLY_URL: z.string().url().default("redis://localhost:6379"),
  TELEMETRY_STREAM_NAME: z.string().min(1).default("telemetry_stream"),
  DUCKDB_CONSUMER_GROUP: z.string().min(1).default("duckdb_syncers"),
  DUCKDB_CONSUMER_NAME: z.string().min(1).default("local-syncer-1"),
  MINIO_HOST_ENDPOINT: z.string().url().default("http://localhost:9000"),
  MINIO_CONTAINER_ENDPOINT: z.string().url().default("http://minio:9000"),
  MINIO_ACCESS_KEY: z.string().min(1).default("minioadmin"),
  MINIO_SECRET_KEY: z.string().min(1).default("minioadmin"),
  MINIO_BUCKET: z.string().min(1).default("analytics-cold-storage"),
  FLEET_HIGH_SPEED_THRESHOLD_MPH: z.coerce.number().positive().default(75),
  PIPELINE_HEALTH_PATH: z.string().min(1).default(join(tmpdir(), "logipulse-pipeline-health.json"))
});

export type LogipulseConfig = z.infer<typeof envSchema>;

export function loadConfig(input: NodeJS.ProcessEnv = process.env): LogipulseConfig {
  const parsed = envSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      JSON.stringify({
        event: "config.validation_failed",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message
        }))
      })
    );
  }
  return parsed.data;
}

export const config = loadConfig();
