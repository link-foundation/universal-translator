import { itNative, translationOnly } from './translation-only.js';
import { describe, expect, it } from 'test-anywhere';
import { EventEmitter } from 'node:events';
import { createGrammarTranslator } from '../src/translator.js';
import { runProgram } from '../src/live/node-execution.js';

const javascript = { language: 'javascript', mode: 'javascript' };

describe('headless execution', () => {
  it('prefers WebAssembly and renders the same SVG via JavaScript', async () => {
    const source = 'print("<svg></svg>")';
    const language = 'python';
    const { program } = createGrammarTranslator().parseFragment(
      source,
      language
    );
    if (translationOnly) {
      return;
    }
    const input = { program, source, language };
    const wasm = await runProgram(input);
    expect(wasm.backend).toBe('wasm');
    expect(wasm.output).toBe('<svg></svg>\n');
    expect(wasm.code).toContain('(module');
    expect(wasm.image).toContain('data:image/svg+xml;charset=utf-8,%3Csvg');
    expect(wasm.elapsedMs >= 0).toBe(true);
    const js = await runProgram({ ...input, mode: 'javascript' });
    expect(js.code).toContain('console.log');
    expect(js.image).toBe(wasm.image);
    expect(js.output).toBe(wasm.output);
  });

  itNative('falls back to isolated JavaScript and captures a PNG', async () => {
    const result = await runProgram({
      language: 'javascript',
      source: `
        console.log(typeof process, typeof fetch, typeof require, typeof Buffer);
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "red";
        ctx.fillRect(1, 2, 4, 5);
      `,
    });
    expect(result.backend).toBe('javascript');
    expect(result.output).toBe('undefined undefined undefined undefined\n');
    expect(result.image).toContain('data:image/png;base64,iVBORw0KGgo');
  });

  it('limits console output and rejects invalid settings', async () => {
    if (!translationOnly) {
      const result = await runProgram({
        ...javascript,
        source: 'console.log("a".repeat(262145));',
      });
      expect(result.error).toContain('Output limit exceeded');
    }
    expect((await runProgram({ timeoutMs: 0 })).error).toContain('timeout');
    expect((await runProgram({ mode: 'missing' })).error).toContain('mode');
  });

  it('terminates on timeout, cancellation, worker errors and early exit', async () => {
    for (const reason of ['timed out', 'cancelled', 'failed', 'exited']) {
      const controller = new AbortController();
      let terminated = false;
      const worker = new EventEmitter();
      worker.terminate = () => {
        terminated = true;
      };
      const pending = runProgram(
        { signal: controller.signal, timeoutMs: 10 },
        () => worker
      );
      worker.emit('message', {
        running: true,
        backend: 'wasm',
        code: 'pending',
        output: '',
      });
      if (reason === 'cancelled') {
        controller.abort();
      } else if (reason === 'failed') {
        worker.emit('error', new Error(reason));
      } else if (reason === 'exited') {
        worker.emit('exit', 1);
      }
      const result = await pending;
      expect(result.error).toContain(reason);
      expect(result.code).toBe('pending');
      expect(terminated).toBe(true);
    }
  });
});
