import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();
for (const [file, from, expression, change] of [
  [
    'collections/array-growth.js',
    'javascript',
    'List.app values [3]',
    'List.app values [8]',
  ],
  [
    'collections/empty-array-growth.rs',
    'rust',
    'List.app values [3]',
    'List.app values [8]',
  ],
  [
    'library/c-command-line.c',
    'c',
    'HostIO.exit_status 7',
    'HostIO.exit_status 3',
  ],
  [
    'library/c-stdio-stream.c',
    'c',
    'HostIO.write_byte byte',
    'HostIO.write_byte 0',
  ],
  ['library/cpp-stream-extraction.cpp', 'cpp', 'octet =? 32', 'octet =? 33'],
]) {
  it(`Rocq preserves ${file} and detects a change to ${expression}`, () => {
    const source = readFileSync(
      new URL(`../../examples/programs/${file}`, import.meta.url),
      'utf8'
    );
    const options = { source, from, to: 'rocq' };
    const { equivalent, translation } = checkEquivalence(translator, options);
    expect(equivalent).toBe(true);
    const changed = checkEquivalence(translator, {
      ...options,
      translation: translation.replace(expression, change),
    });
    expect(changed.equivalent).toBe(false);
  });
}

it('Rocq threads the growing list through every iteration', () => {
  const source =
    'const values = []; for (let i = 0; i < 3; i++) { values.push(i); } console.log(values.length);';
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'rocq',
  });
  expect(equivalent).toBe(true);
  expect(translation.includes('values <- for_range')).toBe(true);
  expect(translation.includes('pure values) values')).toBe(true);
});

it('Rocq uses a nullable field lookup and defers only LINQ traversal', () => {
  for (const [from, source, key] of [
    ['sql', 'SELECT title FROM books;', 'title'],
    ['csharp', 'from entry in books select entry.Title;', 'Title'],
  ]) {
    const options = { source, from, to: 'rocq' };
    const { equivalent, translation } = checkEquivalence(translator, options);
    expect(equivalent).toBe(true);
    expect(translation.includes('(_ : unit)')).toBe(from === 'csharp');
    expect(translation.includes('list (option A)')).toBe(true);
    expect(
      checkEquivalence(translator, {
        ...options,
        translation: translation.replace(key, 'author'),
      }).equivalent
    ).toBe(false);
  }
});

it('extracts real powers with explicit conversions for integer operands', () => {
  const source =
    'const base = 9; const fraction = 2.5; console.log(base ** 0.5); console.log(fraction ** 3); console.log(fraction ** 2.5); console.log(fraction ** -2);';
  const options = { source, from: 'javascript', to: 'rocq' };
  const { equivalent, translation } = checkEquivalence(translator, options);
  expect(equivalent).toBe(true);
  expect(translation).toContain(
    'HostIO.real_power (real_of_integer base) (0.5%float)'
  );
  expect(translation).toContain(
    'HostIO.real_power fraction (real_of_integer 3)'
  );
  expect(translation).toContain('Extraction "extracted.ml" main.');
  expect(() =>
    translator.toMeta(
      translation.replace('Load common_library_io.', ''),
      'rocq'
    )
  ).toThrow(/real_power/);
});

it('fills and updates Rocq text lists through the loaded host runtime', () => {
  const source =
    'let words = new Array(3).fill("old"); words[1] = "new"; console.log(words[1]);';
  const options = { source, from: 'javascript', to: 'rocq' };
  const { equivalent, translation } = checkEquivalence(translator, options);
  expect(equivalent).toBe(true);
  expect(translation).toContain('HostIO.text_filled 3 "old"');
  expect(translation).toContain('HostIO.text_with_item words 1 "new"');
  expect(translation).toContain('HostIO.text_item words 1');
  for (const invalid of [
    translation.replace('Load common_library_io.', ''),
    translation.replace('3 "old"', '3'),
    translation.replace('3 "old"', 'ut_struct_zero 3 "old"'),
    translation.replace('1 "new"', '1'),
    translation.replace('1 "new"', '1 "new" tt'),
  ]) {
    expect(() => translator.toMeta(invalid, 'rocq')).toThrow(/HostIO.text_/);
  }
  expect(
    checkEquivalence(translator, {
      ...options,
      translation: translation.replace('"new"', '"changed"'),
    }).equivalent
  ).toBe(false);
});

it('Rocq sequences path mutations and guards truncation with short-circuiting', () => {
  const source = `import { appendFile, fileSize, isFile, tryTruncateFile, renamePath, removeFile } from './common-library.mjs';
appendFile("log", "entry");
if (isFile("log") && tryTruncateFile("log", fileSize("log") - 1)) {
  renamePath("log", "backup");
  removeFile("backup");
}`;
  const options = { source, from: 'javascript', to: 'rocq' };
  const { equivalent, translation } = checkEquivalence(translator, options);
  expect(equivalent).toBe(true);
  expect(translation.includes('HostIO.append_file "log" "entry" ;;')).toBe(
    true
  );
  expect(translation.indexOf('HostIO.and_values')).toBeGreaterThan(-1);
  expect(translation.indexOf('HostIO.try_truncate_file')).toBeGreaterThan(
    translation.indexOf('HostIO.and_values')
  );
  const changed = checkEquivalence(translator, {
    ...options,
    translation: translation.replace('HostIO.append_file', 'HostIO.write_file'),
  });
  expect(changed.equivalent).toBe(false);
});

it('Rocq preserves output through nested value-returning calls', () => {
  const source = `function report(n) { console.log(n); return n; }
function outer(n) { return report(n); }
console.log(outer(2));`;
  const { equivalent, translation } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'rocq',
  });
  expect(equivalent).toBe(true);
  expect(translation).toContain('HostIO.result (report n)');
  expect(translation).toContain('HostIO.result (outer 2)');
});

it('Rocq escapes by in both parameter declarations and references', () => {
  const { equivalent, translation } = checkEquivalence(translator, {
    source:
      'function offset(bx, by) { return bx - by; } console.log(offset(4, 1));',
    from: 'javascript',
    to: 'rocq',
  });
  expect(equivalent).toBe(true);
  expect(translation.includes('(by_ : Z)')).toBe(true);
  expect(translation.includes('bx - by_')).toBe(true);
});

for (const [loop, source] of [
  [
    'for_range_break',
    `function first(n) {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i === 4) break;
    if (i === 2) return sum;
    sum += i;
  }
  return sum;
}
console.log(first(7));`,
  ],
  [
    'for_each_text_break',
    `import { readFileLines } from "./common-library.mjs";
const words = ["one"];
words.push("two");
for (const word of readFileLines("words")) {
  if (word === "two") break;
  console.log(word);
}`,
  ],
]) {
  it(`Rocq preserves the exit and rejects a lost handler in ${loop}`, () => {
    const options = { source, from: 'javascript', to: 'rocq' };
    const { equivalent, translation } = checkEquivalence(translator, options);
    expect(equivalent).toBe(true);
    expect(translation).toContain(`HostIO.${loop}`);
    expect(translation).toContain('HostIO.break_loop');
    const changed = translation.replace(
      `HostIO.${loop}`,
      loop === 'for_range_break' ? 'for_range' : 'HostIO.for_each_text'
    );
    expect(() => translator.toMeta(changed, 'rocq')).toThrow();
  });
}
