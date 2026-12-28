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
const call = (id, ...args) => [
  'call',
  { callee: name(id), arguments: ['items', args] },
];

function scan(step = 1) {
  const line = name('line');
  const pos = name('pos');
  const value = call('count', ['read-line', {}]);
  return [
    [0, 'function', { name: name('count'), parameters: ['params', [line]] }],
    [1, 'declare', { name: name('total'), value: number(0) }],
    [1, 'declare', { name: pos, value: call('scalar-length', line) }],
    [1, 'while', { condition: ['greater', { left: pos, right: number(0) }] }],
    [
      2,
      'assign',
      { name: pos, value: ['subtract', { left: pos, right: number(step) }] },
    ],
    [
      2,
      'if',
      {
        condition: [
          'equal',
          { left: call('scalar-at', line, pos), right: ['text', "'"] },
        ],
      },
    ],
    [
      3,
      'assign',
      {
        name: name('total'),
        value: ['add', { left: name('total'), right: number(1) }],
      },
    ],
    [1, 'return-value', { value: name('total') }],
    [0, 'print-line', { value }],
    [0, 'print-line', { value }],
  ];
}

it('consumes one Unicode line at each scanner call site', () => {
  const sql = sqlSource(scan());
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ input: "🌱''\r\n'leaf", stdout: '2\n1\n' }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
});

it('requires a single unit decrement and a stable bound for a scanner loop', () => {
  assert.throws(() => sqlSource(scan(0)), /Unsupported SQL recipe/u);
  const rows = scan();
  rows.splice(7, 0, [2, 'assign', { name: name('pos'), value: number(3) }]);
  assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
});
