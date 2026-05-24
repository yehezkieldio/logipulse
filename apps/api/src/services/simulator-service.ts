import { z } from "zod";
import { runSimulation } from "@logipulse/simulator";
import {
  simulateRequestSchema,
  simulateResponseSchema,
  type SimulateRequest,
  type SimulateResponse
} from "@logipulse/types";

export class InvalidSimulationRequestError extends Error {
  public readonly issues: z.ZodIssue[];

  public constructor(issues: z.ZodIssue[]) {
    super("Invalid simulation request");
    this.name = "InvalidSimulationRequestError";
    this.issues = issues;
  }
}

export async function runSimulationRequest(payload: unknown): Promise<SimulateResponse> {
  const parsed = simulateRequestSchema.safeParse(payload);
  if (!parsed.success) {
    throw new InvalidSimulationRequestError(parsed.error.issues);
  }

  const result = await runSimulation(parsed.data);
  return simulateResponseSchema.parse(result);
}
