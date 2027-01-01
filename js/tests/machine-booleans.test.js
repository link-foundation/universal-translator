import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine.js';
import { checkEquivalence } from '../src/translation/equivalence.js';

const translator = createGrammarTranslator();
const literals = `const flag = true;
console.log(flag === false);
console.log(flag !== true);
console.log(true === flag);
console.log(false !== flag);
console.log(flag && false);
console.log(flag || true);
console.log(!flag);
console.log(0 === 1);
console.log(1 !== 0);`;

const parameters = [
  'function bit(enabled) {',
  '  if (enabled) { return 1; }',
  '  return 0;',
  '}',
  'const on = true;',
  'const off = false;',
  'console.log(bit(on));',
  'console.log(bit(off));',
  'console.log(bit(!on));',
  'console.log(bit(!off));',
  'console.log(bit(true));',
  'console.log(bit(false));',
].join('\n');

const forwarded = [
  'function echo(value) { console.log(7); return value; }',
  'function pass(value) { return echo(value); }',
  'const result = pass(false) && echo(true);',
  'if (result) { console.log(1); }',
].join('\n');

const nested = [
  'function probe(x) { console.log(x); return x > 0; }',
  'if ((probe(1) || (probe(2) && probe(3))) && probe(4)) { console.log(5); }',
  'if (((probe(6) && probe(7)) || (probe(8) && probe(9))) && probe(10)) { console.log(11); }',
].join('\n');

const shortCircuit = [
  'function probe() { console.log(44); return 1 < 2; }',
  'if (false && probe()) { console.log(0); }',
  'if (true || probe()) { console.log(1); }',
  'const flag = true;',
  'if (flag === false) { console.log(2); }',
  'if (flag !== false) { console.log(3); }',
].join('\n');

describe('Boolean operands in machine branches', () => {
  for (const to of machineTargetIds) {
    it(`keeps literal comparisons distinct from numeric and implicit truth tests in ${to}`, () => {
      for (const source of [
        literals,
        shortCircuit,
        parameters,
        forwarded,
        nested,
      ]) {
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
        });
        expect(result.differences).toEqual([]);
        expect(result.equivalent).toBe(true);
      }
    });
  }

  it('keeps a reassigned Boolean slot even with the private spelling', () => {
    const source = 'let flag = true; flag = false; console.log(flag);';
    const written = translator.translate(source, 'javascript', 'jvm');
    const altered = written.replace(' is flag J', ' is utid_bool0 J');
    expect(altered).not.toBe(written);
    const read = translator.toMeta(altered, 'jvm');
    expect(read.main.statements.map(({ kind }) => kind)).toEqual([
      'Declaration',
      'Assignment',
      'Print',
    ]);
    expect(read.main.statements[2].value.kind).toBe('Name');
  });
});

// This assembled Jasmin program prints false then true on the JVM.
it('reads typed JVM Boolean value joins and rejects a changed false arm', () => {
  const bytes = readFileSync(
    new URL('../../rust/tests/fixtures/jvm/boolean.class', import.meta.url)
  );
  const source =
    'const flag = true; console.log(flag === false); console.log(flag || false);';
  expect(translator.translateJvmClass(bytes, 'javascript')).toBe(
    translator.translate(source, 'javascript', 'javascript')
  );
  const branch = bytes.indexOf(
    globalThis.Buffer.from([0xa7, 0, 6, 0x14, 0, 4])
  );
  expect(branch).toBeGreaterThan(0);
  bytes[branch + 5] = 2;
  expect(() => translator.toMetaJvmClass(bytes)).toThrow(
    /invalid typed Boolean join/u
  );
});

it('keeps discarded branch results, literals and initialized arrays in LLVM', () => {
  const source =
    'const x = 2; x === 0; [5, 3]; [1.5, 2.5]; 41; 0.25; console.log(x);';
  const llvm = translator.translate(source, 'javascript', 'llvm');
  expect(translator.translate(llvm, 'llvm', 'javascript')).toBe(
    translator.translate(source, 'javascript', 'javascript')
  );
});

it('refuses an LLVM freeze whose result is used as a value', () => {
  const llvm = translator
    .translate('console.log(41);', 'javascript', 'llvm')
    .replace('entry.0:', 'entry.0:\n  %kept = freeze i64 41')
    .replace('i64 41)', 'i64 %kept)');
  assert.throws(
    () => translator.translate(llvm, 'llvm', 'javascript'),
    /used freeze result/u
  );
});

for (const target of machineTargetIds) {
  it(`keeps isolated returns and discarded Boolean literals in ${target}`, () => {
    for (const source of [
      'function choose(x) { if (x < 2) { return false; } return true; }',
      'false; true; 0; 1;',
      'function stop() { return; }',
      'return;',
    ]) {
      const code = translator.translate(source, 'javascript', target);
      expect(translator.translate(code, target, 'javascript')).toBe(
        translator.translate(source, 'javascript', 'javascript')
      );
    }
  });
}
