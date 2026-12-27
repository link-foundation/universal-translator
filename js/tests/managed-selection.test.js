import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readManagedProjection } from '../src/meta/managed-selection.js';

const translator = createTranslator();
for (const to of ['jvm', 'cil']) {
  it(`${to} preserves nullable projections and validates field, access and loop instructions`, () => {
    for (const [source, from, key] of [
      ['SELECT title FROM books;', 'sql', 'title'],
      ['from entry in books select entry.Title;', 'csharp', 'Title'],
    ]) {
      const options = { source, from, to };
      const { translation, equivalent } = checkEquivalence(translator, options);
      expect(equivalent).toBe(true);
      const info = readManagedProjection(translation, to);
      expect(info.input).toBe('books');
      expect(info.eager).toBe(from === 'sql');
      const call =
        to === 'jvm'
          ? 'invokestatic Selection/lookup_'
          : 'call object Selection::lookup_';
      const getter = to === 'jvm' ? 'public get(I)' : "instance object 'get'";
      expect(translation.indexOf(call) > translation.indexOf(getter)).toBe(
        from === 'csharp'
      );
      const step = from === 'sql' ? 'Loop:' : call;
      expect(readManagedProjection(translation.replace(step, 'nop'), to)).toBe(
        undefined
      );
      const changed = translation.replace(`"${key}"`, '"author"');
      expect(
        checkEquivalence(translator, { ...options, translation: changed })
          .equivalent
      ).toBe(false);
      expect(
        readManagedProjection(
          translation.replace('table_books', 'table_films'),
          to
        )
      ).toBe(undefined);
    }
    expect(() =>
      translator.translate('SELECT title FROM books WHERE age > 8;', 'sql', to)
    ).toThrow();
  });
  it(`${to} keeps instruction-based reading for ordinary code`, () => {
    const result = checkEquivalence(translator, {
      source: 'console.log(34);',
      from: 'javascript',
      to,
    });
    expect(result.equivalent).toBe(true);
    expect(readManagedProjection(result.translation, to)).toBe(undefined);
  });
}
