CREATE TABLE "telemetry_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"truck_id" text NOT NULL,
	"shipment_id" text,
	"route_id" text,
	"recorded_at" timestamp with time zone NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"speed_mph" double precision NOT NULL,
	"fuel_level_pct" double precision NOT NULL,
	"engine_temp_c" double precision,
	"odometer_miles" double precision NOT NULL,
	"event_type" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "telemetry_logs_recorded_at_idx" ON "telemetry_logs" USING btree ("recorded_at");--> statement-breakpoint
CREATE INDEX "telemetry_logs_truck_id_idx" ON "telemetry_logs" USING btree ("truck_id");--> statement-breakpoint
CREATE INDEX "telemetry_logs_shipment_id_idx" ON "telemetry_logs" USING btree ("shipment_id");--> statement-breakpoint
CREATE INDEX "telemetry_logs_truck_recorded_at_idx" ON "telemetry_logs" USING btree ("truck_id","recorded_at");