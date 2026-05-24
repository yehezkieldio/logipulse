import { readFleetAnalytics } from './packages/duckdb/src/index.ts';
import { runDuckdbSyncer } from './workers/duckdb-syncer/src/index.ts';

const BASE_API='http://localhost:4000';
const before = await readFleetAnalytics();
console.log('before', before.totalTelemetryEvents, before.hotRowCount);
const payload = {truckCount:1, eventsPerTruck:1, seed: Date.now()};
const simResp = await fetch(`${BASE_API}/v1/simulate`, {
  method:'POST',
  headers:{'content-type':'application/json'},
  body: JSON.stringify(payload)
});
console.log('sim', simResp.status, await simResp.text());
for (let i=0;i<6;i++) {
  await runDuckdbSyncer({pollTimeoutMs:250,batchSize:20,maxIterations:10});
  const after = await readFleetAnalytics();
  console.log('iter',i,after.totalTelemetryEvents, after.hotRowCount, 'deltaTotal', after.totalTelemetryEvents-before.totalTelemetryEvents, 'deltaHot', after.hotRowCount-before.hotRowCount);
  if (after.hotRowCount > before.hotRowCount) break;
}
