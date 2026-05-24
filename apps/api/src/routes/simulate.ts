import { Elysia } from "elysia";
import { InvalidSimulationRequestError, runSimulationRequest } from "../services/simulator-service";

export const simulateRoute = new Elysia().post("/v1/simulate", async ({ body, set }) => {
  try {
    const response = await runSimulationRequest(body);
    set.status = 202;
    return response;
  } catch (error) {
    if (error instanceof InvalidSimulationRequestError) {
      set.status = 400;
      return {
        error: "invalid_request",
        message: error.message,
        details: error.issues
      };
    }

    set.status = 503;
    return {
      error: "simulation_unavailable",
      message: error instanceof Error ? error.message : "Simulation service unavailable",
      details: {}
    };
  }
});
