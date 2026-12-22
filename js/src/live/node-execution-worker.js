import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';
import { execute } from './execution-runtime.js';

// The native module is only loaded when a program actually draws. No
// native canvas or Node capabilities are passed to guest JavaScript.
const load = createRequire(import.meta.url);
function createCanvas(width, height) {
  return load('@napi-rs/canvas').createCanvas(width, height);
}

if (parentPort && workerData) {
  const result = await execute(
    workerData,
    (current) => parentPort.postMessage({ ...current, running: true }),
    createCanvas
  );
  parentPort.postMessage(result);
}
