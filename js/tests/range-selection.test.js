import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readRangeProjection } from '../src/meta/range-selection.js';

const translator = createTranslator();
for (const [to, snapshot, deferred] of [
  ['nim', 'result.add(', 'yield record_'],
  ['d', 'return view.array;', 'return view;'],
]) {
  it(`${to} snapshots SQL fields and reads deferred LINQ fields on demand`, () => {
    for (const [source, from, key] of [
      ['SELECT title FROM books AS book;', 'sql', 'title'],
      ['from entry in books select entry.Title;', 'csharp', 'Title'],
    ]) {
      const options = { source, from, to };
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      expect(translation.includes(snapshot)).toBe(from === 'sql');
      expect(translation.includes(deferred)).toBe(from === 'csharp');
      const changed = translation.replace(`"${key}"`, '"price"');
      expect(
        checkEquivalence(translator, { ...options, translation: changed })
          .equivalent
      ).toBe(false);
      for (const invalid of [
        translation.replace('table_books', 'table_other'),
        translation.replace('record_', 'other_'),
        translation.replace(`"${key}"`, 'field()'),
      ]) {
        expect(readRangeProjection(invalid, to)).toBe(undefined);
      }
    }
    for (const source of [
      'SELECT title FROM books WHERE price > 5;',
      'SELECT title, price FROM books;',
    ]) {
      expect(() => translator.translate(source, 'sql', to)).toThrow();
    }
  });
}
