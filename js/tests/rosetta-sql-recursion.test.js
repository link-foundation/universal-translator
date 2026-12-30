import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { recipeTree } from '../../examples/rosetta/priority/recipe-range.mjs';
import { textRecursion } from '../../examples/rosetta/priority/recipe-sql-recursion.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (id) => ['name', id];
const text = (s) => ['text', s];
const number = (n) => ['number', String(n)];
const op = (kind, left, right) => [kind, { left, right }];
const join = (...parts) => parts.reduce((a, b) => op('join', a, b));
const call = (...args) => [
  'call',
  { callee: name('inorder'), arguments: ['items', args] },
];

function example() {
  const [level, a, b, item, left, right] = [
    'level',
    'a',
    'b',
    'item',
    'left',
    'right',
  ].map(name);
  const down = op('subtract', level, number(1));
  return [
    [
      0,
      'function',
      { name: name('inorder'), parameters: ['params', [level, a, b]] },
    ],
    [1, 'if', { condition: op('equal', level, number(0)) }],
    [2, 'return-value', { value: text('') }],
    [1, 'declare', { name: item, value: join(a, text('/'), b) }],
    [1, 'if', { condition: op('equal', level, number(1)) }],
    [2, 'return-value', { value: item }],
    [1, 'declare', { name: left, value: call(down, b, a) }],
    [1, 'declare', { name: right, value: call(down, a, a) }],
    [
      1,
      'return-value',
      { value: join(left, text(':'), item, text('!'), right) },
    ],
    ...[0, 1, 2, 3].map((n) => [
      0,
      'print-line',
      { value: call(number(n), number(4), number(7)) },
    ]),
  ];
}

it('traverses both recursive children in order and restores the parent arguments', () => {
  const rows = example();
  const before = JSON.stringify(rows);
  const sql = sqlSource(rows);
  assert.equal(JSON.stringify(rows), before);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [
    { stdout: '\n4/7\n7/4:4/7!4/4\n4/7:7/4!7/7:4/7!4/4:4/4!4/4\n' },
  ];
  for (const [source, profile] of [
    [sql, 'sql'],
    [js, 'javascript'],
  ]) {
    assertBehavior(fixtureObserver(), source, profile, runs);
  }
});

it('requires decreasing calls, distinct bindings, a pure payload and bounded inputs', () => {
  for (const edit of [
    (fn) => {
      fn.body[3].value[1].arguments[1][0] = name('level');
    },
    (fn) => {
      fn.body[4].value[1].callee = name('other');
    },
    (fn) => {
      fn.body[1].name = name('a');
    },
    (fn) => {
      fn.body[1].value = join(name('a'), call(number(0)));
    },
    (fn) => {
      fn.body[0].body[0].value = text('base');
    },
    (fn) => {
      fn.body[5].value[1].right = name('left');
    },
    (_, body) => {
      body[0].value[1].arguments[1][0] = number(-1);
    },
    (_, body) => {
      body[0].value[1].arguments[1][0] = number(9);
    },
  ]) {
    const [fn, ...body] = recipeTree(example());
    edit(fn, body);
    assert.equal(textRecursion({}, fn, body), false);
  }
});
