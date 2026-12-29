import { it } from 'test-anywhere';
import { sqlSource } from '../../examples/rosetta/priority/recipe-sql.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const name = (value) => ['name', value];
const call = (fn, ...args) => [
  'call',
  { callee: name(fn), arguments: ['items', args] },
];
const parameters = ['input', 'start', 'end', 'expected'].map(name);
const slice = call('scalar-slice', ...parameters.slice(0, 3));
const cases = [
  ['😀ab', -2, 2, '😀a'],
  ['é', 0, 9, 'é'],
  ['next', 2, 1, ''],
  ['', 1, 4, ''],
  ['abc', 0, 2, 'az'],
  ['abc', 0, 3, 'ab'],
];

function check(body, stdout) {
  const sql = sqlSource([
    [
      0,
      'function',
      { name: name('check'), parameters: ['params', parameters] },
    ],
    ...body,
    ...cases.map(([input, start, end, expected]) => [
      0,
      'print-line',
      {
        value: call(
          'check',
          ['text', input],
          ['number', String(start)],
          ['number', String(end)],
          ['text', expected]
        ),
      },
    ]),
  ]);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', [{ stdout }]);
  assertBehavior(observe, js, 'javascript', [{ stdout }]);
}

it('compares packed slices by scalar content and length', () => {
  const left = call('scalar-compare', slice, name('expected'));
  const value = ['equal', { left, right: ['number', '0'] }];
  check([[1, 'return-value', { value }]], '1\n1\n1\n1\n0\n0\n');
});

it('compares a clamped slice with a Unicode literal on either side', () => {
  const literal = ['text', '😀a'];
  for (const [left, right] of [
    [slice, literal],
    [literal, slice],
  ]) {
    const value = ['equal', { left, right }];
    check([[1, 'return-value', { value }]], '1\n0\n0\n0\n0\n0\n');
  }
});

it('clamps both slice bounds without reading adjacent packed inputs', () => {
  const output = name('output');
  check(
    [
      [1, 'declare', { name: output, value: ['text', '>'] }],
      [
        1,
        'assign',
        { name: output, value: ['add', { left: output, right: slice }] },
      ],
      [1, 'return-value', { value: output }],
    ],
    '>😀a\n>é\n>\n>\n>ab\n>abc\n'
  );
});

it('decodes a returned slice into fresh text for every call', () => {
  check([[1, 'return-value', { value: slice }]], '😀a\né\n\n\nab\nabc\n');
});

it('indexes a local literal used only through scalar slices', () => {
  const tokens = name('tokens');
  const value = call('scalar-slice', tokens, name('start'), name('end'));
  check(
    [
      [1, 'declare', { name: tokens, value: ['text', '😀IV'] }],
      [1, 'return-value', { value }],
    ],
    '😀I\n😀IV\n\nIV\n😀I\n😀IV\n'
  );
});

it('updates presence only when a scalar or slice adds characters', () => {
  const output = name('output');
  const empty = ['text', ''];
  const append = (right) => ({
    name: output,
    value: ['add', { left: output, right }],
  });
  const present = ['not-equal', { left: output, right: empty }];
  const first = call('scalar-at', name('input'), ['number', '0']);
  check(
    [
      [1, 'declare', { name: output, value: empty }],
      [1, 'assign', append(slice)],
      [1, 'if', { condition: present }],
      [2, 'assign', { name: output, value: empty }],
      [2, 'assign', append(first)],
      [1, 'if', { condition: present }],
      [2, 'assign', append(['text', '!'])],
      [1, 'return-value', { value: output }],
    ],
    '😀!\né!\n\n\na!\na!\n'
  );
});

it('tracks presence when appending a named immutable slice', () => {
  const part = name('part');
  const output = name('output');
  const empty = ['text', ''];
  const append = (right) => ({
    name: output,
    value: ['add', { left: output, right }],
  });
  check(
    [
      [1, 'declare', { name: output, value: empty }],
      [1, 'declare', { name: part, value: slice }],
      [1, 'assign', append(part)],
      [1, 'if', { condition: ['not-equal', { left: output, right: empty }] }],
      [2, 'assign', append(['text', '!'])],
      [1, 'return-value', { value: output }],
    ],
    '😀a!\né!\n\n\nab!\nabc!\n'
  );
});
