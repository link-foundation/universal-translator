// A return from a final loop can jump to the shared return via BREAK.
// Do not cross nested loops, whose breaks have a different destination.
function finalLoop(body) {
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

const loopKind = (item) => ['for', 'while'].includes(item.kind);

function returnsFrom(items, nested = false) {
  return items.some(
    (item) =>
      (nested && item.kind === 'return-value') ||
      (item.body && returnsFrom(item.body, nested || loopKind(item)))
  );
}

function textResult(items, outer = []) {
  const names = new Set(outer);
  return items.some((item) => {
    if (item.kind === 'declare' || item.kind === 'return-value') {
      const [kind, arg] = item.value;
      const text =
        ['text', 'join'].includes(kind) || (kind === 'name' && names.has(arg));
      if (item.kind === 'return-value') {
        return text;
      }
      if (text) {
        names.add(item.name[1]);
      } else {
        names.delete(item.name[1]);
      }
    }
    return item.body && textResult(item.body, names);
  });
}

// SQLite flow can break only the innermost loop. Save the value before
// leaving it, propagate the exit through surrounding loops, and execute
// the rest of the function only if none of the loops returned.
export function loopResult(items) {
  // A conditional early return may name a slice, while the fallthrough
  // returns a different slice. Keep both views until their selected write.
  const fallback = items.at(-1);
  const slices =
    fallback?.kind === 'return-value' &&
    fallback.value[1]?.callee?.[1] === 'scalar-slice' &&
    returnsFrom(items.slice(0, -1), true);
  const body = slices ? items : finalLoop(items);
  if (body.at(-1)?.kind !== 'return-value' || (!slices && !returnsFrom(body))) {
    return body;
  }
  const result = ['name', Symbol('result')];
  const done = ['name', Symbol('returned')];
  const zero = ['number', '0'];
  const test = (kind) => [kind, { left: done, right: zero }];

  function lower(block, inside) {
    const rows = [];
    for (let index = 0; index < block.length; index++) {
      const item = block[index];
      if (item.kind === 'return-value') {
        rows.push(
          { kind: 'save-result', name: result, value: item.value },
          { kind: 'assign', name: done, value: ['number', '1'] }
        );
        if (inside) {
          rows.push({ kind: 'break-loop' });
        }
        break;
      }
      const arms = [item];
      if (item.kind === 'if' && block[index + 1]?.kind === 'else') {
        arms.push(block[++index]);
      }
      if (!returnsFrom(arms, true)) {
        rows.push(...arms);
        continue;
      }
      const loop = loopKind(item);
      for (const arm of arms) {
        rows.push({ ...arm, body: lower(arm.body, inside || loop) });
      }
      if (inside && loop) {
        rows.push({
          kind: 'if',
          condition: test('not-equal'),
          body: [{ kind: 'break-loop' }],
        });
      } else if (!inside && index + 1 < block.length) {
        rows.push({
          kind: 'if',
          condition: test('equal'),
          body: lower(block.slice(index + 1), false),
        });
        break;
      }
    }
    return rows;
  }
  return [
    { kind: 'declare', name: done, value: zero },
    {
      kind: 'declare',
      name: result,
      value: slices || textResult(body) ? ['text', ''] : zero,
    },
    ...lower(body, false),
    { kind: 'return-value', value: result },
  ];
}
