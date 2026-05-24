import { runSimulation } from "./workers/simulator/src/index.ts";

runSimulation({ truckCount: 1, eventsPerTruck: 1, seed: 123 })
  .then((result) => {
    console.log("ok", JSON.stringify(result));
  })
  .catch((error) => {
    console.error("err", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
