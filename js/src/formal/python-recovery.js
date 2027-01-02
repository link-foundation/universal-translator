// A bare assignment is illegal as a Python test. Only repair the simple
// comparison shape, never keyword arguments, walruses or ordinary assignments.
// The concrete record keeps the original spellings and byte ranges.
export function recoverPythonTests(tokens, id) {
  if (id !== 'python') {
    return tokens;
  }
  const recovered = tokens.slice();
  const names = new Set();
  const tests = [];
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
    const colon = compare(tokens, recovered, i);
    if (colon !== undefined) {
      tests.push(colon);
    }
  }
  if (!tests.length || names.has('print')) {
    return recovered;
  }
  repairPrintCalls(tokens, recovered, tests, names);
  return recovered;
}

function repairPrintCalls(tokens, recovered, tests, names) {
  const variants = new Set();
  for (let i = 0; i < 4; i++) {
    const letters = [...'print'];
    [letters[i], letters[i + 1]] = [letters[i + 1], letters[i]];
    variants.add(letters.join(''));
  }
  // A matching call in the opposite branch is evidence for a typo.
  // A print elsewhere in the file says nothing about the intended callee.
  for (const colon of tests) {
    const first = branchCall(tokens, colon);
    if (!first || tokens[first.end]?.value !== 'else') {
      continue;
    }
    const second = branchCall(tokens, first.end + 1);
    if (!second) {
      continue;
    }
    const a = tokens[first.start];
    const b = tokens[second.start];
    const index = a.value === 'print' ? second.start : first.start;
    const token = tokens[index];
    if (
      (a.value === 'print' || b.value === 'print') &&
      variants.has(token.value) &&
      !names.has(token.value)
    ) {
      recovered[index] = { ...token, value: 'print' };
    }
  }
}

// Only infer a spelling for a direct call occupying the whole suite.
function branchCall(tokens, colon) {
  const start = colon + 3;
  if (
    tokens[colon]?.value !== ':' ||
    tokens[colon + 1]?.type !== 'newline' ||
    tokens[colon + 2]?.type !== 'indent' ||
    tokens[start]?.type !== 'name' ||
    tokens[start + 1]?.value !== '('
  ) {
    return undefined;
  }
  return callEnd(tokens, start);
}

function callEnd(tokens, start) {
  let depth = 1;
  for (let i = start + 2; i < tokens.length; i++) {
    if (tokens[i].type === 'newline') {
      break;
    }
    if (tokens[i].type === 'symbol') {
      if (tokens[i].value === '(') {
        depth++;
      } else if (tokens[i].value === ')' && --depth === 0) {
        return tokens[i + 1]?.type === 'newline' &&
          tokens[i + 2]?.type === 'dedent'
          ? { start, end: i + 3 }
          : undefined;
      }
    }
  }
  return undefined;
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
    return end;
  }
}
