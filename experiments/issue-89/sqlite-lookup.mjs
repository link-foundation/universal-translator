// Opt-in execution probe for the scalar lookup and pair comparison lowering.
// Vary the alphabet independently of the catalog example and its output.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';

const translator = createTranslator();
const { source } = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/14298.json', import.meta.url),
    'utf8'
  )
);
const modified = source
  .slice(0, source.indexOf('console.log(greek('))
  .replace(
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
    'a😀cdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYa'
  )
  .replace('return -1;', 'return -3;');
for (const [functions, stdout] of [
  [modified, 'αβχς!Z\n'],
  [modified.replace('next % 26', '26'), 'αβκης!Z\n'],
]) {
  const input = `${functions}console.log(greek("a😀chs!Z"));\n`;
  const runs = [{ stdout }];
  assertBehavior(observeProgram, input, 'javascript', runs);
  for (const from of ['javascript', 'rust']) {
    const program =
      from === 'rust' ? translator.translate(input, 'javascript', from) : input;
    const query = translator.translate(program, from, 'sql');
    assertBehavior(observeProgram, query, 'sql', runs);
    assertBehavior(
      observeProgram,
      translator.translate(query, 'sql', 'javascript'),
      'javascript',
      runs
    );
    console.log(from, 'SQLite and readback verified', JSON.stringify(stdout));
  }
}
