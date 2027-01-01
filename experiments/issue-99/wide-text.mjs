// A 32-bit truncation of 4294967297 selects the second character.
// An out-of-range scalar read must return the empty string.
import assert from 'node:assert/strict';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';

const translator = createTranslator();
const helper = (kind, name, family) =>
  `// Universal Translator ${family} operation: ${name}\n${runtime.javascript[kind].replaceAll('@NAME@', name)}`;
const source = [
  helper('ParseIntegerRadix', 'ut_parse_integer_radix', 'integer radix'),
  helper('TextItem', 'ut_scalar_at', 'Unicode scalar'),
  helper('TextSlice', 'ut_scalar_slice', 'Unicode scalar'),
  'const n = ut_parse_integer_radix("1", 10);',
  'const end = ut_parse_integer_radix("4294967297", 10);',
  'console.log(ut_scalar_at("a😀c", n));',
  'console.log(ut_scalar_at("a😀c", end));',
  'console.log(ut_scalar_slice("a😀c", n, end));',
].join('\n');
const expected = '😀\n\n😀c\n';
for (const target of ['javascript', 'csharp', 'csharp@5', 'kotlin']) {
  const code =
    target === 'javascript'
      ? source
      : translator.translate(source, 'javascript', target, {
          allOrNothing: true,
        });
  assert.equal(observeProgram(code, target, {}).stdout, expected, target);
  console.log(`PASS ${target} scalar index and clipped slice`);
}
