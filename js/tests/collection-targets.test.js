import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'test-anywhere';
import targets from '../../data/collection-targets.json' with { type: 'json' };
import { createTranslator, checkEquivalence } from '../src/index.js';

const translator = createTranslator();
const example = (task) =>
  readFileSync(
    new URL(`../../examples/programs/${task}.js`, import.meta.url),
    'utf8'
  );

describe('common collection readers and writers', () => {
  for (const to of [...Object.keys(targets), 'javascript@es5', 'python@2']) {
    it(`preserves collection operations through ${to}`, () => {
      for (const task of [
        'stack',
        'queue-definition',
        'associative-array-creation',
        'associative-array-iteration',
        'collections/stack-in-branch',
        'collections/empty-collections',
      ]) {
        const source = example(task);
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
        });
        expect(result.equivalent).toBe(true);
      }
    });
  }
  it('constructs a concrete Crystal hash and still reads recursive alias calls', () => {
    const source = example('associative-array-creation');
    const text = translator.translate(source, 'javascript', 'crystal');
    const constructor =
      'Hash(String, Int32 | Int64 | Bool | String | Float64 | UtCollection).new';
    expect(text).toContain(constructor);
    const earlier = text.replace(constructor, 'UtCollection.new');
    expect(translator.translate(earlier, 'crystal', 'javascript')).toEqual(
      translator.translate(text, 'crystal', 'javascript')
    );
  });
  it('requires the linked library name for Java and Go', () => {
    for (const target of ['java', 'go']) {
      const source = translator.translate(
        example('stack'),
        'javascript',
        target
      );
      const plain = source
        .replaceAll('CommonLibrary.', '')
        .replaceAll('utStack', 'stack');
      expect(JSON.stringify(translator.toMeta(plain, target))).not.toContain(
        'CollectionCall'
      );
    }
  });
});
