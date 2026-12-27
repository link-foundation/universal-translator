// bun --smol experiments/issue-89/sql-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const line = (value) => [[0, 'print-line', { value }]];
assert.throws(
  () => sqlSource(line(['read-character', {}])),
  /Unsupported SQL/u
);
assert.throws(() => sqlSource(line(['number', '0; SELECT 42'])), /number/u);
assert.throws(() => sqlSource(line(['name', 'missing'])), /binding/u);
assert.throws(() => sqlSource(line(['number', '0.1'])), /fixed point/u);
assert.equal(sqlSource(line(['text', "isn't"])), "SELECT 'isn''t';\n");

// Keep the acceptance boundary explicit. A newly supported recipe must
// pass both executions before joining the reviewed inputs.
const pages = new Set([
  245, 272, 403, 451, 552, 1216, 1667, 2301, 2312, 2330, 3171, 5351, 6131, 6667,
  7032, 7194, 7361, 7414, 7434, 7921, 10848, 14299, 22236,
]);
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
let count = 0;
for await (const record of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(record);
  if (!pages.delete(pageid)) {
    assert.throws(() => sqlSource(rows), /Unsupported SQL/u, String(pageid));
    continue;
  }
  const before = JSON.stringify(rows);
  const sql = sqlSource(rows);
  assert.equal(JSON.stringify(rows), before);
  if (pageid === 1216) {
    assert.match(sql, /json_extract\(/u);
  }
  if (pageid === 5351) {
    assert.match(sql, /CASE WHEN/u);
  }
  if (pageid === 14299) {
    assert.match(sql, /WITH RECURSIVE/u);
    assert.equal(sql.match(/json_array\(/gu)?.length, 1);
  }
  if (pageid === 7921) {
    assert.match(sql, /json_set\(/u);
  }
  const js = checkedTranslation(engine, sql, 'sql', 'javascript');
  const { runs } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  assertBehavior(observeProgram, js, 'javascript', runs);
  assertBehavior(observeProgram, sql, 'sql', runs);
  count += runs.length;
}
assert.equal(pages.size, 0);
console.log(`Verified ${count} pinned SQL runs on JavaScript and SQLite`);
