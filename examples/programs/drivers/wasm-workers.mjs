import { Worker } from 'node:worker_threads';

export function wasmWorkers(bytes) {
  const jobs = new Map();
  let next = 0n;
  return {
    thread_start(tag) {
      const shared = new globalThis.SharedArrayBuffer(16);
      const worker = new Worker(new URL('./wasm-worker.mjs', import.meta.url), {
        workerData: { bytes, tag, shared },
        execArgv: [],
      });
      jobs.set(++next, { worker, shared });
      return next;
    },
    thread_join(handle) {
      const job = jobs.get(handle);
      if (!job) {
        throw new Error('Invalid WebAssembly worker handle');
      }
      jobs.delete(handle);
      const state = new Int32Array(job.shared);
      Atomics.wait(state, 0, 0);
      if (Atomics.load(state, 0) !== 1) {
        throw new Error('WebAssembly worker failed');
      }
      return new BigInt64Array(job.shared)[1];
    },
  };
}
