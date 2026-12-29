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
const text = (s) => ['text', s];
const number = (n) => ['number', String(n)];
const binary = (op, left, right) => [op, { left, right }];
const call = (fn, ...args) => [
  'call',
  { callee: name(fn), arguments: ['items', args] },
];
const output = name('output');
const input = name('input');
const letter = name('letter');
const copied = name('copied');

function verify(rows, stdout) {
  const sql = sqlSource(rows);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', [{ stdout }]);
  assertBehavior(observe, js, 'javascript', [{ stdout }]);
  return sql;
}

function characters() {
  return [
    [0, 'function', { name: name('first'), parameters: ['params', [input]] }],
    [1, 'declare', { name: output, value: text('') }],
    [1, 'declare', { name: letter, value: text('!') }],
    [
      1,
      'if',
      { condition: binary('greater', call('scalar-length', input), number(0)) },
    ],
    [2, 'assign', { name: letter, value: call('scalar-at', input, number(0)) }],
    [1, 'declare', { name: copied, value: letter }],
    [1, 'if', { condition: binary('equal', letter, text('a')) }],
    [
      2,
      'assign',
      { name: copied, value: call('scalar-at', text('ABC'), number(0)) },
    ],
    [1, 'assign', { name: output, value: binary('add', output, copied) }],
    [
      1,
      'return-value',
      { value: binary('add', binary('add', output, text(':')), output) },
    ],
    ...['a', '', "'", '🐈', '☃'].map((s) => [
      0,
      'print-line',
      { value: call('first', text(s)) },
    ]),
  ];
}

it('decodes conditional scalar copies, literal defaults and supplementary characters', () => {
  const sql = verify(characters(), "A:A\n!:!\n':'\n🐈:🐈\n☃:☃\n");
  assert.match(sql, /printf\('%s%s%s', v_cell\d+, ':', v_cell\d+\)/u);
});

it('keeps the initial prefix test exact across appends and resets', () => {
  const prefix = text('start');
  const show = [
    [0, 'if', { condition: binary('not-equal', output, prefix) }],
    [1, 'print-line', { value: output }],
  ];
  const rows = [
    [0, 'declare', { name: output, value: prefix }],
    ...show,
    [0, 'assign', { name: output, value: binary('join', output, number(0)) }],
    ...show,
    [0, 'assign', { name: output, value: prefix }],
    ...show,
  ];
  verify(rows, 'start0\n');
  for (const value of [
    text('st'),
    binary('join', output, text('')),
    binary('join', text('s'), text('tart')),
  ]) {
    const changed = [...rows, [0, 'assign', { name: output, value }]];
    assert.throws(() => sqlSource(changed), /string assignment/u);
  }
});

it('rejects a multi-character branch in a scalar copy chain', () => {
  const rows = characters();
  rows[7][2].value = text('two');
  assert.throws(
    () =>
      checkedTranslation(
        javascriptEngine(),
        sqlSource(rows),
        'sql',
        'javascript'
      ),
    /Unsupported recursive SQLite query|Unsupported SQL recipe/u
  );
});

it('distinguishes an empty buffer, a single marker and a longer scalar sequence', () => {
  const append = [
    1,
    'assign',
    { name: output, value: binary('add', output, letter) },
  ];
  const marker = text('🐈');
  verify(
    [
      [
        0,
        'function',
        { name: name('suffix'), parameters: ['params', [input]] },
      ],
      [1, 'declare', { name: output, value: text('') }],
      [
        1,
        'declare',
        { name: letter, value: call('scalar-at', input, number(0)) },
      ],
      [1, 'if', { condition: binary('equal', output, text('')) }],
      [2, ...append.slice(1)],
      [
        1,
        'if',
        {
          condition: binary('greater', call('scalar-length', input), number(1)),
        },
      ],
      [2, ...append.slice(1)],
      [1, 'if', { condition: binary('equal', output, marker) }],
      [2, 'return-value', { value: text('single') }],
      [1, 'return-value', { value: output }],
      ...['🐈', '🐈🐈', 'x'].map((s) => [
        0,
        'print-line',
        { value: call('suffix', text(s)) },
      ]),
    ],
    'single\n🐈🐈\nx\n'
  );
});

it('includes later substitutions when a character starts in a named alphabet', () => {
  const symbols = name('symbols');
  const rows = [
    [0, 'function', { name: name('convert'), parameters: ['params', [input]] }],
    [1, 'declare', { name: symbols, value: text('abc') }],
    [1, 'declare', { name: output, value: text('') }],
    [
      1,
      'declare',
      { name: letter, value: call('scalar-at', symbols, number(1)) },
    ],
    [
      1,
      'if',
      { condition: binary('greater', call('scalar-length', input), number(0)) },
    ],
    [
      2,
      'assign',
      { name: letter, value: call('scalar-at', text('χΘω'), number(1)) },
    ],
    [1, 'assign', { name: output, value: binary('add', output, letter) }],
    [1, 'return-value', { value: output }],
    ...['x', ''].map((s) => [
      0,
      'print-line',
      { value: call('convert', text(s)) },
    ]),
  ];
  verify(rows, 'Θ\nb\n');
});

it('orders a missing scalar before all word characters and appends only a selected letter', () => {
  const at = ['element', { array: input, index: number(0) }];
  const word = name('word');
  const rows = [
    [0, 'function', { name: name('pick'), parameters: ['params', [input]] }],
    [1, 'declare', { name: output, value: text('') }],
    [1, 'declare', { name: letter, value: text('') }],
    [1, 'declare', { name: copied, value: text('') }],
    [
      1,
      'if',
      { condition: binary('greater', call('scalar-length', at), number(0)) },
    ],
    [2, 'declare', { name: word, value: call('scalar-at', at, number(0)) }],
    [2, 'if', { condition: binary('greater', word, letter) }],
    [3, 'assign', { name: copied, value: word }],
    [2, 'assign', { name: letter, value: copied }],
    [1, 'if', { condition: binary('equal', letter, text('')) }],
    [2, 'assign', { name: output, value: binary('add', output, text('!')) }],
    [1, 'assign', { name: output, value: binary('add', output, letter) }],
    [1, 'return-value', { value: output }],
    ...['', '🐈x', 'ab'].map((s) => [
      0,
      'print-line',
      { value: call('pick', ['array', { elements: ['items', [text(s)]] }]) },
    ]),
  ];
  verify(rows, '!\n🐈\na\n');
});

it('groups ordered SQL fragments and preserves empty batch outputs', () => {
  const rows = [
    [0, 'function', { name: name('format'), parameters: ['params', [input]] }],
    [1, 'declare', { name: output, value: text('') }],
    [
      1,
      'if',
      { condition: binary('greater', call('scalar-length', input), number(0)) },
    ],
    [
      2,
      'assign',
      {
        name: output,
        value: binary('add', output, call('scalar-at', input, number(0))),
      },
    ],
    [2, 'assign', { name: output, value: binary('add', output, text('!')) }],
    [1, 'return-value', { value: output }],
    ...[1, 0, 2, 0, 1, 2, 0, 3].map((n) => [
      0,
      'print-line',
      { value: call('format', text('ω'.repeat(n))) },
    ]),
  ];
  const sql = verify(rows, 'ω!\n\nω!\n\nω!\nω!\n\nω!\n');
  assert.match(sql, /group_concat\(ut_row, '' ORDER BY ut_tick\)/u);
});
