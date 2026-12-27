import { it, expect } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readAssemblyProjection } from '../src/meta/assembly-selection.js';

const translator = createTranslator();
for (const to of ['nasm', 'gas', 'arm64', 'llvm']) {
  it(`${to} checks nullable lookup and the projection bounds`, () => {
    for (const [source, from, key] of [
      ['-- Selection\nSELECT age FROM people;', 'sql', 'age'],
      ['from person in people select person.Name;', 'csharp', 'Name'],
    ]) {
      const code = translator.translate(source, from, to);
      const equivalent = (translation) =>
        checkEquivalence(translator, { source, from, to, translation })
          .equivalent;
      expect(equivalent(code)).toBe(true);
      expect(
        equivalent(code.replace(key, key === 'age' ? 'day' : 'Year'))
      ).toBe(false);
      expect(readAssemblyProjection(code, to)?.eager).toBe(from === 'sql');
      expect(
        readAssemblyProjection(
          code.replace(/jae |b.hs |icmp ult /u, 'broken '),
          to
        )
      ).toBe(undefined);
    }
    expect(() =>
      translator.translate('SELECT age FROM people WHERE age > 10;', 'sql', to)
    ).toThrow();
  });
}
