// Check candidate priority sources independently against the pinned observations.
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const pages = new Set(entries(typedFile).map(({ pageid }) => pageid));
const engines = [javascriptEngine()];
if (process.env.UT_RUST) {
  engines.push(rustEngine(process.env.UT_RUST));
}
const [profile, ...ids] = process.argv.slice(2);
if (!Object.hasOwn(profiles, profile)) {
  throw new Error('Expected a fixture profile');
}
const { render, reviewed } = profiles[profile];
const selected = ids.length ? ids.map(Number) : reviewed;
if (
  !selected.length ||
  new Set(selected).size !== selected.length ||
  selected.some((id) => !pages.has(id))
) {
  throw new Error('Expected distinct IDs from the typed manifest');
}
let passed = 0;
for (const { pageid, rows } of entries(controlledFile)) {
  if (!selected.includes(pageid)) {
    continue;
  }
  const { runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  let stage = 'recipe';
  try {
    const source = render(rows);
    stage = 'read';
    for (const engine of engines) {
      const js = checkedTranslation(engine, source, profile, 'javascript');
      assertBehavior(observeProgram, js, 'javascript', runs);
    }
    stage = 'native';
    assertBehavior(observeProgram, source, profile, runs);
    console.log('ok', pageid);
    passed++;
  } catch (error) {
    process.exitCode = 1;
    console.error(stage, pageid, error.message.split('\n')[0].slice(0, 180));
  }
}
console.log('Verified', passed);
if (passed !== selected.length) {
  process.exitCode = 1;
}
