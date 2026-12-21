// Check independently supplied Python edition programs, then execute each
// JavaScript translation and compare the recursive model and native output.
import { readFile } from 'node:fs/promises';
import {
  editionFile,
  editionInputs,
  pythonEditions,
} from '../../examples/rosetta/priority/python-editions.mjs';
import {
  javascriptEngine,
  verifySource,
  assertBehavior,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const engine = javascriptEngine();
const [selection = 'all', ...pages] = process.argv.slice(2);
const profiles = selection === 'all' ? pythonEditions : selection.split(',');
if (profiles.some((id) => !pythonEditions.includes(id))) {
  throw new Error('Expected a Python edition');
}
let passed = 0;
let failed = 0;
for (const line of (await readFile(editionFile, 'utf8'))
  .trimEnd()
  .split('\n')) {
  const recipe = JSON.parse(line);
  const { pageid } = recipe;
  if (pages.length && !pages.includes(String(pageid))) {
    continue;
  }
  const test = JSON.parse(
    await readFile(
      new URL(`./${pageid}.json`, new URL('../', editionFile)),
      'utf8'
    )
  );
  Object.assign(test.sources, editionInputs(test, recipe));
  for (const id of profiles) {
    for (const stage of ['native', 'readback']) {
      try {
        if (stage === 'native') {
          assertBehavior(observeProgram, test.sources[id], id, test.runs);
        } else {
          verifySource(test, id, engine);
        }
        passed++;
      } catch (error) {
        console.log(
          pageid,
          id,
          stage,
          JSON.stringify(error.message).slice(0, 320)
        );
        failed++;
        process.exitCode = 1;
      }
    }
  }
  if ((passed + failed) % 400 === 0) {
    console.error({ pageid, passed, failed });
  }
}
if (!passed && !failed) {
  throw new Error('No matching programs');
}
console.log({ passed, failed });
