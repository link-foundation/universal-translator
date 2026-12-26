// The generated dispatcher is restricted to local integer computations.
// Give each worker private Wasm memory and deny every host call.
import { workerData } from 'node:worker_threads';

const { bytes, tag, shared } = workerData;
const state = new Int32Array(shared);
try {
  const unavailable = () => {
    throw new Error('A WebAssembly worker cannot use host operations');
  };
  const module = new globalThis.WebAssembly.Module(bytes);
  const env = Object.fromEntries(
    globalThis.WebAssembly.Module.imports(module).map(({ name }) => [
      name,
      unavailable,
    ])
  );
  const instance = new globalThis.WebAssembly.Instance(module, { env });
  new BigInt64Array(shared)[1] = instance.exports.ut_worker_dispatch(tag);
  Atomics.store(state, 0, 1);
} catch {
  Atomics.store(state, 0, -1);
}
Atomics.notify(state, 0);
