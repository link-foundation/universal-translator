// bun --smol experiments/issue-89/crystal-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { crystalSource } from '../../examples/rosetta/priority/recipe-crystal.mjs';
import { createTranslator } from '../../js/src/index.js';

const number = (n) => ['number', String(n)];
const output = (value) => [0, 'print-line', { value }];
assert.equal(
  crystalSource([
    output(['integer-divide', { left: number(-5), right: number(2) }]),
  ]),
  'print((-5_i64 // 2_i64), "\\n")\n'
);
assert.equal(
  crystalSource([output(['text', '#{var0}'])]),
  'print("\\#{var0}", "\\n")\n'
);
assert.throws(() => crystalSource([output(number(1n << 63n))]), /Int64/u);
assert.match(
  crystalSource([output(['read-character', {}])]),
  /STDIN.read_char/u
);
assert.throws(
  () => crystalSource([output(['lambda', { parameters: ['params', []] }])]),
  /closure arity/u
);
assert.throws(
  () => crystalSource([output(['call', { callee: ['name', 'unknown'] }])]),
  /unknown/u
);
assert.throws(
  () => crystalSource([[0, 'for', { last: number(5) }]]),
  /inclusive range/u
);

const samples = new Map([
  [117, /ut_scalar_length\(var1\)/u],
  [250, /#\{var1\}/u],
  [272, /return -1_i64/u],
  [401, /ut_scalar_at\(/u],
  [722, /ut_write_file_bytes\("output.bin", var3\)/u],
  [955, /ut_read_character\(/u],
  [1658, /ut_format_integer_radix\(/u],
  [2221, /ut_parse_integer_radix\(/u],
  [1392, /while .*< 0_i64/u],
  [1557, /ut_write_file_bytes\("gray.ppm", var18\)/u],
]);
const reader = createTranslator();
const input = createReadStream(
  new URL('../../examples/rosetta/priority/controlled.jsonl', import.meta.url)
);
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (!samples.has(pageid)) {
    continue;
  }
  const source = crystalSource(rows);
  assert.match(source, samples.get(pageid), String(pageid));
  const js = reader.translate(source, 'crystal', 'javascript');
  assert.match(js, /console\.log\(|writeFileBytes\(/u);
  samples.delete(pageid);
  if (samples.size === 0) {
    break;
  }
}
assert.equal(samples.size, 0);
