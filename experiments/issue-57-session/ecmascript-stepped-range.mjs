import assert from 'node:assert/strict';
import task from '../../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];

const evaluation = `def first():
    print(1)
    return 7

def limit():
    print(2)
    return 0

def stride():
    print(3)
    return -2

for index in range(first(), limit(), stride()):
    print(index)
    index = 100
`;

const cases = [
  ['100 doors', task.sources.python, task.runs[0].stdout],
  [
    'evaluation order and cursor independence',
    evaluation,
    '1\n2\n3\n7\n5\n3\n1\n',
  ],
  [
    'empty positive and negative ranges',
    'for index in range(9, 0, 3):\n    print(index)\nfor index in range(0, 4, -1):\n    print(index)\nprint(7)\n',
    '7\n',
  ],
  [
    'Boolean bounds and stride',
    'for index in range(False, 3, True):\n    print(index)\n',
    '0\n1\n2\n',
  ],
  [
    'safe integer boundary',
    'for index in range(9007199254740989, 9007199254740991, 1):\n    print(index)\n',
    '9007199254740989\n9007199254740990\n',
  ],
  [
    'user names shared with the runtime',
    'ut_integer_range = 9\nnumber = 18\nfor index in range(1, 5, 2):\n    print(index)\nprint(ut_integer_range)\nprint(number)\n',
    '1\n3\n9\n18\n',
  ],
];

const zero = `print(1)
stride = 0
for index in range(0, 4, stride):
    print(index)
`;

function assertZeroStep(source, target, type) {
  assert.throws(
    () => observeProgram(source, target, {}),
    (error) => {
      assert.match(
        error.message,
        new RegExp(`${type}: range\\(\\) arg 3 must not be zero`)
      );
      // Process diagnostics trim trailing whitespace on some runtimes.
      assert.match(error.message, /\n\n1\n?$/u);
      return true;
    }
  );
}

for (const [, source, stdout] of cases) {
  assert.equal(observeProgram(source, 'python', {}).stdout, stdout);
}
assertZeroStep(zero, 'python', 'ValueError');

for (const engine of engines) {
  for (const target of ['javascript', 'typescript']) {
    for (const [label, source, stdout] of cases) {
      const written = engine.translate(source, 'python', target);
      assert.equal(observeProgram(written, target, {}).stdout, stdout, label);
      engine.assertMeaning(source, written, 'python', target);
    }
    const written = engine.translate(zero, 'python', target);
    assertZeroStep(written, target, 'RangeError');
    engine.assertMeaning(zero, written, 'python', target);
    console.log(
      `${engine.name} verifies seven signed ranges in native ${target}`
    );
  }
}
