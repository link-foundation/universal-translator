/* global Worker */
export const translationOnly =
  import.meta.env?.VITE_UT_TRANSLATION_ONLY === '1';

// One dedicated worker per run. A timer inside the worker could never
// interrupt a tight loop in either engine.
function startWorker() {
  return new Worker(new URL('./execution-worker.js', import.meta.url), {
    type: 'module',
  });
}

// A callback in the first frame runs before painting. Wait for the next
// frame so the two updated editors can be painted before work starts.
export function afterPaint() {
  return new Promise((resolve) =>
    globalThis.requestAnimationFrame(() =>
      globalThis.requestAnimationFrame(() => resolve())
    )
  );
}

export function runExecution(
  { timeoutMs = 10000, mode = 'meta', onRunning, ...request },
  onResult,
  createWorker = startWorker
) {
  let worker;
  let timer;
  let active = true;
  let current = {
    backend: mode === 'javascript' ? mode : 'wasm',
    code: '',
    output: '',
  };
  function cancel() {
    active = false;
    clearTimeout(timer);
    worker?.terminate();
  }
  function finish(result) {
    if (active) {
      cancel();
      onResult(result);
    }
  }
  try {
    worker = createWorker();
    worker.onmessage = ({ data }) => {
      if (!active) {
        return;
      }
      if (data.running) {
        onRunning?.();
        current = data;
      } else {
        finish(data);
      }
    };
    worker.onerror = (event) =>
      finish({ ...current, error: event.message || 'Execution worker failed' });
    timer = setTimeout(
      () =>
        finish({
          ...current,
          error: `Execution timed out after ${timeoutMs} ms`,
        }),
      timeoutMs
    );
    worker.postMessage({ ...request, mode });
  } catch (error) {
    finish({ ...current, error: error.message });
  }
  return cancel;
}

export function sameOutput(a, b) {
  return (
    a.output === b.output &&
    a.image === b.image &&
    JSON.stringify(a.files) === JSON.stringify(b.files) &&
    a.error === b.error &&
    a.backend === b.backend
  );
}
