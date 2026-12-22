import { describe, expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../../../js/src/translator.js';
import { execute } from '../src/execution-runtime.js';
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
    expect(preferred.backend).toBe('wasm');
    expect(preferred.code).toContain('(module');
    expect(preferred.output).toBe('42\n');
    const selected = await execute({ ...input, mode: 'javascript' });
    expect(selected.code).toContain('console.log');
    expect(selected.output).toBe(preferred.output);
  });

  it('falls back for unsupported math but respects a forced backend', async () => {
    const input = request('console.log(Math.sin(1));');
    const result = await execute(input);
    expect(result.backend).toBe('javascript');
    expect(Math.abs(Number(result.output) - Math.sin(1)) < 1e-12).toBe(true);
    expect((await execute({ ...input, mode: 'wasm' })).error).toContain('wasm');
  });

  it('keeps guest JS isolated and reports both errors for invalid input', async () => {
    const language = 'javascript';
    const result = await execute({
      language,
      source:
        'console.log(typeof fetch, typeof self, typeof process, typeof indexedDB);',
    });
    expect(result.output).toBe('undefined undefined undefined undefined\n');
    const invalid = await execute({ language, source: 'console.log(1 + );' });
    expect(invalid.error).toContain('wasm:');
    expect(invalid.error).toContain('javascript:');
  });

  it('encodes printed SVG for use as an image', async () => {
    const result = await execute(request('console.log("<svg></svg>");'));
    expect(result.image).toBe(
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
    expect(terminated).toBe(true);
    worker.onmessage({ data: { output: 'late' } });
    expect(results.length).toBe(1);
    expect(results[0].error).toContain('5 ms');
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
    expect(results.length).toBe(0);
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
    expect(result.image).toBe('data:image/png,pixels');
    expect(calls).toEqual([[1, 2, 30, 40]]);
  } finally {
    [globalThis.OffscreenCanvas, globalThis.FileReaderSync] = previous;
  }
});
