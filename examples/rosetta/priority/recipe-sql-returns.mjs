// A return from a final loop can jump to the shared return via BREAK.
// Do not cross nested loops, whose breaks have a different destination.
export function loopResult(body) {
  const loop = body.at(-2),
    fallback = body.at(-1);
  // A packed slice has no SQLite text value until its scalars are decoded.
  // Use the same bounded append loop as an explicit string accumulator.
  if (
    fallback?.kind === 'return-value' &&
    fallback.value[1]?.callee?.[1] === 'scalar-slice'
  ) {
    const output = ['name', Symbol('sliceOutput')];
    return [
      ...body.slice(0, -1),
      { kind: 'declare', name: output, value: ['text', ''] },
      {
        kind: 'assign',
        name: output,
        value: ['add', { left: output, right: fallback.value }],
      },
      { kind: 'return-value', value: output },
    ];
  }
  if (
    !['for', 'while'].includes(loop?.kind) ||
    fallback.kind !== 'return-value' ||
    !['name', 'number', 'bool', 'text'].includes(fallback.value[0])
  ) {
    return body;
  }
  const variable = fallback.value[0] === 'name';
  const name = variable ? fallback.value : ['name', Symbol('resultFlag')];
  let changed = false;
  function lower(item) {
    if (!['if', 'else'].includes(item.kind)) {
      return item;
    }
    if (item.body.at(-1)?.kind !== 'return-value') {
      return { ...item, body: item.body.map(lower) };
    }
    changed = true;
    const value = item.body.at(-1).value;
    const keep = value[0] === 'name' && value[1] === name[1];
    return {
      ...item,
      body: [
        ...item.body.slice(0, -1).map(lower),
        ...(keep ? [] : [{ kind: 'assign', name, value }]),
        { kind: 'break-loop' },
      ],
    };
  }
  const items = loop.body.map(lower);
  if (!changed) {
    return body;
  }
  return [
    ...body.slice(0, -2),
    ...(variable ? [] : [{ kind: 'declare', name, value: fallback.value }]),
    { ...loop, body: items },
    { kind: 'return-value', value: name },
  ];
}
