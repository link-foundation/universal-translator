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

function counted(echo) {
  const helper = scan().slice(0, -2);
  const remaining = name('remaining');
  const read = ['read-line', {}];
  const header = [
    0,
    'declare',
    { name: remaining, value: call('count', read) },
  ];
  const minusOne = ['subtract', { left: remaining, right: number(1) }];
  if (echo) {
    return [
      ...helper,
      [
        0,
        'function',
        { name: name('echo'), parameters: ['params', [name('value')]] },
      ],
      [1, 'print-line', { value: name('value') }],
      header,
      [0, 'for', { variable: name('i'), start: number(0), last: minusOne }],
      [1, 'evaluate', { expression: call('echo', read) }],
    ];
  }
  return [
    ...helper,
    header,
    [
      0,
      'while',
      { condition: ['greater', { left: remaining, right: number(0) }] },
    ],
    [1, 'print-line', { value: call('count', read) }],
    [1, 'assign', { name: remaining, value: minusOne }],
  ];
}

it('reads fresh records in a counted loop and stops at the exact count', () => {
  const observe = fixtureObserver();
  for (const echo of [true, false]) {
    const sql = sqlSource(counted(echo));
    const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
    const runs = [
      {
        input: "'''\na'\r\n\n🍏''\nextra",
        stdout: echo ? "a'\n\n🍏''\n" : '1\n0\n2\n',
      },
      { input: 'none\nextra', stdout: '' },
    ];
    assertBehavior(observe, sql, 'sql', runs);
    assertBehavior(observe, js, 'javascript', runs);
  }
});

it('rejects changed loop counts and extra writer effects', () => {
  const wrongStep = counted(false);
  wrongStep.at(-1)[2].value[1].right = number(2);
  const extra = counted(true);
  extra.splice(-3, 0, [1, 'print-line', { value: ['text', 'extra'] }]);
  for (const rows of [wrongStep, extra]) {
    assert.throws(() => sqlSource(rows), /Unsupported SQL recipe/u);
  }
});

it('scans only initialized elements after conditional appends', () => {
  const values = name('values');
  const index = name('i');
  const pos = name('pos');
  const minusOne = (left) => ['subtract', { left, right: number(1) }];
  const rows = [
    [
      0,
      'declare',
      { name: values, value: ['array', { elements: ['items', [number(0)]] }] },
    ],
    [
      0,
      'for',
      { variable: index, start: number(0), last: minusOne(number(4)) },
    ],
    [1, 'if', { condition: ['greater', { left: index, right: number(1) }] }],
    [2, 'array-append', { array: values, value: index }],
    [
      0,
      'declare',
      { name: pos, value: minusOne(['length', { array: values }]) },
    ],
    [0, 'while', { condition: ['greater', { left: pos, right: number(0) }] }],
    [1, 'print-line', { value: ['element', { array: values, index: pos }] }],
    [1, 'assign', { name: pos, value: minusOne(pos) }],
  ];
  const sql = sqlSource(rows);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ input: '', stdout: '3\n2\n' }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
  const nested = globalThis.structuredClone(rows);
  nested[2][1] = 'while';
  const unwritten = globalThis.structuredClone(rows);
  unwritten[6][2].value[1].index = number(4);
  const collision = globalThis.structuredClone(rows);
  collision[3][2].value = name('ut_used');
  for (const invalid of [nested, unwritten, collision]) {
    assert.throws(() => sqlSource(invalid), /Unsupported array-append recipe/u);
  }
});
