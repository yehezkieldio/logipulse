import duckdb from "duckdb";
import { loadConfig } from "@logipulse/config";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const DEFAULT_DUCKDB_PATH = join(tmpdir(), "logipulse-fleet.duckdb");
const DEFAULT_DUCKDB_ACCESS_MODE = duckdb.OPEN_READWRITE | duckdb.OPEN_CREATE;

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

export interface CreateDuckDBConnectionOptions {
  accessMode?: number;
}

export function createDuckDBConnection(
  databasePath = DEFAULT_DUCKDB_PATH,
  options: CreateDuckDBConnectionOptions = {}
): DuckDBConnection {
  const accessMode = options.accessMode ?? DEFAULT_DUCKDB_ACCESS_MODE;
  let db: duckdb.Database | null = null;
  const ready = new Promise<void>((resolve, reject) => {
    try {
      db = new duckdb.Database(databasePath, accessMode, (error: unknown) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    } catch (error) {
      reject(error);
    }
  });

  const withReadyDb = async () => {
    await ready;
    if (!db) {
      throw new Error("DuckDB connection was never initialized");
    }
    return db;
  };

  return {
    async run(statement: string) {
      const connection = await withReadyDb();
      return safeRun(connection, statement);
    },
    async all<T>(statement: string) {
      const connection = await withReadyDb();
      return safeAll<T>(connection, statement);
    },
    close() {
      if (db) {
        db.close();
      }
    }
  };
}

export interface CreateConfiguredDuckDBConnectionOptions {
  databasePath?: string;
  readOnly?: boolean;
}

function resolveDuckDBMode(path: string, requestedReadOnly: boolean) {
  if (requestedReadOnly && existsSync(path)) {
    return duckdb.OPEN_READONLY;
  }
  return DEFAULT_DUCKDB_ACCESS_MODE;
}

export async function createConfiguredDuckDBConnection(options: CreateConfiguredDuckDBConnectionOptions = {}) {
  const config = loadConfig();
  const databasePath = options.databasePath ?? DEFAULT_DUCKDB_PATH;
  const accessMode = resolveDuckDBMode(databasePath, options.readOnly ?? false);
  const db = createDuckDBConnection(databasePath, { accessMode });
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
