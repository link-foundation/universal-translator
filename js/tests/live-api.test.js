import { describe, expect, it } from 'test-anywhere';
import { execFileSync } from 'node:child_process';
import { runCli } from '../../bin/universal-translator.js';
import { executeProgram, translateLive, simplify } from '../src/index.js';

// Deno lacks worker_threads resource limits. Use the same Node companion
// as Rust there, and exercise the library in-process on Node and Bun.
function bridge(command, request) {
  return JSON.parse(
    execFileSync('node', ['js/src/live/bridge.js', command], {
      input: JSON.stringify(request),
      encoding: 'utf8',
    })
  );
}

const live = (request) =>
  typeof Deno === 'undefined'
    ? translateLive(request)
    : bridge('live', request);

async function cli(args, input) {
  if (typeof Deno !== 'undefined') {
    return execFileSync('node', ['bin/universal-translator.js', ...args], {
      input,
      encoding: 'utf8',
    });
  }
  let output;
  const code = await runCli(args, {
    read: () => input,
    write: (text) => {
      output = text;
    },
  });
  expect(code).toBe(0);
  return output;
}

describe('live translation outside the editor', () => {
  it('keeps the input, missing operand, line ownership and nested meta view', async () => {
    const source = 'console.log(1 + );';
    const result = await live({ source, execute: false });
    expect(result.left).toBe(source);
    expect(result.detected).toBe('javascript');
    expect(result.right.trim()).toBe('print(1 + )');
    expect(result.output).toBe(result.right);
    expect(result.lineMap).toEqual([[0, 0]]);
    expect(result.views[0].meta).toContain('right\n                missing');
    expect(result.views[0].program).toBe(undefined);
    expect(result.results).toEqual([]);
  });

  it('keeps both empty panes and skips execution', async () => {
    const pair = await live({ source: '\r\n', reverse: true });
    expect(pair.output).toBe('\r\n');
    expect(pair.complete).toBe(true);
    expect(pair.results.map(({ output }) => output)).toEqual(['', '']);
  });

  it('maps a contextual selection in either direction by byte offset', async () => {
    const request = {
      source: '// Leap year in JavaScript',
      to: 'perl',
      execute: false,
    };
    const left = await live({
      ...request,
      selection: { side: 'left', start: 16, end: 26 },
    });
    expect(left.selection).toEqual({
      side: 'right',
      ranges: [{ start: 15, end: 19 }],
      lines: [0, 0],
      exact: true,
    });
    const right = bridge('live', {
      ...request,
      selection: { side: 'right', start: 15, end: 19 },
    });
    expect(right.selection.ranges).toEqual([{ start: 16, end: 26 }]);
  });

  it('executes both readings of a reverse edit through the CLI', async () => {
    const request = { source: 'print(42)', reverse: true };
    const pair = JSON.parse(await cli(['live', '-'], JSON.stringify(request)));
    expect(pair.left.trim()).toBe('console.log(42);');
    expect(pair.right).toBe(request.source);
    expect(
      pair.results.map(({ backend, output }) => [backend, output])
    ).toEqual([
      ['wasm', '42\n'],
      ['wasm', '42\n'],
    ]);
  });

  it('uses the requested backend and captures an SVG', async () => {
    const result = JSON.parse(
      await cli(
        [
          'execute',
          'python',
          '-',
          '--backend',
          'javascript',
          '--timeout-ms',
          '10000',
        ],
        'print("<svg></svg>")'
      )
    );
    expect(result.backend).toBe('javascript');
    expect(result.code).toContain('console.log');
    expect(result.image).toContain('data:image/svg+xml');
  });

  it('keeps simplification separate from translation and execution', async () => {
    expect(await cli(['simplify', 'sql'], 'WHERE ok AND true')).toBe(
      'WHERE ok'
    );
    expect(simplify('{ name, email }', 'graphql')).toBe('{name email}');
  });

  it('rejects invalid limits before starting workers', async () => {
    let message;
    try {
      await executeProgram({ source: 'print(1)', timeoutMs: 0 });
    } catch (error) {
      message = error.message;
    }
    expect(message).toContain('timeoutMs');
  });
});
