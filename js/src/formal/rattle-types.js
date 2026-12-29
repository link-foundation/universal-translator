// Shared types for fields, generic routines, traits and implementations.
export function invalid(reason) {
  throw new Error(`Rattle contract: ${reason}`);
}

export function identifier(token) {
  if (!token || !/^[A-Za-z_]\w*$/u.test(token.word)) {
    invalid('expected identifier');
  }
  return token.word;
}

// Separate type parameters declared by the struct from nested type arguments.
function typeList(tokens, cursor, read) {
  const items = [];
  if (tokens[cursor.pos]?.word !== '<') {
    return items;
  }
  cursor.pos++;
  for (;;) {
    items.push(read());
    const delimiter = tokens[cursor.pos++]?.word;
    if (delimiter === '>') {
      return items;
    }
    if (delimiter === ',' && tokens[cursor.pos]?.word === '>') {
      cursor.pos++;
      return items;
    }
    if (delimiter !== ',') {
      invalid('expected comma or closing angle bracket');
    }
  }
}

// Pinning changes what can be moved through the reference. Use the same
// modes for receiver declarations, nested types and executable borrows.
export function readBorrow(tokens, cursor) {
  expectToken(tokens, cursor, '&');
  return readMode(tokens, cursor);
}

function readMode(tokens, cursor) {
  if (tokens[cursor.pos]?.word === 'pin') {
    cursor.pos++;
    const mode = tokens[cursor.pos++]?.word;
    if (mode !== 'mut' && mode !== 'const') {
      invalid('expected pin mut or pin const');
    }
    return `&pin ${mode}`;
  }
  if (tokens[cursor.pos]?.word === 'mut') {
    cursor.pos++;
    return '&mut';
  }
  return '&';
}

export function borrowPrefix(mode) {
  if (!['&', '&mut', '&pin mut', '&pin const'].includes(mode)) {
    invalid('unknown borrow mode');
  }
  return mode === '&' ? mode : `${mode} `;
}

function readArrayType(tokens, cursor, nested) {
  cursor.pos++;
  const element = nested();
  if (tokens[cursor.pos]?.word === ']') {
    cursor.pos++;
    return { kind: 'RattleSliceType', element };
  }
  const separator = tokens[cursor.pos++]?.word;
  const size = tokens[cursor.pos++]?.word;
  if (
    separator !== ';' ||
    !/^[0-9]+$/u.test(size) ||
    tokens[cursor.pos++]?.word !== ']'
  ) {
    invalid('expected fixed array length');
  }
  return { kind: 'RattleArrayType', element, size };
}

function lifetime(tokens, cursor) {
  expectToken(tokens, cursor, "'");
  return { kind: 'RattleLifetime', name: identifier(tokens[cursor.pos++]) };
}

function referenceType(tokens, cursor, nested) {
  cursor.pos++;
  const region =
    tokens[cursor.pos]?.word === "'" ? lifetime(tokens, cursor) : undefined;
  const mode = readMode(tokens, cursor);
  return {
    kind: 'RattleReferenceType',
    mode,
    ...(region && { lifetime: region }),
    element: nested(),
  };
}

function tupleType(tokens, cursor, nested) {
  cursor.pos++;
  const elements = [];
  while (tokens[cursor.pos]?.word !== ')') {
    elements.push(nested());
    if (tokens[cursor.pos]?.word === ')') {
      if (elements.length === 1) {
        cursor.pos++;
        return elements[0];
      }
      break;
    }
    expectToken(tokens, cursor, ',');
  }
  cursor.pos++;
  return { kind: 'RattleTupleType', elements };
}

export function readType(tokens, cursor, depth = 0) {
  if (depth >= 64) {
    invalid('type nesting limit');
  }
  const nested = () => readType(tokens, cursor, depth + 1);
  if (tokens[cursor.pos]?.word === '&') {
    return referenceType(tokens, cursor, nested);
  }
  if (tokens[cursor.pos]?.word === '(') {
    return tupleType(tokens, cursor, nested);
  }
  if (tokens[cursor.pos]?.word === '[') {
    return readArrayType(tokens, cursor, nested);
  }
  return {
    kind: 'RattleNamedType',
    name: qualifiedName(tokens, cursor),
    arguments: typeList(tokens, cursor, () => {
      if (tokens[cursor.pos]?.word === "'") {
        return lifetime(tokens, cursor);
      }
      if (tokens[cursor.pos + 1]?.word !== '=') {
        return nested();
      }
      const name = identifier(tokens[cursor.pos]);
      cursor.pos += 2;
      return { kind: 'RattleTypeBinding', name, value: nested() };
    }),
  };
}

export function qualifiedName(tokens, cursor) {
  let name = identifier(tokens[cursor.pos++]);
  while (tokens[cursor.pos]?.word === ':') {
    if (tokens[++cursor.pos]?.word !== ':') {
      invalid('expected qualified type');
    }
    cursor.pos++;
    name += `::${identifier(tokens[cursor.pos++])}`;
  }
  return name;
}

function lifetimeText(type) {
  if (type.kind !== 'RattleLifetime') {
    invalid('expected lifetime');
  }
  return `'${identifier({ word: type.name })}`;
}

export function typeText(type) {
  if (type.kind === 'RattleLifetime') {
    return lifetimeText(type);
  }
  if (type.kind === 'RattleTupleType') {
    const items = type.elements.map(typeText);
    return `(${items.join(', ')}${items.length === 1 ? ',' : ''})`;
  }
  if (type.kind === 'RattleTypeBinding') {
    return `${type.name} = ${typeText(type.value)}`;
  }
  if (type.kind === 'RattleReferenceType') {
    const prefix = borrowPrefix(type.mode);
    const start = type.lifetime
      ? `&${lifetimeText(type.lifetime)} ${prefix.slice(1)}`
      : prefix;
    return start + typeText(type.element);
  }
  if (type.kind === 'RattleSliceType') {
    return `[${typeText(type.element)}]`;
  }
  if (type.kind === 'RattleArrayType') {
    return `[${typeText(type.element)}; ${type.size}]`;
  }
  if (type.kind !== 'RattleNamedType') {
    invalid('unexpected field type');
  }
  return type.name + angles(type.arguments.map(typeText));
}

function angles(items) {
  return items?.length ? `<${items.join(', ')}>` : '';
}

function traitBound(tokens, cursor) {
  if (tokens[cursor.pos]?.word === "'") {
    return lifetime(tokens, cursor);
  }
  const relaxed = tokens[cursor.pos]?.word === '?';
  if (relaxed) {
    cursor.pos++;
  }
  const traitType = readType(tokens, cursor);
  if (traitType.kind !== 'RattleNamedType') {
    invalid('expected trait name');
  }
  return {
    kind: 'RattleTraitBound',
    mode: relaxed ? 'relaxed' : 'required',
    traitType,
  };
}

function writeBound(bound) {
  if (bound.kind === 'RattleLifetime') {
    return lifetimeText(bound);
  }
  const { kind, mode, traitType } = bound;
  if (
    kind !== 'RattleTraitBound' ||
    !['required', 'relaxed'].includes(mode) ||
    traitType?.kind !== 'RattleNamedType'
  ) {
    invalid('expected trait bound');
  }
  return (mode === 'relaxed' ? '?' : '') + typeText(traitType);
}

export function readBounds(tokens, cursor, parameter) {
  if (tokens[cursor.pos]?.word === ':') {
    cursor.pos++;
    parameter.bounds = [traitBound(tokens, cursor)];
    while (tokens[cursor.pos]?.word === '+') {
      cursor.pos++;
      parameter.bounds.push(traitBound(tokens, cursor));
    }
  }
}

export function writeBounds({ bounds }) {
  return bounds?.length ? `: ${bounds.map(writeBound).join(' + ')}` : '';
}

export function writeTypeParameters(params) {
  return angles(
    params?.map(
      (param) =>
        (param.kind === 'RattleLifetime' ? lifetimeText(param) : param.name) +
        writeBounds(param)
    )
  );
}

export function typeParameters(tokens, cursor) {
  const names = new Set();
  return typeList(tokens, cursor, () => {
    const parameter =
      tokens[cursor.pos]?.word === "'"
        ? lifetime(tokens, cursor)
        : {
            kind: 'RattleTypeParameter',
            name: identifier(tokens[cursor.pos++]),
          };
    const name =
      parameter.kind === 'RattleLifetime'
        ? lifetimeText(parameter)
        : parameter.name;
    if (names.has(name)) {
      invalid('duplicate type parameter');
    }
    names.add(name);
    readBounds(tokens, cursor, parameter);
    return parameter;
  });
}

export function expectToken(tokens, cursor, word) {
  if (tokens[cursor.pos++]?.word !== word) {
    invalid(`expected ${word}`);
  }
}

// The expression lexer combines shifts and paths. Split those operators
// only inside the explicit type list before a call.
export function callTypes(parser) {
  parser.expect('::');
  const tokens = [];
  while (!parser.is('(')) {
    const { type, value } = parser.next();
    if (type === 'newline') {
      continue;
    }
    if (!['symbol', 'name', 'number'].includes(type)) {
      invalid('expected call type argument');
    }
    for (const word of ['::', '>>', '&&'].includes(value)
      ? [...value]
      : [value]) {
      tokens.push({ word });
    }
  }
  const cursor = { pos: 0 };
  const types = typeList(tokens, cursor, () => readType(tokens, cursor));
  if (!types.length || cursor.pos !== tokens.length) {
    invalid('expected call type arguments');
  }
  return types;
}
