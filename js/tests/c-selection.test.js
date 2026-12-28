import { translationOnly } from './translation-only.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { itUnless } from './helpers/skip.js';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readCProjection } from '../src/meta/c-selection.js';

const translator = createTranslator();
const native = itUnless(
  (translationOnly && 'translation only') ||
    (spawnSync('clang', ['--version']).status !== 0 && 'requires clang')
);
const host = `
#include <assert.h>
#include <string.h>
static size_t reads;
static size_t size_of_rows(const void *rows) {
    (void)rows;
    return 3;
}
static UtCell field(const void *rows, size_t index, const char *key) {
    assert(strcmp(key, "title") == 0);
    ++reads;
    return ((const UtCell *)rows)[index];
}
int main(void) {
    UtCell rows[] = {{UT_INTEGER, {5}}, {UT_NULL, {0}}, {UT_INTEGER, {9}}};
    UtTable books = { rows, size_of_rows, field };
`;
const snapshot = `
    UtCell out[3];
    assert(ut_select(books, out, 2) == 3 && reads == 0);
    assert(ut_select(books, out, 3) == 3 && reads == 3);
    rows[0].value.integer = 10;
    assert(out[0].value.integer == 5 && out[1].kind == UT_NULL && out[2].value.integer == 9);
`;
const deferred = `
    UtCursor cursor = ut_select(books);
    assert(reads == 0);
    UtCell out;
    rows[0].value.integer = 10;
    assert(ut_next(&cursor, &out) && reads == 1 && out.value.integer == 10);
    assert(ut_next(&cursor, &out) && reads == 2 && out.kind == UT_NULL);
    rows[2].value.integer = 11;
    assert(ut_next(&cursor, &out) && reads == 3 && out.value.integer == 11);
    assert(!ut_next(&cursor, &out) && reads == 3);
`;

for (const [to, language] of [
  ['c', 'c'],
  ['cpp', 'c++'],
  ['objc', 'objective-c'],
]) {
  it(`${to} rejects filtered queries`, () => {
    expect(() =>
      translator.translate('SELECT title FROM books WHERE age > 8;', 'sql', to)
    ).toThrow();
  });
  for (const [from, source] of [
    ['sql', 'SELECT title FROM books;'],
    ['csharp', 'from entry in books select entry.title;'],
  ]) {
    const options = { source, from, to };
    it(`${to} checks ${from} field names and table bindings`, () => {
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      const changed = translation.replace('"title"', '"author"');
      expect(
        checkEquivalence(translator, { ...options, translation: changed })
          .equivalent
      ).toBe(false);
      expect(
        readCProjection(
          translation.replace('table_books.field', 'table_films.field')
        )
      ).toBe(undefined);
      const step = from === 'sql' ? '++record_row' : 'cursor->index++';
      expect(readCProjection(translation.replace(step, '0'))).toBe(undefined);
      expect(readCProjection(translation.replace('record_', 'unbound_'))).toBe(
        undefined
      );
    });
    native(`${to} executes ${from} projection over nullable rows`, () => {
      const dir = mkdtempSync(join(tmpdir(), 'ut-c-projection-'));
      try {
        const code = translator.translate(source, from, to);
        const program = join(dir, 'projection');
        execFileSync(
          'clang',
          ['-x', language, '-Wall', '-Werror', '-', '-o', program],
          {
            input: `${code}${host}${from === 'sql' ? snapshot : deferred}    return 0;\n}\n`,
          }
        );
        execFileSync(program);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
}
