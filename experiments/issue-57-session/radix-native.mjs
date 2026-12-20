// Exercise both operations together, with an independent BigInt oracle.
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const source = [];
const expected = [];
for (const [kind, name] of [
  ['ParseIntegerRadix', 'ut_parse_integer_radix'],
  ['FormatIntegerRadix', 'ut_format_integer_radix'],
]) {
  source.push(
    `// Universal Translator integer radix operation: ${name}`,
    runtime.javascript[kind].replaceAll('@NAME@', name)
  );
}

function print(expression, result) {
  source.push(`console.log(${expression});`);
  expected.push(result);
}

for (let base = 2; base <= 36; base++) {
  for (const sign of [-1n, 1n]) {
    const n = sign * BigInt(Number.MAX_SAFE_INTEGER);
    const digits = n.toString(base);
    const overflow = (n + sign).toString(base);
    const parse = (text) => `ut_parse_integer_radix("${text}", ${base})`;
    print(parse(digits.toUpperCase()), n.toString());
    print(parse(overflow), '0');
    print(`ut_format_integer_radix(${parse(digits)}, ${base})`, digits);
  }
}
const program = source.join('\n');
const engine = javascriptEngine();
for (const target of process.argv.slice(2)) {
  const native = engine.translate(program, 'javascript', target);
  engine.assertMeaning(program, native, 'javascript', target);
  assertBehavior(observeProgram, native, target, [
    { stdout: `${expected.join('\n')}\n` },
  ]);
  console.log(target, expected.length, 'signed radix boundary results matched');
}
