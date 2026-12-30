import { expect, it } from 'test-anywhere';
import { languageSyntax } from '../src/formal/languages.js';
import { tokenize } from '../src/formal/lexer.js';

it('preserves regex spelling and spans across escapes and character classes', () => {
  for (const [id, literal] of [
    ['typescript', String.raw`/[/]a\/b/iu`],
    ['javascript@es6', String.raw`/[/]a\/b/iu`],
    ['elixir', String.raw`~r/\A[a-z]+\z/u`],
  ]) {
    const source = `pattern = ${literal}`;
    const token = tokenize(source, languageSyntax(id))[2];
    expect(token.type).toBe('regex');
    expect(token.value).toBe(literal);
    expect(token.rawSpan).toEqual([10, source.length]);
  }
});

it('distinguishes division, comments and a regex after return', () => {
  const tokens = tokenize(
    'obj.return /* / */ / x / 2; // /\nreturn /* / */ /abc/u.test(x)',
    languageSyntax('typescript')
  );
  expect(
    tokens.filter((t) => t.type === 'symbol' && t.value === '/').length
  ).toBe(2);
  expect(tokens.filter((t) => t.type === 'regex').map((t) => t.value)).toEqual([
    '/abc/u',
  ]);
});

it('reports an unterminated regex at its starting line', () => {
  expect(() =>
    tokenize('\nconst r = /[a/\n/', languageSyntax('javascript'))
  ).toThrow('Unterminated regex literal /[a/ (line 2)');
});
