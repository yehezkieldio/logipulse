import { rm, readFile, writeFile } from "node:fs/promises";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createDuckDBConnection } from "./client";
import { type TelemetryRow } from "@logipulse/types";

export async function writeTelemetrySnapshotParquet(rows: TelemetryRow[]): Promise<Uint8Array> {
  const tempRoot = mkdtempSync(join(tmpdir(), "logipulse-seed-"));
  const jsonPath = join(tempRoot, `${randomUUID()}.jsonl`);
  const parquetPath = join(tempRoot, `${randomUUID()}.parquet`);
  const dbPath = join(tempRoot, "seed.duckdb");

  try {
    const jsonLines = rows.map((row) => JSON.stringify(row)).join("\n");
    await writeFile(jsonPath, jsonLines, "utf8");
    const db = createDuckDBConnection(dbPath);
    try {
      await db.run("DROP TABLE IF EXISTS telemetry_seed");
      await db.run(`
        CREATE TABLE telemetry_seed (
          id TEXT,
          truckId TEXT NOT NULL,
          shipmentId TEXT,
          routeId TEXT,
          recordedAt TIMESTAMP WITH TIME ZONE NOT NULL,
          latitude DOUBLE,
          longitude DOUBLE,
          speedMph DOUBLE NOT NULL,
          fuelLevelPct DOUBLE NOT NULL,
          engineTempC DOUBLE,
          odometerMiles DOUBLE NOT NULL,
          eventType TEXT NOT NULL,
          status TEXT NOT NULL,
          createdAt TIMESTAMP WITH TIME ZONE NOT NULL
        )
      `);
      await db.run(`INSERT INTO telemetry_seed SELECT * FROM read_json_auto('${jsonPath.replace(/'/g, "''")}')`);
      await db.run(`COPY telemetry_seed TO '${parquetPath.replace(/'/g, "''")}' (FORMAT PARQUET)`);
      const result = await readFile(parquetPath);
      return result;
    } finally {
      db.close();
    }
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}
