import { asciiLowercase } from '../../meta/names.js';
import { node, walk } from '../../meta/tree.js';
import { sourceOrigin } from '../../translation/source-origins.js';
import { SyntaxError } from '../lexer.js';

// SQLite permits contextual keywords such as KEY and ROW as names.
// Clause starters, join modifiers and operators must stay in the grammar.
const reserved = new Set(
  `add all alter and as autoincrement between case check collate commit
   constraint create default deferrable delete distinct drop else escape
   except exists foreign from group having in index insert intersect into is
   isnull join limit not nothing notnull null on or order primary references
   returning select set table then to transaction union unique update using
   values when where`.split(/\s+/u)
);
const requiresAs = new Set(
  'cross full indexed inner left natural outer right'.split(' ')
);

function startsAlias(parser, output) {
  const explicit = parser.accept('as');
  const token = parser.peek();
  if (token.type !== 'name' || (!token.quote && reserved.has(token.value))) {
    if (explicit) {
      throw new SyntaxError('Expected a SQL alias', token.line);
    }
    return false;
  }
  return Boolean(
    explicit ||
    token.quote ||
    (!requiresAs.has(token.value) &&
      !(output && ['glob', 'like', 'match', 'regexp'].includes(token.value)))
  );
}

export function tableAlias(parser) {
  return startsAlias(parser, false) ? parser.expectName() : undefined;
}

export function selectItem(parser) {
  if (parser.is('distinct') || parser.is('all')) {
    throw new SyntaxError(
      'Unsupported SQL selection modifier',
      parser.peek().line
    );
  }
  const value = parser.expression();
  if (!startsAlias(parser, true)) {
    return value;
  }
  const token = parser.peek();
  const spelling = parser.expectName();
  // Unquoted names are folded for lookup, but SQLite exposes the original
  // spelling as the column label, including ASCII capitals.
  const alias = token.quote
    ? spelling
    : (sourceOrigin(token)?.source.slice(...token.rawSpan) ?? spelling);
  return node('SqlAlias', { value, alias });
}

// SQLite can resolve unqualified WHERE references against input columns
// or output aliases. The input schema determines which one wins.
export function checkAliasReferences(projection, condition, line) {
  const labels = new Set();
  walk(projection, (part) => {
    if (part.kind === 'SqlAlias') {
      labels.add(asciiLowercase(part.alias));
    }
  });
  if (labels.size) {
    walk(condition, (part) => {
      if (
        part.kind === 'Name' &&
        (part.parts?.length ?? 1) === 1 &&
        labels.has(asciiLowercase(part.name))
      ) {
        throw new SyntaxError(
          `Ambiguous SQL output alias ${part.name} in WHERE`,
          line
        );
      }
    });
  }
}
