#!/usr/bin/env node
// Independent algorithms, written in the profiles' sentence templates. This
// builder never consumes the JS reference or invokes the translator.
import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.mjs';
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
import { render } from './controlled-phrases.mjs';

function sentences(profile) {
  const { phrase, line, block, name, text } = render(profile);
  const separator = `${profile.listSeparator} `;
  const conjunction = profile.listAnd ? ` ${profile.listAnd} ` : separator;
  const call = (callee, ...args) =>
    phrase('call', { callee: name(callee), arguments: args.join(separator) });
  const binary = (key, left, right) => phrase(key, { left, right });
  const print = (depth, value) => line(depth, 'print-line', { value });
  return {
    name,
    text,
    call,
    binary,
    print,
    separator,
    phrase,
    declare: (depth, key, value) =>
      line(depth, 'declare', { name: name(key), value }),
    assign: (depth, key, value) =>
      line(depth, 'assign', { name: name(key), value }),
    define: (key, ...parameters) =>
      block(0, 'function', {
        name: name(key),
        parameters:
          parameters.length > 1
            ? parameters.slice(0, -1).map(name).join(separator) +
              conjunction +
              name(parameters.at(-1))
            : name(parameters[0]),
      }),
    loop: (depth, condition) => block(depth, 'while', { condition }),
    when: (depth, condition) => block(depth, 'if', { condition }),
    give: (depth, value) => line(depth, 'return-value', { value }),
    calls: (key, samples) => [
      '',
      ...samples.map((sample) => print(0, call(key, ...sample))),
    ],
    block,
    line,
  };
}

function foreach(
  { declare, phrase, separator, name, block, print, binary },
  profile
) {
  const array = name('entries');
  const contents = phrase('array', { elements: [7, -4, 7, 0].join(separator) });
  // Derived evaluation forms are accepted on input only. Prefer the native
  // counting loop when this language has no dedicated traversal sentence.
  const each = profile.explicitForEach;
  return [
    declare(0, 'entries', contents),
    ...(each
      ? [
          block(0, 'for-each', { variable: name('entry'), array }),
          print(1, name('entry')),
        ]
      : [
          block(0, 'for', {
            variable: name('offset'),
            start: 0,
            last: binary('subtract', phrase('length', { array }), 1),
          }),
          print(1, phrase('element', { array, index: name('offset') })),
        ]),
  ];
}

function postTest({ name, declare, assign, loop, binary, print, when, line }) {
  const current = name('current');
  return [
    declare(0, 'current', 0),
    loop(0, binary('equal', 1, 1)),
    assign(1, 'current', binary('add', 1, current)),
    print(1, current),
    declare(1, 'residue', binary('remainder', current, 6)),
    when(1, binary('equal', name('residue'), 0)),
    line(2, 'break-loop', {}),
  ];
}

function leapYear({ name, text, define, when, declare, give, binary, calls }) {
  const divisible = (key, divisor, result) => [
    declare(1, key, binary('remainder', name('year'), divisor)),
    when(1, binary('equal', name(key), 0)),
    give(2, text(result)),
  ];
  return [
    define('calendar', 'year'),
    ...divisible('cycle', 400, 'leap'),
    ...divisible('century', 100, 'common'),
    ...divisible('quarter', 4, 'leap'),
    give(1, text('common')),
    ...calls(
      'calendar',
      [1582, 1600, 1700, 1900, 1996, 1999, 2000, 2004, 2024, 2100, 2400].map(
        (year) => [year]
      )
    ),
  ];
}

function evenOrOdd({ name, text, define, when, declare, give, binary, calls }) {
  return [
    define('classify', 'candidate'),
    declare(1, 'residue', binary('remainder', name('candidate'), 2)),
    when(1, binary('not-equal', name('residue'), 0)),
    give(2, text('odd')),
    give(1, text('even')),
    ...calls(
      'classify',
      [-2147483648, -31, -30, -1, 0, 1, 2, 37, 46, 2147483647].map((n) => [n])
    ),
  ];
}

function digitSum({
  name,
  define,
  declare,
  assign,
  loop,
  give,
  binary,
  calls,
}) {
  const quotient = name('quotient');
  const radix = name('radix');
  return [
    define('checksum', 'number', 'radix'),
    declare(1, 'quotient', name('number')),
    declare(1, 'total', 0),
    loop(1, binary('not-equal', quotient, 0)),
    declare(2, 'digit', binary('remainder', quotient, radix)),
    assign(2, 'quotient', binary('divide', quotient, radix)),
    assign(2, 'total', binary('add', name('digit'), name('total'))),
    give(1, name('total')),
    ...calls('checksum', [
      [1, 10],
      [1234, 10],
      [254, 16],
      [3854, 16],
      [0, 7],
      [2147483647, 2],
      [46655, 36],
    ]),
  ];
}

function repeatText({
  name,
  text,
  define,
  declare,
  assign,
  loop,
  give,
  binary,
  calls,
}) {
  return [
    define('copies', 'fragment', 'quantity'),
    declare(1, 'buffer', text('')),
    declare(1, 'remaining', name('quantity')),
    loop(1, binary('greater', name('remaining'), 0)),
    assign(2, 'buffer', binary('join', name('fragment'), name('buffer'))),
    assign(2, 'remaining', binary('subtract', name('remaining'), 1)),
    give(1, name('buffer')),
    ...calls('copies', [
      [text('ha'), 5],
      [text('*'), 3],
    ]),
  ];
}

function palindrome({
  name,
  text,
  define,
  declare,
  assign,
  loop,
  when,
  give,
  binary,
  call,
  print,
  phrase,
}) {
  const word = name('sample');
  const front = name('front');
  const back = name('back');
  return [
    define('mirror', 'sample'),
    declare(1, 'front', 0),
    declare(1, 'back', call('scalar-length', word)),
    loop(1, binary('less', front, back)),
    assign(2, 'back', binary('subtract', back, 1)),
    declare(2, 'prefix', call('scalar-at', word, front)),
    declare(2, 'suffix', call('scalar-at', word, back)),
    when(
      2,
      binary(
        'not-equal',
        call('scalar-compare', name('prefix'), name('suffix')),
        0
      )
    ),
    give(3, text('no')),
    assign(2, 'front', binary('add', front, 1)),
    give(1, text('yes')),
    '',
    print(0, call('mirror', phrase('read-line', {}))),
  ];
}

function compareIntegers({
  name,
  text,
  define,
  declare,
  assign,
  block,
  when,
  give,
  binary,
  call,
  print,
  phrase,
}) {
  const sample = name('sample');
  const equalText = (a, b) => binary('equal', call('scalar-compare', a, b), 0);
  const category = (operator, output) => [
    when(0, binary(operator, name('first'), name('second'))),
    print(1, text(output)),
  ];
  // Ignore the optional sign when collecting the magnitude, apply it last.
  return [
    define('parse', 'sample'),
    declare(1, 'magnitude', 0),
    declare(1, 'size', call('scalar-length', sample)),
    block(1, 'for', {
      variable: name('position'),
      start: 0,
      last: binary('subtract', name('size'), 1),
    }),
    declare(2, 'symbol', call('scalar-at', sample, name('position'))),
    block(2, 'for', { variable: name('digit'), start: 0, last: 9 }),
    declare(
      3,
      'candidate',
      call('scalar-at', text('0123456789'), name('digit'))
    ),
    when(3, equalText(name('candidate'), name('symbol'))),
    assign(4, 'magnitude', binary('multiply', 10, name('magnitude'))),
    assign(4, 'magnitude', binary('add', name('magnitude'), name('digit'))),
    when(1, equalText(call('scalar-at', sample, 0), text('-'))),
    give(2, binary('subtract', 0, name('magnitude'))),
    give(1, name('magnitude')),
    '',
    declare(0, 'first', call('parse', phrase('read-line', {}))),
    declare(0, 'second', call('parse', phrase('read-line', {}))),
    ...category('equal', 'equal'),
    ...category('greater', 'greater'),
    ...category('less', 'less'),
  ];
}

function quarterSquare({
  name,
  text,
  define,
  declare,
  assign,
  block,
  when,
  binary,
  give,
  call,
  phrase,
  print,
  line,
}) {
  const x = name('operand');
  const y = name('factor');
  const index = name('position');
  const entry = (key, offset) =>
    phrase('element', { array: name(key), index: offset });
  const column = (value) => [
    line(1, 'print', { value }),
    line(1, 'print', { value: text(' ') }),
  ];
  return [
    define('lookup', 'squares', 'operand', 'factor'),
    declare(1, 'difference', binary('subtract', y, x)),
    when(1, binary('less', name('difference'), 0)),
    assign(2, 'difference', binary('subtract', x, y)),
    declare(1, 'combined', binary('add', x, y)),
    declare(1, 'outer', entry('squares', name('combined'))),
    declare(1, 'inner', entry('squares', name('difference'))),
    give(1, binary('subtract', name('outer'), name('inner'))),
    '',
    declare(0, 'table', phrase('new-array', { length: 511, fill: 0 })),
    declare(0, 'step', 0),
    declare(0, 'toggle', 1),
    declare(0, 'total', 0),
    block(0, 'for', { variable: index, start: 1, last: 510 }),
    assign(1, 'toggle', binary('subtract', 1, name('toggle'))),
    assign(1, 'step', binary('add', name('step'), name('toggle'))),
    assign(1, 'total', binary('add', name('total'), name('step'))),
    line(1, 'set-element', {
      name: name('table'),
      index,
      value: name('total'),
    }),
    block(0, 'for', { variable: name('sample'), start: 1, last: 10 }),
    declare(1, 'first', call('random-below', 256)),
    declare(1, 'second', call('random-below', 256)),
    declare(
      1,
      'found',
      call('lookup', name('table'), name('first'), name('second'))
    ),
    ...column(name('first')),
    ...column(name('second')),
    ...column(name('found')),
    print(1, binary('multiply', name('first'), name('second'))),
  ];
}

const check = process.argv.includes('--check');
const profiles = controlledProfiles;
for (const [page, program] of [
  [1173, foreach],
  [1175, postTest],
  [5330, leapYear],
  [8088, evenOrOdd],
  [8845, digitSum],
  [2710, repeatText],
  [1541, palindrome],
  [469, compareIntegers],
  [22873, quarterSquare],
]) {
  const path = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const contract = JSON.parse(await readFile(path, 'utf8'));
  for (const id of profiles) {
    const profile = naturalLanguage(id);
    const source = [...program(sentences(profile), profile), ''].join('\n');
    if (check && contract.sources[id] !== source) {
      throw new Error(`Stale controlled ${id} fixture for page ${page}`);
    }
    contract.sources[id] = source;
  }
  if (!check) {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(page, profiles.length);
}
