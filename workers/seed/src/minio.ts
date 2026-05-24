import { createHash } from "node:crypto";
import { loadConfig } from "@logipulse/config";
import { uploadParquetObject } from "@logipulse/object-storage";

export function getWeekKey(date: Date) {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const weekYear = utc.getUTCFullYear();
  const weekStart = new Date(Date.UTC(weekYear, 0, 1));
  const weekNumber = Math.ceil(((utc.getTime() - weekStart.getTime()) / 86400000 + 1) / 7);
  const label = `${weekYear}-W${weekNumber.toString().padStart(2, "0")}`;
  return {
    year: weekYear,
    weekNumber,
    label,
    objectKey: `snapshots/week=${label}/telemetry.parquet`
  };
}

export function previousWeekReferenceDate(from = new Date()) {
  const utc = new Date(from);
  utc.setUTCDate(utc.getUTCDate() - 7);
  return utc;
}

export async function uploadSeedSnapshot(objectKey: string, body: Uint8Array) {
  const config = loadConfig();
  const checksum = createHash("sha256").update(body).digest("hex");
  await uploadParquetObject(objectKey, body, config.MINIO_BUCKET);
  return {
    bucket: config.MINIO_BUCKET,
    objectKey,
    checksum
  };
}
