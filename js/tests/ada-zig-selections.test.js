import { it, expect } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import {
  adaZigSelection,
  readAdaZigSelection,
} from '../src/meta/ada-zig-selections.js';

const translator = createTranslator();
for (const to of ['ada', 'zig']) {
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
      expect(equivalent(code.replace(`"${key}"`, '"altered"'))).toBe(false);
      expect(readAdaZigSelection(code.replace(/record_/iu, 'other_'), to)).toBe(
        undefined
      );
      const snapshot = to === 'ada' ? '[for Index in ' : 'output: []?Value';
      expect(code.includes(snapshot)).toBe(from === 'sql');
    }
    expect(() =>
      translator.translate('SELECT age FROM people WHERE age > 10;', 'sql', to)
    ).toThrow();
  });
}

it('escapes consecutive and trailing underscores in Ada names', () => {
  const slots = { input: 'team__rows_', row: 'team_member', key: 'age' };
  const source = adaZigSelection(slots, true, 'ada');
  expect(source.includes('Table_team_u_urows_u')).toBe(true);
  expect(readAdaZigSelection(source, 'ada')).toEqual({ ...slots, eager: true });
});
