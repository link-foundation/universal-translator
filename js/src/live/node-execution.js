import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';

function startWorker(workerData) {
  return new Worker(new URL('./node-execution-worker.js', import.meta.url), {
    workerData,
    execArgv: [],
    resourceLimits: {
      maxOldGenerationSizeMb: 96,
      maxYoungGenerationSizeMb: 16,
    },
  });
}

// Keep the deadline outside both engines. Await termination even for a
// successful run so a caller can safely reuse its concurrency slot.
export async function runProgram(
  { program, source, language, mode = 'meta', timeoutMs = 10000, signal },
  createWorker = startWorker
) {
  const started = performance.now();
  let current = {
    backend: mode === 'javascript' ? mode : 'wasm',
    output: '',
    code: '',
  };
  let worker;
  let timer;
  let cancel;
  let result;
  try {
    if (
      !Number.isSafeInteger(timeoutMs) ||
      timeoutMs < 1 ||
      timeoutMs > 2147483647
    ) {
      throw new Error('Invalid execution timeout');
    }
    if (!['meta', 'wasm', 'javascript'].includes(mode)) {
      throw new Error('Unknown execution mode');
    }
    if (signal?.aborted) {
      throw new Error('Execution cancelled');
    }
    worker = createWorker({ program, source, language, mode });
    result = await new Promise((resolve) => {
      const fail = (error) => resolve({ ...current, error });
      cancel = () => fail('Execution cancelled');
      signal?.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(
        () => fail(`Execution timed out after ${timeoutMs} ms`),
        timeoutMs
      );
      worker.on('message', ({ running, ...message }) => {
        if (running) {
          current = message;
        } else {
          resolve(message);
        }
      });
      worker.once('error', (error) => fail(error.message));
      worker.once('exit', (code) => fail(`Execution worker exited (${code})`));
    });
  } catch (error) {
    result = { ...current, error: error.message };
  } finally {
    clearTimeout(timer);
    if (cancel) {
      signal?.removeEventListener('abort', cancel);
    }
    await worker?.terminate();
  }
  return { ...result, elapsedMs: Math.round(performance.now() - started) };
}
