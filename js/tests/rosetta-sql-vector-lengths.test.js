import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const number = (n) => ['number', String(n)];
const callee = ['name', 'size'];
const limit = ['name', 'limit'];
const last = ['name', 'last'];
const array = ['name', 'array'];

function sizes(...limits) {
  const parameters = ['params', [limit]];
  const half = ['integer-divide', { left: limit, right: number(2) }];
  const length = ['add', { left: last, right: number(1) }];
  const value = ['new-array', { length, fill: number(0) }];
  return sqlSource([
    [0, 'function', { name: callee, parameters }],
    [1, 'declare', { name: last, value: half }],
    [1, 'declare', { name: array, value }],
    [1, 'return-value', { value: ['length', { array }] }],
    ...limits.map((n) => {
      const args = ['items', [number(n)]];
      return [
        0,
        'print-line',
        { value: ['call', { callee, arguments: args }] },
      ];
    }),
  ]);
}

it('checks computed SQLite vector lengths at each call site', () => {
  const engine = javascriptEngine();
  const translate = (sql) =>
    checkedTranslation(engine, sql, 'sql', 'javascript');
  const js = translate(sizes(512, 2047));
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { stdout: '257\n1024\n' },
  ]);
  assert.throws(
    () => translate(sizes(512, 2048)),
    (error) => error.cause?.message === 'invalid vector length'
  );
});
