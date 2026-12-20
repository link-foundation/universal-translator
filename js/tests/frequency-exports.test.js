import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import {
  codeTaskFrequency,
  readingCounts,
} from '../src/translation/corpus-frequencies.js';

describe('corpus frequency lookup', () => {
  it('only considers entries supplied by the corpus', () => {
    for (const id of ['constructor', '__proto__', 'toString', 'unknown']) {
      assert.equal(codeTaskFrequency(id), 0);
      assert.equal(readingCounts(id, 'мир', []), undefined);
      assert.equal(readingCounts('russian', 'мир', [id]), undefined);
    }
  });

  it('keeps form matching, order, repeated meanings and missing entries', () => {
    assert.equal(codeTaskFrequency('javascript'), 1093);
    const world = 'concept:world';
    const peace = 'concept:peace';
    assert.deepEqual(
      readingCounts('russian', 'мира', [peace, world, peace]),
      [10, 119, 10]
    );
    assert.deepEqual(readingCounts('russian', 'мир', []), []);
    assert.equal(
      readingCounts('russian', 'мир', [world, 'unknown']),
      undefined
    );
    assert.equal(readingCounts('russian', 'unknown', [peace]), undefined);
  });
});
