import { Elysia } from "elysia";
import { getHealth } from "../services/health-service";

export const healthRoute = new Elysia().get("/health", () => getHealth());
