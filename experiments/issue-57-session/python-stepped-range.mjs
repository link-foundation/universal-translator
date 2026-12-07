import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import {
  checkDescription,
  checkText,
  createTranslator,
  naturalLanguage,
  naturalLanguageIds,
} from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const translator = createTranslator();
const python = process.env.PYTHON ?? 'python';
const profiles = process.argv.includes('--natural')
  ? naturalLanguageIds().filter(
      (id) => naturalLanguage(id).templates['for-stepped']?.length
    )
  : [];

for (const profile of profiles) {
  assert.deepEqual(checkDescription(profile), [], profile);
}

function observe(source) {
  const result = spawnSync(python, ['-'], { input: source, encoding: 'utf8' });
  if (result.error) {
    throw result.error;
  }
  assert.equal(result.signal, null);
  return {
    status: result.status,
    stdout: result.stdout,
    error: result.stderr.trim().split('\n').at(-1),
  };
}

const evaluation = `def first():
    print(1)
    return 7

def limit():
    print(2)
    return 0

def stride():
    print(3)
    return -2

for index in range(first(), limit(), stride(),):
    print(index)
    index = 100
print(index)
`;

const cases = [
  {
    name: '100 doors',
    source: task.sources.python,
    stdout: task.runs[0].stdout,
  },
  {
    name: 'signed step, bound evaluation order and loop variable assignment',
    source: evaluation,
    stdout: '1\n2\n3\n7\n5\n3\n1\n100\n',
  },
  {
    name: 'empty range preserves the existing loop variable',
    source:
      'index = 14\nfor index in range(0, 4, -1):\n    print(index)\nprint(index)\n',
    stdout: '14\n',
  },
  {
    name: 'zero stride fails before the body',
    source: 'stride = 0\nfor index in range(0, 4, stride):\n    print(index)\n',
    stdout: '',
    error: 'ValueError: range() arg 3 must not be zero',
  },
];

for (const { name, source, stdout, error = '' } of cases) {
  const expected = { status: error ? 1 : 0, stdout, error };
  assert.deepEqual(observe(source), expected, name);
  const meta = translator.toMeta(source, 'python');
  const written = translator.fromMeta(meta, 'python');
  assert.deepEqual(observe(written), expected, name);
  assert.equal(
    meaningDifference(meta, translator.toMeta(written, 'python')),
    undefined,
    name
  );
  console.log(JSON.stringify({ case: name, readBack: true, ...expected }));
  for (const profile of profiles) {
    const text = translator.fromMeta(meta, profile);
    assert.deepEqual(checkText(text, profile), [], profile);
    const readBack = translator.toMeta(text, profile);
    assert.equal(meaningDifference(meta, readBack), undefined, profile);
    assert.deepEqual(
      observe(translator.fromMeta(readBack, 'python')),
      expected,
      profile
    );
  }
}

if (profiles.length) {
  console.log(
    JSON.stringify({
      profiles,
      nativeRoundTrips: profiles.length * cases.length,
    })
  );
}
