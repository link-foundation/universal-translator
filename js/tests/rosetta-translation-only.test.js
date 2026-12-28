import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import {
  fixtureObserver,
  javascriptEngine,
  verifyContract,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

function translationOnly(check) {
  const previous = process.env.UT_TRANSLATION_ONLY;
  try {
    process.env.UT_TRANSLATION_ONLY = '1';
    check();
  } finally {
    if (previous === undefined) {
      delete process.env.UT_TRANSLATION_ONLY;
    } else {
      process.env.UT_TRANSLATION_ONLY = previous;
    }
  }
}

it('translates text and binary fixtures without observing any programs', () => {
  translationOnly(() => {
    const fixture = {
      ...greeting,
      runs: [
        {
          get stdout() {
            throw new Error('unexpected comparison');
          },
        },
      ],
    };
    const failures = [];
    const stages = [];
    const engine = javascriptEngine();
    verifyContract(
      fixture,
      { title: 'Greeting' },
      [engine],
      (message) => failures.push(message),
      ['rust', 'python'],
      {
        direct: true,
        record: (_, stage) => stages.push(stage),
      }
    );
    assert.deepEqual(failures, []);
    assert.deepEqual(stages, [
      'JavaScript wasm source',
      'JavaScript jvm-class source',
      'JavaScript / python → rust',
      'JavaScript / rust → python',
      'JavaScript → rust',
      'JavaScript ← independent rust source',
      'JavaScript → python',
      'JavaScript ← independent python source',
    ]);
    verifySource(fixture, 'python', engine, fixtureObserver());
    verifySource(fixture, 'rust', engine);
  });
});

it('reports failed generated and independent readbacks from the batch translator', () => {
  translationOnly(() => {
    const failures = [];
    const engine = {
      name: 'Batch',
      translateBatch(requests) {
        return requests.map(({ from, source }) =>
          from === 'javascript'
            ? { translation: 'generated' }
            : { error: `cannot translate ${source}` }
        );
      },
    };
    verifyContract(
      { source: 'original', sources: { rust: 'independent' }, runs: [] },
      { title: 'Example' },
      [engine],
      (message) => failures.push(message),
      ['rust'],
      { formats: [] }
    );
    assert.deepEqual(failures, [
      'Example / Batch → rust: cannot translate generated',
      'Example / Batch ← independent rust source: cannot translate independent',
    ]);
  });
});
