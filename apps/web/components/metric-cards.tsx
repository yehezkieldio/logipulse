import type { FleetAnalytics } from "@logipulse/types";

function formatMetric(value: number): string {
  return value.toLocaleString(undefined, {
    maximumFractionDigits: 2
  });
}

export function MetricCards({ analytics }: { analytics: FleetAnalytics }) {
  const cards = [
    { label: "Total Miles Driven", value: formatMetric(analytics.totalMilesDriven) },
    {
      label: "Average Fuel Level",
      value: `${formatMetric(analytics.averageFleetFuelLevel)}%`
    },
    { label: "High-Speed Alerts", value: formatMetric(analytics.highSpeedAlertCount) },
    { label: "Active Trucks", value: formatMetric(analytics.activeTrucks) },
    {
      label: "Total Events",
      value: formatMetric(analytics.totalTelemetryEvents)
    },
    {
      label: "Cold / Hot Rows",
      value: `${analytics.coldRowCount.toLocaleString()} / ${analytics.hotRowCount.toLocaleString()}`
    }
  ];

  return (
    <section style={{ display: "grid", gap: "12px", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
      {cards.map((card) => (
        <article
          key={card.label}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: "8px",
            padding: "12px 14px",
            background: "#ffffff"
          }}
        >
          <p style={{ margin: 0, color: "#475569", fontSize: "12px", letterSpacing: 0 }}>{card.label}</p>
          <p style={{ margin: "8px 0 0", fontSize: "22px", fontWeight: 600 }}>{card.value}</p>
        </article>
      ))}
    </section>
  );
}
