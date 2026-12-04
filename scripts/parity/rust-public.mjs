// Public trait methods and trait implementations omit the `pub` keyword.
function bodyEnd(source, start) {
  let depth = 1;
  for (let index = start; index < source.length; index++) {
    if (source[index] === '{') {
      depth++;
    } else if (source[index] === '}') {
      depth--;
      if (depth === 0) {
        return index;
      }
    }
  }
  throw new Error('Unclosed Rust item body');
}

function methods(source, start, end) {
  const tokens = /[{}]|\bfn\s+((?:r#)?[\p{ID_Start}_][\p{ID_Continue}]*)/gu;
  tokens.lastIndex = start;
  let depth = 0;
  const result = [];
  for (
    let token = tokens.exec(source);
    token && token.index < end;
    token = tokens.exec(source)
  ) {
    if (token[0] === '{') {
      depth++;
    } else if (token[0] === '}') {
      depth--;
    } else if (depth === 0) {
      result.push({
        name: token[1],
        kind: 'trait-method',
        line: source.slice(0, token.index).split('\n').length,
      });
    }
  }
  return result;
}

export function traitMethods(source) {
  const headers = /\b(?:pub|impl)\b/gu;
  const result = [];
  for (
    let header = headers.exec(source);
    header;
    header = headers.exec(source)
  ) {
    const opening = source.indexOf('{', headers.lastIndex);
    if (opening === -1) {
      break;
    }
    const prefix = source.slice(header.index, opening);
    const isTrait = /^pub(?:\([^)]*\))?\s+(?:unsafe\s+)?trait\b/u.test(prefix);
    const isImplementation = header[0] === 'impl' && /\bfor\b/u.test(prefix);
    if (prefix.includes(';') || (!isTrait && !isImplementation)) {
      continue;
    }
    const start = opening + 1;
    const end = bodyEnd(source, start);
    result.push(...methods(source, start, end));
    headers.lastIndex = end + 1;
  }
  return result;
}
