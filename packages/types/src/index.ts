import { z } from "zod";

export const serviceStatusSchema = z.enum(["ready", "degraded", "unavailable", "unknown", "starting"]);
export const dependencyStatusSchema = z.enum(["ready", "degraded", "unavailable", "unknown"]);

export const telemetryRowSchema = z.object({
  id: z.string().uuid(),
  truckId: z.string().min(1),
  shipmentId: z.string().nullable(),
  routeId: z.string().nullable(),
  recordedAt: z.string().datetime(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  speedMph: z.number().min(0),
  fuelLevelPct: z.number().min(0).max(100),
  engineTempC: z.number().nullable(),
  odometerMiles: z.number().min(0),
  eventType: z.string().min(1),
  status: z.string().min(1),
  createdAt: z.string().datetime()
});
export type TelemetryRow = z.infer<typeof telemetryRowSchema>;

export const telemetryStreamEventSchema = z.object({
  eventId: z.string().min(1),
  source: z.literal("postgres-cdc"),
  operation: z.enum(["insert", "update", "delete"]),
  lsn: z.string().min(1).optional(),
  streamVersion: z.literal(1),
  capturedAt: z.string().datetime(),
  row: telemetryRowSchema
}).strict();
export type TelemetryStreamEvent = z.infer<typeof telemetryStreamEventSchema>;

export const serviceProbeSchema = z.object({
  status: dependencyStatusSchema,
  message: z.string().optional(),
  latencyMs: z.number().optional()
});
export type ServiceProbe = z.infer<typeof serviceProbeSchema>;

export const healthResponseSchema = z.object({
  status: z.enum(["ready", "degraded", "starting"]),
  services: z.record(serviceProbeSchema),
  updatedAt: z.string().datetime()
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const pipelineHealthSchema = z.object({
  postgres: z.object({
    status: dependencyStatusSchema,
    logicalReplication: z.boolean(),
    publicationName: z.literal("logipulse_pub"),
    slotName: z.literal("logipulse_slot"),
    slotLagBytes: z.number().int().min(0).optional()
  }),
  cdc: z.object({
    status: dependencyStatusSchema,
    lastLsn: z.string().nullable(),
    lastEventTimestamp: z.string().datetime().nullable(),
    errorCount: z.number().int().min(0),
    lastError: z.string().nullable().optional()
  }),
  dragonfly: z.object({
    status: dependencyStatusSchema,
    streamName: z.literal("telemetry_stream"),
    streamLength: z.number().int().min(0),
    consumerGroup: z.literal("duckdb_syncers")
  }),
  duckdbSync: z.object({
    status: dependencyStatusSchema,
    lastProcessedStreamId: z.string().nullable(),
    hotDeltaCount: z.number().int().min(0),
    processedCount: z.number().int().min(0),
    failedCount: z.number().int().min(0),
    lastError: z.string().nullable().optional()
  }),
  minio: z.object({
    status: dependencyStatusSchema,
    bucketName: z.literal("analytics-cold-storage"),
    parquetObjectCount: z.number().int().min(0)
  }),
  updatedAt: z.string().datetime()
});
export type PipelineHealth = z.infer<typeof pipelineHealthSchema>;

const truckSummarySchema = z.object({
  truckId: z.string(),
  totalMilesDriven: z.number(),
  averageFuelLevel: z.number(),
  maxSpeedMph: z.number(),
  eventCount: z.number().int().min(0),
  latestTelemetryTimestamp: z.string().datetime().nullable(),
  status: z.string()
});

export const fleetAnalyticsSchema = z.object({
  totalMilesDriven: z.number(),
  averageFleetFuelLevel: z.number(),
  highSpeedAlertCount: z.number().int().min(0),
  activeTrucks: z.number().int().min(0),
  totalTelemetryEvents: z.number().int().min(0),
  latestTelemetryTimestamp: z.string().datetime().nullable(),
  coldRowCount: z.number().int().min(0),
  hotRowCount: z.number().int().min(0),
  perTruckSummary: z.array(truckSummarySchema),
  recentHighSpeedAlerts: z.array(telemetryRowSchema),
  recentTelemetry: z.array(telemetryRowSchema),
  pipeline: pipelineHealthSchema
});
export type FleetAnalytics = z.infer<typeof fleetAnalyticsSchema>;

export * from "./simulate";
