import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  largeArray,
  packedVectors,
} from '../../examples/rosetta/priority/recipe-sql-arrays.mjs';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (id) => ['name', id];
const number = (n) => ['number', String(n)];

function batch(count) {
  const params = Array.from({ length: count }, (_, i) => name(`arg${i}`));
  const callee = name('update');
  const value = ['add', { left: params[0], right: params.at(-1) }];
  return [
    [0, 'function', { name: callee, parameters: ['params', params] }],
    [1, 'assign', { name: params[0], value }],
    [1, 'return-value', { value: params[0] }],
    ...[1, 5].map((n) => {
      const args = params.map((_, i) => number(i + n));
      return [
        0,
        'print-line',
        { value: ['call', { callee, arguments: ['items', args] }] },
      ];
    }),
  ];
}

it('reads immutable batch arguments in place but preserves writes to a parameter', () => {
  for (const count of [17, 33]) {
    const sql = sqlSource(batch(count));
    const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
    const runs = [{ stdout: `${count + 1}\n${count + 9}\n` }];
    for (const [source, language] of [
      [sql, 'sql'],
      [js, 'javascript'],
    ]) {
      assertBehavior(fixtureObserver(), source, language, runs);
    }
  }
});

it('still enforces the column budget on packed input tables', () => {
  assert.throws(
    () => sqlSource(batch(64)),
    /Unsupported SQL recipe: column count/u
  );
});

it('skips trailing zero copies without reducing the reserved size or its limit', () => {
  const bindings = [];
  const flow = {
    bind(value) {
      bindings.push(value);
      return `cell${bindings.length}`;
    },
    steps: [],
    emit(row) {
      this.steps.push(row);
      return row;
    },
    arrayWrite() {},
    element() {},
  };
  const values = [1, 0, 2, ...Array(125).fill(0)];
  largeArray(flow, values, String, true);
  assert.deepEqual(bindings, ['128', '0', 'json_array(1, 0, 2)']);
  assert.throws(
    () => largeArray(flow, [1, ...Array(1024).fill(0)], String, true),
    /Unsupported SQL recipe: large array/u
  );
});

it('keeps cyclic, increasing and repeated numeric inputs compact across large batches', () => {
  const [fn, assign, result] = batch(17);
  result[2].value = ['add', { left: name('arg0'), right: name('arg15') }];
  const calls = Array.from({ length: 66 }, (_, i) => {
    const args = Array.from({ length: 17 }, (_, n) =>
      number(n === 16 ? Math.floor(i / 3) : n === 15 ? i : i % 2)
    );
    return [
      0,
      'print-line',
      {
        value: ['call', { callee: name('update'), arguments: ['items', args] }],
      },
    ];
  });
  const sql = sqlSource([fn, assign, result, ...calls]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const stdout = calls
    .map((_, i) => `${i + (i % 2) + Math.floor(i / 3)}\n`)
    .join('');
  assertBehavior(fixtureObserver(), js, 'javascript', [{ stdout }]);
});

it('allocates positive vectors per call but preserves zero lengths in the same batch', () => {
  const callee = name('sizes');
  const n = name('n');
  const total = name('total');
  const add = (left, right) => ['add', { left, right }];
  const vectors = Array.from({ length: 5 }, (_, i) => name(`items${i}`));
  const rows = [
    [0, 'function', { name: callee, parameters: ['params', [n]] }],
    [1, 'declare', { name: total, value: number(0) }],
    ...vectors.map((key, i) => [
      1,
      'declare',
      {
        name: key,
        value: [
          'new-array',
          { length: i ? add(n, number(i)) : n, fill: number(i) },
        ],
      },
    ]),
    // The original reset loops push this plan past 128 transitions.
    ...Array.from({ length: 95 }, () => [
      1,
      'assign',
      { name: total, value: add(total, number(1)) },
    ]),
    [
      1,
      'return-value',
      {
        value: vectors.reduce(
          (sum, array) => add(sum, ['length', { array }]),
          total
        ),
      },
    ],
    ...[2, 0, 3].map((size) => [
      0,
      'print-line',
      {
        value: ['call', { callee, arguments: ['items', [number(size)]] }],
      },
    ]),
  ];
  const sql = sqlSource(rows);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { stdout: '115\n105\n120\n' },
  ]);
});

it('preserves text when a previous value is copied through a temporary', () => {
  const left = name('left');
  const right = name('right');
  const previous = name('previous');
  const sql = sqlSource([
    [0, 'declare', { name: left, value: ['text', '01'] }],
    [0, 'declare', { name: right, value: ['text', '2'] }],
    [0, 'declare', { name: previous, value: left }],
    [0, 'assign', { name: left, value: ['join', { left, right }] }],
    [0, 'assign', { name: right, value: previous }],
    [0, 'print-line', { value: left }],
    [0, 'print-line', { value: right }],
  ]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { stdout: '012\n01\n' },
  ]);
});

function words(first, second, delimiter = '\r') {
  const callee = name('format');
  const array = name('input');
  const sep = name('delimiter');
  const value = name('output');
  const index = name('i');
  const current = ['element', { array, index }];
  const text = (s) => ['text', s];
  const append = (right) => [
    3,
    'assign',
    { name: value, value: ['join', { left: value, right }] },
  ];
  return [
    [0, 'function', { name: callee, parameters: ['params', [array, sep]] }],
    [1, 'declare', { name: value, value: text('') }],
    [1, 'declare', { name: index, value: number(0) }],
    [
      1,
      'while',
      { condition: ['less', { left: index, right: ['length', { array }] }] },
    ],
    [2, 'if', { condition: ['equal', { left: current, right: sep }] }],
    append(text('|')),
    [2, 'else', {}],
    append(current),
    [
      2,
      'assign',
      { name: index, value: ['add', { left: index, right: number(1) }] },
    ],
    [1, 'return-value', { value }],
    ...[first, second].map((list, i) => {
      const input = ['array', { elements: ['items', list.map(text)] }];
      const args = [input, text(i ? delimiter : '\r')];
      return [
        0,
        'print-line',
        { value: ['call', { callee, arguments: ['items', args] }] },
      ];
    }),
  ];
}
it('packs long word batches, comparing control codes without printing them', () => {
  const first = [...Array(52).fill('🍎'), '\r', "'"];
  const second = ['\r', ...Array(49).fill('x')];
  const sql = sqlSource(words(first, second));
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  assertBehavior(fixtureObserver(), js, 'javascript', [
    { stdout: `${'🍎'.repeat(52)}|'\n|${'x'.repeat(49)}\n` },
  ]);
});
it('refuses to fold a varying delimiter or overflow the dictionary', () => {
  const first = Array(55).fill('a');
  const second = Array(51).fill('b');
  assert.throws(() => sqlSource(words(first, second, 'x')), /text projection/u);
  const unique = Array.from({ length: 101 }, (_, i) => String(i));
  assert.throws(() => sqlSource(words(unique, second)), /large array/u);
});

it('shares only identical immutable scalar buffers and keeps sentinel positions', () => {
  const columns = [];
  const flow = {
    compact: true,
    column(values) {
      columns.push(values);
      return 'input';
    },
  };
  const terms = [
    ['text', '🌱x'],
    ['text', '🌱x'],
  ];
  const shared = packedVectors(flow, terms, true);
  assert.deepEqual(columns, [[0, 127793, 120, 0]]);
  assert.deepEqual(shared.lengths, [2, 2]);
  assert.equal(shared.read().offset, '1');
  assert.equal(shared.read().length, '2');
  terms[1][1] = '🌱y';
  packedVectors(flow, terms, true);
  assert.deepEqual(columns[1], [0, 127793, 120, 127793, 121, 0]);
});

function byteBatch(lengths) {
  const callee = name('lastByte');
  const array = name('bytes');
  const size = ['length', { array }];
  const index = ['subtract', { left: size, right: number(1) }];
  return [
    [0, 'function', { name: callee, parameters: ['params', [array]] }],
    [1, 'if', { condition: ['equal', { left: size, right: number(0) }] }],
    [2, 'return-value', { value: number(-1) }],
    [1, 'return-value', { value: ['element', { array, index }] }],
    ...lengths.map((length, i) => {
      const bytes = Array.from({ length }, (_, j) => number((i + j) % 256));
      const input = ['array', { elements: ['items', bytes] }];
      return [
        0,
        'print-line',
        { value: ['call', { callee, arguments: ['items', [input]] }] },
      ];
    }),
  ];
}

it('reads packed byte slices across cell and chunk boundaries, including empty inputs', () => {
  const sql = sqlSource(byteBatch([384, 0, 385, 257, 1, 2, 3]));
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [{ stdout: '127\n-1\n130\n3\n4\n6\n8\n' }];
  assertBehavior(fixtureObserver(), sql, 'sql', runs);
  assertBehavior(fixtureObserver(), js, 'javascript', runs);
});

it('rejects writes to packed slices and oversized individual inputs', () => {
  const rows = byteBatch(Array(33).fill(32));
  rows.splice(1, 0, [
    1,
    'set-element',
    { name: name('bytes'), index: number(0), value: number(0) },
  ]);
  assert.throws(() => sqlSource(rows), /write to input slice/u);
  assert.throws(() => sqlSource(byteBatch([1025])), /large array/u);
});
