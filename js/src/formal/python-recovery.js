// A bare assignment is illegal as a Python test. Only repair the simple
// comparison shape, never keyword arguments, walruses or ordinary assignments.
// The concrete record keeps the original spellings and byte ranges.
export function recoverPythonTests(tokens, id) {
  if (id !== 'python') {
    return tokens;
  }
  const recovered = tokens.slice();
  const names = new Set();
  for (const [i, token] of tokens.entries()) {
    if (token.type !== 'name') {
      continue;
    }
    if (tokens[i + 1]?.value !== '(' || tokens[i - 1]?.value === 'def') {
      names.add(token.value);
    }
    if (!['if', 'elif', 'while'].includes(token.value)) {
      continue;
    }
    compare(tokens, recovered, i);
  }
  // With a malformed test and a correctly spelled print in the same
  // snippet, recover an adjacent transposition of that unbound built-in.
  if (
    !tokens.some((token, i) => token !== recovered[i]) ||
    !tokens.some((t, i) => t.value === 'print' && tokens[i + 1]?.value === '(')
  ) {
    return recovered;
  }
  const variants = new Set();
  for (let i = 0; i < 4; i++) {
    const letters = [...'print'];
    [letters[i], letters[i + 1]] = [letters[i + 1], letters[i]];
    variants.add(letters.join(''));
  }
  return recovered.map((token, i) =>
    token.type === 'name' &&
    variants.has(token.value) &&
    !names.has(token.value) &&
    tokens[i - 1]?.value !== '.' &&
    tokens[i + 1]?.value === '('
      ? { ...token, value: 'print' }
      : token
  );
}

function compare(tokens, recovered, i) {
  let left = i + 1;
  while (tokens[left]?.value === '(') {
    left++;
  }
  if (
    tokens[left]?.type !== 'name' ||
    tokens[left + 1]?.value !== '=' ||
    !['name', 'number', 'text'].includes(tokens[left + 2]?.type)
  ) {
    return;
  }
  let end = left + 3;
  while (tokens[end]?.value === ')') {
    end++;
  }
  if (tokens[end]?.value === ':' && end - (left + 3) === left - i - 1) {
    recovered[left + 1] = { ...tokens[left + 1], value: '==' };
  }
}
