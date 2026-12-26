import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { termsOf } from '../src/meta/ontology.js';

const t = createTranslator();
const source = (name) =>
  readFileSync(
    new URL(`../../experiments/issue-81/${name}`, import.meta.url),
    'utf8'
  );

it('models C pointer expressions and C library calls with project-defined types', () => {
  const input = source('key-path.c');
  const meta = t.toMeta(input, 'c');
  const output = t.fromMeta(meta, 'cpp', { from: 'c' });
  const used = termsOf(meta);
  expect(used.has('find-character')).toBe(true);
  expect(used.has('find-string')).toBe(false);
  expect(output).toContain('#include <cstring>');
  expect(output).toContain("std::strchr(word, '.')");
  expect(output).toContain('static_cast<std::size_t>(dot - word)');
  expect(output).toContain('key->parser(word + key_len, tmp)');
  expect(output).toContain('*cmd += key->cmd;');
  expect(output).toContain("key->name[word_key_len] != '\\0'");
  expect(output).toContain('/* Let later rows match */');
  expect(
    t.translatePartial(input, 'c', 'cpp', { fragment: true }).complete
  ).toBe(true);
  const unit = meta.main.statements[0];
  const body = unit.parts.find((item) => item.kind === 'CBlock');
  const search = body.parts.find((item) => item.operation === 'find-character');
  search.operation = 'find-string';
  expect(t.fromMeta(meta, 'cpp')).toContain('std::strstr(');
  expect(t.fromMeta(meta, 'c')).toContain('strstr(');
  search.operation = 'not-a-defined-member';
  expect(() => t.fromMeta(meta, 'cpp')).toThrow(/Unknown C library operation/u);
});

it('accepts independent declarations, tests, statements and expressions of the lookup', () => {
  for (const snippet of [
    'const struct K *key;',
    "char *dot = strchr(word, '.');",
    'const size_t n = dot ? (size_t)(dot - word) : strlen(word);',
    'key = keys;',
    'key && key->name',
    'key++',
    'key->parser',
    'key->parser(word + n, tmp)',
    'strncmp(key->name, word, n)',
    'continue;',
    'if (key->parser) return false;',
    'const u8 condition = key->parser(word + n, tmp);',
    'condition == CS_INVALID_CONDITION',
    '*prev_matched_key = key;',
    '*cmd += condition;',
    'return true;',
    'return false;',
    "key->name[n] != '\\0'",
    '!dot',
    '*cmd += key->cmd;',
    'key->children && find(dot + 1, key->children, prev_matched_key, cmd, tmp)',
    'dot + 1',
    'word + n',
    '(size_t)(dot - word)',
    "'\\0'",
    "'.'",
  ]) {
    const text = t.translateFragment(snippet, 'c', 'cpp');
    expect(text.trim().length > 0).toBe(true);
  }
});

it('resolves ten references to shared storage, preserving multiplication and writes', () => {
  const cpp = source('pointers.cpp');
  const meta = t.toMeta(cpp, 'cpp');
  expect(meta.pointerBindings.length).toBe(10);
  const written = t.fromMeta(meta, 'javascript');
  expect(written).toContain('value += value + value;');
  expect(written).toContain('value *= value;');
  expect(written.match(/console.log\(value\);/gu).length).toBe(6);
  expect(t.translateFragment(cpp, 'cpp', 'python')).toContain('print(value)');
  for (const line of cpp
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s.endsWith(';') && !s.startsWith('using'))) {
    expect(
      t.translateFragment(line, 'cpp', 'javascript').trim().length > 0
    ).toBe(true);
  }
  for (let i = 1; i <= 10; i++) {
    const expr = `${'*'.repeat(i)}p${i}`;
    expect(t.translateFragment(expr, 'cpp', 'javascript')).toContain(
      `p${i}${'.value'.repeat(i)}`
    );
  }
  expect(t.translateFragment('&counter', 'cpp', 'javascript')).toContain(
    'get value() { return counter; }'
  );
  expect(
    t.translateFragment('int* ptr = &next;', 'cpp', 'javascript')
  ).toContain('next = nextValue;');
});

it('round-trips a pointer routine with standard headers through C++', () => {
  const input = `#include <string.h>\n#include <stdbool.h>\n${source('key-path.c')}`;
  const cpp = t.translate(input, 'c', 'cpp');
  expect(cpp.match(/#include <cstring>/gu)?.length).toBe(1);
  const meta = t.toMeta(cpp, 'cpp');
  expect(termsOf(meta).has('find-character')).toBe(true);
  const back = t.fromMeta(meta, 'c', { from: 'cpp' });
  expect(back).toBe(`#include <stddef.h>\n${input}`);
});
