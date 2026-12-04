// Mask Rust comments and literals while preserving source lines.
// A character literal is distinct from a lifetime; block comments may nest.
function blockEnd(source, start) {
  const tokens = /\/\*|\*\//gu;
  tokens.lastIndex = start + 2;
  let depth = 1;
  for (let token = tokens.exec(source); token; token = tokens.exec(source)) {
    depth += token[0] === '/*' ? 1 : -1;
    if (depth === 0) {
      return tokens.lastIndex;
    }
  }
  throw new Error('Unclosed Rust block comment');
}

export function maskRust(source) {
  const tokens =
    /\/\/[^\n]*|\/\*|(?:br|cr|r)(#*)"|"(?:\\[\s\S]|[^"\\])*"|'(?:\\(?:u\{[\da-fA-F_]+\}|x[\da-fA-F]{2}|[^\n])|[^'\\\n])'/gu;
  const result = [];
  let previous = 0;
  for (let token = tokens.exec(source); token; token = tokens.exec(source)) {
    let end = tokens.lastIndex;
    if (token[0] === '/*') {
      end = blockEnd(source, token.index);
    } else if (token[1] !== undefined) {
      const closing = `"${token[1]}`;
      const position = source.indexOf(closing, end);
      if (position === -1) {
        throw new Error('Unclosed Rust raw string');
      }
      end = position + closing.length;
    }
    result.push(source.slice(previous, token.index));
    result.push(source.slice(token.index, end).replace(/[^\n]/gu, ' '));
    previous = end;
    tokens.lastIndex = end;
  }
  result.push(source.slice(previous));
  return result.join('');
}
