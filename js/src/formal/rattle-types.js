// Shared types for fields, generic routines, traits and implementations.
import { valueBlock, methodValue, writeBody } from './rattle-values.js';
import { rustCharacter } from './lexer.js';
import { escapeQuoted } from './runtime-operations.js';

export function invalid(reason) {
  throw new Error(`Rattle contract: ${reason}`);
}

const isName = (token) => token && /^(?:r#)?[A-Za-z_]\w*$/u.test(token.word);
export function wordPair(tokens, pos, word) {
  return tokens[pos]?.word === word && isName(tokens[pos + 1]);
}

export function identifier(token) {
  if (!isName(token)) {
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
  if (
    tokens[cursor.pos]?.word === 'raw' &&
    ['mut', 'const'].includes(tokens[cursor.pos + 1]?.word)
  ) {
    cursor.pos += 2;
    return `&raw ${tokens[cursor.pos - 1].word}`;
  }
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
  if (
    !['&', '&mut', '&pin mut', '&pin const', '&raw const', '&raw mut'].includes(
      mode
    )
  ) {
    invalid('unknown borrow mode');
  }
  return mode === '&' ? mode : `${mode} `;
}

// Dots also separate tuple fields. Join only adjacent numeric tokens in
// operand position, preserving the significand and any exponent verbatim.
const floatPattern =
  /^[0-9][0-9_]*(?:\.[0-9][0-9_]*(?:[eE][+-]?[0-9][0-9_]*)?(?:f32|f64)?|[eE][+-]?[0-9][0-9_]*(?:f32|f64)?|f32|f64)$/u;
export function readFloat(tokens, cursor) {
  const start = cursor.pos;
  if (!/^[0-9]/u.test(tokens[start]?.word)) {
    return undefined;
  }
  let text = '';
  let value;
  // At most five tokens, for example 1 . 2e - 3f32.
  for (let i = start; i < tokens.length && i < start + 5; i++) {
    if (i > start && tokens[i - 1].end !== tokens[i].start) {
      break;
    }
    text += tokens[i].word;
    if (floatPattern.test(text)) {
      cursor.pos = i + 1;
      value = text;
    }
  }
  return value;
}

// The item scanner groups balanced braces. In a call the expression
// lexer has already split the same constant into individual tokens.
function constBlock(tokens, cursor, depth) {
  const block = tokens[cursor.pos];
  if (!block.contents) {
    return valueBlock(tokens, cursor, new Set(), depth + 1);
  }
  cursor.pos++;
  return valueBlock(block.contents(), { pos: 0 }, new Set(), depth + 1);
}

function readArrayType(tokens, cursor, nested, depth) {
  cursor.pos++;
  const element = nested();
  if (tokens[cursor.pos]?.word === ']') {
    cursor.pos++;
    return { kind: 'RattleSliceType', element };
  }
  expectToken(tokens, cursor, ';');
  if (tokens[cursor.pos]?.word === '{') {
    const sizeExpression = constBlock(tokens, cursor, depth);
    expectToken(tokens, cursor, ']');
    return { kind: 'RattleArrayType', element, sizeExpression };
  }
  const float = readFloat(tokens, cursor);
  if (float) {
    expectToken(tokens, cursor, 'as');
    expectToken(tokens, cursor, 'usize');
    expectToken(tokens, cursor, ']');
    return { kind: 'RattleArrayType', element, size: float, sizeCast: true };
  }
  const literal = /^[0-9]+$/u.test(tokens[cursor.pos]?.word);
  const start = cursor.pos;
  const size = literal
    ? tokens[cursor.pos++].word
    : qualifiedName(tokens, cursor);
  if (!literal && tokens[cursor.pos]?.word === '(') {
    cursor.pos = start;
    const sizeExpression = methodValue(tokens, cursor, new Set(), depth);
    expectToken(tokens, cursor, ']');
    return { kind: 'RattleArrayType', element, sizeExpression };
  }
  const type = { kind: 'RattleArrayType', element, size };
  if (!literal && tokens[cursor.pos]?.word === '.') {
    cursor.pos++;
    type.sizeMethod = identifier(tokens[cursor.pos++]);
    expectToken(tokens, cursor, '(');
    expectToken(tokens, cursor, ')');
  }
  expectToken(tokens, cursor, ']');
  return type;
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

// A one-argument callable has no tuple comma. Its result belongs to the
// callable, while a following + Send extends the enclosing bound list.
const callableName = (name) =>
  name === 'fn' || ['Fn', 'FnMut', 'FnOnce'].includes(name.split('::').at(-1));

function callableType(name, tokens, cursor, nested) {
  expectToken(tokens, cursor, '(');
  const args = [];
  while (tokens[cursor.pos]?.word !== ')') {
    args.push(nested());
    if (tokens[cursor.pos]?.word !== ')') {
      expectToken(tokens, cursor, ',');
    }
  }
  cursor.pos++;
  const type = { kind: 'RattleCallableType', name, arguments: args };
  if (tokens[cursor.pos]?.word === '-') {
    cursor.pos++;
    expectToken(tokens, cursor, '>');
    type.result = nested();
  }
  return type;
}

// Attribute arguments and cfg! share the nested meta-item syntax. Do
// not evaluate the predicates using the translator host's configuration.
export function attributeValue(tokens, cursor, depth = 0) {
  if (depth >= 64) {
    invalid('attribute nesting limit');
  }
  const first = tokens[cursor.pos];
  if (first?.word.startsWith('"') && first.word.length > 1) {
    cursor.pos++;
    return first.word;
  }
  let name = qualifiedName(tokens, cursor);
  if (tokens[cursor.pos]?.word === '=') {
    return attributeAssignment(name, tokens, cursor);
  }
  if (tokens[cursor.pos]?.word === '(') {
    cursor.pos++;
    const args = [];
    while (tokens[cursor.pos]?.word !== ')') {
      args.push(attributeValue(tokens, cursor, depth + 1));
      if (tokens[cursor.pos]?.word !== ',') {
        break;
      }
      cursor.pos++;
    }
    expectToken(tokens, cursor, ')');
    name += `(${args.join(', ')})`;
  }
  return name;
}

function attributeAssignment(name, tokens, cursor) {
  const value = tokens[++cursor.pos]?.word;
  if (!value?.startsWith('"') || value.length < 2) {
    invalid('expected attribute string');
  }
  cursor.pos++;
  return `${name} = ${value}`;
}

export function afterAttributes(tokens, pos) {
  if (tokens[pos]?.word === '#' && tokens[pos + 1]?.word === '!') {
    invalid('crate attributes must precede items');
  }
  const cursor = { pos };
  memberAttributes(null, tokens, cursor);
  readVisibility(tokens, cursor);
  return afterQualifiers(tokens, cursor.pos);
}

function afterQualifiers(tokens, pos) {
  pos += Number(tokens[pos]?.word === 'final');
  if (
    tokens[pos]?.word === 'const' &&
    ['async', 'unsafe', 'extern', 'fn'].includes(tokens[pos + 1]?.word)
  ) {
    pos++;
  }
  pos += Number(tokens[pos]?.word === 'async');
  pos += Number(tokens[pos]?.word === 'unsafe');
  const modifier = tokens[pos]?.word;
  const next = tokens[pos + 1]?.word;
  return (
    pos +
    Number(
      (modifier === 'safe' && ['fn', 'static'].includes(next)) ||
        (modifier === 'asm' && next === 'fn')
    )
  );
}

export function memberAttributes(source, tokens, cursor) {
  const start = cursor.pos;
  while (
    tokens[cursor.pos]?.word === '#' &&
    tokens[cursor.pos + 1]?.word === '['
  ) {
    cursor.pos += 2;
    let depth = 1;
    while (depth > 0) {
      const token = tokens[cursor.pos++];
      if (!token) {
        invalid('unclosed attribute');
      }
      if (token.word === '[') {
        depth++;
      }
      if (token.word === ']') {
        depth--;
      }
    }
  }
  if (source && cursor.pos !== start) {
    return {
      attributes: source.slice(tokens[start].start, tokens[cursor.pos - 1].end),
    };
  }
  return {};
}

export function memberPrefix(node) {
  return (
    (node.attributes ? `${node.attributes} ` : '') +
    (node.visibility ? `${node.visibility} ` : '')
  );
}

export function readVisibility(tokens, cursor) {
  if (tokens[cursor.pos]?.word !== 'pub') {
    return '';
  }
  cursor.pos++;
  const scope = tokens[cursor.pos + 1]?.word;
  // A public tuple field may itself have a tuple type.
  if (
    tokens[cursor.pos]?.word !== '(' ||
    !(
      scope === 'in' ||
      (['self', 'super', 'crate'].includes(scope) &&
        tokens[cursor.pos + 2]?.word === ')')
    )
  ) {
    return 'pub';
  }
  cursor.pos += 2;
  let path = scope;
  if (scope === 'in') {
    path += ` ${identifier(tokens[cursor.pos++])}`;
    while (tokens[cursor.pos]?.word === ':') {
      cursor.pos++;
      expectToken(tokens, cursor, ':');
      path += `::${identifier(tokens[cursor.pos++])}`;
    }
  }
  expectToken(tokens, cursor, ')');
  return `pub(${path})`;
}

function methodReceiver(tokens, cursor) {
  const mode = tokens[cursor.pos]?.word;
  if (
    (mode === 'mut' || mode === 'pin') &&
    tokens[cursor.pos + 1]?.word === 'self'
  ) {
    cursor.pos += 2;
    return `${mode} self`;
  }
  if (tokens[cursor.pos]?.word === 'self') {
    cursor.pos++;
    return 'self';
  }
  if (tokens[cursor.pos]?.word === '&') {
    const type = readType(tokens, cursor);
    const { element } = type;
    if (
      element.kind !== 'RattleNamedType' ||
      element.name !== 'self' ||
      element.arguments.length
    ) {
      invalid('expected self');
    }
    return typeText(type);
  }
  return '';
}

export function tupleAnnotation(tokens, i) {
  const previous = tokens[i - 1]?.word;
  return (
    tokens[i].word === '(' &&
    tokens[i + 1]?.word !== ')' &&
    (previous === ':' || (previous === '>' && tokens[i - 2]?.word === '-'))
  );
}

// Only the outer parameter list permits dropping the last comma.
// Inside a tuple type it can distinguish (T,) from (T).
export function routineParameters(source, tokens, start) {
  if (tokens[start]?.word !== '(') {
    invalid('expected parameters');
  }
  let depth = 1;
  for (let i = start + 1; i < tokens.length; i++) {
    if (tokens[i].word === '(') {
      depth++;
    } else if (tokens[i].word === ')' && --depth === 0) {
      const end = tokens[i - 1].word === ',' ? tokens[i - 1] : tokens[i];
      return { close: i, inputs: source.slice(tokens[start].start, end.start) };
    }
  }
  return invalid('unclosed parameters');
}

export function methodInputs(source, tokens, cursor) {
  const receiver = methodReceiver(tokens, cursor);
  const inputs = { receiver, parameters: [] };
  if (
    ['self', 'mut self'].includes(receiver) &&
    tokens[cursor.pos]?.word === ':'
  ) {
    cursor.pos++;
    inputs.receiverType = readType(tokens, cursor);
  }
  const { parameters } = inputs;
  const names = new Set();
  while (tokens[cursor.pos]?.word !== ')') {
    if (receiver || parameters.length) {
      expectToken(tokens, cursor, ',');
      if (tokens[cursor.pos]?.word === ')') {
        break;
      }
    }
    const attributes = memberAttributes(source, tokens, cursor);
    const mutable = tokens[cursor.pos]?.word === 'mut';
    if (mutable) {
      cursor.pos++;
    }
    const name = identifier(tokens[cursor.pos++]);
    if (name === 'self' || names.has(name)) {
      invalid('invalid method parameter');
    }
    names.add(name);
    expectToken(tokens, cursor, ':');
    parameters.push({
      kind: 'RattleParameter',
      ...attributes,
      ...(mutable && { mutable }),
      name,
      fieldType: readType(tokens, cursor),
    });
  }
  return inputs;
}

function projectedType(tokens, cursor, nested, depth) {
  cursor.pos++;
  const receiver = nested();
  let traitType;
  if (tokens[cursor.pos]?.word === 'as') {
    cursor.pos++;
    traitType = nested();
    if (traitType.kind !== 'RattleNamedType') {
      invalid('expected trait name');
    }
  }
  for (const word of ['>', ':', ':']) {
    expectToken(tokens, cursor, word);
  }
  const name = identifier(tokens[cursor.pos++]);
  const args = typeList(tokens, cursor, () =>
    genericArgument(tokens, cursor, depth)
  );
  return {
    kind: 'RattleProjectedType',
    ...(args.length && { arguments: args }),
    receiver,
    ...(traitType && { traitType }),
    name,
  };
}

export function characterText(value) {
  if ([...value].length !== 1) {
    invalid('invalid character literal');
  }
  return `'\\u{${value.codePointAt(0).toString(16)}}'`;
}

export function constLiteral(word) {
  if (word?.startsWith("'") && word.endsWith("'") && word.length > 1) {
    const value = rustCharacter(word.slice(1, -1));
    if (value === undefined) {
      invalid('invalid character literal');
    }
    return { kind: 'Text', value, rustCharacter: true };
  }

  if (
    /^(?:[0-9][0-9_]*|0x_*[0-9a-fA-F][0-9a-fA-F_]*|0b_*[01][01_]*|0o_*[0-7][0-7_]*)(?:[iu](?:8|16|32|64|128|size))?$/u.test(
      word
    )
  ) {
    return { kind: 'RattleInteger', value: word };
  }
  if (['true', 'false'].includes(word)) {
    return { kind: 'Boolean', value: word === 'true' };
  }
  return undefined;
}

function genericArgument(tokens, cursor, depth = 0) {
  if (tokens[cursor.pos]?.word === '{') {
    return constBlock(tokens, cursor, depth);
  }
  if (tokens[cursor.pos]?.word === "'") {
    return lifetime(tokens, cursor);
  }
  const negative = tokens[cursor.pos]?.word === '-';
  const literal = constLiteral(tokens[cursor.pos + Number(negative)]?.word);
  if (!literal) {
    return readType(tokens, cursor, depth);
  }
  if (negative) {
    if (literal.kind !== 'RattleInteger') {
      invalid('expected integer const argument');
    }
    literal.value = `-${literal.value}`;
    cursor.pos++;
  }
  cursor.pos++;
  return literal;
}

function typeArgument(tokens, cursor, depth) {
  if (tokens[cursor.pos]?.word === "'") {
    return lifetime(tokens, cursor);
  }
  const separator = tokens[cursor.pos + 1]?.word;
  if (separator === ':' && tokens[cursor.pos + 2]?.word !== ':') {
    const name = identifier(tokens[cursor.pos]);
    cursor.pos += 2;
    return {
      kind: 'RattleTypeConstraint',
      name,
      bounds: boundList(tokens, cursor, depth),
    };
  }
  if (separator !== '=') {
    return genericArgument(tokens, cursor, depth);
  }
  const name = identifier(tokens[cursor.pos]);
  cursor.pos += 2;
  return {
    kind: 'RattleTypeBinding',
    name,
    value: readType(tokens, cursor, depth),
  };
}

export function pointerMode(mode) {
  if (!['const', 'mut'].includes(mode)) {
    invalid('expected pointer qualifier');
  }
  return mode;
}

export function readType(tokens, cursor, depth = 0) {
  if (depth >= 64) {
    invalid('type nesting limit');
  }
  if (tokens[cursor.pos]?.word === '!') {
    cursor.pos++;
    return { kind: 'RattleNeverType' };
  }
  const nested = () => readType(tokens, cursor, depth + 1);
  const word = tokens[cursor.pos]?.word;
  if (word === '<') {
    return projectedType(tokens, cursor, nested, depth + 1);
  }
  if (word === '*') {
    cursor.pos++;
    const mode = pointerMode(tokens[cursor.pos++]?.word);
    return { kind: 'RattlePointerType', mode, element: nested() };
  }
  if (word === '&') {
    return referenceType(tokens, cursor, nested);
  }
  if (word === '(') {
    return tupleType(tokens, cursor, nested);
  }
  if (word === '[') {
    return readArrayType(tokens, cursor, nested, depth + 1);
  }
  if (['dyn', 'impl'].includes(word)) {
    const mode = tokens[cursor.pos++].word;
    return {
      kind: 'RattleBoundedType',
      mode,
      bounds: boundList(tokens, cursor, depth + 1),
    };
  }
  return readNamedType(tokens, cursor, nested, depth);
}

function readNamedType(tokens, cursor, nested, depth) {
  if (tokens[cursor.pos]?.word === 'unsafe') {
    cursor.pos++;
    expectToken(tokens, cursor, 'fn');
    return { ...callableType('fn', tokens, cursor, nested), unsafe: true };
  }
  const name = qualifiedName(tokens, cursor);
  if (callableName(name) && tokens[cursor.pos]?.word === '(') {
    return callableType(name, tokens, cursor, nested);
  }
  if (name === 'fn') {
    invalid('expected function parameter list');
  }
  return {
    kind: 'RattleNamedType',
    name,
    arguments: typeList(tokens, cursor, () =>
      typeArgument(tokens, cursor, depth + 1)
    ),
  };
}

export function qualifiedName(tokens, cursor) {
  let name = identifier(tokens[cursor.pos++]);
  while (
    tokens[cursor.pos]?.word === ':' &&
    tokens[cursor.pos + 1]?.word === ':' &&
    tokens[cursor.pos + 2]?.word !== '<'
  ) {
    cursor.pos += 2;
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

function callableText(type) {
  if (!callableName(type.name) || (type.unsafe && type.name !== 'fn')) {
    invalid('expected callable type');
  }
  const args = type.arguments.map(typeText).join(', ');
  const result = type.result ? ` -> ${typeText(type.result)}` : '';
  return `${type.unsafe ? 'unsafe ' : ''}${type.name}(${args})${result}`;
}

function associatedTypeText(type) {
  const name = identifier({ word: type.name });
  if (type.kind === 'RattleTypeConstraint') {
    return name + writeBounds(type);
  }
  if (type.kind === 'RattleProjectedType') {
    const qualifier = type.traitType ? ` as ${typeText(type.traitType)}` : '';
    return `<${typeText(type.receiver)}${qualifier}>::${name}${angles(type.arguments?.map(typeText))}`;
  }
  return `${name} = ${typeText(type.value)}`;
}

// Without grouping, a trailing + applies outside the reference or raw pointer.
function pointeeText(type) {
  const text = typeText(type);
  return type.kind === 'RattleBoundedType' && type.bounds.length > 1
    ? `(${text})`
    : text;
}

function arrayTypeText(type) {
  if (type.sizeExpression) {
    return `[${typeText(type.element)}; ${writeBody(type.sizeExpression)}]`;
  }
  const call = type.sizeMethod
    ? `.${identifier({ word: type.sizeMethod })}()`
    : '';
  return `[${typeText(type.element)}; ${type.size}${type.sizeCast ? ' as usize' : call}]`;
}

export function typeText(type) {
  if (type.kind === 'RattleNeverType') {
    return '!';
  }
  if (type.kind === 'RattleBlock') {
    return writeBody(type);
  }
  if (type.kind === 'Text' && type.rustCharacter) {
    return characterText(type.value);
  }
  if (type.kind === 'Boolean' && typeof type.value === 'boolean') {
    return String(type.value);
  }
  if (
    type.kind === 'RattleInteger' &&
    constLiteral(type.value.replace(/^-/u, ''))?.kind === type.kind
  ) {
    return type.value;
  }
  return fieldTypeText(type);
}

function fieldTypeText(type) {
  if (type.kind === 'RattleCallableType') {
    return callableText(type);
  }
  if (type.kind === 'RattleBoundedType') {
    if (!['dyn', 'impl'].includes(type.mode) || !type.bounds.length) {
      invalid('expected type bounds');
    }
    return `${type.mode} ${type.bounds.map(writeBound).join(' + ')}`;
  }
  if (type.kind === 'RattleLifetime') {
    return lifetimeText(type);
  }
  if (type.kind === 'RattleTupleType') {
    const items = type.elements.map(typeText);
    return `(${items.join(', ')}${items.length === 1 ? ',' : ''})`;
  }
  if (
    [
      'RattleTypeBinding',
      'RattleProjectedType',
      'RattleTypeConstraint',
    ].includes(type.kind)
  ) {
    return associatedTypeText(type);
  }
  if (type.kind === 'RattlePointerType') {
    return `*${pointerMode(type.mode)} ${pointeeText(type.element)}`;
  }
  if (type.kind === 'RattleReferenceType') {
    const prefix = borrowPrefix(type.mode);
    const start = type.lifetime
      ? `&${lifetimeText(type.lifetime)} ${prefix.slice(1)}`
      : prefix;
    return start + pointeeText(type.element);
  }
  if (type.kind === 'RattleSliceType') {
    return `[${typeText(type.element)}]`;
  }
  if (type.kind === 'RattleArrayType') {
    return arrayTypeText(type);
  }
  if (type.kind !== 'RattleNamedType') {
    invalid('unexpected field type');
  }
  return type.name + angles(type.arguments.map(typeText));
}

function angles(items) {
  return items?.length ? `<${items.join(', ')}>` : '';
}

function isTrait(type) {
  return (
    type?.kind === 'RattleNamedType' ||
    (type?.kind === 'RattleCallableType' && type.name !== 'fn')
  );
}

function captureBound(tokens, cursor) {
  cursor.pos++;
  const captures = [];
  if (tokens[cursor.pos + 1]?.word === '>') {
    cursor.pos += 2;
  } else {
    captures.push(
      ...typeList(tokens, cursor, () => {
        if (tokens[cursor.pos]?.word === "'") {
          return lifetime(tokens, cursor);
        }
        return {
          kind: 'RattleTypeParameter',
          name: identifier(tokens[cursor.pos++]),
        };
      })
    );
  }
  return { kind: 'RattleCaptureBound', captures };
}

function readBinder(tokens, cursor) {
  const lifetimes = [];
  if (tokens[cursor.pos]?.word === 'for') {
    cursor.pos++;
    lifetimes.push(...typeList(tokens, cursor, () => lifetime(tokens, cursor)));
    if (!lifetimes.length) {
      invalid('expected lifetime parameters');
    }
  }
  return lifetimes;
}

function writeBinder(bound) {
  return bound.lifetimes?.length
    ? `for<${bound.lifetimes.map(lifetimeText).join(', ')}> `
    : '';
}

function traitBound(tokens, cursor, depth) {
  if (
    tokens[cursor.pos]?.word === 'use' &&
    tokens[cursor.pos + 1]?.word === '<'
  ) {
    return captureBound(tokens, cursor);
  }
  if (tokens[cursor.pos]?.word === "'") {
    return lifetime(tokens, cursor);
  }
  const relaxed = tokens[cursor.pos]?.word === '?';
  if (relaxed) {
    cursor.pos++;
  }
  const lifetimes = readBinder(tokens, cursor);
  const traitType = readType(tokens, cursor, depth);
  if (!isTrait(traitType)) {
    invalid('expected trait name');
  }
  return {
    kind: 'RattleTraitBound',
    mode: relaxed ? 'relaxed' : 'required',
    ...(lifetimes.length && { lifetimes }),
    traitType,
  };
}

function writeBound(bound) {
  if (bound.kind === 'RattleCaptureBound') {
    const names = bound.captures.map((item) =>
      item.kind === 'RattleLifetime'
        ? lifetimeText(item)
        : identifier({ word: item.name })
    );
    return `use<${names.join(', ')}>`;
  }
  if (bound.kind === 'RattleLifetime') {
    return lifetimeText(bound);
  }
  const { kind, mode, traitType } = bound;
  if (
    kind !== 'RattleTraitBound' ||
    !['required', 'relaxed'].includes(mode) ||
    !isTrait(traitType)
  ) {
    invalid('expected trait bound');
  }
  const binder = writeBinder(bound);
  return (mode === 'relaxed' ? '?' : '') + binder + typeText(traitType);
}

function boundList(tokens, cursor, depth) {
  const bounds = [traitBound(tokens, cursor, depth)];
  while (tokens[cursor.pos]?.word === '+') {
    cursor.pos++;
    bounds.push(traitBound(tokens, cursor, depth));
  }
  return bounds;
}

export function readBounds(tokens, cursor, parameter) {
  if (tokens[cursor.pos]?.word === ':') {
    cursor.pos++;
    parameter.bounds = boundList(tokens, cursor, 0);
  }
}

export function writeBounds({ bounds }) {
  return bounds?.length ? `: ${bounds.map(writeBound).join(' + ')}` : '';
}

function readPredicate(tokens, cursor) {
  if (wordPair(tokens, cursor.pos, 'logic')) {
    cursor.pos++;
    return { kind: 'RattleLogic', name: identifier(tokens[cursor.pos++]) };
  }
  if (
    tokens[cursor.pos + 1]?.word === '>' &&
    tokens[cursor.pos + 2]?.word === '='
  ) {
    const name = identifier(tokens[cursor.pos]);
    cursor.pos += 3;
    return {
      kind: 'RattleLevelBound',
      name,
      least: methodValue(tokens, cursor, new Set(), 0),
    };
  }
  const lifetimes = readBinder(tokens, cursor);
  const subject =
    tokens[cursor.pos]?.word === "'"
      ? lifetime(tokens, cursor)
      : readType(tokens, cursor);
  expectToken(tokens, cursor, ':');
  return {
    kind: 'RattlePredicate',
    ...(lifetimes.length && { lifetimes }),
    subject,
    bounds: boundList(tokens, cursor, 0),
  };
}
export function readWhere(tokens, cursor, isClause) {
  if (tokens[cursor.pos]?.word === 'where') {
    cursor.pos++;
  } else if (!wordPair(tokens, cursor.pos, 'logic')) {
    return {};
  }
  const predicates = [];
  for (;;) {
    predicates.push(readPredicate(tokens, cursor));
    if (wordPair(tokens, cursor.pos, 'logic')) {
      continue;
    }
    if (tokens[cursor.pos]?.word !== ',') {
      break;
    }
    cursor.pos++;
    if (
      ['{', ';'].includes(tokens[cursor.pos]?.word) ||
      isClause(tokens, cursor.pos)
    ) {
      break;
    }
  }
  return { predicates };
}

export function writeWhere({ predicates }, indent = '', terminated = false) {
  if (!predicates?.length) {
    return '';
  }
  const lines = predicates.map((predicate) => {
    if (predicate.kind === 'RattleLogic') {
      return `\n${indent}    logic ${predicate.name}`;
    }
    if (predicate.kind === 'RattleLevelBound') {
      return `\n${indent}    ${predicate.name} >= ${writeBody(
        predicate.least
      )}`;
    }
    if (predicate.kind !== 'RattlePredicate' || !predicate.bounds?.length) {
      invalid('expected where predicate');
    }
    return `\n${indent}    ${writeBinder(predicate)}${typeText(predicate.subject)}${writeBounds(predicate)}`;
  });
  return `\n${indent}where${lines.join(',')}${terminated ? '' : ','}`;
}

export function writeTypeParameters(params) {
  return angles(
    params?.map(
      (param) =>
        memberPrefix(param) +
        (param.kind === 'RattleLevelParameter' ? 'level ' : '') +
        (param.constType ? 'const ' : '') +
        (param.kind === 'RattleLifetime' ? lifetimeText(param) : param.name) +
        (param.constType ? `: ${typeText(param.constType)}` : '') +
        writeBounds(param) +
        (param.defaultType ? ` = ${typeText(param.defaultType)}` : '')
    )
  );
}

export function typeParameters(source, tokens, cursor) {
  const names = new Set();
  return typeList(tokens, cursor, () => {
    const attrs = memberAttributes(source, tokens, cursor);
    const constant = tokens[cursor.pos]?.word === 'const';
    const level = wordPair(tokens, cursor.pos, 'level');
    if (constant || level) {
      cursor.pos++;
    }
    const parameter =
      !constant && tokens[cursor.pos]?.word === "'"
        ? lifetime(tokens, cursor)
        : {
            kind: level ? 'RattleLevelParameter' : 'RattleTypeParameter',
            name: identifier(tokens[cursor.pos++]),
          };
    Object.assign(parameter, attrs);
    const name =
      parameter.kind === 'RattleLifetime'
        ? lifetimeText(parameter)
        : parameter.name;
    if (names.has(name)) {
      invalid('duplicate type parameter');
    }
    names.add(name);
    if (level) {
      return parameter;
    }
    if (constant) {
      expectToken(tokens, cursor, ':');
      parameter.constType = readType(tokens, cursor);
      return parameter;
    }
    readBounds(tokens, cursor, parameter);
    if (
      parameter.kind === 'RattleTypeParameter' &&
      tokens[cursor.pos]?.word === '='
    ) {
      cursor.pos++;
      parameter.defaultType = readType(tokens, cursor);
    }
    return parameter;
  });
}

export function expectToken(tokens, cursor, word) {
  if (tokens[cursor.pos++]?.word !== word) {
    invalid(`expected ${word}`);
  }
}

function typeEnd(parser, end, tokens) {
  if (end === '{' && parser.peek().type === 'rattleClause') {
    return true;
  }
  if (end === '>') {
    return tokens.length > 0;
  }
  if (end === 'cast') {
    return [';', ',', ')', ']', '}', '{', 'as', '==', '!='].includes(
      parser.peek().value
    );
  }
  return end === 'binding' ? parser.is('=') || parser.is(';') : parser.is(end);
}

function typeLiteral({ type, value, rustSuffix, quote }, tokens) {
  if (type === 'text' && quote === "'") {
    tokens.push({ word: characterText(value) });
    return true;
  }
  if (type === 'name' && value.startsWith("'")) {
    tokens.push({ word: "'" }, { word: value.slice(1) });
    return true;
  }
  if (type === 'newline') {
    return true;
  }
  if (!['symbol', 'name', 'number'].includes(type)) {
    invalid('expected type argument');
  }
  if (type === 'number' && rustSuffix) {
    tokens.push({ word: value + rustSuffix });
    return true;
  }
  return false;
}

// The expression lexer combines shifts and paths. Split those operators
// only inside explicit type lists and closure signatures.
function typeTokens(parser, end) {
  const tokens = [];
  let depth = 0;
  // A turbofish ends at its own closing bracket, even for a function
  // item with no following argument list.
  while (depth > 0 || !typeEnd(parser, end, tokens)) {
    const token = parser.next();
    if (typeLiteral(token, tokens)) {
      continue;
    }
    const { value } = token;
    // A result arrow has no effect on generic nesting.
    if (value === '->') {
      tokens.push({ word: '-' }, { word: '>' });
      continue;
    }
    for (const word of ['::', '<<', '>>', '&&'].includes(value)
      ? [...value]
      : [value]) {
      if (['<', '(', '['].includes(word)) {
        depth++;
      } else if (['>', ')', ']'].includes(word)) {
        depth--;
      }
      tokens.push({ word });
    }
  }
  return tokens;
}

export function projectedValue(parser) {
  const tokens = typeTokens(parser, '::');
  parser.expect('::');
  tokens.push({ word: ':' }, { word: ':' }, { word: parser.expectName() });
  const cursor = { pos: 0 };
  const projection = readType(tokens, cursor);
  if (
    projection.kind !== 'RattleProjectedType' ||
    cursor.pos !== tokens.length
  ) {
    invalid('expected qualified value');
  }
  const members = [];
  while (parser.accept('::')) {
    members.push(parser.expectName());
  }
  const args = parser.accept('(') ? { arguments: parser.elementList(')') } : {};
  return { kind: 'RattleQualifiedValue', projection, members, ...args };
}

export function methodTypes(tokens, cursor) {
  if (
    tokens[cursor.pos]?.word !== ':' ||
    tokens[cursor.pos + 1]?.word !== ':' ||
    tokens[cursor.pos + 2]?.word !== '<'
  ) {
    return undefined;
  }
  cursor.pos += 2;
  return typeList(tokens, cursor, () => genericArgument(tokens, cursor));
}

export function callTypes(parser) {
  parser.expect('::');
  const tokens = typeTokens(parser, '>');
  if (tokens.length === 2 && tokens[0].word === '<' && tokens[1].word === '>') {
    return [];
  }
  const cursor = { pos: 0 };
  const types = typeList(tokens, cursor, () => genericArgument(tokens, cursor));
  if (!types.length || cursor.pos !== tokens.length) {
    invalid('expected call type arguments');
  }
  return types;
}

export const closureWrites = new Set([
  '=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<=',
  '>>=',
]);

export function closureParameters(parser) {
  if (parser.accept('||')) {
    return [];
  }
  parser.expect('|');
  const tokens = typeTokens(parser, '|');
  parser.expect('|');
  return closureInputs(tokens);
}

// Method closures and routine closures share the type token stream.
function closurePattern(tokens, cursor, depth = 0) {
  if (depth >= 64) {
    invalid('pattern nesting limit');
  }
  const kind = 'RattlePattern';
  const word = tokens[cursor.pos]?.word;
  if (['&', 'mut', 'ref'].includes(word)) {
    cursor.pos++;
    return {
      kind,
      mode: word,
      patterns: [closurePattern(tokens, cursor, depth + 1)],
    };
  }
  if (word !== '(') {
    return { kind, mode: 'name', name: identifier(tokens[cursor.pos++]) };
  }
  cursor.pos++;
  let comma = false;
  const patterns = [];
  while (tokens[cursor.pos]?.word !== ')') {
    patterns.push(closurePattern(tokens, cursor, depth + 1));
    comma = tokens[cursor.pos]?.word === ',';
    if (!comma) {
      break;
    }
    cursor.pos++;
  }
  expectToken(tokens, cursor, ')');
  const mode = patterns.length === 1 && !comma ? 'group' : 'tuple';
  return { kind, mode, patterns };
}

export function closureInputs(tokens) {
  const cursor = { pos: 0 };
  const parameters = [];
  while (cursor.pos < tokens.length) {
    const mutable = tokens[cursor.pos].word === 'mut';
    if (mutable) {
      cursor.pos++;
    }
    const pattern = closurePattern(tokens, cursor);
    const binding =
      pattern.mode === 'name' ? { name: pattern.name } : { pattern };
    const parameter = { kind: 'RattleClosureParameter', ...binding, mutable };
    if (tokens[cursor.pos]?.word === ':') {
      cursor.pos++;
      parameter.annotation = readType(tokens, cursor);
    }
    parameters.push(parameter);
    if (cursor.pos < tokens.length) {
      expectToken(tokens, cursor, ',');
    }
  }
  return parameters;
}

export function closureSignature(expression) {
  const parameters = expression.parameters.map(
    ({ mutable, name, pattern, annotation }) =>
      (mutable ? 'mut ' : '') +
      (pattern ? patternText(pattern) : name) +
      (annotation ? `: ${typeText(annotation)}` : '')
  );
  const result = expression.result ? ` -> ${typeText(expression.result)}` : '';
  return `${expression.move ? 'move ' : ''}|${parameters.join(', ')}|${result}`;
}

export function typeAnnotation(parser, end) {
  const tokens = typeTokens(parser, end);
  const cursor = { pos: 0 };
  const result = readType(tokens, cursor);
  if (cursor.pos !== tokens.length) {
    invalid('expected a single type annotation');
  }
  return result;
}

// Keep pattern bindings separate from expressions. In particular, a
// constructor in a pattern does not call a function or consume an argument.
function patternList(parser, depth, mode, close, name) {
  const patterns = [];
  let comma = false;
  parser.skipLineEnds();
  while (!parser.is(close)) {
    if (
      mode === 'record' &&
      parser.peek().type === 'name' &&
      parser.is(':', 1)
    ) {
      const field = parser.next().value;
      parser.expect(':');
      patterns.push({
        kind: 'RattlePattern',
        mode: 'field',
        name: field,
        patterns: [readPattern(parser, depth + 1)],
      });
    } else {
      patterns.push(readPattern(parser, depth + 1));
    }
    parser.skipLineEnds();
    comma = parser.accept(',');
    if (!comma) {
      break;
    }
    parser.skipLineEnds();
  }
  parser.expect(close);
  if (mode === 'tuple' && patterns.length === 1 && !comma) {
    return { kind: 'RattlePattern', mode: 'group', patterns };
  }
  return { kind: 'RattlePattern', mode, ...(name && { name }), patterns };
}

function simplePattern(parser, depth) {
  if (parser.accept('[')) {
    return patternList(parser, depth, 'slice', ']');
  }
  if (parser.accept('(')) {
    return patternList(parser, depth, 'tuple', ')');
  }
  if (parser.accept('..')) {
    return { kind: 'RattlePattern', mode: 'rest' };
  }
  if (parser.peek().type === 'text') {
    const { value, quote } = parser.next();
    return {
      kind: 'RattlePattern',
      mode: quote === "'" ? 'character' : 'text',
      name: value,
    };
  }
  if (parser.peek().type === 'number') {
    const name = parser.next().value;
    if (!/^[0-9]+$/u.test(name)) {
      invalid('expected integer pattern');
    }
    const mode = parser.accept('..') ? 'from' : 'number';
    return { kind: 'RattlePattern', mode, name };
  }
  let name = parser.expectName();
  while (parser.accept('::')) {
    name += `::${parser.expectName()}`;
  }
  if (parser.accept('(')) {
    return patternList(parser, depth, 'variant', ')', name);
  }
  if (parser.accept('{')) {
    return patternList(parser, depth, 'record', '}', name);
  }
  return { kind: 'RattlePattern', mode: 'name', name };
}

function singlePattern(parser, depth) {
  if (depth >= 64) {
    invalid('pattern nesting limit');
  }
  if (['ref', 'mut', '&'].includes(parser.peek().value)) {
    const mode = parser.next().value;
    return {
      kind: 'RattlePattern',
      mode,
      patterns: [singlePattern(parser, depth + 1)],
    };
  }
  const first = simplePattern(parser, depth);
  if (!parser.accept('@')) {
    return first;
  }
  if (first.mode !== 'name') {
    invalid('expected pattern binding');
  }
  return {
    kind: 'RattlePattern',
    mode: 'bind',
    name: first.name,
    patterns: [singlePattern(parser, depth + 1)],
  };
}

export function readPattern(parser, depth = 0) {
  const first = singlePattern(parser, depth);
  if (!parser.is('|')) {
    return first;
  }
  const patterns = [first];
  while (parser.accept('|')) {
    patterns.push(singlePattern(parser, depth));
  }
  return { kind: 'RattlePattern', mode: 'or', patterns };
}

function patternName(name) {
  if (!/^[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*$/u.test(name ?? '')) {
    invalid('expected pattern path');
  }
  return name;
}

export function patternText(pattern) {
  const { mode, name, patterns = [] } = pattern;
  if (pattern.kind !== 'RattlePattern') {
    invalid('expected pattern');
  }
  const children = patterns.map(patternText);
  const items = children.join(', ');
  switch (mode) {
    case 'or':
      return children.join(' | ');
    case 'rest':
      return '..';
    case 'slice':
      return `[${items}]`;
    case 'tuple':
      return `(${items}${children.length === 1 ? ',' : ''})`;
    case 'group':
      return `(${items})`;
    case 'variant':
      return `${patternName(name)}(${items})`;
    case 'record':
      return `${patternName(name)} { ${items} }`;
    case 'field':
      return `${patternName(name)}: ${items}`;
    default:
      return bindingText(mode, name, items);
  }
}

function bindingText(mode, name, items) {
  switch (mode) {
    case 'character':
      return characterText(name);
    case 'text':
      return `"${escapeQuoted(name, 'rust')}"`;
    case 'name':
      return patternName(name);
    case 'number':
    case 'from':
      if (!/^[0-9]+$/u.test(name)) {
        invalid('expected integer pattern');
      }
      return name + (mode === 'from' ? '..' : '');
    case 'bind':
      return `${patternName(name)} @ ${items}`;
    case '&':
      return `&${items}`;
    case 'ref':
    case 'mut':
      return `${mode} ${items}`;
    default:
      invalid('unknown pattern');
  }
}

export function tupleFields(code, tokens, cursor) {
  cursor.pos++;
  const fields = [];
  while (tokens[cursor.pos]?.word !== ')') {
    const attrs = memberAttributes(code, tokens, cursor);
    const visibility = readVisibility(tokens, cursor);
    const field = runtimeField(
      tokens,
      cursor,
      String(fields.length),
      visibility
    );
    fields.push(Object.assign(field, attrs));
    if (tokens[cursor.pos]?.word !== ')') {
      expectToken(tokens, cursor, ',');
    }
  }
  cursor.pos++;
  return fields;
}

export function runtimeField(members, cursor, name, visibility) {
  const field = {
    kind: 'RattleField',
    name,
    visibility,
  };
  const type = readType(members, cursor);
  if (type.kind === 'RattleNamedType' && !type.arguments.length) {
    field.spelling = type.name;
  } else {
    field.fieldType = type;
  }
  return field;
}

export function writeTupleField(field, index) {
  if (field.kind !== 'RattleField' || field.name !== String(index)) {
    invalid('unexpected positional field');
  }
  const prefix = memberPrefix(field);
  return (
    prefix + (field.fieldType ? typeText(field.fieldType) : field.spelling)
  );
}

// Inner attributes set the crate defaults even for routines with no clauses.
// Keep their order ahead of imports and separate from item attributes.
export function readCrateAttribute(tokens, cursor) {
  cursor.pos += 2;
  expectToken(tokens, cursor, '[');
  const name = qualifiedName(tokens, cursor);
  const args = [];
  if (tokens[cursor.pos]?.word === '(') {
    cursor.pos++;
    for (;;) {
      args.push(attributeValue(tokens, cursor));
      if (tokens[cursor.pos]?.word !== ',') {
        break;
      }
      cursor.pos++;
    }
    expectToken(tokens, cursor, ')');
  }
  expectToken(tokens, cursor, ']');
  return { kind: 'RattleCrateAttribute', name, arguments: args };
}

export function writeCrateAttribute({ name, arguments: args }) {
  const parameters = args.length ? `(${args.join(', ')})` : '';
  return `#![${name}${parameters}]\n`;
}
