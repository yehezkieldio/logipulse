import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { loadConfig } from "@logipulse/config";
import { telemetryLogs } from "./schema/telemetry-logs";

const config = loadConfig();

const pool = new Pool({
  connectionString: config.DATABASE_URL
});

export const db = drizzle(pool, {
  schema: {
    telemetryLogs
  }
});
