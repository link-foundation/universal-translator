import { translationOnly } from './translation-only.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import { readScalarSelection } from '../src/meta/scalar-selections.js';

const translator = createTranslator();
for (const to of ['blood', 'crystal', 'elixir', 'kova', 'rattle']) {
  it(`${to} preserves standalone projection keys, bindings and evaluation mode`, () => {
    for (const [source, from, key] of [
      ['-- Selection\nSELECT age FROM people;', 'sql', 'age'],
      ['from person in people select person.Name;', 'csharp', 'Name'],
      ['SELECT amount FROM invoices;', 'sql', 'amount'],
    ]) {
      const translation = translator.translate(source, from, to);
      const check = (code) =>
        checkEquivalence(translator, { source, from, to, translation: code })
          .equivalent;
      if (to === 'rattle') {
        expect(translator.toMeta(translation, to).rattle).toBe(undefined);
      }
      expect(check(translation)).toBe(true);
      expect(check(translation.replace(`"${key}"`, '"other"'))).toBe(false);
      const variable = from === 'sql' ? 'row' : 'person';
      const changed = translation.replace(
        new RegExp(`\\b${variable}\\b`, 'u'),
        'unbound'
      );
      expect(readScalarSelection(changed, to)).toBe(undefined);
    }
    expect(() =>
      translator.translate('SELECT age FROM people WHERE age > 18;', 'sql', to)
    ).toThrow();
  });
}

for (const id of ['blood', 'kova']) {
  it(`${id} resolves nullable cells through the example table host`, () => {
    const host = readFileSync(
      new URL(`../../examples/queries/scalar/host.${id}`, import.meta.url),
      'utf8'
    );
    const wrapper = translator.translate('console.log(42);', 'javascript', id);
    const program = wrapper.replace('\n\n', `\n\n${host}\n`);
    const code = translator.translate(program, id, 'javascript');
    if (!translationOnly) {
      const result = runInNewContext(`${code}
      Array.from({length: utCount(1)}, (_, index) =>
        ["age", "Name"].map(key => utLookup(utRow(1, index), key)))
    `);
      expect(JSON.stringify(result)).toBe('[[101,102],[0,0]]');
    }
    const lazy = translator.translate(
      'from item in items select item.Name;',
      'csharp',
      id
    );
    const [constructor, access] = lazy.split('fn ut_at');
    expect(constructor.includes('ut_lookup(')).toBe(false);
    expect(constructor.includes('ut_row(')).toBe(false);
    expect(access.includes('ut_lookup(item, "Name")')).toBe(true);
  });
}
