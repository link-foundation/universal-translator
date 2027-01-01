import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import files from '../../examples/rosetta/326.json' with { type: 'json' };
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import {
  fixtureObserver,
  inheritedRefusal,
  inventoryProblems,
  javascriptEngine,
  translationInputs,
  verifyContract,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('expands only the selected pages and preserves linked and standalone inputs', async () => {
  const tasks = await readCatalog();
  const selected = tasks.filter(({ pageid }) =>
    [1172, 1392, 7796, 8030].includes(pageid)
  );
  const fixtures = await loadContracts(tasks, { selected });
  assert.deepEqual(
    [...fixtures.keys()].sort((a, b) => a - b),
    [1172, 1392, 7796, 8030]
  );
  assert.equal(fixtures.get(8030).source, greeting.source);
  for (const id of [1392, 7796]) {
    assert.ok(fixtures.get(id).sources.fortran);
  }
  assert.ok(fixtures.get(1392).sources.kotlin);
  assert.ok(fixtures.get(1172).sources.python);
  const empty = await loadContracts(tasks, { selected: [] });
  assert.equal(empty.size, 0);
});

it('checks every writer on a partial page without crediting absent sources', () => {
  const fixture = {
    ...greeting,
    sources: { python: greeting.sources.python },
    binaries: { wasm: greeting.binaries.wasm },
  };
  const page = { pageid: 19, revision: fixture.revision };
  const gaps = inventoryProblems([page], new Map([[19, fixture]]));
  assert.equal(gaps.length, 1);
  const inputs = translationInputs(fixture, ['javascript', 'python', 'rust']);
  assert.deepEqual(inputs, {
    targets: ['javascript', 'python'],
    generatedTargets: ['rust'],
    formats: ['wasm'],
  });
  const stages = [];
  verifyContract(
    fixture,
    { title: 'Partial' },
    [javascriptEngine()],
    assert.fail,
    inputs.targets,
    {
      ...inputs,
      observe: null,
      record: (_, label) => stages.push(label),
    }
  );
  assert.ok(stages.includes('JavaScript wasm source'));
  assert.ok(stages.includes('JavaScript ← independent python source'));
  assert.ok(stages.includes('JavaScript → rust'));
  assert.ok(!stages.includes('JavaScript ← independent rust source'));
});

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

it('matches a known SQL writer refusal only for the recorded reference', () => {
  const task = { pageid: 326, title: 'Test' };
  const fixture = files;
  const message =
    'Test / JavaScript → sql: sql does not support filesystem: file';
  assert.ok(inheritedRefusal(task, fixture, message));
  assert.ok(
    inheritedRefusal(task, fixture, message.replace('JavaScript', 'Rust'))
  );
  for (const changed of [
    message.replace('filesystem', 'array-growth'),
    message.replace('→ sql', '→ bash'),
    message.replace('→ sql', '← independent sql source'),
    message.replace('sql does not support', 'failed to parse'),
  ]) {
    assert.equal(inheritedRefusal(task, fixture, changed), false);
  }
  assert.equal(
    inheritedRefusal({ ...task, pageid: 11500 }, fixture, message),
    false
  );
  assert.equal(inheritedRefusal(task, {}, message), false);
  assert.ok(
    inheritedRefusal(
      task,
      { ...fixture, sources: { sql: 'SELECT 1;' } },
      message
    )
  );
  assert.equal(
    inheritedRefusal(task, { ...fixture, source: 'changed()' }, message),
    false
  );
});
