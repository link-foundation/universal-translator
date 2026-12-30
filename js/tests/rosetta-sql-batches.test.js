import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (id) => ['name', id];
const number = (n) => ['number', String(n)];

function batch(id, pairs) {
  const params = ['params', [name('first'), name('second')]];
  const value = ['subtract', { left: name('first'), right: name('second') }];
  return [
    [0, 'function', { name: name(id), parameters: params }],
    [1, 'return-value', { value }],
    ...pairs.map((pair) => {
      const call = { callee: name(id), arguments: ['items', pair.map(number)] };
      return [0, 'print-line', { value: ['call', call] }];
    }),
  ];
}

function verify(rows, pairs) {
  const sql = sqlSource(rows);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ stdout: pairs.map(([a, b]) => `${a - b}\n`).join('') }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
  return sql;
}

it('packs repeated and cycling arguments including a partial last run', () => {
  const pairs = Array.from({ length: 67 }, (_, i) => [
    Math.floor(i / 3),
    i % 3,
  ]);
  const sql = verify(batch('difference', pairs), pairs);
  assert.match(sql, /v_cell\d+ % 3/u);
  assert.match(sql, /v_cell\d+ \/ 3/u);
});

it('preserves call order and a nonperiodic last input across batches', () => {
  const pairs = Array.from({ length: 68 }, (_, i) => [i + 1, i % 3]);
  pairs.at(-1)[1] = 99;
  const last = [
    [0, 0],
    [98, 2],
  ];
  verify(
    [...batch('firstBatch', pairs), ...batch('lastBatch', last)],
    [...pairs, ...last]
  );
});
