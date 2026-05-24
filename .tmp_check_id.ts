import { listParquetObjects } from './packages/object-storage/src/index';
import { loadConfig } from './packages/config/src/index';
import { createConfiguredDuckDBConnection } from './packages/duckdb/src/client';

const config = loadConfig();
const objs = await listParquetObjects(config.MINIO_BUCKET);
console.log('objects', objs.length);
const objectKey = [...objs].sort((a, b) => (a.Key ?? '').localeCompare(b.Key ?? '')).pop()?.Key;
if (!objectKey) throw new Error('no object');
const db = await createConfiguredDuckDBConnection({ readOnly: true });
try {
  const path = `s3://${config.MINIO_BUCKET}/${objectKey}`;
  const rows = await db.all(`SELECT id, typeof(id) as id_type, length(id) as id_len FROM read_parquet('${path}') LIMIT 5`);
  console.log('path', path);
  console.log('rows', rows);

  const bad = await db.all(`SELECT id, typeof(id) as id_type FROM read_parquet('${path}') WHERE id IS NOT NULL AND NOT id ~ '^[0-9a-fA-F-]{36}$' LIMIT 20`);
  console.log('bad len', bad.length);
  console.log('bad sample', bad.slice(0, 10));

  const types = await db.all(`SELECT typeof(id) AS id_type, COUNT(*) AS c FROM read_parquet('${path}') GROUP BY typeof(id)`);
  console.log('types', types);
} finally {
  db.close();
}
