// Bridge native method blocks to the statement parser and emitter.
import { tokenize } from './lexer.js';
import { parserFor } from './parser.js';
import { languageSyntax } from './languages.js';
import { emitterFor } from './emitter.js';
import { invalid } from './rattle-types.js';

export function nativeSequence(source, tokens, i) {
  const { word, end } = tokens[i];
  return (
    (['#', ']'].includes(word) && tokens[i + 1]?.word === '[') ||
    (word === 'b' && ['"', "'"].includes(source[end])) ||
    (word === 'c' && source[end] === '"') ||
    (['br', 'cr'].includes(word) && ['"', '#'].includes(source[end]))
  );
}

function nestedConstructor(tokens, i) {
  return (
    tokens[i].word === '(' &&
    /^[A-Z]/u.test(tokens[i + 1]?.word) &&
    tokens[i + 2]?.word === '{'
  );
}

// The statement reader already understands pattern bindings, loops and match
// arms. Use it for complete method blocks with these forms, keeping the
// specialized contract checks on ordinary receiver updates and constructors.
export function nativeMethodBlock(tokens, source, body) {
  const code = source.slice(body.start + 1, body.end - 1);
  if (
    !tokens.some(
      ({ word }, i) =>
        word === 'for' ||
        word === 'match' ||
        (word === '?' && tokens[i + 1]?.word === ';') ||
        (['|', '=', '+', '-', '*', '/', '%', '&', '^'].includes(word) &&
          tokens[i + 1]?.word === '{') ||
        nestedConstructor(tokens, i) ||
        (word === '|' &&
          tokens[i + 1]?.word === '-' &&
          tokens[i + 2]?.word === '>') ||
        nativeSequence(code, tokens, i)
    )
  ) {
    return undefined;
  }
  const syntax = { ...languageSyntax('rattle'), preserveBorrows: true };
  const Reader = parserFor(syntax);
  const parser = new Reader(
    tokenize(source.slice(body.start, body.end), syntax),
    syntax
  );
  const value = parser.expression();
  parser.skipNewlines();
  if (value.kind !== 'RattleBlock' || parser.peek().type !== 'end') {
    invalid('expected a complete method block');
  }
  return value.body;
}

export function writeMethodBlock(body) {
  const Writer = emitterFor('rattle');
  const writer = new Writer(languageSyntax('rattle'));
  writer.depth = 1;
  return writer.expression({ kind: 'RattleBlock', body });
}
