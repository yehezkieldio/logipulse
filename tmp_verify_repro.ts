import { readFleetAnalytics } from './packages/duckdb/src/index.ts';
import { runDuckdbSyncer } from './workers/duckdb-syncer/src/index.ts';

const BASE_API='http://localhost:4000';
const before = await readFleetAnalytics();
const payload = {truckCount:1, eventsPerTruck:1, seed: Date.now()};
const sim = await fetch(`${BASE_API}/v1/simulate`, {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(payload)});
console.log('sim status', sim.status, await sim.text());
if (!sim.ok) process.exit(1);

let attempts = 0;
const attemptsMax = 8;
let after:any = null;
while (attempts < attemptsMax) {
  attempts += 1;
  await runDuckdbSyncer({pollTimeoutMs:250,batchSize:20,maxIterations:10});
  const metrics = await readFleetAnalytics();
  console.log('iter',attempts,'total',metrics.totalTelemetryEvents,'hot',metrics.hotRowCount);
  if (metrics.totalTelemetryEvents >= before.totalTelemetryEvents + 1) {
    after = metrics;
    break;
  }
}
if (!after) { console.log('no condition met'); process.exit(1); }
console.log('before',before.totalTelemetryEvents,before.hotRowCount);
console.log('after',after.totalTelemetryEvents,after.hotRowCount);
console.log('hot increase', after.hotRowCount-before.hotRowCount);
if (!(after.hotRowCount >= before.hotRowCount + 1)) {
  console.log('fail condition');
  process.exit(2);
}
console.log('pass');
