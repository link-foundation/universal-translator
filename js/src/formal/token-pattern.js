// Token templates share repeated bindings and preserve source boundaries.
function literal(word) {
  if (word === '@nl') {
    return { type: 'newline', value: '\n' };
  }
  if (/^[0-9]+$/u.test(word)) {
    return { type: 'number', value: word };
  }
  return { type: /^[a-z]/iu.test(word) ? 'name' : 'symbol', value: word };
}

const layout = new Map([
  ['@in', 'indent'],
  ['@inner', 'indent'],
  ['@out', 'dedent'],
  ['@back', 'dedent'],
]);

export function match(tokens, pos, pattern) {
  const bindings = {};
  for (const word of pattern) {
    const token = tokens[pos++];
    if (!token) {
      return undefined;
    }
    if (layout.has(word)) {
      if (token.type !== layout.get(word)) {
        return undefined;
      }
      bindings[word] = token;
      continue;
    }
    if (word.startsWith('$')) {
      if (
        token.type !== 'name' &&
        !(word === '$arg' && token.type === 'number')
      ) {
        return undefined;
      }
      bindings[word] ??= token;
    }
    const expected = bindings[word] ?? literal(word);
    if (expected.type !== token.type || expected.value !== token.value) {
      return undefined;
    }
  }
  return bindings;
}

export function emit(out, pattern, bindings, start, end) {
  const offset = out.length;
  for (const word of pattern.split(' ')) {
    const { type, value } = bindings[word] ?? literal(word);
    out.push({ type, value, line: start.line });
  }
  out[offset].rawSpan = start.rawSpan;
  out.at(-1).rawSpan = end.rawSpan;
}

export function boundary(token) {
  return (
    !token ||
    ['newline', 'indent', 'dedent'].includes(token.type) ||
    (token.type === 'symbol' && [';', '{', '}'].includes(token.value))
  );
}
