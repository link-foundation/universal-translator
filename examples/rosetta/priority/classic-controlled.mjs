// Additional exercises requiring effects outside the integer subset.
const name = (x) => ['name', x];
const num = (x) => ['number', String(x)];
const text = (x) => ['text', x];
const op = (key, left, right) => [key, { left, right }];
const declare = (depth, key, value) => [
  depth,
  'declare',
  { name: name(key), value },
];
const assign = (depth, key, value) => [
  depth,
  'assign',
  { name: name(key), value },
];
const write = (depth, value) => [depth, 'print-line', { value }];
const random = (bound) => [
  'call',
  { callee: name('random-below'), arguments: ['items', [num(bound)]] },
];
const table = name('table');
const element = (index) => ['element', { array: table, index }];
const loop = (key, last) => [
  0,
  'for',
  { variable: name(key), start: num(1), last: num(last) },
];
const x = name('first');
const y = name('second');
const delta = name('difference');
const pos = name('position');

export const effects = new Map([
  [
    16,
    [
      declare(0, 'buffer', ['read-file-bytes', { path: text('input.txt') }]),
      [
        0,
        'evaluate',
        {
          expression: [
            'write-file-bytes',
            { path: text('output.txt'), contents: name('buffer') },
          ],
        },
      ],
    ],
  ],
  [1623, [[0, 'print-error-line', { value: text('Goodbye, World!') }]]],
  [
    2206,
    [
      [0, 'while', { condition: ['bool', true] }],
      declare(1, 'first', random(20)),
      write(1, x),
      [1, 'if', { condition: op('equal', x, num(10)) }],
      [2, 'break-loop', {}],
      write(1, random(20)),
    ],
  ],
  [
    22873,
    [
      declare(0, 'table', ['new-array', { length: num(511), fill: num(0) }]),
      declare(0, 'step', num(0)),
      loop('position', 510),
      [
        1,
        'if',
        { condition: op('equal', op('remainder', pos, num(2)), num(0)) },
      ],
      assign(2, 'step', op('add', name('step'), num(1))),
      declare(1, 'previous', element(op('subtract', pos, num(1)))),
      [
        1,
        'set-element',
        {
          name: table,
          index: pos,
          value: op('add', name('previous'), name('step')),
        },
      ],
      loop('sample', 10),
      declare(1, 'first', random(256)),
      declare(1, 'second', random(256)),
      declare(1, 'difference', op('subtract', x, y)),
      [1, 'if', { condition: op('less', delta, num(0)) }],
      assign(2, 'difference', op('subtract', y, x)),
      declare(1, 'outer', element(op('add', x, y))),
      declare(1, 'inner', element(delta)),
      ...[x, y, op('subtract', name('outer'), name('inner'))].flatMap(
        (value) => [
          [1, 'print', { value }],
          [1, 'print', { value: text(' ') }],
        ]
      ),
      write(1, op('multiply', x, y)),
    ],
  ],
]);
