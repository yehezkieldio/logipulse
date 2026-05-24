import { Elysia } from "elysia";
import { getPipelineHealth } from "../services/pipeline-health-service";

export const pipelineHealthRoute = new Elysia().get("/v1/pipeline-health", () => getPipelineHealth());
