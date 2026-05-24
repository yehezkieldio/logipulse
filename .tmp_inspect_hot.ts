import { createConfiguredDuckDBConnection } from './packages/duckdb/src/client';

const db = await createConfiguredDuckDBConnection({ readOnly: true });
try {
  const exists = await db.all<{ exists: number }>(`SELECT COUNT(*) AS exists FROM information_schema.tables WHERE table_schema='main' AND table_name='live_fleet_deltas'`);
  console.log('exists', exists[0]?.exists);
  const rows = await db.all(`PRAGMA table_info('live_fleet_deltas')`);
  console.log('table_info', rows);
  const sample = await db.all(`SELECT id, typeof(id) AS t FROM live_fleet_deltas LIMIT 10`);
  console.log('sample', sample);
  const bad = await db.all(`SELECT id, typeof(id) AS t FROM live_fleet_deltas WHERE id IS NOT NULL AND typeof(id) != 'VARCHAR' LIMIT 20`);
  console.log('non-varchar', bad.length, bad.slice(0,10));
  const badUuid = await db.all(`SELECT id, typeof(id) AS t FROM live_fleet_deltas WHERE id IS NOT NULL AND (typeof(id) != 'VARCHAR' OR NOT CAST(id AS VARCHAR) ~ '^[0-9a-fA-F-]{36}$') LIMIT 20`);
  console.log('bad uuid', badUuid.length, badUuid.slice(0,10));
} finally {
  db.close();
}
