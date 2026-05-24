import { createConfiguredDuckDBConnection } from './packages/duckdb/src/client.ts';
import { LIVE_FLEET_DELTAS_TABLE } from './packages/duckdb/src/live-deltas.ts';

const db = await createConfiguredDuckDBConnection({ readOnly: true });
const rows = await db.all<{stream_id:string,id:string}>(`SELECT stream_id,id FROM ${LIVE_FLEET_DELTAS_TABLE} WHERE stream_id='1779624477938-0' OR stream_id='1779624628094-0' OR stream_id='1779624663093-0'`);
console.log(rows);
const count = await db.all<{c:number}>(`SELECT COUNT(*) as c FROM ${LIVE_FLEET_DELTAS_TABLE}`);
console.log('count', count[0]?.c);
db.close();
