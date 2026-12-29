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

export function readType(tokens, cursor, depth = 0) {
  if (depth >= 64) {
    invalid('type nesting limit');
  }
  const nested = () => readType(tokens, cursor, depth + 1);
  if (tokens[cursor.pos]?.word === '&') {
    const mode = readBorrow(tokens, cursor);
    return { kind: 'RattleReferenceType', mode, element: nested() };
  }
  if (tokens[cursor.pos]?.word === '[') {
    return readArrayType(tokens, cursor, nested);
  }
  return {
    kind: 'RattleNamedType',
    name: qualifiedName(tokens, cursor),
    arguments: typeList(tokens, cursor, () => {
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

export function typeText(type) {
  if (type.kind === 'RattleTypeBinding') {
    return `${type.name} = ${typeText(type.value)}`;
  }
  if (type.kind === 'RattleReferenceType') {
    return borrowPrefix(type.mode) + typeText(type.element);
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

function writeBound({ kind, mode, traitType }) {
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
  return angles(params?.map((param) => param.name + writeBounds(param)));
}

export function typeParameters(tokens, cursor) {
  const names = new Set();
  return typeList(tokens, cursor, () => {
    const name = identifier(tokens[cursor.pos++]);
    if (names.has(name)) {
      invalid('duplicate type parameter');
    }
    names.add(name);
    const parameter = { kind: 'RattleTypeParameter', name };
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
