import { execute } from '../../../js/src/live/execution-runtime.js';

globalThis.onmessage = async ({ data }) => {
  const result = await execute(data, (current) =>
    globalThis.postMessage({ ...current, running: true })
  );
  globalThis.postMessage(result);
};
