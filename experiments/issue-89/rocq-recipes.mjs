// bun --smol experiments/issue-89/rocq-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { rocqSource } from '../../examples/rosetta/priority/recipe-rocq.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

assert.throws(
  () => rocqSource([[0, 'for', { last: ['number', '5'] }]]),
  /Unsupported Rocq inclusive range/u
);
assert.match(
  rocqSource([[0, 'print-line', { value: ['read-character', {}] }]]),
  /HostIO\.read_character tt/u
);
const samples = new Set([
  955, 1990, 2023, 2190, 4426, 6102, 6114, 6833, 8013, 9350, 12142, 1658, 2221,
  377, 1392, 7030, 7713, 8196, 11752, 11907, 12953, 13300, 14324, 18559, 18606,
  117, 245, 250, 272, 401, 402, 722, 783, 796, 1917, 5351, 6667, 7029, 7361,
  7434, 9712, 10163, 10475, 12451, 13607, 13614, 14139, 18610, 21051, 22236,
]);
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows, revision } = JSON.parse(line);
  if (!samples.delete(pageid)) {
    continue;
  }
  const before = JSON.stringify(rows);
  try {
    const source = rocqSource(rows);
    assert.equal(JSON.stringify(rows), before);
    const test = JSON.parse(
      readFileSync(new URL(`${pageid}.json`, base), 'utf8')
    );
    assert.equal(test.revision, revision);
    const js = checkedTranslation(engine, source, 'rocq', 'javascript');
    assertBehavior(fixtureObserver(), js, 'javascript', test.runs);
    if (
      [377, 1990, 8013, 9350, 13607, 13614].includes(pageid) &&
      process.argv.includes('--native')
    ) {
      assertBehavior(observeProgram, source, 'rocq', test.runs);
      console.log('native rocq', pageid);
    }
    console.log('ok', pageid);
  } catch (e) {
    console.error(pageid, e.stack.slice(0, 600));
    process.exitCode = 1;
  }
}
assert.equal(samples.size, 0);
