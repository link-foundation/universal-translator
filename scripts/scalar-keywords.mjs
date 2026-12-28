import { renderLinksExpression } from '../vendor/meta-language-grammar/src/grammar-links.js';
import { excludeReservedWords } from '../vendor/meta-language-grammar/tree-sitter-reserved.js';
import { grammarEngine } from '../js/src/grammar/index.js';

const captures = (text, expression) =>
  [...text.matchAll(expression)].map((match) => match[1]);

function block(text, start, end) {
  const from = text.indexOf(start);
  const until = text.indexOf(end, from + start.length);
  if (from < 0 || until < 0) {
    throw new Error(`Missing compiler keyword table ${start}`);
  }
  return text.slice(from + start.length, until);
}

// Read only static declarations. Upstream compiler and editor code never runs.
const readers = {
  agda: (text) =>
    captures(text, /^<0,code> +"?([a-zA-Z-]+)"? +\{ keyword Kw/gmu),
  // The compiler accepts view as a name. ExprHead, TypeHead and ContextWord
  // depend on parser position and cannot be banned in an identifier token.
  blood: (text) =>
    captures(
      block(text, 'pub enum Keyword {', '\n}'),
      /@blood\.Tokens\(spell: "([a-zA-Z_]+)"\)/gu
    ).filter((word) => word !== 'view'),
  crystal: (text) =>
    captures(
      block(text, 'enum Keyword\n', '\n    def to_s'),
      /^ {4}([A-Z_]+)$/gmu
    ).map((entry) => entry.toLowerCase().replace(/_question$/u, '?')),
  elixir: (text) =>
    captures(text, /^keyword_or_unsafe_to_atom\(true, "([a-z]+)",/gmu),
  kova: (text) =>
    captures(
      block(text, 'pub const RESERVED_WORDS:', '\n]'),
      /^ {4}"([a-zA-Z_]+)",$/gmu
    ),
  rattle: (text) =>
    captures(
      block(text, 'const KEYWORDS:', '\n];'),
      /^ {4}\("([a-zA-Z_]+)", TokenKind::\w+\),$/gmu
    ),
};

export function compilerKeywords(id, source) {
  const words = readers[id](source);
  if (!words.length || new Set(words).size !== words.length) {
    throw new Error(`Empty or duplicate compiler keyword in ${id}`);
  }
  return `${words.sort().join('\n')}\n`;
}

// Keep contextual clause heads out of the list of reserved identifiers.
// The parser checks them only before a brace or a named proposition. The
// quoted target after "for" and the colon in a ghost parameter are required.
export function rattleClauses(parser, lexer) {
  const words = captures(
    block(parser, 'fn at_clause_word(', '\n}'),
    /parser\.at_word\("([a-z_]+)"\)/gu
  );
  const tokens = new Map(
    [...lexer.matchAll(/\("([a-z_]+)", TokenKind::(\w+)\)/gu)].map(
      ([, word, token]) => [token, word]
    )
  );
  const kinds = captures(
    block(parser, 'fn at_clause(', '\n}'),
    /parser\.at\((\w+)\)/gu
  );
  const expected = ['Requires', 'Ensures', 'For', 'Ghost'];
  if (
    !words.length ||
    kinds.length !== expected.length ||
    !expected.every((kind) => kinds.includes(kind) && tokens.has(kind)) ||
    new Set(words).size !== words.length ||
    !parser.includes('parser.second_is(Quoted)')
  ) {
    throw new Error('Invalid Rattle contract clause table');
  }
  // at_clause selects the head. The forms follow parser/signatures.rt's
  // clause production. Only Requires and Ensures can precede a star.
  const head = (kind) => JSON.stringify(tokens.get(kind));
  const named = words
    .sort()
    .map((word) => JSON.stringify(word))
    .join(' | ');
  return `clause = ( ${head('Requires')} | ${head('Ensures')} ) [ "*" ] [ name ] | ${head('Ghost')} name ":" | ${head('For')} string | ( ${named} ) [ name ] ;\n`;
}

// Test the complete matched lexeme, so "return0" never becomes "return" + "0".
export function restrictIdentifiers(source, listing) {
  const words = listing.trimEnd().split('\n');
  if (
    !words.every((word) => /^[A-Za-z_][A-Za-z0-9_?-]*$/u.test(word)) ||
    new Set(words).size !== words.length
  ) {
    throw new Error('Invalid reserved word list');
  }
  const grammar = grammarEngine.parseGrammarLinks(source);
  const rule = grammar.rule('identifier');
  if (rule?.expression.kind !== 'token') {
    throw new Error('Expected a tokenized identifier');
  }
  const checked = excludeReservedWords(
    renderLinksExpression(rule.expression.item),
    words,
    encodeURIComponent
  );
  const converted = grammarEngine.parseGrammarLinks(
    `(grammar (start identifier))\n(rule identifier token ${checked})`
  );
  grammar.rules.set('identifier', {
    ...rule,
    expression: converted.rule('identifier').expression,
  });
  return grammarEngine.renderGrammarLinks(grammar);
}
