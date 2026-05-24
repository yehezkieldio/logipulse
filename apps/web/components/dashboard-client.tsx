"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getFleetAnalytics, getHealth, triggerSimulation } from "../lib/api";
import type { FleetAnalytics, HealthResponse } from "@logipulse/types";
import { MetricCards } from "./metric-cards";
import { PipelineStatus } from "./pipeline-status";
import { TelemetryTables } from "./telemetry-tables";

const POLL_INTERVAL_MS = 750;

function formatLatest(value: string | null): string {
  if (!value) {
    return "n/a";
  }
  return new Date(value).toLocaleString();
}

export function DashboardClient({
  initialFleetAnalytics,
  initialHealth
}: {
  initialFleetAnalytics: FleetAnalytics;
  initialHealth: HealthResponse;
}) {
  const [fleetAnalytics, setFleetAnalytics] = useState(initialFleetAnalytics);
  const [health, setHealth] = useState(initialHealth);
  const [lastRefresh, setLastRefresh] = useState(new Date().toLocaleTimeString());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    if (!mounted.current) {
      return;
    }

    setIsRefreshing(true);
    try {
      const [nextHealth, nextAnalytics] = await Promise.all([getHealth(), getFleetAnalytics()]);
      if (!mounted.current) {
        return;
      }

      setHealth(nextHealth);
      setFleetAnalytics(nextAnalytics);
      setLastRefresh(new Date().toLocaleTimeString());
      setErrorMessage(null);
    } catch (error) {
      if (!mounted.current) {
        return;
      }
      setErrorMessage(error instanceof Error ? error.message : "Unable to refresh dashboard data.");
    } finally {
      if (mounted.current) {
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const tick = () => {
      void refresh();
      if (mounted.current) {
        timer.current = window.setTimeout(tick, POLL_INTERVAL_MS);
      }
    };

    mounted.current = true;
    tick();

    return () => {
      mounted.current = false;
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
      }
    };
  }, [refresh]);

  const handleSimulate = async () => {
    if (isSimulating) {
      return;
    }
    setIsSimulating(true);
    setErrorMessage(null);
    try {
      await triggerSimulation();
      await refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Simulation request failed.");
    } finally {
      setIsSimulating(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <section style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => void handleSimulate()}
          disabled={isSimulating}
          style={{
            background: isSimulating ? "#94a3b8" : "#0f172a",
            color: "#ffffff",
            border: "none",
            borderRadius: "8px",
            padding: "10px 14px",
            cursor: isSimulating ? "not-allowed" : "pointer",
            fontWeight: 600
          }}
        >
          {isSimulating ? "Simulating..." : "Simulate Truck Telemetry Pings"}
        </button>
        <div>
          <p style={{ margin: "2px 0", color: "#475569" }}>
            API Status: <strong>{health.status}</strong> (updated {formatLatest(health.updatedAt)})
          </p>
          <p style={{ margin: "2px 0", color: "#64748b" }}>
            Fleet refresh: {isRefreshing ? "updating" : "ready"} · Last updated {lastRefresh}
          </p>
        </div>
      </section>

      {errorMessage ? (
        <p style={{ margin: 0, padding: "10px", border: "1px solid #fecaca", background: "#fef2f2", color: "#b91c1c" }}>
          {errorMessage}
        </p>
      ) : null}

      <MetricCards analytics={fleetAnalytics} />
      <PipelineStatus health={fleetAnalytics.pipeline} />
      <TelemetryTables
        recentTelemetry={fleetAnalytics.recentTelemetry}
        recentHighSpeedAlerts={fleetAnalytics.recentHighSpeedAlerts}
      />
      <p style={{ marginTop: "0", color: "#64748b", fontSize: "12px" }}>
        Latest telemetry timestamp: {formatLatest(fleetAnalytics.latestTelemetryTimestamp)}
      </p>
    </div>
  );
}
