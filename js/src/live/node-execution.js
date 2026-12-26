import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';

function startWorker(workerData) {
  const script = workerData.task
    ? './node-translation-worker.js'
    : './node-execution-worker.js';
  return new Worker(new URL(script, import.meta.url), {
    workerData,
    execArgv: [],
    resourceLimits: {
      maxOldGenerationSizeMb: 96,
      maxYoungGenerationSizeMb: 16,
    },
  });
}

// Keep the deadline outside the worker. Await termination even for a
// successful run so a caller can safely reuse its concurrency slot.
export async function runWorker(
  data,
  { timeoutMs, signal, progress, createWorker = startWorker }
) {
  const label = data.task ? 'Translation' : 'Execution';
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2147483647
  ) {
    throw new Error('Invalid worker timeout');
  }
  if (signal?.aborted) {
    throw new Error(`${label} cancelled`);
  }
  const worker = createWorker(data);
  let timer;
  let cancel;
  try {
    return await new Promise((resolve, reject) => {
      cancel = () => reject(new Error(`${label} cancelled`));
      signal?.addEventListener('abort', cancel, { once: true });
      timer = setTimeout(
        () => reject(new Error(`${label} timed out after ${timeoutMs} ms`)),
        timeoutMs
      );
      worker.on('message', ({ running, ...message }) => {
        if (running) {
          progress(message);
        } else {
          resolve(message);
        }
      });
      worker.once('error', reject);
      worker.once('exit', (code) =>
        reject(new Error(`${label} worker exited (${code})`))
      );
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
    await worker.terminate();
  }
}

export async function runProgram(
  {
    program,
    source,
    language,
    demoInput,
    mode = 'meta',
    timeoutMs = 10000,
    signal,
  },
  createWorker
) {
  const started = performance.now();
  let current = {
    backend: mode === 'javascript' ? mode : 'wasm',
    output: '',
    code: '',
  };
  try {
    if (!['meta', 'wasm', 'javascript'].includes(mode)) {
      throw new Error('Unknown execution mode');
    }
    current = await runWorker(
      { program, source, language, demoInput, mode },
      {
        timeoutMs,
        signal,
        createWorker,
        progress: (message) => {
          current = message;
        },
      }
    );
  } catch (error) {
    current = { ...current, error: error.message };
  }
  return { ...current, elapsedMs: Math.round(performance.now() - started) };
}
