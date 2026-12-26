import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import targets from '../../data/object-targets.json' with { type: 'json' };
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();

for (const task of ['classes', 'polymorphism']) {
  const source = readFileSync(
    new URL(
      `../../examples/programs/objects-and-concurrency/${task}.js`,
      import.meta.url
    ),
    'utf8'
  );
  for (const to of Object.keys(targets)) {
    it(`preserves ${task} through ${to}`, () => {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(result.equivalent).toBe(true);
    });
  }
}
