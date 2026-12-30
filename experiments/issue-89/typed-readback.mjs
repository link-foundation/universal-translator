// Audit a candidate recipe writer before adding any digest to the manifest.
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { readbackProfiles } from '../../examples/rosetta/priority/readback-profiles.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const engine = javascriptEngine();
const language = process.argv[2];
const recipes = entries(controlledFile);
// Include excluded pages here so new capabilities surface during development.
const independent = Object.hasOwn(readbackProfiles, language);
const survey = process.argv.includes('--survey');
const typed = entries(typedFile);
const widths = new Map(typed.map(({ pageid, wide }) => [pageid, wide]));
const pages = new Set(
  (independent || survey ? recipes : typed).map(({ pageid }) => pageid)
);
const selected = process.argv
  .slice(3)
  .filter((id) => id !== '--survey')
  .map(Number);
let passed = 0;
for (const { pageid, rows } of recipes) {
  if (!pages.has(pageid) || (selected.length && !selected.includes(pageid))) {
    continue;
  }
  const { runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  try {
    const source = independent
      ? readbackProfiles[language].render(rows)
      : typedSource(rows, language, widths.get(pageid));
    const js = checkedTranslation(engine, source, language, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', runs);
    if (process.env.ROSETTA_VERBOSE) {
      console.log('ok', pageid);
    }
    passed++;
  } catch (error) {
    process.exitCode = 1;
    console.error(pageid, error.message.split('\n')[0].slice(0, 180));
  }
}
console.log('Verified', passed);
if (passed !== (selected.length || pages.size)) {
  process.exitCode = 1;
}
