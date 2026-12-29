// Only indexed text needs a vector. Leave ordinary strings as SQLite text.
function indexedNames(node, names) {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (['scalar-at', 'scalar-slice'].includes(node.callee?.[1])) {
    const [kind, name] = node.arguments[1][0];
    if (kind === 'name') {
      names.add(name);
    }
  }
  Object.values(node).forEach((child) => indexedNames(child, names));
}

export function indexedText(flow, items, filledArray) {
  const names = new Set();
  indexedNames(items, names);
  const sources = new Map();
  for (const item of items) {
    if (
      item.kind !== 'declare' ||
      item.value[0] !== 'text' ||
      !names.has(item.name[1])
    ) {
      continue;
    }
    const chars = Array.from(item.value[1]);
    if (!chars.length) {
      sources.set(item, {
        array: flow.bind(filledArray(1024, 0)),
        alphabet: new Set(),
        mutable: true,
      });
    } else {
      const array = flow.column(chars.map((c) => c.codePointAt(0)));
      sources.set(item, {
        array,
        length: String(chars.length),
        alphabet: new Set(chars),
        chars,
      });
    }
  }
  return sources;
}

// A known finite index domain can narrow the output alphabet without
// replacing the lookup or its index calculation in the emitted program.
export function lookupAlphabet(source, index, term, domains) {
  const { chars, alphabet } = source;
  if (!chars) {
    return alphabet;
  }
  const operand = index[0] === 'subtract' ? index[1].left : index;
  const shift = index[0] === 'subtract' ? index[1].right : ['number', '0'];
  if (operand[0] !== 'name' || shift[0] !== 'number') {
    return alphabet;
  }
  const values = domains.get(term(operand));
  if (!values) {
    return alphabet;
  }
  const choices = values.map((n) => chars[n - Number(shift[1])]);
  return choices.every(Boolean) ? new Set(choices) : alphabet;
}

export function scalarOutput(flow, key, quote) {
  if (key?.alphabet && !key.mutable) {
    // Interpolate just this argument's span, including a possible empty span.
    const text = flow.bind("''");
    appendView(flow, text, key);
    return text;
  }
  const alphabet = flow.scalars?.get(key);
  if (!alphabet) {
    return key;
  }
  const text = flow.bind("''");
  for (const ch of alphabet) {
    flow.emit({
      test: `(${key} = ${ch.codePointAt(0)})`,
      next: flow.steps.length + 2,
    });
    flow.emit({ key: text, value: quote(ch) });
  }
  return text;
}

// Keep slices as views into the packed input. Clamp the bounds independently
// so a reversed interval is empty and cannot read into the next argument.
export function sliceView(flow, term, sub) {
  const sliced = term[1]?.callee?.[1] === 'scalar-slice';
  const [input, start, end] = sliced ? term[1].arguments[1] : [term];
  const source = sub(input);
  if (!source?.alphabet || source.mutable) {
    throw new Error('Unsupported SQL recipe: slice source');
  }
  if (!sliced) {
    return source;
  }
  const index = flow.bind(sub(start));
  const limit = flow.bind(sub(end));
  const clamp = (key, operator, bound) => {
    flow.emit({
      test: `(${key} ${operator} ${bound})`,
      next: flow.steps.length + 2,
    });
    flow.emit({ key, value: bound });
  };
  clamp(index, '<', '0');
  clamp(limit, '>', source.length);
  clamp(limit, '<', index);
  return {
    ...source,
    offset: source.offset ? `(${source.offset} + ${index})` : index,
    length: `(${limit} - ${index})`,
  };
}

export function sliceEquality(flow, left, right, operator, sub) {
  const a = sliceView(flow, left, sub);
  const b = sliceView(flow, right, sub);
  const equal = flow.bind('0');
  const size = flow.emit({ test: `(${a.length} = ${b.length})` });
  flow.emit({ key: equal, value: '1' });
  const index = flow.bind('0');
  const start = flow.steps.length;
  const more = flow.emit({ test: `(${index} < ${a.length})` });
  const mismatch = flow.emit({
    test: `(${flow.element(a, index)} <> ${flow.element(b, index)})`,
  });
  flow.emit({ key: equal, value: '0' });
  mismatch.next = flow.steps.length;
  flow.emit({ key: index, value: `(${index} + 1)`, next: start });
  more.next = size.next = flow.steps.length;
  return `(${equal} ${operator} 1)`;
}

// Iterate a named view just like an inline slice. Only the characters
// actually copied can change the presence flag of the destination.
export function scalarSuffix(flow, [kind, args], term) {
  if (kind !== 'add') {
    return false;
  }
  const { right } = args;
  if (right[0] !== 'name') {
    return ['scalar-at', 'scalar-slice'].includes(right[1]?.callee?.[1]);
  }
  const key = term(right);
  return (key?.alphabet && !key.mutable) || flow.scalars?.has(key);
}

export function appendSlice(flow, key, term, sub) {
  appendView(flow, key, sliceView(flow, term, sub));
}

export function appendView(flow, key, view) {
  const index = flow.bind('0');
  const start = flow.steps.length;
  const more = flow.emit({ test: `(${index} < ${view.length})` });
  flow.appendCharacter(key, flow.element(view, index), view.alphabet);
  flow.emit({ key: index, value: `(${index} + 1)`, next: start });
  more.next = flow.steps.length;
}
