import { readFile, writeFile } from 'node:fs/promises';
import {
  naturalLanguage,
  naturalLanguageIds,
} from '../../js/src/natural/catalog.js';
import { writeName } from '../../js/src/natural/writer.js';

function render(profile) {
  const phrase = (key, values) =>
    profile.templates[key][0].replace(/\{([\w-]+)\}/gu, (_, field) => {
      if (!Object.hasOwn(values, field)) {
        throw new Error(`Missing ${field} in the ${key} template`);
      }
      return values[field];
    });
  const line = (depth, key, values, end = profile.sentenceEnd) => {
    const text = phrase(key, values);
    return `${'  '.repeat(depth)}${text.charAt(0).toUpperCase()}${text.slice(1)}${end}`;
  };
  return {
    phrase,
    line,
    block: (depth, key, values) => line(depth, key, values, profile.blockEnd),
    name: (name) => writeName(name, profile),
    text: (value) => `${profile.quotes[0]}${value}${profile.quotes[1]}`,
  };
}

function factorial({ phrase, block, line, name }) {
  const callee = name('factorial');
  const count = name('number');
  const factor = name('factor');
  const product = name('product');
  const multiplied = phrase('multiply', { left: product, right: factor });
  return [
    block(0, 'function', { name: callee, parameters: count }),
    line(1, 'declare', { name: product, value: 1 }),
    block(1, 'for', { variable: factor, start: 2, last: count }),
    line(2, 'assign', { name: product, value: multiplied }),
    line(1, 'return-value', { value: product }),
    '',
    ...[0, 1, 5, 10].map((argumentsValue) =>
      line(0, 'print-line', {
        value: phrase('call', { callee, arguments: argumentsValue }),
      })
    ),
    '',
  ].join('\n');
}

function fizzBuzz({ phrase, block, line, name, text }) {
  const number = name('number');
  const third = name('third');
  const fifth = name('fifth');
  const isZero = (value) => phrase('equal', { left: value, right: 0 });
  const remainder = (divisor) =>
    phrase('remainder', { left: number, right: divisor });
  const print = (depth, value) => line(depth, 'print-line', { value });
  return [
    block(0, 'for', { variable: number, start: 1, last: 100 }),
    line(1, 'declare', { name: third, value: remainder(3) }),
    line(1, 'declare', { name: fifth, value: remainder(5) }),
    block(1, 'if', { condition: isZero(third) }),
    block(2, 'if', { condition: isZero(fifth) }),
    print(3, text('FizzBuzz')),
    block(2, 'else', {}),
    print(3, text('Fizz')),
    block(1, 'else', {}),
    block(2, 'if', { condition: isZero(fifth) }),
    print(3, text('Buzz')),
    block(2, 'else', {}),
    print(3, number),
    '',
  ].join('\n');
}

function fibonacci({ phrase, block, line, name }) {
  const callee = name('fibonacci');
  const index = name('index');
  const remaining = name('remaining');
  const first = name('first');
  const second = name('second');
  const sum = name('sum');
  return [
    block(0, 'function', { name: callee, parameters: index }),
    line(1, 'declare', { name: remaining, value: index }),
    line(1, 'declare', { name: first, value: 0 }),
    line(1, 'declare', { name: second, value: 1 }),
    block(1, 'while', {
      condition: phrase('greater', { left: remaining, right: 0 }),
    }),
    line(2, 'declare', {
      name: sum,
      value: phrase('add', { left: first, right: second }),
    }),
    line(2, 'assign', { name: first, value: second }),
    line(2, 'assign', { name: second, value: sum }),
    line(2, 'assign', {
      name: remaining,
      value: phrase('subtract', { left: remaining, right: 1 }),
    }),
    line(1, 'return-value', { value: first }),
    '',
    ...[0, 1, 2, 7, 12, 20, 40].map((argumentsValue) =>
      line(0, 'print-line', {
        value: phrase('call', { callee, arguments: argumentsValue }),
      })
    ),
    '',
  ].join('\n');
}

function steppedProgressions({ block, line, name }) {
  const term = name('term');
  const multiple = name('multiple');
  return [
    block(0, 'for-stepped', { variable: term, start: -4, end: 8, step: 3 }),
    line(1, 'print-line', { value: term }),
    block(0, 'for-stepped', { variable: multiple, start: 0, end: 11, step: 5 }),
    line(1, 'print-line', { value: multiple }),
    '',
  ].join('\n');
}

function countdown({ block, line, name }) {
  const term = name('term');
  return [
    block(0, 'for-stepped', { variable: term, start: 10, end: -1, step: -1 }),
    line(1, 'print-line', { value: term }),
    '',
  ].join('\n');
}

function cubeSums({ phrase, block, line, name }) {
  const term = name('term');
  const triangle = name('triangle');
  return [
    line(0, 'declare', { name: triangle, value: 0 }),
    block(0, 'for', { variable: term, start: 0, last: 49 }),
    line(1, 'assign', {
      name: triangle,
      value: phrase('add', { left: triangle, right: term }),
    }),
    line(1, 'print-line', {
      value: phrase('multiply', { left: triangle, right: triangle }),
    }),
    '',
  ].join('\n');
}

function sumOfSquares({ phrase, block, line, name }, profile) {
  const callee = name('squared-length');
  const vector = name('coordinates');
  const offset = name('offset');
  const coordinate = name('coordinate');
  const square = name('square');
  const sum = name('sum');
  const vectors = [
    [],
    ['-2.5'],
    ['-3.0', '4.0', '-12.0'],
    ['1.5', '-2.25', '4.0'],
    ['-0.5', '0.0', '3.0', '2.75', '-1.0', '0.125'],
  ];
  const samples = ['empty', 'single', 'integers', 'fractional', 'mixed'];
  const calls = vectors.flatMap((elements, index) => {
    const sample = name(samples[index]);
    const value = elements.length
      ? phrase('array', {
          elements: elements.join(`${profile.listSeparator} `),
        })
      : phrase('new-array', { length: 0, fill: '0.0' });
    return [
      line(0, 'declare', { name: sample, value }),
      line(0, 'print-line', {
        value: phrase('call', { callee, arguments: sample }),
      }),
    ];
  });
  return [
    block(0, 'function', { name: callee, parameters: vector }),
    line(1, 'declare', { name: sum, value: '0.0' }),
    line(1, 'declare', {
      name: offset,
      value: phrase('length', { array: vector }),
    }),
    block(1, 'while', {
      condition: phrase('greater', { left: offset, right: 0 }),
    }),
    line(2, 'assign', {
      name: offset,
      value: phrase('subtract', { left: offset, right: 1 }),
    }),
    line(2, 'declare', {
      name: coordinate,
      value: phrase('element', { index: offset, array: vector }),
    }),
    line(2, 'declare', {
      name: square,
      value: phrase('multiply', { left: coordinate, right: coordinate }),
    }),
    line(2, 'assign', {
      name: sum,
      value: phrase('add', { left: square, right: sum }),
    }),
    line(1, 'return-value', { value: sum }),
    '',
    ...calls,
    '',
  ].join('\n');
}

function doors({ phrase, block, line, name }) {
  const door = name('door');
  const divisor = name('divisor');
  const remainder = name('remainder');
  const state = name('state');
  const toggle = phrase('subtract', { left: 1, right: state });
  return [
    block(0, 'for', { variable: door, start: 1, last: 100 }),
    line(1, 'declare', { name: state, value: 0 }),
    block(1, 'for', { variable: divisor, start: 1, last: door }),
    line(2, 'declare', {
      name: remainder,
      value: phrase('remainder', { left: door, right: divisor }),
    }),
    block(2, 'if', {
      condition: phrase('equal', { left: remainder, right: 0 }),
    }),
    line(3, 'assign', { name: state, value: toggle }),
    block(1, 'if', {
      condition: phrase('equal', { left: state, right: 1 }),
    }),
    line(2, 'print-line', { value: door }),
    '',
  ].join('\n');
}

const check = process.argv.includes('--check');
const profiles = naturalLanguageIds();
for (const [page, program] of [
  [1331, factorial],
  [563, fizzBuzz],
  [1022, fibonacci],
  [2331, steppedProgressions],
  [1181, countdown],
  [13628, cubeSums],
  [780, sumOfSquares],
  [564, doors],
]) {
  const path = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const contract = JSON.parse(await readFile(path, 'utf8'));
  for (const id of profiles) {
    const profile = naturalLanguage(id);
    const source = program(render(profile), profile);
    if (check && contract.sources[id] !== source) {
      throw new Error(`The controlled ${id} fixture for page ${page} is stale`);
    }
    contract.sources[id] = source;
  }
  if (!check) {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(
    `${check ? 'Checked' : 'Built'} ${profiles.length} fixtures for page ${page}`
  );
}
