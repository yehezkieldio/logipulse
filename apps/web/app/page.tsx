import { DashboardShell } from "../components/dashboard-shell";
import { getFleetAnalytics, getHealth } from "../lib/api";
import type { FleetAnalytics, HealthResponse } from "@logipulse/types";

export default async function HomePage() {
  let health: HealthResponse;
  let analytics: FleetAnalytics;
  try {
    health = await getHealth();
    analytics = await getFleetAnalytics();
  } catch (error) {
    return (
      <main style={{ padding: "24px", fontFamily: "sans-serif" }}>
        <h1>Logipulse Dashboard</h1>
        <p>Unable to reach API health endpoint.</p>
        <pre>{String(error)}</pre>
      </main>
    );
  }

  return <DashboardShell initialFleetAnalytics={analytics} initialHealth={health} />;
}
