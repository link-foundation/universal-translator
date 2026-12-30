import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { sequenceCalls } from '../../examples/rosetta/priority/recipe-sql-sequences.mjs';
import { recipeTree } from '../../examples/rosetta/priority/recipe-range.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (key) => ['name', key];
const number = (value) => ['number', String(value)];
const binary = (op, left, right) => [op, { left, right }];
const call = (key, arg) => [
  'call',
  { callee: name(key), arguments: ['items', [arg]] },
];

function recurrence(key, other, base, delta, decrement = 1) {
  const n = name('n');
  const prev = call(other, binary('subtract', n, number(decrement)));
  return [
    [0, 'function', { name: name(key), parameters: ['params', [n]] }],
    [1, 'if', { condition: binary('greater', n, number(0)) }],
    [2, 'return-value', { value: binary('add', prev, number(delta)) }],
    [1, 'return-value', { value: number(base) }],
  ];
}

function example(n, step) {
  return [
    ...recurrence('f', 'g', 7, 3, step),
    ...recurrence('g', 'f', 2, 5, step),
    ...[
      ['f', n],
      ['g', 1],
      ['f', 0],
      ['f', n],
    ].map(([key, arg]) => [0, 'print-line', { value: call(key, number(arg)) }]),
  ];
}

it('reuses sequence entries across repeated calls in arbitrary order', () => {
  const sql = sqlSource(example(4));
  assert.equal(sql.match(/json_set\(/gu).length, 4);
  const translated = checkedTranslation(
    javascriptEngine(),
    sql,
    'sql',
    'javascript'
  );
  const runs = [{ stdout: '23\n12\n7\n23\n' }];
  for (const [source, id] of [
    [sql, 'sql'],
    [translated, 'javascript'],
  ]) {
    assertBehavior(fixtureObserver(), source, id, runs);
  }
});

it('rejects cycles and indices outside the sequence table before emitting any SQL', () => {
  for (const [n, step] of [
    [4, 0],
    [64, 1],
    [1, 2],
    [-1, 1],
  ]) {
    const [f, g, ...body] = recipeTree(example(n, step));
    const functions = new Map([
      ['f', f],
      ['g', g],
    ]);
    assert.equal(sequenceCalls({ functions }, body), false);
  }
});
