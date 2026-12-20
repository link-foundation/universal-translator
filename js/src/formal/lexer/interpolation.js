import { blockCommentEnd } from '../../translation/comment-syntax.js';

const openers = new Map([
  ['hash-braces', '#{'],
  ['kotlin', '${'],
  ['csharp', '{'],
]);

export function hasNestedQuotes(style) {
  return openers.has(style);
}

function codeCommentEnd(source, index, style) {
  if (style === 'hash-braces') {
    return undefined;
  }
  if (source.startsWith('/*', index)) {
    return blockCommentEnd(source, index, ['/*', '*/'], style === 'kotlin').end;
  }
  if (source.startsWith('//', index)) {
    const end = source.indexOf('\n', index + 2);
    return end < 0 ? source.length : end;
  }
  return undefined;
}

// C# requires the $ prefix on each interpolated string. A plain string
// inside a field can contain arbitrary braces, including a lone "{".
function openCodeContext(pending, source, index, style) {
  const comment = codeCommentEnd(source, index, style);
  if (comment !== undefined) {
    return comment;
  }
  const ch = source[index];
  if (ch === '{') {
    pending.push('}');
  } else if (ch === "'" || ch === '"') {
    pending.push(
      ch === '"' && style === 'csharp' && source[index - 1] !== '$'
        ? 'plain'
        : ch
    );
  }
  return index + 1;
}

// Use the same stack when reading a complete string and splitting out a
// field. Escapes and doubled braces belong to the current quoting context.
export function bracedDelimiterEnd(source, start, delimiter, style) {
  const pending = [delimiter];
  const opener = openers.get(style);
  let index = start;
  while (index < source.length) {
    const ch = source[index];
    const context = pending.at(-1);
    if (ch === '\\') {
      index += 2;
    } else if (ch === (context === 'plain' ? '"' : context)) {
      index += 1;
      pending.pop();
      if (!pending.length) {
        return index;
      }
    } else if (context === '}') {
      index = openCodeContext(pending, source, index, style);
    } else if (ch === '\n' && style !== 'hash-braces') {
      return undefined;
    } else if (
      context === '"' &&
      style === 'csharp' &&
      source.startsWith('{{', index)
    ) {
      index += 2;
    } else if (context === '"' && source.startsWith(opener, index)) {
      pending.push('}');
      index += opener.length;
    } else {
      index += 1;
    }
  }
  return undefined;
}
