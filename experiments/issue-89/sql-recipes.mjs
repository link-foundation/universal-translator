// bun --smol experiments/issue-89/sql-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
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
const translationOnly = process.env.UT_TRANSLATION_ONLY === '1';
const selected = new Set(process.argv.slice(2).map(Number));
const pages = new Set(selected.size ? selected : profiles.sql.reviewed);
const unexpected = [];
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
let count = 0;
for await (const record of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(record);
  if (selected.size && !selected.has(pageid)) {
    continue;
  }
  if (!pages.delete(pageid)) {
    // Some scripts render before the reader can prove the loop bounds.
    // Fail on unexpected parser errors or newly accepted, unreviewed pages.
    try {
      checkedTranslation(engine, sqlSource(rows), 'sql', 'javascript');
      unexpected.push(pageid);
    } catch (error) {
      assert.match(
        error.message,
        /Unsupported SQL recipe:|Unsupported recursive SQLite query:|^Unsupported array-append recipe$/u,
        String(pageid)
      );
    }
    continue;
  }
  const before = JSON.stringify(rows);
  const sql = sqlSource(rows);
  assert.equal(JSON.stringify(rows), before);
  if (pageid === 10529) {
    assert.match(sql, /json_set\(/u);
    // The physical capacity exceeds the logical length. Never read
    // unwritten cells or allow a nested loop to exceed the reservation.
    for (const edit of ['index', 'loop', 'step', 'alias']) {
      const changed = JSON.parse(before);
      const append = changed.findIndex(([, op]) => op === 'array-append');
      const producer = changed.find(([, op]) => op === 'for');
      const reverse = changed.findLastIndex(([, op]) => op === 'while');
      if (edit === 'index') {
        changed[reverse + 1][2].value[1].right[1].index = ['number', '23'];
      } else if (edit === 'loop') {
        changed[append - 1][1] = 'while';
      } else if (edit === 'step') {
        producer[2].step = ['number', '2'];
      } else {
        changed[append][2].value = [
          'length',
          { array: changed[append][2].array },
        ];
      }
      assert.throws(
        () => sqlSource(changed),
        /Unsupported array-append recipe/u
      );
    }
  }
  if (pageid === 7853) {
    // A table with a write cannot be folded into each lookup.
    const changed = JSON.parse(before);
    const { name } = changed.find(
      ([, kind, item]) =>
        kind === 'declare' && item.value[1] === '0123456789ABCDEF'
    )[2];
    changed.splice(
      changed.findIndex(([, kind]) => kind === 'return-value'),
      0,
      [1, 'assign', { name, value: ['text', 'digits'] }]
    );
    assert.throws(() => sqlSource(changed), /Unsupported SQL recipe/u);
  }
  if (pageid === 7988) {
    // Without the index guard the final carry reads the array at -1.
    const changed = JSON.parse(before);
    const loop = changed.find(
      ([, kind, item]) => kind === 'while' && item.condition[0] === 'and'
    )[2];
    loop.condition = loop.condition[1].right;
    assert.throws(() => sqlSource(changed), /Unsupported SQL recipe/u);
  }
  if ([1778, 5859, 13556, 18063].includes(pageid)) {
    assert.match(sql, /v_cell\d+ <> 0/u);
    assert.doesNotMatch(sql, /<> ''/u);
    assert.match(sql, /printf\('%s%s/u);
    if (pageid === 5859) {
      const changed = JSON.parse(before);
      const assignment = changed.find(
        ([, kind, item]) =>
          kind === 'assign' &&
          item.value[0] === 'join' &&
          item.value[1].left[0] === 'name' &&
          item.value[1].left[1] === item.name[1]
      );
      assignment[2].value[1].right = ['text', ''];
      assert.throws(() => sqlSource(changed), /string assignment/u);
    }
  }
  if ([657, 1390, 14340].includes(pageid)) {
    assert.match(sql, /WITH RECURSIVE/u);
    assert.match(sql, /CASE WHEN/u);
  }
  if ([9740, 9741].includes(pageid)) {
    assert.match(sql, /\|\|/u);
  }
  if ([889, 2337, 8727, 12964].includes(pageid)) {
    assert.match(sql, /json_set\(/u);
    assert.match(sql, /printf\('(?:%s)+', json_extract\(/u);
  }
  if (pageid === 12964) {
    assert.equal(sql.match(/printf\('%s%s%s', json_extract\(/gu)?.length, 3);
  }
  if (pageid === 8727) {
    const changed = JSON.parse(before);
    // The last loop traverses the result. A stride would skip values
    // and must not be mistaken for the contiguous projection.
    changed.findLast(([, kind]) => kind === 'for')[2].step = ['number', '2'];
    assert.throws(() => sqlSource(changed), /Unsupported SQL/u);
  }
  if ([6587, 6990, 11937, 22666].includes(pageid)) {
    assert.match(sql, /WITH RECURSIVE/u);
    assert.match(sql, /json_extract\(/u);
  }
  if ([402, 423, 1203, 7241, 8314, 9292, 10143].includes(pageid)) {
    assert.match(sql, /json_extract\(/u);
    assert.match(sql, /printf\('%s%s', v_cell\d+, '/u);
  }
  if (pageid === 423) {
    assert.match(sql, / = 127823\)/u);
    assert.match(sql, /, '🍏'\)/u);
  }
  if ([1090, 3847].includes(pageid)) {
    assert.match(sql, /printf\('%s%s', v_cell\d+, v_cell\d+\)/u);
  }
  if (pageid === 6636) {
    // The empty-string guard can use a presence flag only when all
    // elements of the action table contribute at least one character.
    const changed = JSON.parse(before);
    const actions = changed.find(
      ([, kind, item]) =>
        kind === 'declare' &&
        item.value[0] === 'array' &&
        item.value[1].elements[1][0][1] === 'Check power'
    );
    actions[2].value[1].elements[1][0][1] = '';
    assert.throws(() => sqlSource(changed), /string assignment/u);
  }
  if (pageid === 6587) {
    // The supplementary scalar occupies one cell in the input array.
    assert.match(sql, /\b127807\b/u);
  }
  if (pageid === 9920) {
    assert.match(sql, /zeroblob\(171 - 1\)/u);
    assert.match(sql, /json_set\(/u);
  }
  if (pageid === 14103) {
    assert.match(sql, /printf\('%s%s'/u);
  }
  if ([12579, 20632].includes(pageid)) {
    assert.ok(sql.match(/json_extract\(/gu).length > 14);
    assert.match(sql, /json_set\(/u);
  }
  if (pageid === 11503) {
    assert.equal(sql.match(/json_array\(/gu)?.length, 3);
  }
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
  if (pageid === 1917) {
    assert.match(sql, /v_cell\d+ \* v_cell\d+/u);
    const changed = JSON.parse(before);
    const factory = changed.find(([, kind]) => kind === 'declare');
    factory[2].value[1].arguments[1][0] = ['number', '4'];
    assert.throws(() => sqlSource(changed), /dynamic callback capture/u);
  }
  if (pageid === 10163) {
    assert.match(sql, /'ping'/u);
    assert.match(sql, /'pong'/u);
    const changed = JSON.parse(before);
    const callback = changed.find(
      ([, kind]) => kind === 'function-without-parameters'
    );
    callback[1] = 'function';
    callback[2].parameters = ['params', [['name', 'extra']]];
    assert.throws(() => sqlSource(changed), /argument count/u);
  }
  if (pageid === 7375) {
    assert.match(sql, /json_array_length\(v_cell\d+\) = 0/u);
    assert.match(sql, /json_array_length\(v_cell\d+\) <> 0/u);
    assert.match(sql, /json_array\(127823, 32, 97, 110, 100, 32, 127818\)/u);
    const changed = JSON.parse(before);
    changed.find(([, kind]) => kind === 'declare')[2].value = ['text', ' '];
    assert.throws(() => sqlSource(changed), /Unsupported SQL/u);
  }
  if (pageid === 10192) {
    assert.match(sql, /ut_list_directory\('\.'\)/u);
    assert.match(sql, /json_array_length\(v_slot\d+\)/u);
    const changed = JSON.parse(before);
    // A write to the source vector would invalidate the loop bound.
    const vector = changed[0][2];
    changed.push([1, 'assign', vector]);
    assert.throws(() => sqlSource(changed), /Unsupported SQL/u);
  }
  if (!translationOnly && pageid === 13766) {
    assertBehavior(observeProgram, sql, 'sql', [
      {
        files: { 'input.txt': 'one\0two\r\n\n🍏\r' },
        stdout: '🍏\r\n\none\0two\n',
      },
    ]);
  }
  const js = checkedTranslation(engine, sql, 'sql', 'javascript');
  if (translationOnly) {
    count++;
    continue;
  }
  const { runs } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  assertBehavior(observeProgram, js, 'javascript', runs);
  assertBehavior(observeProgram, sql, 'sql', runs);
  count += runs.length;
}
assert.equal(pages.size, 0);
assert.deepEqual(unexpected, []);
console.log(
  translationOnly
    ? `Verified ${count} SQL translations`
    : `Verified ${count} pinned SQL runs on JavaScript and SQLite`
);
