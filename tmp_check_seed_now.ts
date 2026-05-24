import { generateTelemetryRows } from './packages/telemetry/src/generator.ts';
const seed = 1779624635;
const row = generateTelemetryRows({seed, truckCount:1, eventsPerTruck:1})[0];
console.log(seed, row.id);
