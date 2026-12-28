import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { programGaps } from '../../scripts/check-program-parity.mjs';
import {
  fixtureProfiles,
  translationProfiles,
} from '../../scripts/parity/profiles.mjs';

it('checks every explicit edition and shares only the default fixture', () => {
  const versions = [{ version: '2', default: true }, { version: '1' }];
  const translator = {
    languages: () => [{ id: 'machine', versions }],
    naturalLanguages: () => [{ id: 'controlled', versions }],
  };
  assert.deepEqual(translationProfiles(translator), [
    'machine',
    'machine@2',
    'machine@1',
    'controlled',
    'controlled@2',
    'controlled@1',
  ]);
  assert.deepEqual(fixtureProfiles(translator.naturalLanguages()), [
    'controlled',
    'controlled@1',
  ]);
});

const programs = [
  {
    file: 'addition.js',
    source: 'console.log(1 + 2);',
    language: 'javascript',
  },
  { file: 'query.sql', source: 'SELECT age FROM people;', language: 'sql' },
];

it('requires nonempty evidence and fails even on a declared refusal', () => {
  const translator = createTranslator();
  assert.throws(() => programGaps(translator, [], ['python']), /Empty/u);
  assert.throws(() => programGaps(translator, programs, []), /Empty/u);
  const limited = Object.create(translator);
  Object.defineProperty(limited, 'translate', {
    value(source, from, to) {
      if (from === 'sql') {
        throw new Error(`${to} does not support query: unavailable`);
      }
      return translator.translate(source, from, to);
    },
  });
  assert.deepEqual(programGaps(limited, programs, ['bash']), [
    { file: 'query.sql', from: 'sql', reason: 'query', targets: ['bash'] },
  ]);
});

it('detects semantic drift in a successful writer', () => {
  const translator = createTranslator();
  const changed = Object.create(translator);
  Object.defineProperty(changed, 'translate', { value: () => 'print(42)' });
  const gaps = programGaps(changed, [programs[0]], ['python']);
  assert.match(gaps[0].reason, /semantic difference/u);
});
