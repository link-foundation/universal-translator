import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import { recipeTree } from '../../examples/rosetta/priority/recipe-range.mjs';
import { streamTextArray } from '../../examples/rosetta/priority/recipe-sql-stream.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (id) => ['name', id];
const text = (s) => ['text', s];
const number = (n) => ['number', String(n)];
const call = (fn, ...args) => [
  'call',
  { callee: name(fn), arguments: ['items', args] },
];
const binary = (op, left, right) => [op, { left, right }];
const add = (a, b) => binary('add', a, b);
const range = (variable, end) => [
  1,
  'for',
  { variable, start: number(0), last: binary('subtract', end, number(1)) },
];
const input = name('word');
const array = name('prefixes');
const prefix = name('prefix');
const count = name('count');
const i = name('i');
const j = name('j');
const output = name('result');
const length = call('scalar-length', input);
const push = (depth) => [
  [depth, 'set-element', { name: array, index: count, value: prefix }],
  [depth, 'assign', { name: count, value: add(count, number(1)) }],
];

// Store successively longer prefixes, including the empty prefix. The
// producer changes the source immediately after each array write.
function prefixes() {
  return [
    [
      0,
      'function',
      { name: name('prefixesOf'), parameters: ['params', [input]] },
    ],
    [
      1,
      'declare',
      {
        name: array,
        value: [
          'new-array',
          { length: add(length, number(1)), fill: text('') },
        ],
      },
    ],
    [1, 'declare', { name: count, value: number(0) }],
    [1, 'declare', { name: prefix, value: text('') }],
    range(i, length),
    ...push(2),
    [
      2,
      'assign',
      { name: prefix, value: add(prefix, call('scalar-at', input, i)) },
    ],
    ...push(1),
    [1, 'declare', { name: output, value: text('') }],
    range(j, count),
    [2, 'if', { condition: binary('greater', j, number(0)) }],
    [3, 'assign', { name: output, value: add(output, text('|')) }],
    [
      2,
      'assign',
      { name: output, value: add(output, ['element', { array, index: j }]) },
    ],
    [1, 'return-value', { value: output }],
    ...['ab', '', '☃🐈'].map((s) => [
      0,
      'print-line',
      { value: call('prefixesOf', text(s)) },
    ]),
  ];
}

it('streams immutable snapshots in order and separates empty elements', () => {
  const rows = prefixes();
  const before = JSON.stringify(rows);
  const sql = sqlSource(rows);
  assert.equal(JSON.stringify(rows), before);
  assert.doesNotMatch(sql, /json_set\(/u);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  const runs = [{ stdout: '|a|ab\n\n|☃|☃🐈\n' }];
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
});

it('requires proven capacity, sequential writes and a sole same-order consumer', () => {
  const inputs = new Map([['word', { lengths: [2, 0, 2] }]]);
  const tree = () => recipeTree(prefixes())[0].body;
  assert.ok(streamTextArray(tree(), inputs));
  assert.equal(
    streamTextArray(tree(), new Map([['word', { lengths: [1024] }]])),
    undefined
  );
  for (const edit of [
    (body) => {
      body[0].value[1].length = length;
    },
    (body) => {
      body[3].body.push(...body[3].body.slice(0, 2));
    },
    (body) => {
      body[3].body[1].value = number(0);
    },
    (body) => {
      body[3].body[0].index = number(0);
    },
    (body) => {
      body[3].body[2].value = ['element', { array, index: i }];
    },
    (body) => {
      body.at(-2).step = number(2);
    },
    (body) => {
      body.at(-2).body[1].value[1].right[1].index = number(0);
    },
  ]) {
    const body = tree();
    edit(body);
    assert.equal(streamTextArray(body, inputs), undefined);
  }
});
