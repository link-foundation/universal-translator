// Shared types for fields, generic routines, traits and implementations.
import { valueBlock, methodValue, writeBody } from './rattle-values.js';
import {
  attachLeading,
  writeLeading,
  readFloat,
  startsTypeMacro,
  typeMacro,
  macroText,
  typeTokenText,
} from './rattle-macros.js';
import { rustCharacter } from './lexer.js';
import { patternText } from './rattle-patterns.js';
export {
  readPattern,
  patternText,
  parameterBinding,
} from './rattle-patterns.js';

export function invalid(reason) {
  throw new Error(`Rattle contract: ${reason}`);
}

const isName = (token) => token && /^(?:r#)?[A-Za-z_]\w*$/u.test(token.word);
export function wordPair(tokens, pos, word) {
  return tokens[pos]?.word === word && isName(tokens[pos + 1]);
}

export function readImplOwner(tokens, cursor, node) {
  // A bare bang still denotes the never type.
  if (
    wordPair(tokens, cursor.pos, '!') &&
    !['where', 'as', 'for'].includes(tokens[cursor.pos + 1].word)
  ) {
    cursor.pos++;
    node.negative = true;
  }
  node.owner = readType(tokens, cursor);
  if (tokens[cursor.pos]?.word === 'for') {
    cursor.pos++;
    node.traitType = node.owner;
    node.owner = readType(tokens, cursor);
  }
  if (tokens[cursor.pos]?.word === 'as') {
    cursor.pos++;
    node.alias = identifier(tokens[cursor.pos++]);
  }
  if (node.negative && !node.traitType) {
    invalid('negative implementation requires a trait');
  }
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

// The item scanner groups balanced braces. In a call the expression
// lexer has already split the same constant into individual tokens.
function constBlock(tokens, cursor, depth, scope = new Set()) {
  const grouped = tokens[cursor.pos].contents?.();
  const parts = grouped ?? tokens;
  const start = grouped ? { pos: 0 } : cursor;
  if (grouped) {
    cursor.pos++;
  }
  return valueBlock(
    parts,
    start,
    scope ?? argumentNames(parts, start.pos),
    depth + 1
  );
}

// Detached type annotations can refer to an enclosing level parameter.
// Keep those names symbolic only inside generic arguments.
function argumentNames(tokens, pos) {
  const names = new Set();
  for (let i = pos; i < tokens.length && tokens[i].word !== '}'; i++) {
    if (/^[A-Za-z_]\w*$/u.test(tokens[i].word)) {
      names.add(tokens[i].word);
    }
  }
  return names;
}

function readArrayType(tokens, cursor, nested, depth) {
  cursor.pos++;
  const element = nested();
  if (tokens[cursor.pos]?.word === ']') {
    cursor.pos++;
    return { kind: 'RattleSliceType', element };
  }
  expectToken(tokens, cursor, ';');
  const extent = arrayExtent(tokens, cursor, depth);
  expectToken(tokens, cursor, ']');
  return { kind: 'RattleArrayType', element, ...extent };
}

const extentOperators = new Set('+-*/%|&^<>');
const extentExpression = (next, literal) =>
  (!literal && next === '(') || extentOperators.has(next);

function arrayExtent(tokens, cursor, depth) {
  if (tokens[cursor.pos]?.word === '{') {
    return { sizeExpression: constBlock(tokens, cursor, depth) };
  }
  const float = readFloat(tokens, cursor);
  const start = cursor.pos;
  const literal = constLiteral(tokens[start]?.word)?.kind === 'RattleInteger';
  const size =
    float ??
    (literal ? tokens[cursor.pos++].word : qualifiedName(tokens, cursor));
  const next = tokens[cursor.pos]?.word;
  if (namedMacro(literal, tokens, cursor)) {
    return { sizeMacro: typeMacro(size, tokens, cursor) };
  }
  if (!float && extentExpression(next, literal)) {
    cursor.pos = start;
    return { sizeExpression: methodValue(tokens, cursor, new Set(), depth) };
  }
  const type = { size };
  if (float || next === 'as') {
    expectToken(tokens, cursor, 'as');
    expectToken(tokens, cursor, 'usize');
    type.sizeCast = true;
  } else if (!literal && next === '.') {
    cursor.pos++;
    type.sizeMethod = identifier(tokens[cursor.pos++]);
    expectToken(tokens, cursor, '(');
    expectToken(tokens, cursor, ')');
  }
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
    return `${name} = ${attributeString(tokens, cursor)}`;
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

function attributeString(tokens, cursor) {
  const value = tokens[++cursor.pos]?.word;
  if (!value?.startsWith('"') || value.length < 2) {
    invalid('expected attribute string');
  }
  cursor.pos++;
  return value;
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
  return afterAbi(tokens, pos);
}

function afterAbi(tokens, pos) {
  if (tokens[pos]?.word === 'extern') {
    const functionIndex =
      pos + 1 + Number(tokens[pos + 1]?.word.startsWith('"'));
    if (tokens[functionIndex]?.word === 'fn') {
      return functionIndex;
    }
  }
  const modifier = tokens[pos]?.word;
  const next = tokens[pos + 1]?.word;
  pos += Number(
    (modifier === 'safe' && ['fn', 'static'].includes(next)) ||
      (modifier === 'asm' && next === 'fn')
  );
  if (pos >= tokens.length) {
    invalid('expected item after attributes or qualifiers');
  }
  return pos;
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
    (node.visibility ? `${node.visibility} ` : '') +
    (node.pinned ? 'pin ' : '')
  );
}

export function fieldVisibility(tokens, cursor, attrs) {
  const access = readVisibility(tokens, cursor);
  if (wordPair(tokens, cursor.pos, 'pin')) {
    attrs.pinned = true;
    cursor.pos++;
  }
  return access;
}

function readVisibility(tokens, cursor) {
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

function registerParameter(names, pattern) {
  if (pattern.mode !== 'name') {
    for (const child of pattern.patterns ?? []) {
      registerParameter(names, child);
    }
    return;
  }
  const { name } = pattern;
  if (name === 'self' || names.has(name)) {
    invalid('invalid method parameter');
  }
  if (name !== '_') {
    names.add(name);
  }
}

export function methodParameterText(p) {
  const binding = p.pattern ? patternText(p.pattern) : p.name;
  return `${memberPrefix(p)}${p.mutable ? 'mut ' : ''}${binding}: ${typeText(p.fieldType)}`;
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
    const pattern = closurePattern(tokens, cursor);
    registerParameter(names, pattern);
    expectToken(tokens, cursor, ':');
    parameters.push({
      kind: 'RattleParameter',
      ...attributes,
      ...(mutable && { mutable }),
      ...(pattern.mode === 'name' ? { name: pattern.name } : { pattern }),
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
    return constBlock(tokens, cursor, depth, null);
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
  const argument = genericArgument(tokens, cursor, depth);
  const separator = tokens[cursor.pos]?.word;
  if (argument.kind !== 'RattleNamedType' || ![':', '='].includes(separator)) {
    return argument;
  }
  const name = identifier({ word: argument.name });
  const params = argument.arguments.length
    ? { arguments: argument.arguments }
    : {};
  cursor.pos++;
  if (separator === ':') {
    return {
      kind: 'RattleTypeConstraint',
      name,
      ...params,
      bounds: boundList(tokens, cursor, depth),
    };
  }
  return {
    kind: 'RattleTypeBinding',
    name,
    ...params,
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
  const word = tokens[cursor.pos]?.word;
  if (word === '!') {
    cursor.pos++;
    return { kind: 'RattleNeverType' };
  }
  const nested = () => readType(tokens, cursor, depth + 1);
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

function foreignType(tokens, cursor) {
  if (tokens[cursor.pos]?.word !== 'extern') {
    return {};
  }
  cursor.pos++;
  const word = tokens[cursor.pos]?.word;
  if (!word?.startsWith('"')) {
    return { foreign: true };
  }
  cursor.pos++;
  return { foreign: true, abi: word.slice(1, -1) };
}

function readNamedType(tokens, cursor, nested, depth) {
  const lifetimes = readBinder(tokens, cursor);
  const unsafe = tokens[cursor.pos]?.word === 'unsafe';
  if (unsafe) {
    cursor.pos++;
  }
  const foreign = foreignType(tokens, cursor);
  const name = qualifiedName(tokens, cursor);
  if (functionQualifiers(foreign, unsafe, lifetimes) && name !== 'fn') {
    invalid('expected function type');
  }
  const args = typeList(tokens, cursor, () =>
    typeArgument(tokens, cursor, depth + 1)
  );
  if (callableName(name) && tokens[cursor.pos]?.word === '(') {
    return {
      ...callableType(name, tokens, cursor, nested),
      ...foreign,
      ...(lifetimes.length && { lifetimes }),
      ...(unsafe && { unsafe }),
      ...(args.length && { levels: args }),
    };
  }
  if (name === 'fn') {
    invalid('expected function parameter list');
  }
  if (!args.length && startsTypeMacro(tokens, cursor)) {
    return typeMacro(name, tokens, cursor);
  }
  return { kind: 'RattleNamedType', name, arguments: args };
}

export function qualifiedName(tokens, cursor) {
  const rooted =
    tokens[cursor.pos]?.word === ':' && tokens[cursor.pos + 1]?.word === ':';
  if (rooted) {
    cursor.pos += 2;
  }
  let name = (rooted ? '::' : '') + identifier(tokens[cursor.pos++]);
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
  if (type.abi !== undefined && !/^[A-Za-z0-9_-]+$/u.test(type.abi)) {
    invalid('invalid function ABI');
  }
  const abi = type.abi ? `"${type.abi}" ` : '';
  const foreign = type.foreign ? `extern ${abi}` : '';
  return `${writeBinder(type)}${type.unsafe ? 'unsafe ' : ''}${foreign}${type.name}${angles(type.levels?.map(typeText))}(${args})${result}`;
}

function associatedTypeText(type) {
  const name = identifier({ word: type.name });
  if (type.kind === 'RattleTypeConstraint') {
    return name + angles(type.arguments?.map(typeText)) + writeBounds(type);
  }
  if (type.kind === 'RattleProjectedType') {
    const qualifier = type.traitType ? ` as ${typeText(type.traitType)}` : '';
    return `<${typeText(type.receiver)}${qualifier}>::${name}${angles(type.arguments?.map(typeText))}`;
  }
  return `${name}${angles(type.arguments?.map(typeText))} = ${typeText(type.value)}`;
}

// Without grouping, a trailing + applies outside the reference or raw pointer.
function pointeeText(type) {
  const text = typeText(type);
  return type.kind === 'RattleBoundedType' && type.bounds.length > 1
    ? `(${text})`
    : text;
}

function arrayTypeText(type) {
  if (type.sizeMacro) {
    return `[${typeText(type.element)}; ${macroText(type.sizeMacro)}]`;
  }
  if (type.sizeExpression) {
    return `[${typeText(type.element)}; ${writeBody(type.sizeExpression)}]`;
  }
  const call = type.sizeMethod
    ? `.${identifier({ word: type.sizeMethod })}()`
    : '';
  return `[${typeText(type.element)}; ${type.size}${type.sizeCast ? ' as usize' : call}]`;
}

export function typeText(type) {
  if (type.kind === 'RattleInvocation' && type.macro) {
    return macroText(type);
  }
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
  if (tokens[cursor.pos]?.word !== 'for') {
    return [];
  }
  cursor.pos++;
  const list = typeList(tokens, cursor, () => {
    const start = cursor.pos;
    memberAttributes(null, tokens, cursor);
    const attributes = typeTokenText(tokens.slice(start, cursor.pos));
    return { ...lifetime(tokens, cursor), ...(attributes && { attributes }) };
  });
  if (!list.length) {
    invalid('expected lifetime parameters');
  }
  return list;
}

function writeBinder(bound) {
  return bound.lifetimes?.length
    ? `for<${bound.lifetimes.map((region) => memberPrefix(region) + lifetimeText(region)).join(', ')}> `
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
  const grouped = tokens[cursor.pos]?.word === '(';
  const traitType = readType(tokens, cursor, depth);
  if (!isTrait(traitType)) {
    invalid('expected trait name');
  }
  return {
    kind: 'RattleTraitBound',
    ...(grouped && { grouped }),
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
  const trait = typeText(traitType);
  return (
    (mode === 'relaxed' ? '?' : '') +
    binder +
    (bound.grouped ? `(${trait})` : trait)
  );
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

function readPredicate(tokens, cursor, levels) {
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
      least:
        tokens[cursor.pos]?.word === '{'
          ? constBlock(tokens, cursor, 0, levels)
          : methodValue(tokens, cursor, levels, 0),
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
export function readWhere(tokens, cursor, isClause, parameters) {
  if (tokens[cursor.pos]?.word === 'where') {
    cursor.pos++;
  } else if (!wordPair(tokens, cursor.pos, 'logic')) {
    return {};
  }
  const levels = new Set(
    parameters
      .filter((p) => p.kind === 'RattleLevelParameter')
      .map((p) => p.name)
  );
  const predicates = [];
  for (;;) {
    predicates.push(readPredicate(tokens, cursor, levels));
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
  // A final trait named like an AnTT clause is ambiguous before a
  // braced body. A new comma would change the compiler's interpretation.
  if (tokens[cursor.pos]?.word === '{' && isClause(tokens, cursor.pos - 1)) {
    predicates.at(-1).clauseBoundary = true;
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
  const where = predicates[0].kind === 'RattleLogic' ? '' : `\n${indent}where`;
  const last = predicates.at(-1);
  const comma =
    !terminated && last.kind !== 'RattleLogic' && !last.clauseBoundary;
  return `${where}${lines.join(',')}${comma ? ',' : ''}`;
}

function parameterName(param) {
  return param.kind === 'RattleLifetime' ? lifetimeText(param) : param.name;
}

export function writeTypeParameters(params) {
  return angles(
    params?.map(
      (param) =>
        memberPrefix(param) +
        (param.kind === 'RattleLevelParameter' ? 'level ' : '') +
        (param.constType ? 'const ' : '') +
        parameterName(param) +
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
    const name = parameterName(parameter);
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
    } else {
      readBounds(tokens, cursor, parameter);
    }
    const typed = parameter.kind === 'RattleTypeParameter';
    if (typed && tokens[cursor.pos]?.word === '=') {
      cursor.pos++;
      const readDefault = constant ? genericArgument : readType;
      parameter.defaultType = readDefault(tokens, cursor);
    }
    return parameter;
  });
}

export function expectToken(tokens, cursor, word) {
  if (tokens[cursor.pos++]?.word !== word) {
    if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
      console.error(
        'Rattle tokens at mismatch',
        tokens
          .slice(Math.max(0, cursor.pos - 5), cursor.pos + 4)
          .map((t) => t.word)
          .join(' ')
      );
    }
    invalid(`expected ${word}`);
  }
}

function typeEnd(parser, end, tokens) {
  if (end === '{' && parser.peek().type === 'rattleClause') {
    return true;
  }
  if (end === '>' || end === 'singleCastType') {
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
  if (type === 'text' && quote === '"' && tokens.at(-1)?.word === 'extern') {
    tokens.push({ word: JSON.stringify(value) });
    return true;
  }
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
export function typeTokens(parser, end) {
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
  if (
    depth &&
    (word === '..' || (word === '.' && tokens[cursor.pos + 1]?.word === '.'))
  ) {
    cursor.pos += word === '..' ? 1 : 2;
    return { kind, mode: 'rest' };
  }
  if (['&', 'mut', 'ref'].includes(word)) {
    cursor.pos++;
    return {
      kind,
      mode: word,
      patterns: [closurePattern(tokens, cursor, depth + 1)],
    };
  }
  let name;
  if (word !== '(' && word !== '[') {
    name = identifier(tokens[cursor.pos++]);
    if (!['{', '('].includes(tokens[cursor.pos]?.word)) {
      return { kind, mode: 'name', name };
    }
  }
  return closureGroup(tokens, cursor, depth, name);
}

function closureGroup(tokens, cursor, depth, name) {
  const kind = 'RattlePattern';
  const open = tokens[cursor.pos++].word;
  const close = { '(': ')', '[': ']', '{': '}' }[open];
  let comma = false;
  const patterns = [];
  while (tokens[cursor.pos]?.word !== close) {
    patterns.push(closurePattern(tokens, cursor, depth + 1));
    comma = tokens[cursor.pos]?.word === ',';
    if (!comma) {
      break;
    }
    cursor.pos++;
  }
  expectToken(tokens, cursor, close);
  if (name) {
    return { kind, mode: open === '(' ? 'variant' : 'record', name, patterns };
  }
  const tuple = patterns.length === 1 && !comma ? 'group' : 'tuple';
  return { kind, mode: open === '[' ? 'slice' : tuple, patterns };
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

export function tupleFields(code, tokens, cursor) {
  cursor.pos++;
  const fields = [];
  while (tokens[cursor.pos]?.word !== ')') {
    const first = tokens[cursor.pos];
    const attrs = memberAttributes(code, tokens, cursor);
    const access = fieldVisibility(tokens, cursor, attrs);
    const field = runtimeField(tokens, cursor, String(fields.length), access);
    attachLeading(field, first);
    fields.push(Object.assign(field, attrs));
    if (tokens[cursor.pos]?.word !== ')') {
      expectToken(tokens, cursor, ',');
    }
  }
  cursor.pos++;
  return fields;
}

export function runtimeField(members, cursor, name, visibility) {
  const field = { kind: 'RattleField', name, visibility };
  const type = readType(members, cursor);
  if (type.kind === 'RattleNamedType' && !type.arguments.length) {
    field.spelling = type.name;
  } else {
    field.fieldType = type;
  }
  return field;
}

// Doc comments must stay on a line of their own, including in tuples.
export function fieldList(fields, entries, indent, record = false) {
  if (!fields.some((field) => field.leadingComments?.length)) {
    const content = entries.join(', ');
    return record ? ` { ${content} }` : `(${content})`;
  }
  const pad = `${indent}    `;
  const lines = fields.map(
    (field, i) => `${writeLeading(field, pad)}${pad}${entries[i]},\n`
  );
  return `${record ? ' {' : '('}\n${lines.join('')}${indent}${record ? '}' : ')'}`;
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
  const extra = {};
  if (tokens[cursor.pos]?.word === '=') {
    extra.value = attributeString(tokens, cursor);
  } else if (tokens[cursor.pos]?.word === '(') {
    cursor.pos++;
    if (tokens[cursor.pos]?.word === ')') {
      extra.emptyList = true;
    }
    while (tokens[cursor.pos]?.word !== ')') {
      args.push(attributeValue(tokens, cursor));
      if (tokens[cursor.pos]?.word !== ',') {
        break;
      }
      cursor.pos++;
    }
    expectToken(tokens, cursor, ')');
  }
  expectToken(tokens, cursor, ']');
  return { kind: 'RattleCrateAttribute', name, arguments: args, ...extra };
}

export function writeCrateAttribute(attr) {
  const { name, arguments: args, value, emptyList } = attr;
  if (value) {
    return `#![${name} = ${value}]\n`;
  }
  const parameters = args.length || emptyList ? `(${args.join(', ')})` : '';
  return `#![${name}${parameters}]\n`;
}

export { labelled } from './rattle-macros.js';

function functionQualifiers(foreign, unsafe, lifetimes) {
  return foreign.foreign || unsafe || lifetimes.length;
}

function namedMacro(literal, tokens, cursor) {
  return !literal && startsTypeMacro(tokens, cursor);
}
