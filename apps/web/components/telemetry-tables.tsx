import type { TelemetryRow } from "@logipulse/types";
import { EmptyState } from "./empty-state";

function formatDate(value: string | null): string {
  if (!value) {
    return "n/a";
  }
  return new Date(value).toLocaleString();
}

function telemetryRows(events: TelemetryRow[]) {
  return events.map((event) => (
    <tr key={event.id}>
      <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.truckId}</td>
      <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.speedMph.toFixed(1)}</td>
      <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.fuelLevelPct.toFixed(1)}</td>
      <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
        {formatDate(event.recordedAt)}
      </td>
    </tr>
  ));
}

export function TelemetryTables({
  recentTelemetry,
  recentHighSpeedAlerts
}: {
  recentTelemetry: TelemetryRow[];
  recentHighSpeedAlerts: TelemetryRow[];
}) {
  return (
    <section style={{ display: "grid", gap: "16px", marginTop: "10px" }}>
      <article style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px" }}>
        <h3 style={{ margin: "0 0 10px" }}>Recent Telemetry</h3>
        {recentTelemetry.length === 0 ? (
          <EmptyState message="No telemetry rows yet." />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Truck</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Speed (mph)</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Fuel %</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Time</th>
                </tr>
              </thead>
              <tbody>{telemetryRows(recentTelemetry)}</tbody>
            </table>
          </div>
        )}
      </article>

      <article style={{ border: "1px solid #e2e8f0", borderRadius: "8px", padding: "12px" }}>
        <h3 style={{ margin: "0 0 10px" }}>Recent High-Speed Alerts</h3>
        {recentHighSpeedAlerts.length === 0 ? (
          <EmptyState message="No high-speed alerts." />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Truck</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Speed (mph)</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Event</th>
                  <th style={{ textAlign: "left", padding: "6px 8px" }}>Time</th>
                </tr>
              </thead>
              <tbody>
                {recentHighSpeedAlerts.map((event) => (
                  <tr key={event.id}>
                    <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.truckId}</td>
                    <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.speedMph.toFixed(1)}</td>
                    <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>{event.eventType}</td>
                    <td style={{ padding: "6px 8px", borderBottom: "1px solid #e2e8f0" }}>
                      {formatDate(event.recordedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}
