// bun --smol experiments/issue-89/rattle-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { rattleSource } from '../../examples/rosetta/priority/recipe-rattle.mjs';
import { createTranslator } from '../../js/src/index.js';

const output = (value) => [0, 'print-line', { value }];
const left = ['number', '5'];
const right = ['number', '2'];
const arithmetic = rattleSource([
  output(['integer-divide', { left, right }]),
  output(['divide', { left, right }]),
  [
    0,
    'declare',
    { name: ['name', 'var0'], value: ['number', '9223372036854775807'] },
  ],
  output(['name', 'var0']),
]);
assert.match(arithmetic, /\(5 \/ 2\)/u);
assert.match(arithmetic, /\(5 as f64\) \/ \(2 as f64\)/u);
assert.match(arithmetic, /var0: i64 = 9223372036854775807/u);
assert.equal(
  rattleSource([output(['text', '{}\n"\\\x01'])]),
  'fn main() {\n    println!("{}", "{}\\n\\"\\\\\\x01");\n}\n'
);
assert.throws(
  () => rattleSource([output(['number', '9223372036854775808'])]),
  /64-bit/u
);
assert.throws(
  () => rattleSource([[0, 'for', { last: left }]]),
  /inclusive range/u
);
assert.throws(() => rattleSource([output(['name', 'bad'])]), /identifier/u);

const reader = createTranslator();
const samples = new Map([
  [117, /ut_scalar_at\(&var1, var6\)/u],
  [245, /fn\(i64\) -> i64/u],
  [250, /format!\("\{\}\{\}"/u],
  [955, /use common_library::\{read_character\}/u],
  [1917, /return move \|var7\| var5\(var6\(var7\)\)/u],
  [2337, /let mut var1: Vec<i64> = inputvar1/u],
]);
const input = createReadStream(
  new URL('../../examples/rosetta/priority/controlled.jsonl', import.meta.url)
);
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (!samples.has(pageid)) {
    continue;
  }
  const before = JSON.stringify(rows);
  const source = rattleSource(rows);
  assert.equal(JSON.stringify(rows), before);
  assert.match(source, samples.get(pageid), String(pageid));
  // Check the callback spelling independently of the reader's function type support.
  if (![245, 1917].includes(pageid)) {
    assert.match(
      reader.translate(source, 'rattle', 'javascript'),
      /console\.log\(/u
    );
  }
  samples.delete(pageid);
  if (samples.size === 0) {
    break;
  }
}
assert.equal(samples.size, 0);
