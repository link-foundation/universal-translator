import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readJavaProjection } from '../src/meta/java-selection.js';

const translator = createTranslator();
for (const to of ['java', 'java@5', 'java@1.4']) {
  it(`${to} snapshots nullable SQL fields and defers LINQ lookups`, () => {
    const version = to.split('@')[1];
    for (const [source, from, key] of [
      ['SELECT title FROM books;', 'sql', 'title'],
      ['from entry in books select entry.Title;', 'csharp', 'Title'],
    ]) {
      const options = { source, from, to };
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      expect(translation.includes('return new ArrayList')).toBe(from === 'sql');
      expect(translation.includes('(Map) table_books')).toBe(version === '1.4');
      expect(translation.includes('List<Object>')).toBe(version !== '1.4');
      const changed = translation.replace(`"${key}"`, '"author"');
      expect(
        checkEquivalence(translator, { ...options, translation: changed })
          .equivalent
      ).toBe(false);
      expect(
        readJavaProjection(
          translation.replace('table_books.size()', 'table_films.size()'),
          version
        )
      ).toBe(undefined);
      expect(
        readJavaProjection(
          translation.replace('return record_', 'return other_'),
          version
        )
      ).toBe(undefined);
    }
    expect(() =>
      translator.translate('SELECT title FROM books WHERE age > 8;', 'sql', to)
    ).toThrow();
  });
}
