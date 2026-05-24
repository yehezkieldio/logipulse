import { Elysia } from "elysia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { simulateRoute } from "./simulate";

const runSimulationMock = vi.fn();

vi.mock("@logipulse/simulator", () => {
  return {
    runSimulation: runSimulationMock
  };
});

describe("POST /v1/simulate", () => {
  beforeEach(() => {
    runSimulationMock.mockReset();
  });

  it("accepts valid payload and returns 202", async () => {
    runSimulationMock.mockResolvedValue({
      accepted: true,
      insertedCount: 10,
      requestedAt: "2026-05-24T00:00:00.000Z"
    });

    const app = new Elysia().use(simulateRoute);
    const response = await app.handle(
      new Request("http://localhost:4000/v1/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ truckCount: 2, eventsPerTruck: 5, seed: 123 })
      })
    );
    const json = await response.json();

    expect(response.status).toBe(202);
    expect(runSimulationMock).toHaveBeenCalledWith({ truckCount: 2, eventsPerTruck: 5, seed: 123 });
    expect(json).toEqual({
      accepted: true,
      insertedCount: 10,
      requestedAt: "2026-05-24T00:00:00.000Z"
    });
  });

  it("returns 400 for invalid request", async () => {
    const app = new Elysia().use(simulateRoute);
    const response = await app.handle(
      new Request("http://localhost:4000/v1/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ truckCount: 0, eventsPerTruck: 5 })
      })
    );
    const json = await response.json();

    expect(response.status).toBe(400);
    expect(json.error).toBe("invalid_request");
    expect(runSimulationMock).not.toHaveBeenCalled();
  });

  it("returns 503 when simulation fails", async () => {
    runSimulationMock.mockRejectedValue(new Error("DB unavailable"));

    const app = new Elysia().use(simulateRoute);
    const response = await app.handle(
      new Request("http://localhost:4000/v1/simulate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ truckCount: 2, eventsPerTruck: 2 })
      })
    );
    const json = await response.json();

    expect(response.status).toBe(503);
    expect(json.error).toBe("simulation_unavailable");
    expect(json.message).toBe("DB unavailable");
  });
});
