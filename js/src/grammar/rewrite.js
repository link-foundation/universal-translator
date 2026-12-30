// Offsets and source slices are UTF-8 in both workspaces.
function spans(parse, source, role) {
  const reading = parse(source);
  if (!reading.ok || reading.syntax.errors.length) {
    throw new Error('Mapped rewrite requires a complete parse');
  }
  // Some grammars attach comments before a directive to its production.
  // Keep that trivia outside both the match and the replacement.
  const trivia = reading.syntax.children.filter(
    (child) => child.kind === 'Trivia'
  );
  const leading = new Map(trivia.map(({ start, end }) => [start, end]));
  const trailing = new Map(trivia.map(({ start, end }) => [end, start]));
  return reading.syntax.productions
    .filter((node) => node.syntaxRole === role)
    .map(({ start, end, rule }) => {
      while (leading.has(start) && start < end) {
        start = leading.get(start);
      }
      while (trailing.has(end) && start < end) {
        end = trailing.get(end);
      }
      return { start, end, rule };
    });
}

export function rewriteSyntax(parse, source, { role, from, to }) {
  if (
    ![role, from, to].every(
      (value) => typeof value === 'string' && value.length
    )
  ) {
    throw new Error(
      'Mapped rewrite requires a role and nonempty source and target text'
    );
  }
  const encode = new globalThis.TextEncoder();
  const decode = new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  });
  const bytes = encode.encode(source);
  const replacementLength = encode.encode(to).length;
  const expected = [];
  const parts = [];
  let position = 0;
  let shift = 0;
  for (const { start, end, rule } of spans(parse, source, role)) {
    if (decode.decode(bytes.subarray(start, end)) !== from) {
      continue;
    }
    if (start < position) {
      throw new Error('Ambiguous overlapping rewrite');
    }
    parts.push(decode.decode(bytes.subarray(position, start)), to);
    const next = start + shift;
    expected.push([rule, next, next + replacementLength]);
    shift += replacementLength - (end - start);
    position = end;
  }
  if (!expected.length) {
    throw new Error('No matching syntax production');
  }
  parts.push(decode.decode(bytes.subarray(position)));
  const result = parts.join('');
  // A valid parse alone would also allow a replacement to inject siblings.
  const found = new Set(
    spans(parse, result, role).map(({ rule, start, end }) =>
      JSON.stringify([rule, start, end])
    )
  );
  if (expected.some((range) => !found.has(JSON.stringify(range)))) {
    throw new Error('Replacement changed the mapped production boundary');
  }
  return result;
}
