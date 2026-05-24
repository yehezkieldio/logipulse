import { type FleetAnalytics } from "@logipulse/types";
import { readMergedAnalytics } from "./merged-analytics";
export async function readColdAnalytics(): Promise<FleetAnalytics> {
  const merged = await readMergedAnalytics();
  return {
    ...merged,
    hotRowCount: 0,
    pipeline: merged.pipeline
  };
}

export async function readFleetAnalytics(): Promise<FleetAnalytics> {
  const merged = await readMergedAnalytics();
  return merged;
}
