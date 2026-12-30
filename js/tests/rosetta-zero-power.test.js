import { itNative as test } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { zeroPower } from '../../examples/rosetta/integer-search/zero-power.mjs';
import { integerInputs } from '../../examples/rosetta/priority/supplemental.mjs';
import {
  assertBehavior,
  fixtureObserver,
  javascriptEngine,
  rosettaTargets,
  verifyContract,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('reads the empty product and the zero exponent across textual profiles', () => {
  const test = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/10023.json', import.meta.url),
      'utf8'
    )
  );
  Object.assign(test.sources, integerInputs(test.sources.python));
  const engine = javascriptEngine();
  const failures = [];
  const observe = fixtureObserver();
  for (const id of rosettaTargets) {
    verifySource(test, id, engine, observe);
  }
  verifyContract(
    test,
    { title: 'Zero to the zero power' },
    [engine],
    (failure) => failures.push(failure),
    [],
    {
      formats: [],
      readbackTargets: rosettaTargets,
      observe,
    }
  );
  assert.deepEqual(failures, []);
});

test('distinguishes the zero exponent from a positive power of zero and of two', () => {
  const observe = fixtureObserver();
  for (const [base, exponent, result] of [
    [0, 0, 1],
    [0, 3, 0],
    [2, 3, 8],
  ]) {
    for (const [language, code] of [
      ['javascript', zeroPower.js],
      ['python', zeroPower.python],
    ]) {
      const program = code
        .replace('factor = 0', `factor = ${base}`)
        .replace('degree = 0', `degree = ${exponent}`);
      assertBehavior(observe, program, language, [{ stdout: `${result}\n` }]);
    }
  }
});
