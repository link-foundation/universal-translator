// Only indexed text needs a vector. Leave ordinary strings as SQLite text.
function indexedNames(node, names) {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (node.callee?.[1] === 'scalar-at') {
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
