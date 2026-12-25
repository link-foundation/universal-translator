// A chain of non-escaping references to automatic storage can be resolved
// statically. Follow one address for each unary star. A multiplication
// preceding the stars remains an infix operator.
const stars = (t) => t?.type === 'symbol' && /^\*+$/u.test(t.value);
const atom = (t) =>
  ['name', 'number', 'text'].includes(t?.type) || [')', ']'].includes(t?.value);
const integerTypes = new Set([
  'int',
  'long',
  'short',
  'double',
  'float',
  'char',
  'bool',
]);
function binding(line) {
  if (!integerTypes.has(line[0]?.value)) {
    return undefined;
  }
  let i = 1;
  let depth = 0;
  while (stars(line[i])) {
    depth += line[i++].value.length;
  }
  if (
    !depth ||
    line[i]?.type !== 'name' ||
    line[i + 1]?.value !== '=' ||
    line[i + 2]?.value !== '&' ||
    line[i + 3]?.type !== 'name' ||
    line.length !== i + 5 ||
    line.at(-1).value !== ';'
  ) {
    return undefined;
  }
  return {
    kind: 'AddressBinding',
    identifier: line[i].value,
    storage: line[i + 3].value,
    depth,
  };
}

function resolve(line, aliases) {
  const result = [];
  for (let i = 0; i < line.length; i++) {
    const t = line[i];
    if (!stars(t)) {
      if (t.type === 'name' && aliases.has(t.value)) {
        return undefined;
      }
      result.push(t);
      continue;
    }
    const product = atom(result.at(-1)) && result.at(-1).value !== 'return';
    const start = i;
    let depth = product ? -1 : 0;
    while (stars(line[i])) {
      depth += line[i++].value.length;
    }
    if (!depth) {
      result.push(t);
      i--;
      continue;
    }
    let current = line[i]?.value;
    for (let n = 0; n < depth; n++) {
      if (!aliases.has(current)) {
        return undefined;
      }
      current = aliases.get(current);
    }
    if (aliases.has(current)) {
      return undefined;
    }
    if (product) {
      result.push({ ...t, value: '*' });
    }
    result.push({
      ...line[i],
      value: current,
      rawSpan: [line[start].rawSpan[0], line[i].rawSpan[1]],
    });
  }
  return result;
}

export function pointerAliases(tokens, id) {
  if (!['cpp', 'c'].includes(id) || !tokens.some((t) => t.value === '&')) {
    return { tokens };
  }
  const output = [];
  const bindings = [];
  const aliases = new Map();
  let line = [];
  for (const token of tokens) {
    if (boundary(token)) {
      if (token.value === '}') {
        aliases.clear();
      }
      output.push(...line, token);
      line = [];
      continue;
    }
    line.push(token);
    if (token.type !== 'symbol' || token.value !== ';') {
      continue;
    }
    const link = binding(line);
    if (link) {
      if (aliases.has(link.identifier) || link.storage === link.identifier) {
        return { tokens };
      }
      aliases.set(link.identifier, link.storage);
      bindings.push(link);
    } else {
      const resolved = aliases.size ? resolve(line, aliases) : line;
      if (!resolved) {
        return { tokens };
      }
      output.push(...resolved);
    }
    line = [];
  }
  // An isolated declaration still has to produce a reference.
  if (!bindings.length || !output.some((t) => t.value === ';')) {
    return { tokens };
  }
  return { tokens: output, bindings };
}

// A detached fragment has no enclosing declaration to resolve. Express
// addresses as live cells, so separately translated statements compose.
function operands(tokens) {
  const parts = [];
  let depth = 0;
  let expectOperand = true;
  for (const t of tokens) {
    if (stars(t)) {
      if (!expectOperand) {
        parts.push({ kind: 'ReferenceOperator', operator: '*' });
        depth--;
      }
      depth += t.value.length;
      expectOperand = true;
    } else if (expectOperand && (t.type === 'name' || t.type === 'number')) {
      parts.push({ kind: 'ReferenceRead', identifier: t.value, depth });
      depth = 0;
      expectOperand = false;
    } else if (
      !expectOperand &&
      ['=', '+=', '-=', '+', '-', '/'].includes(t.value)
    ) {
      parts.push({ kind: 'ReferenceOperator', operator: t.value });
      expectOperand = true;
    } else {
      return undefined;
    }
  }
  return !expectOperand && parts.some((part) => part.depth > 0)
    ? parts
    : undefined;
}

export function referenceFragment(tokens) {
  const line = tokens.filter((t) => !['newline', 'end'].includes(t.type));
  const declaration = binding(line);
  if (declaration) {
    return { kind: 'ReferenceFragment', binding: declaration };
  }
  if (line.at(-1)?.value === ';') {
    line.pop();
  }
  if (line.length === 2 && line[0].value === '&' && line[1].type === 'name') {
    return { kind: 'ReferenceFragment', storage: line[1].value };
  }
  const print = isStream(line);
  const parts = operands(print ? line.slice(2, -2) : line);
  return parts && { kind: 'ReferenceFragment', parts, print };
}

export function writeReferenceFragment(unit, target) {
  if (!['javascript', 'typescript'].includes(target)) {
    throw new Error(
      `${target} needs an address binding for a detached reference`
    );
  }
  const storage = unit.binding?.storage ?? unit.storage;
  if (storage) {
    const parameter = storage === 'next' ? 'nextValue' : 'next';
    const cell = `{ get value() { return ${storage}; }, set value(${parameter}) { ${storage} = ${parameter}; } }`;
    return unit.binding
      ? `const ${unit.binding.identifier} = ${cell};\n`
      : `(${cell})\n`;
  }
  const expression = unit.parts
    .map((p) => p.operator ?? p.identifier + '.value'.repeat(p.depth))
    .join(' ');
  return unit.print ? `console.log(${expression});\n` : `${expression};\n`;
}

function isStream(line) {
  return (
    line[0]?.value === 'cout' &&
    line[1]?.value === '<<' &&
    line.at(-2)?.value === '<<' &&
    line.at(-1)?.value === 'endl'
  );
}

function boundary(token) {
  return (
    (token.type === 'symbol' && ['{', '}'].includes(token.value)) ||
    ['newline', 'end'].includes(token.type)
  );
}
