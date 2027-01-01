// Recheck the original #20 and #22 reference programs without a native build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extensions } from '../../examples/programs/verify-native.mjs';
import { checkEquivalence, createTranslator } from '../../js/src/index.js';
import { grammarLanguageIds } from '../../js/src/formal/languages.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';

const translator = createTranslator();
const read = (path) =>
  readFileSync(
    new URL(`../../examples/programs/${path}`, import.meta.url),
    'utf8'
  );

function check(task, source, to) {
  const expected = read(`translated/${task}/${task}${extensions[to]}`);
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to,
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences.slice(0, 1)));
  assert.ok(result.translation === expected, 'changed golden');
}

for (const file of [
  'real-array',
  'temperature-conversion',
  'callables/higher-order-functions',
  'callables/function-composition',
  'callables/apply-a-callback-to-an-array',
  'callables/closures-value-capture',
]) {
  const task = file.split('/').at(-1);
  const source = read(`${file}.js`);
  let passed = 0;
  for (const to of [...grammarLanguageIds, ...machineTargetIds]) {
    try {
      const gaps = translator.unsupportedConcepts(source, 'javascript', to);
      if (gaps.length) {
        console.log(
          'declined',
          task,
          to,
          gaps.map((gap) => gap.concept).join(',')
        );
        continue;
      }
      check(task, source, to);
      ++passed;
    } catch (error) {
      process.exitCode = 1;
      console.error(task, to, error.message.slice(0, 250));
    }
  }
  assert.equal(passed, 40, task);
  console.log(task, passed, 'goldens and readbacks');
}
