// Exercise independent Bash inputs with values outside the pinned runs.
import { throws } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bashSource } from '../../examples/rosetta/priority/bash.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const args = ['', 'two words', '*', '$HOME', 'a\nb'];
const binary = { base64: Buffer.from([0, 10, 255, 128, 0]).toString('base64') };
const text = 'Δ\0🌱\r\n\n';
const cases = new Map([
  [403, { args, stdout: args.map((arg) => `${arg}\n`).join('') }],
  [439, { input: '17\r\n5\n', stdout: '22\n0\n' }],
  [9350, { input: 'Δ🌱\0\r\n', stdout: 'Δ\n🌱\n\0\n\r\n\n\n' }],
  [
    722,
    {
      files: { 'program.bf': ',.,.,.,.,.', 'input.bin': binary },
      written: { 'output.bin': binary },
      stdout: '',
    },
  ],
  [
    1548,
    {
      files: {
        'raster.bin': {
          base64: Buffer.from([0, 1, 0, 1, 0, 31, 0, 12, 0, 8, 0, 30]).toString(
            'base64'
          ),
        },
      },
      written: { 'color.ppm': 'P6\n1 1\n31\n\f\b\x1e' },
      stdout: '',
    },
  ],
  [1219, { stdout: '11\n12\n13\n7\n1\n4\n9\n16\n' }],
  [1917, { stdout: '25\n17\n36\n' }],
  [2330, { stdout: '1\n0\n0\n1\n' }],
  [6175, { input: 'aa🌱\na🌱a\nabc\n', stdout: 'aa🌱\nabc\n' }],
  [
    7194,
    {
      files: { 'message.bin': binary },
      written: { 'copy.bin': binary },
      stdout: '',
    },
  ],
  [
    8047,
    {
      input: '<who> saw <what> with <who>\n\nA B\n* $HOME\n',
      stdout: 'who\nwhat\nA B saw * $HOME with A B\n',
    },
  ],
  [
    10192,
    {
      files: {
        '.hidden': '',
        'two words': '',
        café: '',
      },
      stdout: '.hidden\ncafé\ntwo words\n',
    },
  ],
  [
    10848,
    {
      files: { 'input.txt': text },
      written: { 'output.txt': text },
      stdout: '',
    },
  ],
]);
const engine = javascriptEngine();
const observe = fixtureObserver();
function check(rows, run) {
  const source = bashSource(rows);
  const js = checkedTranslation(engine, source, 'bash', 'javascript');
  if (process.env.UT_TRANSLATION_ONLY === '1') {
    return;
  }
  assertBehavior(observeProgram, source, 'bash', [run]);
  assertBehavior(observe, js, 'javascript', [run]);
}

// Keep the original wide decimal literal when inferring the binding type.
function wideBinding(value) {
  const name = ['name', 'var0'];
  return [
    [0, 'declare', { name, value: ['number', value] }],
    [
      0,
      'print-line',
      { value: ['subtract', { left: name, right: ['number', '1'] }] },
    ],
  ];
}
check(wideBinding('9007199254740991'), { stdout: '9007199254740990\n' });
throws(
  () => bashSource(wideBinding('9223372036854775808')),
  /signed 64-bit range/u
);

// Exercise both conversions with mixed-case base-36 digits outside the
// pinned examples. The result must keep its sign when changing bases.
const convert = (op, input, radix) => [
  'call',
  {
    callee: ['name', op],
    arguments: ['items', [input, ['number', String(radix)]]],
  },
];
check(
  [
    [
      0,
      'declare',
      {
        name: ['name', 'var0'],
        value: convert('parse-integer-radix', ['text', '-Aa'], 36),
      },
    ],
    [
      0,
      'print-line',
      { value: convert('format-integer-radix', ['name', 'var0'], 16) },
    ],
  ],
  { stdout: '-172\n' }
);

// A direct draw stores REPLY, while an arithmetic operand runs in a
// subshell. Both must advance the same fixture stream in source order.
const draw = [
  'call',
  {
    callee: ['name', 'random-below'],
    arguments: ['items', [['number', '10']]],
  },
];
check(
  [
    [0, 'declare', { name: ['name', 'var0'], value: draw }],
    [0, 'print-line', { value: ['name', 'var0'] }],
    [
      0,
      'print-line',
      { value: ['add', { left: ['number', '1'], right: draw }] },
    ],
    [0, 'print-line', { value: draw }],
  ],
  { randomDraws: { bound: 10, values: [0, 9, 3] }, stdout: '0\n10\n3\n' }
);

// Append text without losing an embedded NUL or a trailing newline.
check(
  [
    [
      0,
      'declare',
      {
        name: ['name', 'var0'],
        value: ['read-file', { path: ['text', 'body.txt'] }],
      },
    ],
    [
      0,
      'evaluate',
      {
        expression: [
          'append-file',
          { path: ['text', 'tail.txt'], contents: ['name', 'var0'] },
        ],
      },
    ],
  ],
  {
    files: { 'tail.txt': 'prefix', 'body.txt': text },
    written: { 'tail.txt': `prefix${text}` },
    stdout: '',
  }
);

// A command substitution would swallow each printed counter value.
const callee = ['name', 'var0'];
const parameter = ['name', 'var1'];
const counter = ['name', 'var2'];
const condition = ['call', { callee, arguments: ['items', [counter]] }];
check(
  [
    [0, 'function', { name: callee, parameters: ['params', [parameter]] }],
    [1, 'print-line', { value: parameter }],
    [
      1,
      'return-value',
      { value: ['less', { left: parameter, right: ['number', '2'] }] },
    ],
    [0, 'declare', { name: counter, value: ['number', '0'] }],
    [0, 'while', { condition }],
    [
      1,
      'assign',
      {
        name: counter,
        value: ['add', { left: counter, right: ['number', '1'] }],
      },
    ],
  ],
  { stdout: '0\n1\n2\n' }
);

// Preserve two independent binary64 results while building a vector.
// Recompute the comparison each time the fractional counter changes.
const half = ['number', '0.5'];
const sum = ['add', { left: half, right: ['number', '0.75'] }];
const product = ['multiply', { left: sum, right: ['number', '2.0'] }];
check(
  [
    [0, 'function', { name: callee, parameters: ['params', [parameter]] }],
    [
      1,
      'declare',
      {
        name: counter,
        value: ['element', { array: parameter, index: ['number', '0'] }],
      },
    ],
    [
      1,
      'while',
      {
        condition: [
          'less',
          {
            left: counter,
            right: ['element', { array: parameter, index: ['number', '1'] }],
          },
        ],
      },
    ],
    [
      2,
      'assign',
      { name: counter, value: ['add', { left: counter, right: half }] },
    ],
    [1, 'return-value', { value: counter }],
    [
      0,
      'print-line',
      {
        value: [
          'call',
          {
            callee,
            arguments: [
              'items',
              [['array', { elements: ['items', [sum, product]] }]],
            ],
          },
        ],
      },
    ],
  ],
  { stdout: '2.75\n' }
);

// An arithmetic test with command substitution must still be able to
// read a nested subscript when deciding whether to compare two strings.
const indices = [
  'array',
  {
    elements: [
      'items',
      [
        ['number', '1'],
        ['number', '0'],
      ],
    ],
  },
];
const index = ['element', { array: counter, index: ['number', '0'] }];
check(
  [
    [0, 'declare', { name: counter, value: indices }],
    [
      0,
      'if',
      {
        condition: [
          'and',
          {
            left: [
              'equal',
              {
                left: ['element', { array: counter, index }],
                right: ['number', '0'],
              },
            ],
            right: ['less', { left: ['text', 'a'], right: ['text', 'b'] }],
          },
        ],
      },
    ],
    [1, 'print-line', { value: ['text', 'matched'] }],
  ],
  { stdout: 'matched\n' }
);

// A zero-argument procedure writes to stdout through the dispatcher.
check(
  [
    [0, 'function-without-parameters', { name: callee }],
    [1, 'print-line', { value: ['text', 'called'] }],
    [0, 'function', { name: counter, parameters: ['params', [parameter]] }],
    [
      1,
      'evaluate',
      { expression: ['invoke-without-arguments', { target: parameter }] },
    ],
    [
      0,
      'evaluate',
      {
        expression: [
          'call',
          {
            callee: counter,
            arguments: ['items', [['function-reference', { name: callee }]]],
          },
        ],
      },
    ],
  ],
  { stdout: 'called\n' }
);

// A text parameter and a numeric local share a recipe name. The adjacent
// loop counter needs a separate slot when they are renamed.
check(
  [
    [0, 'function', { name: callee, parameters: ['params', [parameter]] }],
    [1, 'return-value', { value: parameter }],
    [0, 'declare', { name: parameter, value: ['number', '2'] }],
    [0, 'for', { variable: counter, start: ['number', '0'], end: parameter }],
    [
      1,
      'print-line',
      { value: ['call', { callee, arguments: ['items', [['text', 'x']]] }] },
    ],
    [1, 'print-line', { value: counter }],
  ],
  { stdout: 'x\n0\nx\n1\n' }
);

// Scalar splitting must preserve whitespace, shell syntax and non-BMP text.
check(
  [
    [
      0,
      'declare',
      {
        name: counter,
        value: [
          'call',
          {
            callee: ['name', 'scalar-characters'],
            arguments: ['items', [['text', 'Δ🌱 *\n']]],
          },
        ],
      },
    ],
    [0, 'print-line', { value: ['length', { array: counter }] }],
    ...[1, 2, 3, 4].map((i) => [
      0,
      'print',
      { value: ['element', { array: counter, index: ['number', String(i)] }] },
    ]),
  ],
  { stdout: '5\n🌱 *\n' }
);

// Repeated vectors and empty strings must preserve argument
// boundaries, even for text containing shell syntax.
const select = [
  [
    0,
    'function',
    { name: callee, parameters: ['params', [parameter, counter]] },
  ],
  [
    1,
    'return-value',
    { value: ['element', { array: parameter, index: counter }] },
  ],
];
const words = [
  'array',
  { elements: ['items', args.map((value) => ['text', value])] },
];
function lookup(vector, index) {
  return [
    0,
    'print-line',
    {
      value: [
        'call',
        { callee, arguments: ['items', [vector, ['number', String(index)]]] },
      ],
    },
  ];
}
check(
  [
    ...select,
    ...args.map((_, i) => lookup(words, i)),
    lookup(['array', { elements: ['items', [['text', 'other']]] }], 0),
    lookup(words, 1),
  ],
  { stdout: `${[...args, 'other', 'two words'].join('\n')}\n` }
);
throws(
  () => bashSource([...select, lookup(words, 0), lookup(counter, 0)]),
  /Expected constant Bash text vectors/u
);

// An untyped empty list inherits the text element type at this position.
const empty = ['new-array', { length: ['number', '0'], fill: ['number', '0'] }];
check(
  [
    select[0],
    [1, 'return-value', { value: ['length', { array: parameter }] }],
    lookup(words, 0),
    lookup(empty, 0),
    lookup(words, 0),
  ],
  { stdout: '5\n0\n5\n' }
);

for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!cases.has(pageid)) {
    continue;
  }
  check(rows, cases.get(pageid));
  cases.delete(pageid);
}
if (cases.size) {
  throw new Error('Missing controlled Bash recipe');
}
