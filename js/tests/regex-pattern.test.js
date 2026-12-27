import { describe, expect, it } from 'test-anywhere';
import { parseRegexPattern } from '../src/formal/regex-pattern.js';

describe('portable regex literals', () => {
  it('round trips absolute anchors and a trailing literal hyphen', () => {
    const javascript = '/^[A-Za-z0-9_-]+$/u';
    const elixir = '~r/\\A[A-Za-z0-9_-]+\\z/u';
    const pattern = parseRegexPattern(javascript);
    expect(pattern).toEqual({
      javascript,
      elixir,
      ranges: [
        [65, 90],
        [97, 122],
        [48, 57],
        [95, 95],
        [45, 45],
      ],
      min: 1,
      max: null,
      start: true,
      end: true,
    });
    expect(parseRegexPattern(elixir)).toEqual(pattern);
  });

  it('keeps optional anchors and repetition bounds', () => {
    for (const [raw, min, max] of [
      ['/a*/', 0, null],
      ['/a?/', 0, 1],
      ['/a/', 1, 1],
      ['/^a{2}/', 2, 2],
      ['/a{2,}$/', 2, null],
      ['/a{2,5}/', 2, 5],
    ]) {
      const pattern = parseRegexPattern(raw);
      expect([pattern.min, pattern.max]).toEqual([min, max]);
      expect(parseRegexPattern(pattern.elixir)).toEqual(pattern);
    }
  });

  it('identifies malformed and unsupported literals', () => {
    for (const raw of [
      '/a/g',
      '/a/uu',
      '/\\d+/',
      '/[^a]/',
      '/[z-a]/',
      '/[a/',
      '/[]/',
      '/a{3,2}/',
      '/a{65536}/',
      '/a++/',
      '/./',
      '/é/',
      '/#{2}/',
      '~r/a$/',
    ]) {
      expect(() => parseRegexPattern(raw)).toThrow(
        `Unsupported regex literal ${raw}`
      );
    }
  });
});
