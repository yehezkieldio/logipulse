import { describe, expect, it } from "vitest";
import { buildSeedWindow, runSeed } from "./index";

describe("seed window helpers", () => {
  it("computes deterministic previous week key", () => {
    const period = buildSeedWindow(new Date("2026-05-24T12:00:00.000Z"));
    expect(period.objectKey).toBe("snapshots/week=2026-W21/telemetry.parquet");
    expect(new Date(period.periodStart).toISOString()).toBe("2026-05-17T12:00:00.000Z");
    expect(new Date(period.periodEnd).toISOString()).toBe("2026-05-24T12:00:00.000Z");
  });
});

describe("seed runner", () => {
  it("returns deterministic summary in dry-run mode", async () => {
    const summary = await runSeed({ dryRun: true });
    expect(summary.rowCount).toBe(50_000);
    expect(summary.dryRun).toBe(true);
    expect(summary.objectKey).toMatch(/^snapshots\/week=/);
    expect(summary.checksum).toBe("");
    expect(summary.bucket).toBe("analytics-cold-storage");
  });
});
