import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import {
  indexedProjection,
  readIndexedProjection,
} from '../src/meta/indexed-selection.js';

const translator = createTranslator();

for (const [to, snapshot, deferred] of [
  ['bash', 'ut_present=()', 'ut_next()'],
  ['matlab', 'cellfun(', '@(index)'],
]) {
  it(`${to} preserves sparse or empty cells and selection timing`, () => {
    for (const [source, from, key] of [
      ['SELECT title FROM books AS book;', 'sql', 'title'],
      ['from entry in books select entry.Title;', 'csharp', 'Title'],
    ]) {
      const options = { source, from, to };
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      expect(translation.includes(snapshot)).toBe(from === 'sql');
      expect(translation.includes(deferred)).toBe(from === 'csharp');
      expect(
        translation.includes(to === 'bash' ? '+1}' : 'count = numel(')
      ).toBe(true);
      const changed = translation.replaceAll(key, 'price');
      expect(
        checkEquivalence(translator, { ...options, translation: changed })
          .equivalent
      ).toBe(false);
      for (const invalid of [
        translation.replace('table_books', 'table_other'),
        translation.replace('record_', 'other_'),
        translation.replaceAll(key, 'field()'),
      ]) {
        expect(readIndexedProjection(invalid, to)).toBe(undefined);
      }
    }
    expect(
      indexedProjection(
        { input: 'books', row: 'item', key: '$(echo hello)' },
        true,
        to
      )
    ).toBe(undefined);
    for (const source of [
      'SELECT title FROM books WHERE price > 5;',
      'SELECT title, price FROM books;',
    ]) {
      expect(() => translator.translate(source, 'sql', to)).toThrow();
    }
  });
}
