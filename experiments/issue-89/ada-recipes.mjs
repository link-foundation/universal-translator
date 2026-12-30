// bun --smol experiments/issue-89/ada-recipes.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { adaSource } from '../../examples/rosetta/priority/recipe-ada.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const wide = (digits) => [[0, 'print-line', { value: ['number', digits] }]];
assert.match(adaSource(wide('9223372036854775807')), /9223372036854775807/u);
assert.throws(() => adaSource(wide('9223372036854775808')), /signed 64-bit/u);
assert.throws(
  () => adaSource([[0, 'for', { last: ['number', '4'] }]]),
  /inclusive Ada range/u
);
assert.throws(
  () => adaSource([[0, 'unknown', {}]]),
  /Unsupported Ada statement/u
);
const printText = (value) => adaSource([[0, 'print-line', { value }]]);
assert.match(printText(['text', 'a\nb']), /^with Ada\.Strings\.Unbounded;$/mu);
assert.match(
  printText(['join', { left: ['text', 'a'], right: ['text', 'b'] }]),
  /use Ada\.Strings\.Unbounded;/u
);
const samples = new Map([
  [117, /ut_scalar_length \(/u],
  [245, /access function/u],
  [722, /Write_File_Bytes \(/u],
  [796, /Long_Float/u],
  [1180, /GNAT\.IO\.Standard_Output/u],
  [1917, /ut_fn_bind \(ut_fn_eval\d+'Access/u],
  [2257, /Storage_Pool/u],
  [4709, /Common_Library\.Growing_Arrays/u],
  [6667, /utid_44_4f_47 :=/u],
  [7361, /Δ :=/u],
  [7373, /pos\d+ := ut_random_below \(2\);/u],
  [10163, /access procedure/u],
  [10805, /^with Ada\.Strings\.Unbounded;$/mu],
  [11933, /pos\d+ := ut_random_below \(20\);/u],
]);
const engine = javascriptEngine();
const observe = fixtureObserver();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows, revision, pythonSha256 } = JSON.parse(line);
  if (!samples.has(pageid)) {
    continue;
  }
  const page = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  assert.equal(page.revision, revision);
  assert.equal(
    createHash('sha256').update(page.sources.python).digest('hex'),
    pythonSha256
  );
  const expected = samples.get(pageid);
  samples.delete(pageid);
  const before = JSON.stringify(rows);
  const source = adaSource(rows);
  assert.equal(JSON.stringify(rows), before);
  assert.match(source, expected, String(pageid));
  const js = checkedTranslation(engine, source, 'ada', 'javascript');
  assertBehavior(observe, js, 'javascript', page.runs);
}
assert.equal(samples.size, 0);
