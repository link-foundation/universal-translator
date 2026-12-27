// Audit a candidate recipe writer before adding any digest to the manifest.
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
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
const pages = new Set(entries(typedFile).map(({ pageid }) => pageid));
const engine = javascriptEngine();
const language = process.argv[2];
const selected = process.argv.slice(3).map(Number);
let passed = 0;
for (const { pageid, rows } of entries(controlledFile)) {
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
    const source = typedSource(rows, language);
    const js = checkedTranslation(engine, source, language, 'javascript');
    assertBehavior(observeProgram, js, 'javascript', runs);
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
