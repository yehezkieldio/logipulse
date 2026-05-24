import { z } from "zod";

export const simulateRequestSchema = z
  .object({
    truckCount: z.number().int().min(1).max(100).default(10),
    eventsPerTruck: z.number().int().min(1).max(100).default(5),
    seed: z.number().int().optional()
  })
  .strict();
export type SimulateRequest = z.infer<typeof simulateRequestSchema>;

export const simulateResponseSchema = z
  .object({
    accepted: z.literal(true),
    insertedCount: z.number().int().min(0),
    requestedAt: z.string().datetime()
  })
  .strict();
export type SimulateResponse = z.infer<typeof simulateResponseSchema>;

export const simulateErrorSchema = z
  .object({
    error: z.string(),
    message: z.string(),
    details: z.record(z.unknown()).optional()
  })
  .strict();
export type SimulateError = z.infer<typeof simulateErrorSchema>;
