import type { FleetAnalytics, HealthResponse } from "@logipulse/types";
import { DashboardClient } from "./dashboard-client";

export function DashboardShell({
  initialFleetAnalytics,
  initialHealth
}: {
  initialFleetAnalytics: FleetAnalytics;
  initialHealth: HealthResponse;
}) {
  return (
    <main style={{ padding: "20px", fontFamily: "Arial, sans-serif", maxWidth: "1100px" }}>
      <header style={{ marginBottom: "18px" }}>
        <h1 style={{ margin: "0 0 4px", fontSize: "28px", fontWeight: 700 }}>
          Logipulse Fleet Telemetry
        </h1>
        <p style={{ margin: 0, color: "#475569" }}>Local real-time fleet analytics demo</p>
      </header>
      <DashboardClient initialFleetAnalytics={initialFleetAnalytics} initialHealth={initialHealth} />
    </main>
  );
}
