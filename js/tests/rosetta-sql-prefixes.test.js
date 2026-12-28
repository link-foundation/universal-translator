import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { prefixCalls } from '../../examples/rosetta/priority/recipe-sql-prefixes.mjs';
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
const n = name('n'),
  i = name('i'),
  array = name('table'),
  state = name('total');

function example(sizes) {
  const args = ['params', [n]];
  const value = ['new-array', { length: n, fill: number(0) }];
  const last = binary('subtract', n, number(1));
  const index = binary('subtract', i, number(1));
  const prior = ['element', { array, index: name('previous') }];
  return [
    [0, 'function', { name: name('sum'), parameters: args }],
    [1, 'declare', { name: array, value }],
    [1, 'declare', { name: state, value: number(0) }],
    [1, 'for', { variable: i, start: number(1), last }],
    [2, 'declare', { name: name('previous'), value: index }],
    [2, 'set-element', { name: array, index: i, value: i }],
    [2, 'assign', { name: state, value: binary('add', state, prior) }],
    [1, 'return-value', { value: state }],
    ...sizes.map((size) => [
      0,
      'print-line',
      {
        value: [
          'call',
          { callee: name('sum'), arguments: ['items', [number(size)]] },
        ],
      },
    ]),
  ];
}

it('resumes scratch-array recurrences across nonconsecutive requests', () => {
  const sql = sqlSource(example([1, 2, 4, 7]));
  assert.equal(sql.match(/json_set\(/gu).length, 1);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [{ stdout: '0\n0\n3\n15\n' }];
  for (const [source, id] of [
    [sql, 'sql'],
    [js, 'javascript'],
  ]) {
    assertBehavior(fixtureObserver(), source, id, runs);
  }
});

it('rejects reads and writes outside an earlier request despite a larger final array', () => {
  for (const write of [false, true]) {
    const rows = example([2, 7]);
    if (write) {
      rows[5][2].index = number(2);
    } else {
      rows[4][2].value = number(2);
    }
    assert.throws(() =>
      checkedTranslation(
        javascriptEngine(),
        sqlSource(rows),
        'sql',
        'javascript'
      )
    );
  }
});

it('declines invalid bounds, length dependencies, aliases and early exits before emitting a shared plan', () => {
  const declines = (rows) => {
    const [fn, ...body] = recipeTree(rows);
    assert.equal(prefixCalls({ batchFunction: () => fn }, body), false);
  };
  for (const sizes of [[1], [0, 2], [2, 2], [3, 2], [1, 1025]]) {
    declines(example(sizes));
  }
  for (const value of [n, array, ['length', { array }]]) {
    const rows = example([2, 5]);
    rows[4][2].value = value;
    declines(rows);
  }
  for (const kind of ['break-loop', 'return-value']) {
    const rows = example([2, 5]);
    rows.splice(5, 0, [2, kind, { value: state }]);
    declines(rows);
  }
});
