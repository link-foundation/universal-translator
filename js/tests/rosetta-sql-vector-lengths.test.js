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

it('takes an early text return before projecting a vector into rows', () => {
  const result = ['name', 'result'];
  const i = ['name', 'i'];
  const parameters = ['params', [limit]];
  const value = ['new-array', { length: number(2), fill: number(7) }];
  const element = ['element', { array, index: i }];
  const join = (kind, right) => [kind, { left: result, right }];
  const sql = sqlSource([
    [0, 'function', { name: callee, parameters }],
    [1, 'declare', { name: array, value }],
    [1, 'if', { condition: ['less', { left: limit, right: number(1) }] }],
    [2, 'return-value', { value: ['text', 'empty'] }],
    [1, 'declare', { name: result, value: ['text', ''] }],
    [
      1,
      'for',
      {
        variable: i,
        start: number(0),
        last: ['subtract', { left: number(2), right: number(1) }],
      },
    ],
    [2, 'if', { condition: ['greater', { left: i, right: number(0) }] }],
    [3, 'assign', { name: result, value: join('add', ['text', '-']) }],
    [2, 'assign', { name: result, value: join('join', element) }],
    [1, 'return-value', { value: result }],
    ...[0, 1].map((n) => [
      0,
      'print-line',
      { value: ['call', { callee, arguments: ['items', [number(n)]] }] },
    ]),
  ]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  for (const [source, language] of [
    [sql, 'sql'],
    [js, 'javascript'],
  ]) {
    assertBehavior(fixtureObserver(), source, language, [
      { stdout: 'empty\n7-7\n' },
    ]);
  }
});

it('compares batched text keys with table entries without conflating absent keys or duplicates', () => {
  const text = (s) => ['text', s];
  const parameters = ['params', [limit]];
  const values = ['ab', '', 'π', 'ab'];
  const value = ['array', { elements: ['items', values.map(text)] }];
  const i = ['name', 'i'];
  const left = ['element', { array, index: i }];
  const queries = Array.from(
    { length: 32 },
    (_, j) => ['π', 'ab', 'a', ''][j % 4]
  );
  const sql = sqlSource([
    [0, 'function', { name: callee, parameters }],
    [1, 'declare', { name: array, value }],
    [
      1,
      'for',
      {
        variable: i,
        start: number(0),
        last: ['subtract', { left: ['length', { array }], right: number(1) }],
      },
    ],
    [2, 'if', { condition: ['equal', { left, right: limit }] }],
    [3, 'return-value', { value: i }],
    [1, 'return-value', { value: number(-1) }],
    ...queries.map((query) => [
      0,
      'print-line',
      { value: ['call', { callee, arguments: ['items', [text(query)]] }] },
    ]),
  ]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const stdout = '2\n0\n-1\n1\n'.repeat(8);
  assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout }]);
  assertBehavior(fixtureObserver(), js, 'javascript', [{ stdout }]);
});

it('keeps a local word as text across calls forwarded by different wrappers', () => {
  const name = (id) => ['name', id];
  const item = name('item');
  const first = name('first');
  const second = name('second');
  const params = (...args) => ['params', args];
  const call = (fn, ...args) => [
    'call',
    { callee: fn, arguments: ['items', args] },
  ];
  const words = [
    'array',
    {
      elements: [
        'items',
        [
          ['text', '007'],
          ['text', 'α'],
        ],
      ],
    },
  ];
  const sql = sqlSource([
    [0, 'function', { name: callee, parameters: params(array, limit) }],
    [1, 'declare', { name: item, value: ['element', { array, index: limit }] }],
    [1, 'return-value', { value: item }],
    ...[first, second].flatMap((fn, i) => [
      [0, 'function', { name: fn, parameters: params(array) }],
      [1, 'return-value', { value: call(callee, array, number(i)) }],
    ]),
    ...Array.from({ length: 32 }, (_, i) => [
      0,
      'print-line',
      { value: call(i % 2 ? second : first, words) },
    ]),
  ]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const stdout = '007\nα\n'.repeat(16);
  assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout }]);
  assertBehavior(fixtureObserver(), js, 'javascript', [{ stdout }]);
});
