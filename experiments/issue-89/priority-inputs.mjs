// Check candidate priority sources independently against the pinned observations.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  prepareReadbacks,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const candidates = entries(controlledFile);
const engines = [javascriptEngine()];
if (process.env.UT_RUST) {
  engines.push(rustEngine(process.env.UT_RUST));
}
const [profile, ...ids] = process.argv.slice(2);
const readbackOnly = Object.hasOwn(readbackProfiles, profile);
if (readbackOnly === Object.hasOwn(profiles, profile)) {
  throw new Error('Expected a fixture profile');
}
const { render, excluded, reviewed, controlled } = readbackOnly
  ? readbackProfiles[profile]
  : profiles[profile];
const pages = new Set(
  (readbackOnly || controlled ? candidates : entries(typedFile)).map(
    ({ pageid }) => pageid
  )
);
const selected = ids.length
  ? ids.map(Number)
  : (reviewed ?? [...pages].filter((pageid) => !excluded.has(pageid)));
if (
  !selected.length ||
  new Set(selected).size !== selected.length ||
  selected.some((id) => !pages.has(id) || excluded?.has(id))
) {
  throw new Error('Expected distinct IDs covered by the fixture profile');
}
let passed = 0;
const started = performance.now();
console.log(`Checking ${selected.length} ${profile} inputs`);
const recipes = candidates.filter(({ pageid }) => selected.includes(pageid));
for (let index = 0; index < recipes.length; index += 16) {
  const chunk = recipes
    .slice(index, index + 16)
    .map(({ pageid, rows }) => ({ pageid, source: render(rows) }));
  const readers = engines.map((engine) =>
    prepareReadbacks(
      engine,
      profile,
      chunk.map((item) => item.source)
    )
  );
  for (const { pageid, source } of chunk) {
    const { runs } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    const observe = fixtureObserver();
    let stage = 'read';
    try {
      for (const engine of readers) {
        stage = engine.name;
        const js = checkedTranslation(engine, source, profile, 'javascript');
        assertBehavior(observe, js, 'javascript', runs);
      }
      if (!readbackOnly && process.env.UT_TRANSLATION_ONLY !== '1') {
        stage = 'native';
        if (
          process.env.UT_MACHINE_HOST_DIR &&
          ['jvm', 'cil'].includes(profile)
        ) {
          const { checkManaged } = await import('./managed-native.mjs');
          checkManaged(source, profile, runs, process.env.UT_MACHINE_HOST_DIR);
        } else if (
          process.env.X86_SYSROOT &&
          ['gas', 'nasm'].includes(profile)
        ) {
          const { checkX86 } = await import('./x86-native.mjs');
          checkX86(source, profile, runs, process.env.X86_SYSROOT);
        } else {
          assertBehavior(observeProgram, source, profile, runs);
        }
      }
      console.log('ok', profile, pageid);
      passed++;
    } catch (error) {
      process.exitCode = 1;
      console.error(
        profile,
        stage,
        pageid,
        process.env.ROSETTA_VERBOSE === '1'
          ? error.message.slice(0, 2000)
          : error.message.split('\n')[0].slice(0, 180)
      );
    }
  }
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(
  `Verified ${passed}/${selected.length} ${profile} inputs in ${seconds}s`
);
if (passed !== selected.length) {
  process.exitCode = 1;
}
