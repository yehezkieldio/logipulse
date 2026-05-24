import { readFleetAnalytics } from './packages/duckdb/src/index.ts';
readFleetAnalytics().then((m)=>{console.log(m.totalTelemetryEvents,m.hotRowCount,m.coldRowCount); process.exit(0);}).catch((e)=>{console.error(e);process.exit(1);});
