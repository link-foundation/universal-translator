import { describe, it, expect } from 'test-anywhere';
import { simplify } from '../../examples/universal-app/src/simplify.js';

describe('query simplification', () => {
  it('compacts Hasura SQL while preserving function calls and quoted text', () => {
    expect(
      simplify(
        " SELECT\n bool_or('true'), \"a  b\" FROM t WHERE ok AND 'true' LIMIT\n 1 ",
        'sql'
      )
    ).toBe('SELECT bool_or(\'true\'), "a  b" FROM t WHERE ok LIMIT 1');
    expect(simplify('WHERE (ok OR false);', 'sql')).toBe('WHERE (ok);');
    for (const text of [
      'x BETWEEN false AND true',
      'a OR false AND b',
      'a AND true::text',
      "SELECT 'a''  AND true', $$ OR false  $$",
      "SELECT 'a'\n'b'",
      "SELECT 'unfinished  ",
      '-- AND true\nSELECT /* a  b */ 1',
    ]) {
      expect(simplify(text, 'sql')).toBe(text);
    }
  });
  it('discards GraphQL comments and commas outside strings and block strings', () => {
    const source =
      'query Q ( $id: ID! ) { # note\n user (id: $id) { name, email, bio(text: """a,  #b""") } }';
    const result =
      'query Q($id:ID!) {user(id:$id) {name email bio(text:"""a,  #b""")}}';
    expect(simplify(source, 'graphql')).toBe(result);
    expect(simplify(result, 'graphql')).toBe(result);
    expect(simplify('{ f(s: "a, #b") }', 'graphql')).toBe('{f(s:"a, #b")}');
  });
  it('handles empty and unsupported input', () => {
    expect(simplify('', 'sql')).toBe('');
    expect(simplify('# comment', 'graphql')).toBe('');
    expect(simplify('a  b', 'other')).toBe('a  b');
  });
});
