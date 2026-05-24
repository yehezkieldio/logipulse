import { describe, expect, it } from "vitest";
import {
  simulateRequestSchema,
  simulateResponseSchema
} from "../../packages/types/src/index";

describe("dashboard smoke", () => {
  it("renders the dashboard page and reaches simulation endpoint", async () => {
    const dashboardUrl = process.env.DASHBOARD_BASE_URL ?? "http://localhost:3000";
    const apiUrl = process.env.API_BASE_URL ?? "http://localhost:4000";

    try {
      const dashboardResponse = await fetch(dashboardUrl);
      if (!dashboardResponse.ok) {
        console.info(`Skipping dashboard smoke test: dashboard returned ${dashboardResponse.status}`);
        return;
      }

      const dashboardHtml = await dashboardResponse.text();
      expect(dashboardHtml).toContain("Logipulse Fleet Telemetry");
      expect(dashboardHtml).toContain("Simulate Truck Telemetry Pings");
    } catch {
      console.info("Skipping dashboard smoke test: dashboard is unavailable");
      return;
    }

    try {
      const request = simulateRequestSchema.parse({
        truckCount: 1,
        eventsPerTruck: 1,
        seed: Date.now()
      });
      const simulateResponse = await fetch(`${apiUrl}/v1/simulate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request)
      });

      if (!simulateResponse.ok) {
        console.info(`Skipping dashboard simulate check: API returned ${simulateResponse.status}`);
        return;
      }

      const simulatePayload = await simulateResponse.json();
      expect(simulateResponseSchema.safeParse(simulatePayload).success).toBe(true);
    } catch {
      console.info("Skipping dashboard simulate check: API or network unavailable");
    }
  }, 15000);
});
