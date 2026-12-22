import { execute } from './execution-runtime.js';

globalThis.onmessage = async ({ data }) => {
  const result = await execute(data, (current) =>
    globalThis.postMessage({ ...current, running: true })
  );
  globalThis.postMessage(result);
};
