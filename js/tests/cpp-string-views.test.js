import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const source = readFileSync(
  new URL(
    '../../examples/programs/library/cpp-direct-initialization.cpp',
    import.meta.url
  ),
  'utf8'
);
const translator = createTranslator();

it('lowers direct string_view constructors and preserves C++ re-emission', () => {
  for (const to of [
    'python',
    'javascript',
    'c',
    'rust',
    'llvm',
    'arm64',
    'gml',
  ]) {
    const result = checkEquivalence(translator, { source, from: 'cpp', to });
    assert.ok(result.equivalent, to);
  }
  const original = translator.translate(source, 'cpp', 'cpp');
  assert.ok(original.includes('suffix(message.substr(1))'));
  assert.ok(original.includes('escaped("\\x61")'));
  const python = translator.translate(source, 'cpp', 'python');
  assert.ok(python.includes('suffix = "eady)"\nescaped = "a"\ncount = 2'));
});

function variant(literal, range) {
  return source
    .replace('"ready)"', literal)
    .replace('substr(1)', `substr(${range})`);
}

it('uses UTF-8 byte ranges, C-string termination and counted prefixes', () => {
  for (const [literal, range, expected] of [
    ['"éclair"', '2, 64', 'clair'],
    ['"A😀B"', '1, 4', '😀'],
    ['"AB\\0hidden"', '1', 'B'],
    ['"abc", 2', '0', 'ab'],
    ['"\\101\\x62"', '0', 'Ab'],
    ['"ab"', '2', ''],
  ]) {
    const python = translator.translate(
      variant(literal, range),
      'cpp',
      'python'
    );
    assert.ok(python.includes(`suffix = "${expected}"`), python);
  }
});

it('rejects split scalars, invalid ranges, escapes and effects', () => {
  for (const [literal, range] of [
    ['"é"', '1'],
    ['"é"', '0, 1'],
    ['"ab"', '3'],
    ['"ab"', 'effect()'],
    ['"abc", 4', '0'],
    ['"A\\0B", 3', '0'],
    ['"\\x61B"', '0'],
  ]) {
    assert.throws(
      () => translator.translate(variant(literal, range), 'cpp', 'python'),
      /cpp-(?:character-operation|direct-initialization)/u
    );
  }
});
