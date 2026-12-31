// Check translation and readback on each affected program. Only execute
// the supplied small cases, keeping the large prime searches out of native runs.
import { readFileSync } from 'node:fs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const translator = createTranslator();
for (const page of [9984, 13774, 18762, 8047, 11717]) {
  const { source, runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
      'utf8'
    )
  );
  try {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'rocq',
    });
    if (!result.equivalent) {
      throw new Error(JSON.stringify(result.differences[0]));
    }
    console.log(page, 'read back');
    if (
      process.argv.includes('--execute') &&
      [9984, 8047, 11717].includes(page)
    ) {
      assertBehavior(observeProgram, result.translation, 'rocq', [
        runs[page === 11717 ? 1 : 0],
      ]);
      console.log(page, 'executed');
    }
  } catch (error) {
    process.exitCode = 1;
    console.error(page, error.message.slice(0, 650));
  }
}
