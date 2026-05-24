import { Elysia } from "elysia";
import { getFleetAnalytics } from "../services/analytics-service";

export const fleetAnalyticsRoute = new Elysia().get("/v1/fleet-analytics", async () => {
  return getFleetAnalytics();
});
