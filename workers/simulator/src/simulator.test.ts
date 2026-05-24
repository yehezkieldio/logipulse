import { describe, expect, it } from "vitest";
import { buildSimulationRows, runSimulation } from "./index";

describe("simulation rows", () => {
  it("builds deterministic rows for fixed input", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const rowsA = buildSimulationRows({
      truckCount: 2,
      eventsPerTruck: 4,
      seed: 100,
      now
    });
    const rowsB = buildSimulationRows({
      truckCount: 2,
      eventsPerTruck: 4,
      seed: 100,
      now
    });

    expect(rowsA).toHaveLength(8);
    expect(rowsA).toEqual(rowsB);
    expect(rowsA[0]).toMatchObject({ id: rowsB[0].id, truckId: "truck-001" });
  });

  it("uses mocked insert to avoid external DB dependencies", async () => {
    const insertedRows: unknown[] = [];
    const summary = await runSimulation(
      { truckCount: 3, eventsPerTruck: 2, seed: 555 },
      {
        now: new Date("2026-06-01T01:00:00.000Z"),
        insertRows: async (rows) => {
          insertedRows.push(...rows);
        }
      }
    );

    expect(summary).toEqual({
      accepted: true,
      insertedCount: 6,
      requestedAt: "2026-06-01T01:00:00.000Z"
    });
    expect(insertedRows).toHaveLength(6);
  });

  it("rejects invalid simulation request shapes", async () => {
    await expect(runSimulation({ truckCount: 0 })).rejects.toThrow("Invalid simulation request:");
  });
});
