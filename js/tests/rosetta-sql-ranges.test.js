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
const variable = ['name', 'index'];
const limit = ['name', 'limit'];
function range(start, end, step) {
  return [
    [0, 'declare', { name: limit, value: number(end) }],
    [0, 'for-stepped', { variable, start: number(start), end: limit, step }],
    [1, 'print-line', { value: variable }],
    [1, 'assign', { name: limit, value: number(start) }],
    [0, 'print-line', { value: limit }],
  ];
}

it('captures the exclusive range limit once in both directions', () => {
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const [start, end, step, stdout] of [
    [1, 7, 2, '1\n3\n5\n1\n'],
    [6, 0, -2, '6\n4\n2\n6\n'],
    [0, 4, -1, '4\n'],
  ]) {
    const sql = sqlSource(range(start, end, number(step)));
    const js = checkedTranslation(engine, sql, 'sql', 'javascript');
    assertBehavior(observe, sql, 'sql', [{ stdout }]);
    assertBehavior(observe, js, 'javascript', [{ stdout }]);
  }
});

it('rejects a zero, non-integer or unproven stride before emitting a loop', () => {
  for (const step of [number(0), number(0.5), limit]) {
    assert.throws(() => sqlSource(range(0, 0, step)), /range step/u);
  }
});
