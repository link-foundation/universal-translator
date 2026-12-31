// Exercise function calls and nested control flow in SQLite. Supply each
// function with a fresh frame, including for recursive and mutual calls.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { walk } from '../../js/src/meta/tree.js';
import { spellName, neutralName } from '../../js/src/formal/names.js';
import {
  exampleParts,
  writeExamplePart,
} from '../../examples/universal-app/src/examples.js';
import { execute } from '../../examples/queries/sql-steps.mjs';

const translator = createTranslator();
const dir = new URL('../../examples/programs/', import.meta.url);
const functions = new Map();
const camel = (name) => spellName(neutralName(name), 'camel');
for (const name of readdirSync(dir).filter((name) => name.endsWith('.js'))) {
  const meta = translator.toMeta(
    readFileSync(new URL(name, dir), 'utf8'),
    'javascript'
  );
  for (const fn of exampleParts(meta, 'Function')) {
    const input = writeExamplePart(translator, meta, 'Function', fn);
    const sql = translator.translateFragment(input, 'javascript', 'sql');
    const frame = {};
    for (const parameter of fn.parameters) {
      frame[camel(parameter.name)] = null;
    }
    walk(fn.body, (part) => {
      if (part.kind === 'Declaration') {
        frame[camel(part.name)] = null;
      }
      if (part.variable) {
        frame[camel(part.variable)] = null;
      }
    });
    functions.set(camel(fn.name), { frame, sql });
  }
}

const output = [];
const budget = { steps: 20000 };
function call(entry, ...args) {
  const { sql, frame } = functions.get(entry);
  const { result } = execute(sql, frame, { entry, args, output, budget, call });
  return result === undefined ? null : result;
}
const cases = [
  ['factorial', [6], 720],
  ['hailstoneSteps', [27], 111],
  ['isPerfect', [28], 1],
  ['female', [4], 3],
  ['male', [4], 2],
  ['isLeapYear', [1900], 0],
  ['isLeapYear', [2000], 1],
  ['isPrime', [49], 0],
  ['isPrime', [31], 1],
  ['greatestCommonDivisor', [84, 36], 12],
  ['sumOfDigits', [12345], 15],
  ['ackermann', [2, 2], 7],
  ['repeat', ['🙂', 3], '🙂🙂🙂'],
  ['sumOfSquares', [10], 385],
  ['toCelsius', [77], 25],
  ['toFahrenheit', [10], 50],
  ['occurrences', ['🙂🙂🙂🙂🙂', '🙂🙂'], 2],
  ['fibonacci', [20], 6765],
  ['palindrome', ['🙂a🙂'], 'yes'],
  ['palindrome', ['ab'], 'no'],
  ['moveDisks', [2, 1, 3, 2], null],
];
for (const [entry, args, expected] of cases) {
  assert.equal(call(entry, ...args), expected, entry);
}
assert.deepEqual(output, [
  'Move disk 1 from 1 to 2',
  'Move disk 2 from 1 to 3',
  'Move disk 1 from 2 to 3',
]);
assert.equal(new Set(cases.map(([name]) => name)).size, functions.size);
console.log(
  `SQLite verified ${functions.size} functions and ${cases.length} calls, including recursion and Unicode.`
);
