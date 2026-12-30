// bun --smol experiments/issue-89/path-recipes.mjs lean --native
import assert from 'node:assert/strict';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const profile = process.argv[2];
const { render } = readbackProfiles[profile] ?? profiles[profile];
const samples = new Set([
  252, 326, 475, 476, 477, 478, 479, 7456, 7796, 7993, 8068, 8307, 10192, 10265,
  11404,
]);
// Rattle also supplies its own stdin implementation. Check both spellings
// against empty input, embedded NULs and supplementary characters.
if (profile === 'rattle') {
  for (const page of [955, 9350, 12142]) {
    samples.add(page);
  }
}
const engine = process.env.UT_RUST
  ? rustEngine(process.env.UT_RUST)
  : javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows, revision } = JSON.parse(line);
  if (!samples.delete(pageid)) {
    continue;
  }
  const before = JSON.stringify(rows);
  try {
    const source = render(rows);
    assert.equal(JSON.stringify(rows), before);
    const test = JSON.parse(
      readFileSync(new URL(`${pageid}.json`, base), 'utf8')
    );
    assert.equal(test.revision, revision);
    const js = checkedTranslation(engine, source, profile, 'javascript');
    const emitted = checkedTranslation(
      engine,
      test.source,
      'javascript',
      profile
    );
    const back = checkedTranslation(engine, emitted, profile, 'javascript');
    assertBehavior(fixtureObserver(), back, 'javascript', test.runs);
    assertBehavior(fixtureObserver(), js, 'javascript', test.runs);
    if (process.argv.includes('--native')) {
      assertBehavior(observeProgram, source, profile, test.runs);
      assertBehavior(observeProgram, emitted, profile, test.runs);
      console.log('native', profile, pageid);
    }
    console.log('ok', pageid);
  } catch (e) {
    console.error(pageid, e.stack.slice(0, 600));
    process.exitCode = 1;
  }
}
assert.equal(samples.size, 0);
