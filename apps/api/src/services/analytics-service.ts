import { readFleetAnalytics } from "@logipulse/duckdb";
import { getPipelineHealth } from "./pipeline-health-service";

export async function getFleetAnalytics() {
  const metrics = await readFleetAnalytics();
  const pipeline = await getPipelineHealth();
  return { ...metrics, pipeline };
}
