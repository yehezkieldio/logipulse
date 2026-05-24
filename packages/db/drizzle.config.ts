import { loadConfig } from "@logipulse/config";
import { defineConfig } from "drizzle-kit";

const config = loadConfig();

export default defineConfig({
  out: "./src/migrations",
  schema: "./src/schema/*",
  dialect: "postgresql",
  dbCredentials: {
    url: config.DATABASE_URL
  }
});
