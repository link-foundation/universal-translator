import { describe, it, expect } from 'test-anywhere';
import loop from '../../examples/rosetta/2206.json' with { type: 'json' };
import product from '../../examples/rosetta/22873.json' with { type: 'json' };
import { effectInputs } from '../../examples/rosetta/priority/classic-effects.mjs';
import { scalarReplaySource } from '../../examples/programs/scalar-random.mjs';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
const randomCall =
  /randomRIO|rand\.below|random::below|:rand\.uniform|rand\(bound|RandomState/u;
for (const [page, fixture] of [
  [2206, loop],
  [22873, product],
]) {
  describe(`bounded random replay for page ${page}`, () => {
    const meta = translator.toMeta(fixture.source, 'javascript');
    const { randomDraws } = fixture.runs[0];
    for (const [id, reference] of Object.entries(effectInputs(page))) {
      it(`replaces only the random helper in both ${id} programs`, () => {
        const translated = translator.fromMeta(meta, id, {
          from: 'javascript',
        });
        for (const original of [reference, translated]) {
          const replay = scalarReplaySource(id, original, randomDraws);
          expect(replay).toContain('random-progress');
          expect(replay).not.toMatch(randomCall);
          expect(() => scalarReplaySource(id, replay, randomDraws)).toThrow(
            'Missing native random helper'
          );
          expect(() =>
            scalarReplaySource(id, original, {
              ...randomDraws,
              values: [randomDraws.bound],
            })
          ).toThrow('malformed random draw fixture');
        }
      });
    }
  });
}
