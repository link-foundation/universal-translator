// Generate both engines' typed integer conversion helpers from portable
// statements. Keep an independent BigInt oracle for every supported base.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { walk } from '../../js/src/meta/tree.js';
import { createTranslator } from '../../js/src/index.js';

const ut_scalar_at = (s, i) => [...s][i] ?? '';
const ut_scalar_length = (s) => [...s].length;

function format(first, second) {
  if (second < 2 || second > 36) {
    return '';
  }
  if (first > 9007199254740991 || first < -9007199254740991) {
    return '';
  }
  if (first === 0) {
    return '0';
  }
  let magnitude = first;
  if (first < 0) {
    magnitude = 0 - first;
  }
  let digits = '';
  while (magnitude > 0) {
    const digit = magnitude % second;
    digits =
      ut_scalar_at('0123456789abcdefghijklmnopqrstuvwxyz', digit) + digits;
    magnitude = Math.trunc(magnitude / second);
  }
  if (first < 0) {
    return `-${digits}`;
  }
  return digits;
}

function parse(first, second) {
  let radix = second;
  let cursor = 0;
  const width = ut_scalar_length(first);
  if (width === 0) {
    return 0;
  }
  let sign = 1;
  const initial = ut_scalar_at(first, 0);
  if (initial === '-') {
    sign = -1;
  }
  if (initial === '-' || initial === '+') {
    cursor = 1;
  }
  if (radix === 0) {
    radix = 10;
    if (cursor + 1 < width) {
      if (ut_scalar_at(first, cursor) === '0') {
        const prefix = ut_scalar_at(first, cursor + 1);
        if (prefix === 'x' || prefix === 'X') {
          radix = 16;
          cursor = cursor + 2;
        }
        if (prefix === 'o' || prefix === 'O') {
          radix = 8;
          cursor = cursor + 2;
        }
        if (prefix === 'b' || prefix === 'B') {
          radix = 2;
          cursor = cursor + 2;
        }
      }
    }
  }
  return parseDigits(first, cursor, width, radix, sign);
}

function parseDigits(first, cursor, width, radix, sign) {
  if (radix < 2 || radix > 36) {
    return 0;
  }
  let magnitude = 0;
  while (cursor < width) {
    const symbol = ut_scalar_at(first, cursor);
    let digit = 0;
    while (digit < radix) {
      if (
        symbol ===
          ut_scalar_at('0123456789abcdefghijklmnopqrstuvwxyz', digit) ||
        symbol === ut_scalar_at('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', digit)
      ) {
        break;
      }
      digit = digit + 1;
    }
    if (digit === radix) {
      return 0;
    }
    if (magnitude > Math.trunc((9007199254740991 - digit) / radix)) {
      return 0;
    }
    magnitude = magnitude * radix + digit;
    cursor = cursor + 1;
  }
  if (magnitude === 0) {
    return 0;
  }
  return magnitude * sign;
}

const translator = createTranslator();
const header = [
  ['TextItem', 'ut_scalar_at'],
  ['TextLength', 'ut_scalar_length'],
]
  .map(
    ([key, name]) =>
      `// Universal Translator Unicode scalar operation: ${name}\n${runtime.javascript[key].replaceAll('@NAME@', name)}`
  )
  .join('\n');
const templates = {};
for (const [kind, fn] of [
  ['FormatIntegerRadix', format],
  ['ParseIntegerRadix', parse],
]) {
  const [helper, digits] = translator.toMeta(
    `${header}\n${fn.toString()}\n${fn === parse ? parseDigits.toString() : ''}`,
    'javascript'
  ).functions;
  helper.name = `ut-integer-${fn.name}`;
  // JavaScript has no parameter annotations. The scalar reader consumes text.
  if (fn === parse) {
    // Inline the tail call in the tree so only one helper needs a fresh name.
    delete helper.blankAfter;
    const tail = helper.body.statements.pop();
    assert.equal(tail.value.callee, digits.name);
    assert.deepEqual(
      tail.value.arguments.map((arg) => arg.name),
      digits.parameters.map((p) => p.name)
    );
    helper.body.statements.push(...digits.body.statements);
    helper.parameters[0].type = 'text';
    walk(helper.body, (item) => {
      if (item.kind === 'Name' && item.name === 'first') {
        item.type = 'text';
      }
    });
  }
  templates[kind] = helper;
}
const path = new URL('../../data/runtime/integer-radix.json', import.meta.url);
if (process.argv.includes('--write')) {
  writeFileSync(path, `${JSON.stringify(templates, null, 2)}\n`);
}
assert.deepEqual(
  JSON.parse(JSON.stringify(templates)),
  JSON.parse(readFileSync(path, 'utf8'))
);
for (let base = 2; base <= 36; base++) {
  for (const n of [0n, 1n, -35n, 255n, 9007199254740991n, -9007199254740991n]) {
    assert.equal(format(Number(n), base), n.toString(base));
    assert.equal(parse(n.toString(base).toUpperCase(), base), Number(n));
  }
  assert.equal(parse(9007199254740992n.toString(base), base), 0);
}
