import cors from "@elysiajs/cors";
import { loadConfig } from "@logipulse/config";
import { createLogger } from "@logipulse/logger";
import { Elysia } from "elysia";
import { healthRoute } from "./routes/health";
import { pipelineHealthRoute } from "./routes/pipeline-health";
import { fleetAnalyticsRoute } from "./routes/fleet-analytics";
import { simulateRoute } from "./routes/simulate";

const config = loadConfig();
const logger = createLogger("api");

export const app = new Elysia()
  .use(cors())
    .use(healthRoute)
    .use(pipelineHealthRoute)
    .use(fleetAnalyticsRoute)
    .use(simulateRoute)
  .onError(({ error, set }) => {
    logger.error("api.request_failed", { error });
    set.status = 500;
    return {
      error: "internal_error",
      message: error instanceof Error ? error.message : "internal_error"
    };
  });

if (import.meta.main) {
  app.listen(config.API_PORT);
  logger.info("api.started", { port: config.API_PORT });
}
