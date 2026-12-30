// Exercise new independent typed fixtures before pinning their source hashes.
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  typedFile,
  typedProfiles,
} from '../../examples/rosetta/priority/typed-inputs.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
  prepareChecked,
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
const engines = [javascriptEngine()];
if (process.env.UT_RUST) {
  engines.push(rustEngine(process.env.UT_RUST));
}
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const existing = new Set(entries(typedFile).map(({ pageid }) => pageid));
const wide = process.argv.includes('--wide');
const args = process.argv.slice(2).filter((arg) => arg !== '--wide');
const profiles = [...typedProfiles, 'fortran'];
const native = args
  .filter((arg) => arg.startsWith('--native='))
  .map((arg) => arg.slice(9));
const selected = new Set(
  args.filter((arg) => !arg.startsWith('--native=')).map(Number)
);
const survey = !selected.size;
if (
  native.some((id) => !profiles.includes(id)) ||
  (native.length && (survey || process.env.UT_TRANSLATION_ONLY === '1'))
) {
  throw new Error(
    'Native checks require known profiles, explicit page IDs and execution enabled'
  );
}
for (const { pageid, rows } of entries(controlledFile)) {
  if (survey ? existing.has(pageid) : !selected.delete(pageid)) {
    continue;
  }
  const test = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const observe = fixtureObserver();
  let stage;
  try {
    for (const id of profiles) {
      stage = id;
      test.sources[id] = typedSource(rows, id, wide);
    }
    for (const id of native) {
      stage = `native/${id}`;
      assertBehavior(observeProgram, test.sources[id], id, test.runs);
    }
    for (const engine of engines) {
      const reader = prepareChecked(engine, test, [], false, profiles);
      for (const id of profiles) {
        stage = `${engine.name}/${id}`;
        const js = checkedTranslation(
          reader,
          test.sources[id],
          id,
          'javascript'
        );
        assertBehavior(observe, js, 'javascript', test.runs);
      }
    }
    console.log('candidate', pageid);
  } catch (error) {
    if (!survey) {
      process.exitCode = 1;
    }
    console.error(
      pageid,
      stage,
      process.env.UT_TRACE === '1'
        ? error.message
        : error.message.split('\n')[0].slice(0, 140)
    );
  }
}
if (selected.size) {
  throw new Error(`Unknown controlled pages: ${[...selected].join(', ')}`);
}
