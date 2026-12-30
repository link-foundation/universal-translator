import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const array = ['name', 'items'];
const number = (n) => ['number', String(n)];
const element = (i) => ['element', { array, index: number(i) }];

function verify(items, body, stdout) {
  const value = ['array', { elements: ['items', items] }];
  const sql = sqlSource([[0, 'declare', { name: array, value }], ...body]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', [{ stdout }]);
  assertBehavior(observe, js, 'javascript', [{ stdout }]);
}

it('appends a text array element to an output initialized by joining values', () => {
  const name = ['name', 'output'];
  const initial = ['join', { left: number(2), right: ['text', ' '] }];
  const value = ['add', { left: name, right: element(1) }];
  verify(
    [
      ['text', 'red'],
      ['text', 'blue'],
    ],
    [
      [0, 'declare', { name, value: initial }],
      [0, 'assign', { name, value }],
      [0, 'print-line', { value: name }],
    ],
    '2 blue\n'
  );
});

it('reads both sides of a chunk boundary from a declared integer array', () => {
  verify(
    Array.from({ length: 65 }, (_, i) => number(i + 1)),
    [
      [0, 'print-line', { value: element(63) }],
      [0, 'print-line', { value: element(64) }],
    ],
    '64\n65\n'
  );
});
