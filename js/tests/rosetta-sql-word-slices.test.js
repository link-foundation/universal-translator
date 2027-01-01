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
const text = (s) => ['text', s];
const words = (list) => ['array', { elements: ['items', list.map(text)] }];
const call = (op, ...args) => [
  'call',
  { callee: name(op), arguments: ['items', args] },
];
const binary = (op, left, right) => [op, { left, right }];
const array = name('words');
const word = (index) => ['element', { array, index }];
const cursor = name('cursor');
const zero = number(0);
const prefix = (index, width) => call('scalar-slice', word(index), zero, width);

function recipe(body, inputs) {
  return [
    [0, 'function', { name: name('read'), parameters: ['params', [array]] }],
    ...body,
    ...inputs.map((input) => [0, 'print-line', { value: call('read', input) }]),
  ];
}

function check(body, lists, stdout) {
  const sql = sqlSource(recipe(body, lists.map(words)));
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', [{ stdout }]);
  assertBehavior(observe, js, 'javascript', [{ stdout }]);
}

it('recomputes a word slice in a while comparison after each change in width', () => {
  const part = prefix(zero, cursor);
  check(
    [
      [
        1,
        'declare',
        { name: cursor, value: call('scalar-length', word(zero)) },
      ],
      [1, 'while', { condition: binary('not-equal', part, word(number(1))) }],
      [
        2,
        'assign',
        { name: cursor, value: binary('subtract', cursor, number(1)) },
      ],
      [1, 'return-value', { value: part }],
    ],
    [
      ['🍏ab', '🍏'],
      ['abc', ''],
      ['éé', 'éé'],
    ],
    '🍏\n\néé\n'
  );
});

it('retains a saved word slice while a character lookup advances to the next word', () => {
  const saved = name('saved');
  const output = name('output');
  check(
    [
      [1, 'declare', { name: cursor, value: zero }],
      [1, 'declare', { name: saved, value: prefix(cursor, number(1)) }],
      [
        1,
        'while',
        {
          condition: binary(
            'not-equal',
            call('scalar-at', word(cursor), zero),
            text('!')
          ),
        },
      ],
      [2, 'assign', { name: cursor, value: binary('add', cursor, number(1)) }],
      [1, 'declare', { name: output, value: text('') }],
      [1, 'assign', { name: output, value: binary('add', output, saved) }],
      [1, 'return-value', { value: output }],
    ],
    [
      ['🍏a', 'xy', '!!'],
      ['éa', '!!'],
    ],
    '🍏\né\n'
  );
});

it('rejects packed views of a locally modified word table', () => {
  const local = name('table');
  const first = ['element', { array: local, index: zero }];
  const rows = recipe(
    [
      [1, 'declare', { name: local, value: words(['a']) }],
      [1, 'set-element', { name: local, index: zero, value: text('b') }],
      [
        1,
        'return-value',
        { value: call('scalar-slice', first, zero, number(1)) },
      ],
    ],
    [number(1)]
  );
  assert.throws(() => sqlSource(rows), /mutable word slice/u);
});

it('searches a constant dictionary with a saved slice and a changing index', () => {
  const saved = name('saved');
  const dictionary = name('dictionary');
  const entry = ['element', { array: dictionary, index: cursor }];
  const labels = ['a'.repeat(65), '🍏é', '🍏', ''];
  check(
    [
      [1, 'declare', { name: dictionary, value: words(labels) }],
      [1, 'declare', { name: saved, value: prefix(zero, number(2)) }],
      [1, 'declare', { name: cursor, value: zero }],
      [1, 'while', { condition: binary('not-equal', saved, entry) }],
      [2, 'assign', { name: cursor, value: binary('add', cursor, number(1)) }],
      [1, 'return-value', { value: cursor }],
    ],
    [['🍏é?'], ['🍏'], ['']],
    '1\n2\n3\n'
  );
});
