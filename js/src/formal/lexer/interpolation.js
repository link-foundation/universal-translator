import { blockCommentEnd } from '../../translation/comment-syntax.js';

const openers = new Map([
  ['hash-braces', '#{'],
  ['dollar-parentheses', '$('],
  ['dollar-braces', '${'],
  ['quoted-dollar-braces', '${'],
  ['kotlin', '${'],
  ['dart', '${'],
  ['groovy', '${'],
  ['dollar-doubled', '${'],
  ['csharp', '{'],
  ['vb', '{'],
  ['lean', '{'],
  ['backslash-parentheses', '\\('],
]);

export function hasNestedQuotes(style) {
  return openers.has(style);
}

function codeCommentEnd(source, index, style) {
  if (['hash-braces', 'vb', 'lean'].includes(style)) {
    return undefined;
  }
  if (style === 'dollar-parentheses') {
    // Julia uses # comments. A double slash is a rational operator.
    if (source.startsWith('#=', index)) {
      return blockCommentEnd(source, index, ['#=', '=#'], true).end;
    }
    if (source[index] !== '#') {
      return undefined;
    }
    const end = source.indexOf('\n', index + 1);
    return end < 0 ? source.length : end;
  }
  if (source.startsWith('/*', index)) {
    return blockCommentEnd(
      source,
      index,
      ['/*', '*/'],
      ['kotlin', 'dart', 'dollar-doubled', 'backslash-parentheses'].includes(
        style
      )
    ).end;
  }
  if (source.startsWith('//', index)) {
    const end = source.indexOf('\n', index + 2);
    return end < 0 ? source.length : end;
  }
  return undefined;
}

// C#, VB, Lean and Scala require a prefix on every interpolated string. An ordinary
// string within a field can contain unmatched braces and dollar signs.
const prefixes = new Map([
  ['csharp', '$'],
  ['vb', '$'],
  ['lean', 's!'],
  ['dollar-doubled', 's'],
]);

const parenthesized = (style) =>
  style === 'backslash-parentheses' || style === 'dollar-parentheses';

function openCodeContext(pending, source, index, style) {
  const comment = codeCommentEnd(source, index, style);
  if (comment !== undefined) {
    return comment;
  }
  const ch = source[index];
  if (ch === '(' && parenthesized(style)) {
    pending.push(')');
  } else if (ch === '{') {
    pending.push('}');
  } else if (ch === '`' && style === 'dollar-braces') {
    pending.push(ch);
  } else if (ch === "'" || ch === '"') {
    const prefix = prefixes.get(style);
    pending.push(
      ch === '"' && prefix && !source.startsWith(prefix, index - prefix.length)
        ? 'plain'
        : ch
    );
  }
  return index + 1;
}

function doubledOpener(source, index, style) {
  return (
    (['csharp', 'vb'].includes(style) && source.startsWith('{{', index)) ||
    (style === 'dollar-doubled' && source.startsWith('$$', index))
  );
}

function escapedPair(source, index, style, context) {
  if (context === '"' && doubledOpener(source, index, style)) {
    return true;
  }
  if (style === 'vb') {
    return (
      (context === '"' || context === 'plain') && source.startsWith('""', index)
    );
  }
  // A Swift interpolation starts with a backslash, just like an escape.
  return (
    source[index] === '\\' &&
    !(
      style === 'backslash-parentheses' &&
      context === '"' &&
      source[index + 1] === '('
    )
  );
}

// ECMAScript interpolates backtick strings only. An ordinary quoted
// argument within a field may contain an unmatched dollar-brace.
function interpolates(style, context) {
  if (style === 'dollar-braces') {
    return context === '`';
  }
  return context === '"' || (context === "'" && style === 'dart');
}

// Use the same stack when reading a complete string and splitting out a
// field. Escapes and doubled braces belong to the current quoting context.
export function bracedDelimiterEnd(source, start, delimiter, style) {
  const pending = [delimiter];
  const opener = openers.get(style);
  const close = parenthesized(style) ? ')' : '}';
  const multiline = ['hash-braces', 'vb'].includes(style);
  let index = start;
  while (index < source.length) {
    const ch = source[index];
    const context = pending.at(-1);
    if (escapedPair(source, index, style, context)) {
      index += 2;
    } else if (ch === (context === 'plain' ? '"' : context)) {
      index += 1;
      pending.pop();
      if (!pending.length) {
        return index;
      }
    } else if (context === '}' || context === ')') {
      index = openCodeContext(pending, source, index, style);
    } else if (ch === '\n' && !multiline && context !== '`') {
      return undefined;
    } else if (
      interpolates(style, context) &&
      source.startsWith(opener, index)
    ) {
      pending.push(close);
      index += opener.length;
    } else {
      index += 1;
    }
  }
  return undefined;
}
