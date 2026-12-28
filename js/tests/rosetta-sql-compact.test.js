import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { largeArray } from '../../examples/rosetta/priority/recipe-sql-arrays.mjs';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (id) => ['name', id];
const number = (n) => ['number', String(n)];

function batch(count) {
  const params = Array.from({ length: count }, (_, i) => name(`arg${i}`));
  const callee = name('update');
  const value = ['add', { left: params[0], right: params.at(-1) }];
  return [
    [0, 'function', { name: callee, parameters: ['params', params] }],
    [1, 'assign', { name: params[0], value }],
    [1, 'return-value', { value: params[0] }],
    ...[1, 5].map((n) => {
      const args = params.map((_, i) => number(i + n));
      return [
        0,
        'print-line',
        { value: ['call', { callee, arguments: ['items', args] }] },
      ];
    }),
  ];
}

it('reads immutable batch arguments in place but preserves writes to a parameter', () => {
  const sql = sqlSource(batch(17));
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [{ stdout: '18\n26\n' }];
  for (const [source, language] of [
    [sql, 'sql'],
    [js, 'javascript'],
  ]) {
    assertBehavior(fixtureObserver(), source, language, runs);
  }
});

it('still enforces the column budget on packed input tables', () => {
  assert.throws(
    () => sqlSource(batch(33)),
    /Unsupported SQL recipe: column count/u
  );
});

it('skips trailing zero copies without reducing the reserved size or its limit', () => {
  const bindings = [];
  const flow = {
    bind(value) {
      bindings.push(value);
      return `cell${bindings.length}`;
    },
    steps: [],
    emit(row) {
      this.steps.push(row);
      return row;
    },
    arrayWrite() {},
    element() {},
  };
  const values = [1, 0, 2, ...Array(125).fill(0)];
  largeArray(flow, values, String, true);
  assert.deepEqual(bindings, ['128', '0', 'json_array(1, 0, 2)']);
  assert.throws(
    () => largeArray(flow, [1, ...Array(1024).fill(0)], String, true),
    /Unsupported SQL recipe: large array/u
  );
});
