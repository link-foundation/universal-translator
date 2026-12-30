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
const text = (value) => ['text', value];
const number = (n) => ['number', String(n)];

it('copies a file only when the write references the read binding', () => {
  const write = { path: text('dest'), contents: name('data') };
  const program = [
    [
      0,
      'declare',
      { name: name('data'), value: ['read-file', { path: text('src') }] },
    ],
    [0, 'evaluate', { expression: ['write-file', write] }],
  ];
  assert.match(sqlSource(program), /writefile\('dest', value\)/u);
  write.contents = text('data');
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
});

it('requires the argument binding, index and a unit stride for an argument projection', () => {
  const args = name('args');
  const loop = {
    variable: name('index'),
    start: number(0),
    last: ['subtract', { left: ['length', { array: args }], right: number(1) }],
  };
  const access = { array: args, index: loop.variable };
  const output = { value: name('item') };
  const program = [
    [
      0,
      'declare',
      {
        name: args,
        value: ['process-arguments', { includeProgram: ['bool', false] }],
      },
    ],
    [0, 'for', loop],
    [1, 'declare', { name: name('item'), value: ['element', access] }],
    [1, 'print-line', output],
  ];
  assert.match(sqlSource(program), /json_each/u);
  output.value = text('item');
  // A literal must not be mistaken for a reference to the projected item.
  // The general loop can emit it once per argument, including zero times.
  const sql = sqlSource(program);
  assert.doesNotMatch(sql, /json_each/u);
  assert.match(sql, /ut_emit\('item'\)/u);
  const js = checkedTranslation(javascriptEngine(), sql, 'sql', 'javascript');
  const runs = [
    { args: [], stdout: '' },
    { args: ['one', 'two'], stdout: 'item\nitem\n' },
  ];
  const observe = fixtureObserver();
  assertBehavior(observe, sql, 'sql', runs);
  assertBehavior(observe, js, 'javascript', runs);
  output.value = name('item');
  access.index = text('index');
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
  access.index = loop.variable;
  loop.step = number(2);
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
});

it('prints the named text file without projecting a shell text cell', () => {
  const program = [
    [
      0,
      'declare',
      { name: name('data'), value: ['read-file', { path: text("a'b") }] },
    ],
    [0, 'print-line', { value: name('data') }],
  ];
  const sql = sqlSource(program);
  assert.match(sql, /readfile\('a''b'\)/u);
  assert.match(sql, /ut_emit\(value\)/u);
  program[1][1] = 'print';
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
  program[1] = [0, 'print-line', { value: name('other') }];
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
});

it('only reverses the full range of the named file lines', () => {
  const start = [
    'subtract',
    { left: ['length', { array: name('lines') }], right: number(1) },
  ];
  const loop = {
    variable: name('i'),
    start,
    end: number(-1),
    step: number(-1),
  };
  const access = { array: name('lines'), index: name('i') };
  const program = [
    [
      0,
      'declare',
      {
        name: name('lines'),
        value: ['read-file-lines', { path: text("a'b") }],
      },
    ],
    [0, 'for-stepped', loop],
    [1, 'print-line', { value: ['element', access] }],
  ];
  const sql = sqlSource(program);
  assert.match(sql, /readfile\('a''b'\)/u);
  assert.match(sql, /ORDER BY i DESC/u);
  loop.step = number(-2);
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
  loop.step = number(-1);
  access.index = name('other');
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
  access.index = name('i');
  start[1].right = number(2);
  assert.throws(() => sqlSource(program), /Unsupported SQL recipe/u);
});
