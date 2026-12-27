// bun --smol experiments/issue-89/agda-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { agdaSource } from '../../examples/rosetta/priority/recipe-agda.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const output = (value) => [[0, 'print-line', { value }]];
assert.throws(
  () => agdaSource(output(['read-character', {}])),
  /Unsupported Agda/u
);
assert.throws(
  () => agdaSource(output(['number', '9007199254740992'])),
  /Unsupported Agda number/u
);
assert.throws(
  () => agdaSource([[0, 'for', { last: ['number', '3'] }]]),
  /inclusive range/u
);
assert.match(agdaSource(output(['number', '-5'])), /integer \(negsuc 4\)/u);
assert.match(agdaSource(output(['number', '1e-7'])), /decimal 0\.0000001/u);
const excluded = new Set([
  252, 326, 475, 476, 477, 478, 479, 796, 955, 1658, 2023, 2190, 2221, 4426,
  6102, 6114, 6833, 7456, 7796, 7993, 8013, 8068, 8307, 9350, 10163, 10192,
  10265, 11404, 12142, 22236,
]);
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
let verified = 0;
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (excluded.delete(pageid)) {
    assert.throws(() => agdaSource(rows), /Unsupported Agda/u, String(pageid));
    continue;
  }
  const before = JSON.stringify(rows);
  const source = agdaSource(rows);
  assert.equal(JSON.stringify(rows), before, String(pageid));
  const js = checkedTranslation(engine, source, 'agda', 'javascript');
  const { runs } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  assertBehavior(fixtureObserver(), js, 'javascript', runs);
  verified++;
}
assert.equal(excluded.size, 0);
assert.equal(verified, 537);
console.log(`Verified ${verified} Agda recipe inputs`);
