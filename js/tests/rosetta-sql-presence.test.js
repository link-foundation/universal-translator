import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = ['name', 'output'];
const count = ['name', 'count'];
const empty = ['text', ''];
const zero = ['number', '0'];
const print = [1, 'print-line', { value: name }];
const whenPresent = [
  0,
  'if',
  { condition: ['not-equal', { left: name, right: empty }] },
];
const join = (right) => ['join', { left: name, right }];

function program(number) {
  return [
    [0, 'declare', { name, value: empty }],
    [0, 'declare', { name: count, value: number }],
    [0, 'assign', { name, value: join(count) }],
    whenPresent,
    print,
    [0, 'assign', { name, value: empty }],
    whenPresent,
    print,
    [0, 'assign', { name, value: ['text', 'done'] }],
    whenPresent,
    print,
  ];
}

it('tracks a computed zero and resets string presence after replacement', () => {
  const sql = sqlSource(program(['subtract', { left: zero, right: zero }]));
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ stdout: '0\ndone\n' }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
});

it('does not infer nonempty output from a nullable arithmetic expression', () => {
  for (const op of ['integer-divide', 'remainder']) {
    assert.throws(
      () => sqlSource(program([op, { left: zero, right: zero }])),
      /string assignment/u
    );
  }
});

it('invalidates the numeric proof when a name is reassigned', () => {
  const rows = program(zero);
  rows.splice(2, 0, [0, 'assign', { name: count, value: empty }]);
  assert.throws(() => sqlSource(rows), /string assignment/u);
});

function guardedScore(mutate = false) {
  const size = ['name', 'size'];
  const value = ['number', '3'];
  const condition = ['greater', { left: size, right: zero }];
  return [
    [0, 'declare', { name, value: empty }],
    [0, 'declare', { name: size, value }],
    [0, 'if', { condition }],
    ...(mutate ? [[1, 'assign', { name: size, value: zero }]] : []),
    [
      1,
      'declare',
      { name: count, value: ['integer-divide', { left: zero, right: size }] },
    ],
    [1, 'assign', { name, value: join(count) }],
    whenPresent,
    print,
  ];
}

it('proves numeric output inside a positive divisor guard', () => {
  const sql = sqlSource(guardedScore());
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [{ stdout: '0\n' }];
  assertBehavior(fixtureObserver(), sql, 'sql', runs);
  assertBehavior(fixtureObserver(), js, 'javascript', runs);
});

it('rejects a mutated divisor or a use outside its guard', () => {
  assert.throws(() => sqlSource(guardedScore(true)), /string assignment/u);
  const rows = guardedScore();
  rows.splice(3, 0, [1, 'print-line', { value: zero }]);
  rows[4][0] = rows[5][0] = 0;
  assert.throws(() => sqlSource(rows), /string assignment/u);
});
