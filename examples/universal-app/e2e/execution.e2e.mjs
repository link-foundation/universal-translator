import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createGrammarTranslator } from '../../../js/src/translator.js';
import { execute } from '../../../js/src/live/execution-runtime.js';
import { runExecution } from '../src/execution.js';

const translator = createGrammarTranslator();
function request(source, language = 'javascript') {
  return {
    source,
    language,
    program: translator.parseFragment(source, language).program,
  };
}

describe('execution', () => {
  it('runs the same Python meta program in WebAssembly and QuickJS', async () => {
    const input = request('print(6 * 7)', 'python');
    const preferred = await execute(input);
    assert.equal(preferred.backend, 'wasm');
    assert.ok(preferred.code.includes('(module'));
    assert.equal(preferred.output, '42\n');
    const selected = await execute({ ...input, mode: 'javascript' });
    assert.ok(selected.code.includes('console.log'));
    assert.equal(selected.output, preferred.output);
  });

  it('falls back for unsupported math but respects a forced backend', async () => {
    const input = request('console.log(Math.sin(1));');
    const result = await execute(input);
    assert.equal(result.backend, 'javascript');
    assert.equal(Math.abs(Number(result.output) - Math.sin(1)) < 1e-12, true);
    assert.ok(
      (await execute({ ...input, mode: 'wasm' })).error.includes('wasm')
    );
  });

  it('keeps guest JS isolated and reports both errors for invalid input', async () => {
    const language = 'javascript';
    const result = await execute({
      language,
      source:
        'console.log(typeof fetch, typeof self, typeof process, typeof indexedDB);',
    });
    assert.equal(result.output, 'undefined undefined undefined undefined\n');
    const invalid = await execute({ language, source: 'console.log(1 + );' });
    assert.ok(invalid.error.includes('wasm:'));
    assert.ok(invalid.error.includes('javascript:'));
  });

  it('encodes printed SVG for use as an image', async () => {
    const result = await execute(request('console.log("<svg></svg>");'));
    assert.equal(
      result.image,
      'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C%2Fsvg%3E%0A'
    );
  });

  it('terminates a stalled worker and ignores late replies', async () => {
    let terminated = false;
    const worker = {
      postMessage() {},
      terminate() {
        terminated = true;
      },
    };
    const results = [];
    await new Promise((resolve) => {
      runExecution(
        { timeoutMs: 5 },
        (result) => {
          results.push(result);
          resolve();
        },
        () => worker
      );
    });
    assert.equal(terminated, true);
    worker.onmessage({ data: { output: 'late' } });
    assert.equal(results.length, 1);
    assert.ok(results[0].error.includes('5 ms'));
  });

  it('discards cancelled work when an editor changes', () => {
    const worker = { postMessage() {}, terminate() {} };
    const results = [];
    const cancel = runExecution(
      {},
      (value) => results.push(value),
      () => worker
    );
    cancel();
    worker.onmessage({ data: { output: 'obsolete' } });
    assert.equal(results.length, 0);
  });
});

it('forwards only supported canvas calls to the worker canvas', async () => {
  const calls = [];
  const previous = [globalThis.OffscreenCanvas, globalThis.FileReaderSync];
  try {
    globalThis.OffscreenCanvas = class {
      getContext() {
        return { fillRect: (...args) => calls.push(args) };
      }
      convertToBlob() {
        return 'pixels';
      }
    };
    globalThis.FileReaderSync = class {
      readAsDataURL(blob) {
        return `data:image/png,${blob}`;
      }
    };
    const result = await execute(
      request('const ctx = canvas.getContext("2d");\nctx.fillRect(1,2,30,40);')
    );
    assert.equal(result.image, 'data:image/png,pixels');
    assert.deepEqual(calls, [[1, 2, 30, 40]]);
  } finally {
    [globalThis.OffscreenCanvas, globalThis.FileReaderSync] = previous;
  }
});

it('announces execution only after a worker starts and ignores cancelled progress', () => {
  const worker = { postMessage() {}, terminate() {} };
  let calls = 0;
  const cancel = runExecution(
    { onRunning: () => calls++ },
    () => assert.fail(),
    () => worker
  );
  assert.equal(calls, 0);
  worker.onmessage({ data: { running: true } });
  assert.equal(calls, 1);
  cancel();
  worker.onmessage({ data: { running: true } });
  assert.equal(calls, 1);
});
