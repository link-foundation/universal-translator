import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';
import sum from '../../examples/rosetta/780.json' with { type: 'json' };

const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

const sumClass = readFileSync(
  new URL('../../examples/rosetta/sum-of-squares/Main.class', import.meta.url)
);
assert.equal(sumClass.toString('base64'), sum.binaries['jvm-class'][0]);
assertBehavior(observeProgram, sumClass, 'jvm-class', sum.runs);
console.log('PASS native JVM Sum of squares');
for (const engine of engines) {
  for (const target of ['javascript', 'python']) {
    const output = engine.binary(sumClass, 'jvm-class', target);
    engine.assertMeaning(sumClass, output, 'jvm-class', target);
    assertBehavior(observeProgram, output, target, sum.runs);
    console.log(`PASS ${engine.name} JVM Sum of squares to ${target}`);
  }
}
for (const [fixture, stdout] of [
  ['PrivateCalls', '11\ncafé\nelse\n🌍\n'],
  ['StringBuilders', '\ncafé\ncafé\ncafé🌍café🌍!\n'],
  ['RealArithmetic', '-4.375\n8.125\n-2.8125\n'],
  ['IntegerProducts', '-2147483648\n1\n0\n-2\n-63\n-51\n'],
  [
    'IntegerQuotients',
    '4\n-4\n-4\n4\n0\n-2147483648\n-2147483648\n-2147483647\n',
  ],
]) {
  const bytes = readFileSync(
    new URL(`../../examples/programs/binary/${fixture}.class`, import.meta.url)
  );
  const run = { stdout };
  const native = observeProgram(bytes, 'jvm-class', run);
  assert.equal(native.stdout, stdout);
  console.log(`PASS native JVM ${fixture}`);

  for (const engine of engines) {
    for (const target of ['javascript', 'python']) {
      const output = engine.binary(bytes, 'jvm-class', target);
      engine.assertMeaning(bytes, output, 'jvm-class', target);
      assert.equal(observeProgram(output, target, run).stdout, native.stdout);
      console.log(`PASS ${engine.name} JVM ${fixture} to ${target}`);
    }
  }
}
