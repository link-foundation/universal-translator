import { SyntaxError } from '../../translation/source-syntax.js';
import { sourceLocator, withOrigin } from '../../translation/source-origins.js';

// Comments and line breaks can occur on either side of division.
function expressionStart(tokens) {
  let index = tokens.length;
  const previousToken = () => {
    while (index > 0) {
      const token = tokens[--index];
      if (token.type !== 'comment' && token.type !== 'newline') {
        return token;
      }
    }
    return undefined;
  };
  const previous = previousToken();
  if (!previous) {
    return true;
  }
  if (previous.type === 'symbol') {
    return ![')', ']', '}', '++', '--', '.'].includes(previous.value);
  }
  return (
    previous.type === 'name' &&
    previousToken()?.value !== '.' &&
    /^(return|throw|case|typeof|void|delete|new|yield|await|in|instanceof)$/u.test(
      previous.value
    )
  );
}

export function regexLiteral(lexer) {
  const { source, index, syntax, tokens } = lexer;
  const sigil = syntax.id === 'elixir' && source.startsWith('~r/', index);
  if (
    !sigil &&
    !(
      source[index] === '/' &&
      ['javascript', 'typescript'].includes(syntax.id) &&
      expressionStart(tokens)
    )
  ) {
    return false;
  }
  return readRegex(lexer, sigil);
}

function flagsEnd(source, start) {
  let end = start;
  while (end < source.length && /[a-zA-Z0-9_$]/u.test(source[end])) {
    end += 1;
  }
  return end;
}

function readRegex(lexer, sigil) {
  const { source, index } = lexer;
  let inClass = false;
  let escaped = false;
  let end = index + (sigil ? 3 : 1);
  for (; end < source.length; end += 1) {
    const ch = source[end];
    if (/[\r\n\u2028\u2029]/u.test(ch)) {
      break;
    }
    if (escaped) {
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (!sigil && (ch === '[' || ch === ']')) {
      inClass = ch === '[';
    } else if (ch === '/' && !inClass) {
      end = flagsEnd(source, end + 1);
      lexer.push('regex', source.slice(index, end));
      lexer.index = end;
      return true;
    }
  }
  // In a non-nesting comment grammar, a second closing delimiter
  // can remain in the text. Keep it available to comment-only readers.
  if (
    !sigil &&
    source[index - 1] === '*' &&
    !source.slice(index + 1, end).trim()
  ) {
    return false;
  }
  throw withOrigin(
    new SyntaxError(
      `Unterminated regex literal ${source.slice(index, end)}`,
      lexer.line
    ),
    sourceLocator(source)(index, end)
  );
}
