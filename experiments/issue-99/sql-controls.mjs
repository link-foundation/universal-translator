// Differential check of finite control-flow selections from the demo.
// The original helpers run in both versions as free functions. Run
// sql-parts separately to test their own SQLite implementations.
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { createTranslator } from '../../js/src/index.js';
import { walk } from '../../js/src/meta/tree.js';
import { spellName, neutralName } from '../../js/src/formal/names.js';
import {
  exampleParts,
  writeExamplePart,
} from '../../examples/universal-app/src/examples.js';
import { execute } from '../../examples/queries/sql-steps.mjs';

const translator = createTranslator();
const dir = new URL('../../examples/programs/', import.meta.url);
const controls = ['If', 'While', 'CountingLoop', 'ForEach'];
const colors = { red: 3, blue: 2, amber: 1 };
const inputs = {
  numbers: [9, 3, 5, 2],
  count: 4,
  pass: 0,
  index: 0,
  total: 0,
  product: 1,
  lines: ['first', '🙂'],
  characters: ['a', '🙂', 'b'],
  reversed: '',
  argumentsList: ['apple', 'pear'],
  year: 2000,
  bottles: 3,
  limit: 10,
  multiple: 4,
  number: 6,
  divisor: 2,
  sum: 1,
  steps: 0,
  current: 0,
  previous: 0,
  greatest: 1,
  wanted: 5,
  position: -1,
  text: 'abc',
  result: '',
  first: 12,
  second: 4,
  input: '🙂ab',
  size: 3,
  haystack: 'a🙂🙂',
  needle: '🙂',
  width: 1,
  colors: 1,
  keys: Object.keys(colors),
};
const overrides = {
  'sieve-of-eratosthenes.js': {
    isPrime: [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    number: 2,
  },
  'fibonacci-sequence.js': { current: 1 },
  'ackermann-function.js': { first: 0, second: 2 },
  'towers-of-hanoi.js': { count: 0 },
  'palindrome-detection.js': { first: '🙂', last: 'b' },
};

const camel = (name) => spellName(neutralName(name), 'camel');
const encode = (value) =>
  Array.isArray(value)
    ? JSON.stringify(value)
    : typeof value === 'boolean'
      ? Number(value)
      : value;
function check(name, meta, part) {
  const source = writeExamplePart(translator, meta, 'Statement', part);
  const sql = translator.translateFragment(source, 'javascript', 'sql');
  const scope = globalThis.structuredClone({ ...inputs, ...overrides[name] });
  const frame = Object.fromEntries(
    Object.entries(scope).map(([k, v]) => [k, encode(v)])
  );
  const locals = new Set();
  const writes = new Set();
  walk(part, (p) => {
    if (p.kind === 'Declaration' || p.variable) {
      const key = camel(p.variable ?? p.name);
      locals.add(key);
      frame[key] ??= null;
    }
    if (p.kind === 'Assignment' || p.kind === 'IndexAssignment') {
      writes.add(camel(p.name));
    }
  });
  const functions = meta.functions
    .map((fn) => writeExamplePart(translator, meta, 'Function', fn))
    .join('\n');
  const output = [];
  const mapGet = (id, key) => {
    assert.equal(id, 1);
    return colors[key];
  };
  const env = {
    ...scope,
    mapGet,
    console: { log: (value) => output.push(value) },
  };
  const input = source.replace(/^import .*;\n/u, '');
  const expected = runInNewContext(
    `${functions}\n(function(){\n${input}\nreturn undefinedSentinel; })()`,
    Object.assign(env, { undefinedSentinel: Symbol.for('fallthrough') })
  );
  const result = execute(sql, frame, {
    call: (id, ...args) => encode(env[id](...args)),
    collection: (op, ...args) => {
      assert.equal(op, 'map-get');
      return mapGet(...args);
    },
  });
  assert.deepEqual(result.output, output, name);
  assert.equal(result.returned, expected !== env.undefinedSentinel, name);
  if (result.returned) {
    assert.equal(result.result, encode(expected) ?? null, name);
  }
  for (const key of writes) {
    if (!locals.has(key)) {
      assert.equal(result.frame[key], encode(env[key]), `${name} ${key}`);
    }
  }
}
let checked = 0;
for (const name of readdirSync(dir).filter((name) => name.endsWith('.js'))) {
  const meta = translator.toMeta(
    readFileSync(new URL(name, dir), 'utf8'),
    'javascript'
  );
  for (const part of exampleParts(meta, 'Statement')) {
    if (!controls.includes(part.kind)) {
      continue;
    }
    check(name, meta, part);
    checked++;
  }
}
assert.equal(checked, 60);
console.log(
  `SQLite matched JavaScript on ${checked} control-flow statements including updates, returns and ordered output.`
);
