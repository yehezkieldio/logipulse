import duckdb from "duckdb";
import { loadConfig } from "@logipulse/config";
import { join } from "node:path";
import { tmpdir } from "node:os";

const DEFAULT_DUCKDB_PATH = join(tmpdir(), "logipulse-fleet.duckdb");

function safeRun(db: duckdb.Database, statement: string) {
  return new Promise<void>((resolve, reject) => {
    db.run(statement, (error: unknown) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function safeAll<T>(db: duckdb.Database, statement: string) {
  return new Promise<T[]>((resolve, reject) => {
    db.all(statement, (error: unknown, rows: unknown) => {
      if (error) reject(error);
      else resolve((rows as T[]) ?? []);
    });
  });
}

export interface DuckDBConnection {
  run(statement: string): Promise<void>;
  all<T>(statement: string): Promise<T[]>;
  close(): void;
}

export function createDuckDBConnection(databasePath = DEFAULT_DUCKDB_PATH): DuckDBConnection {
  const db = new duckdb.Database(databasePath);

  return {
    run(statement: string) {
      return safeRun(db, statement);
    },
    all<T>(statement: string) {
      return safeAll<T>(db, statement);
    },
    close() {
      db.close();
    }
  };
}

export async function createConfiguredDuckDBConnection() {
  const config = loadConfig();
  const db = createDuckDBConnection();
  const s3Endpoint = new URL(config.MINIO_HOST_ENDPOINT).host;

  await db.run("INSTALL httpfs");
  await db.run("LOAD httpfs");
  await db.run(`
    CREATE OR REPLACE SECRET logipulse_minio (
      TYPE s3,
      PROVIDER config,
      KEY_ID '${config.MINIO_ACCESS_KEY}',
      SECRET '${config.MINIO_SECRET_KEY}',
      REGION 'us-east-1',
      ENDPOINT '${s3Endpoint}',
      URL_STYLE 'path',
      USE_SSL false
    )
  `);

  return db;
}
