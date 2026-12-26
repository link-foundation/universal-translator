import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import {
  createTranslator,
  checkEquivalence,
  machineTargetIds,
} from '../src/index.js';
import { execute } from '../src/live/execution-runtime.js';

const translator = createTranslator();
for (const [task, output] of [
  ['sockets', 'hé\nokay\n'],
  ['concurrent-computing', '42\n22\n'],
]) {
  const source = readFileSync(
    new URL(
      `../../examples/programs/objects-and-concurrency/${task}.py`,
      import.meta.url
    ),
    'utf8'
  );
  for (const to of [...machineTargetIds, 'swift', 'd', 'nim', 'dart']) {
    it(`${task} round trips via ${to}`, () => {
      expect(
        checkEquivalence(translator, { source, from: 'python', to }).equivalent
      ).toBe(true);
    });
  }
  it(`${task} executes in isolated WebAssembly`, async () => {
    const result = await execute({
      program: translator.toMeta(source, 'python'),
      language: 'python',
      mode: 'wasm',
    });
    expect(result.error).toBe(undefined);
    expect(result.output).toBe(output);
  });
  if (task === 'concurrent-computing') {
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
  }
}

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
