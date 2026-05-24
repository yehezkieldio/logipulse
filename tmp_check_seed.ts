import { generateTelemetryRows } from './packages/telemetry/src/generator.ts';
const now = Math.floor(Date.now()/1000);
const row = generateTelemetryRows({ seed: now, truckCount:1, eventsPerTruck:1 })[0];
console.log(now,row.id);
