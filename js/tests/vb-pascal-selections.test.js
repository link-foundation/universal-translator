import { it, expect } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readVbPascalSelection } from '../src/meta/vb-pascal-selections.js';

const translator = createTranslator();
for (const to of ['vb', 'pascal']) {
  it(`${to} snapshots SQL and defers LINQ nullable field reads`, () => {
    for (const [source, from, key] of [
      ['-- Selection\nSELECT age FROM people;', 'sql', 'age'],
      ['from person in people select person.Name;', 'csharp', 'Name'],
    ]) {
      const code = translator.translate(source, from, to);
      const equivalent = (translation) =>
        checkEquivalence(translator, { source, from, to, translation })
          .equivalent;
      expect(equivalent(code)).toBe(true);
      expect(equivalent(code.replace(key, 'altered'))).toBe(false);
      expect(readVbPascalSelection(code.replace('record_', 'other_'), to)).toBe(
        undefined
      );
      const snapshot = to === 'vb' ? '.ToArray()' : 'SetLength(Result,';
      expect(code.includes(snapshot)).toBe(from === 'sql');
    }
    expect(() =>
      translator.translate('SELECT age FROM people WHERE age > 10;', 'sql', to)
    ).toThrow();
  });
}
