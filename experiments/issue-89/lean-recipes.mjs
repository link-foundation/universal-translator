// bun --smol experiments/issue-89/lean-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import { leanSource } from '../../examples/rosetta/priority/recipe-lean.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const output = (value) => [[0, 'print-line', { value }]];
assert.match(
  leanSource(output(['read-character', {}])),
  /IO\.println \(← CommonLibrary\.readCharacter \(\)\)/u
);
assert.throws(
  () => leanSource([[0, 'for', { last: ['number', '3'] }]]),
  /inclusive range/u
);
assert.throws(() => leanSource(output(['name', 'unknown'])), /identifier/u);
assert.match(
  leanSource(output(['number', '9223372036854775807'])),
  /9223372036854775807 : Int/u
);
assert.throws(
  () => leanSource(output(['number', '9223372036854775808'])),
  /64-bit range/u
);
const excluded = new Set(readbackProfiles.lean.excluded);
const samples = new Set([
  252, 326, 475, 476, 477, 478, 479, 7456, 7796, 7993, 8068, 8307, 10192, 10265,
  11404, 955, 2023, 2190, 4426, 6102, 6114, 6833, 8013, 9350, 12142, 1658, 2221,
  117, 245, 250, 272, 401, 402, 722, 783, 796, 1392, 1917, 6715, 7117, 1982,
  1548, 1557, 11603, 10591, 6667, 7361, 7434, 10163, 22236,
]);
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (excluded.delete(pageid)) {
    assert.throws(() => leanSource(rows), /Unsupported/u, String(pageid));
  }
  if (!samples.delete(pageid)) {
    continue;
  }
  const before = JSON.stringify(rows);
  const source = leanSource(rows);
  assert.equal(JSON.stringify(rows), before);
  if (pageid === 272) {
    assert.doesNotMatch(source, /return default/u);
  }
  if (pageid === 402) {
    assert.match(source, /let text\d+ : String := "0123456789"/u);
  }
  if (pageid === 722) {
    assert.match(source, /Array\.push/u);
  }
  if (pageid === 1917) {
    assert.match(source, /fun \(var\d+ : Int\) =>/u);
  }
  if (pageid === 796) {
    assert.doesNotMatch(source, /\+ "/u);
  }
  const { runs } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  const js = checkedTranslation(engine, source, 'lean', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', runs);
}
assert.equal(samples.size, 0);
assert.equal(excluded.size, 0);
