// bun --smol experiments/issue-89/agda-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import { agdaSource } from '../../examples/rosetta/priority/recipe-agda.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const output = (value) => [[0, 'print-line', { value }]];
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
const excluded = new Set(readbackProfiles.agda.excluded);
const engine = javascriptEngine();
const character = agdaSource(output(['read-character', {}]));
const reader = checkedTranslation(engine, character, 'agda', 'javascript');
assert.match(
  checkedTranslation(engine, reader, 'javascript', 'agda'),
  /\(readCharacter\)/u
);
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
assert.equal(verified, 567 - readbackProfiles.agda.excluded.size);
console.log(`Verified ${verified} Agda recipe inputs`);
