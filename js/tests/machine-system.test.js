import { itNative, translationOnly } from './translation-only.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import {
  createTranslator,
  checkEquivalence,
  machineTargetIds,
} from '../src/index.js';
import { execute } from '../src/live/execution-runtime.js';

const translator = createTranslator();
function concurrencyExample(task) {
  return readFileSync(
    new URL(
      `../../examples/programs/objects-and-concurrency/${task}.py`,
      import.meta.url
    ),
    'utf8'
  );
}

for (const [task, output] of [
  ['sockets', 'hé\nokay\n'],
  ['concurrent-computing', '42\n22\n'],
]) {
  const source = concurrencyExample(task);
  for (const to of [
    ...machineTargetIds,
    'swift',
    'd',
    'nim',
    'dart',
    'ada',
    'pascal',
    'zig',
    'lean',
    'rocq',
  ]) {
    it(`${task} round trips via ${to}`, () => {
      expect(
        checkEquivalence(translator, { source, from: 'python', to }).equivalent
      ).toBe(true);
    });
  }
  itNative(`${task} executes in isolated WebAssembly`, async () => {
    const result = await execute({
      program: translator.toMeta(source, 'python'),
      language: 'python',
      mode: 'wasm',
    });
    expect(result.error).toBe(undefined);
    expect(result.output).toBe(output);
  });
}

describe('machine worker validation', () => {
  const source = concurrencyExample('concurrent-computing');
  it('rejects a tampered worker dispatcher', () => {
    const wat = translator.translate(source, 'python', 'wat');
    expect(() =>
      translator.toMeta(wat.replace('i64.const 0', 'i64.const 99'), 'wat')
    ).toThrow(/worker dispatch/u);
  });
  it('rejects worker host calls', () => {
    expect(() =>
      translator.translate(
        source.replace('return 6', 'print(1)\n    return 6'),
        'python',
        'wat'
      )
    ).toThrow(/Machine workers/u);
  });
});

it('checks Dart awaits throughout the helper chain', () => {
  const code = readFileSync(
    new URL(
      '../../examples/programs/translated/sockets/sockets.dart',
      import.meta.url
    ),
    'utf8'
  );
  expect(() =>
    translator.toMeta(code.replace('await tcpSend', 'tcpSend'), 'dart')
  ).toThrow();
});

// wat2wasm examples/programs/translated/concurrent-computing/concurrent-computing.wat -o examples/programs/binary/wasm-workers.wasm
it('reconstructs checked worker references from compiled WebAssembly', async () => {
  const input = readFileSync(
    new URL('../../examples/programs/binary/wasm-workers.wasm', import.meta.url)
  );
  const program = translator.toMetaWasm(input);
  if (!translationOnly) {
    const result = await execute({
      program,
      language: 'wat',
      mode: 'wasm',
    });
    expect(result.error).toBe(undefined);
    expect(result.output).toBe('42\n22\n');
  }
  const tag = input.indexOf(new Uint8Array([0x20, 0, 0x42, 1, 0x52]));
  expect(tag >= 0).toBe(true);
  input[tag + 3] = 0;
  expect(() => translator.toMetaWasm(input)).toThrow(/worker dispatcher/u);
});
