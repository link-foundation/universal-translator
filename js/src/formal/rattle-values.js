// Values in associated methods share the executable operator vocabulary.
// Native calls, references and typed receiver projections keep their own nodes.
import { rattleCastType, rattleCastKind } from './type-metadata.js';
import {
  readFloat,
  attachLeading,
  commentNodes,
  writeLeading,
} from './rattle-macros.js';
import { binaryLevels } from './numbers.js';
import { rustString, tokenize } from './lexer.js';
import { languageSyntax } from './languages.js';
import { node as makeNode } from '../meta/tree.js';
import { escapeQuoted } from './runtime-operations.js';
import {
  invalid,
  identifier,
  expectToken,
  attributeValue,
  constLiteral,
  characterText,
  readBorrow,
  readType,
  typeText,
  borrowPrefix,
  qualifiedName,
  methodTypes,
  closureInputs,
  closureSignature,
} from './rattle-types.js';

const symbols = new Map();
const operators = new Map();
for (const [level, group] of binaryLevels({ id: 'rattle' }).entries()) {
  for (const [operator, [symbol]] of Object.entries(group)) {
    // All six Rust comparisons have equal precedence and do not chain.
    const rank = level === 3 ? 2 : level;
    const info = { operator, symbol, rank };
    symbols.set(symbol, info);
    operators.set(operator, info);
  }
}

// A shift assignment must stay intact when parsing the left-hand place.
function shiftAssignment(tokens, index) {
  const first = tokens[index];
  const second = tokens[index + 1];
  const last = tokens[index + 2];
  return (
    ['<', '>'].includes(first?.word) &&
    first.word === second?.word &&
    first.end === second.start &&
    last?.word === '=' &&
    second.end === last.start
  );
}

function infix(tokens, index) {
  const current = tokens[index];
  if (!current || shiftAssignment(tokens, index)) {
    return;
  }
  const next = tokens[index + 1];
  if (next && current.end === next.start) {
    const pair = current.word + next.word;
    if (symbols.has(pair)) {
      return symbols.get(pair);
    }
    if (next.word === '=') {
      return;
    }
  }
  return symbols.get(current.word);
}

function choice(tokens, cursor, scope, depth) {
  cursor.pos++;
  const nested = () => methodValue(tokens, cursor, scope, depth);
  const test = nested();
  const branch = () => {
    if (tokens[cursor.pos + 1]?.word === 'let') {
      return valueBlock(tokens, cursor, scope, depth + 1);
    }
    expectToken(tokens, cursor, '{');
    const first = tokens[cursor.pos];
    const result = nested();
    attachLeading(result, first);
    expectToken(tokens, cursor, '}');
    return result;
  };
  const then = branch();
  expectToken(tokens, cursor, 'else');
  const otherwise =
    tokens[cursor.pos]?.word === 'if'
      ? choice(tokens, cursor, scope, depth + 1)
      : branch();
  return { kind: 'RattleChoice', test, then, otherwise };
}

function addBindings(scope, binding) {
  if (
    binding.name &&
    !['record', 'variant'].includes(binding.mode) &&
    binding.name !== '_'
  ) {
    scope.add(binding.name);
  }
  for (const child of binding.patterns ?? []) {
    addBindings(scope, child);
  }
}

function methodClosure(tokens, cursor, scope, depth) {
  if (depth > 64) {
    invalid('method nesting limit');
  }
  const move = tokens[cursor.pos].word === 'move';
  if (move) {
    cursor.pos++;
  }
  expectToken(tokens, cursor, '|');
  const start = cursor.pos;
  while (cursor.pos < tokens.length && tokens[cursor.pos].word !== '|') {
    cursor.pos++;
  }
  const parameters = closureInputs(tokens.slice(start, cursor.pos));
  expectToken(tokens, cursor, '|');
  const nested = new Set(scope);
  for (const param of parameters) {
    addBindings(nested, param.pattern ?? param);
  }
  const body = methodValue(tokens, cursor, nested, depth + 1);
  return { kind: 'RattleClosure', move, parameters, body };
}

export function methodValue(tokens, cursor, scope, depth = 0) {
  if (['|', 'move'].includes(tokens[cursor.pos]?.word)) {
    return methodClosure(tokens, cursor, scope, depth);
  }
  const read = () => methodBinary(tokens, cursor, scope, depth, 0);
  const start = rangeStart(tokens, cursor) ? undefined : read();
  if (!rangeStart(tokens, cursor)) {
    return start;
  }
  cursor.pos += 2;
  const range = { kind: 'RattleRange', ...(start && { start }) };
  if (tokens[cursor.pos]?.word === '=') {
    range.inclusive = true;
    cursor.pos++;
  }
  if (
    range.inclusive ||
    ![']', ')', '}', ',', ';'].includes(tokens[cursor.pos]?.word)
  ) {
    range.end = read();
  }
  return range;
}

function methodCast(tokens, cursor, left) {
  if (tokens[cursor.pos]?.word === '_') {
    cursor.pos++;
    return { kind: 'RattleInferredCast', operand: left };
  }
  const kind = rattleCastKind(
    tokens[cursor.pos]?.word,
    tokens[cursor.pos + 1]?.word,
    true
  );
  if (kind) {
    return {
      kind,
      operand: left,
      annotation: readType(tokens, cursor),
    };
  }
  const castType = tokens[cursor.pos++]?.word;
  const type = rattleCastType(castType);
  if (!type) {
    invalid('unknown cast type');
  }
  return { kind: 'RattleNumericCast', castType, operand: left, type };
}

function methodBinary(tokens, cursor, scope, depth, min) {
  let left = operand(tokens, cursor, scope, depth);
  let previous;
  let level = depth;
  while (tokens[cursor.pos]?.word === 'as') {
    if (++level > 64) {
      invalid('method nesting limit');
    }
    cursor.pos++;
    left = methodCast(tokens, cursor, left);
  }
  for (;;) {
    const op = infix(tokens, cursor.pos);
    if (!op || op.rank < min) {
      return left;
    }
    if (op.rank === 2 && previous === 2) {
      invalid('chained comparison');
    }
    const notes = tokens[cursor.pos].leading;
    cursor.pos += op.symbol.length;
    const right = methodBinary(tokens, cursor, scope, ++level, op.rank + 1);
    left = { kind: 'Binary', operator: op.operator, left, right };
    if (notes?.length) {
      left.operatorComments = commentNodes(notes);
    }
    previous = op.rank;
  }
}

const annotatedCasts = new Set([
  'RattleFunctionCast',
  'RattleNamedCast',
  'RattleArrayCast',
  'RattlePointerCast',
]);
const casts = new Set([
  ...annotatedCasts,
  'RattleInferredCast',
  'RattleNumericCast',
]);

function childText(node, min) {
  const text = writeBody(node);
  if (node.kind === 'RattleRange' || node.kind === 'RattleClosure') {
    return `(${text})`;
  }
  if (casts.has(node.kind)) {
    return min > 10 ? `(${text})` : text;
  }
  const rank =
    node.kind === 'Binary'
      ? operators.get(node.operator).rank
      : ['RattleDeref', 'RattleBorrow', 'Unary'].includes(node.kind)
        ? 11
        : 12;
  return rank < min ? `(${text})` : text;
}

// A mutable reference permits writes to its referent even when the
// binding itself cannot be reassigned.
function permissions(mutable, type) {
  if (['RattleTuple', 'RattleTupleType'].includes(type?.kind)) {
    return {
      binding: mutable,
      through: mutable,
      fields: type.elements.map((item) => permissions(false, item).through),
    };
  }
  if (type?.kind === 'RattleChoice') {
    return {
      binding: mutable,
      through:
        permissions(mutable, type.then).through &&
        permissions(mutable, type.otherwise).through,
    };
  }
  return {
    binding: mutable,
    through: ['RattleReferenceType', 'RattleBorrow'].includes(type?.kind)
      ? ['&mut', '&pin mut'].includes(type.mode)
      : mutable,
  };
}

function traceMethod(method, tokens) {
  if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
    console.error(
      'Rattle method',
      method.name,
      tokens
        .slice(0, 24)
        .map((t) => t.word)
        .join(' ')
    );
  }
}

export function methodTokens(code, topLevel) {
  // Keep field initializers grouped, but expose branch delimiters to the expression reader.
  let tokens = topLevel(code);
  if (
    tokens.some(({ word }) => ['if', 'unsafe', 'while', 'loop'].includes(word))
  ) {
    tokens = topLevel(code, true);
  }
  return tokens;
}

export function methodState(method, tokens, owner) {
  traceMethod(method, tokens);
  const pinned =
    method.receiverType?.name === 'Pin' &&
    method.receiverType.arguments[0]?.mode === '&mut';
  const receiver = pinned ? '&mut self' : method.receiver;
  const scope = new Set();
  const writable = new Map();
  // Taking a reference by value moves it. As for ordinary parameters,
  // rebinding self and writing through *self have different permissions.
  const type = method.receiverType ?? owner;
  if (
    ['self', 'mut self'].includes(receiver) &&
    type?.kind === 'RattleReferenceType'
  ) {
    writable.set('self', permissions(receiver === 'mut self', type));
  }
  for (const p of method.parameters) {
    const binding = p.pattern ?? p;
    addBindings(scope, binding);
    bindingPermissions(writable, binding, p.fieldType, p.mutable);
  }
  if (receiver) {
    scope.add('self');
  }
  return { scope, writable, receiver };
}

function bindingPermissions(writable, binding, type, mutable) {
  if (
    binding.name &&
    !['record', 'variant'].includes(binding.mode) &&
    binding.name !== '_'
  ) {
    writable.set(binding.name, permissions(mutable, type));
  }
  for (const [index, child] of (binding.patterns ?? []).entries()) {
    let element = type;
    if (binding.mode === 'tuple') {
      element = type?.elements?.[index];
    } else if (['slice', '&'].includes(binding.mode)) {
      element = type?.element;
    }
    bindingPermissions(
      writable,
      child,
      element,
      mutable || binding.mode === 'mut'
    );
  }
}

function writableTarget(node, writable, receiver, assignment) {
  if (node.kind === 'RattleTuple') {
    return (
      assignment &&
      node.elements.every((part) =>
        writableTarget(part, writable, receiver, true)
      )
    );
  }
  return writablePlace(node, writable, receiver, assignment);
}

function writableBinding(name, writable, receiver, projected) {
  if (name === 'self' && !writable.has(name)) {
    // Consuming a mutable slice can grant indexed writes without
    // making the receiver binding itself reassignable.
    if (receiver === 'self' && projected?.kind === 'Index') {
      return true;
    }
    return projected ? receiver.endsWith('mut self') : receiver === 'mut self';
  }
  const access = writable.get(name);
  return projected ? access?.through : access?.binding;
}

// A lookup can yield a reference into its receiver. Keep following
// the receiver to check writability, including after a fallible lookup.
function lookupRoot(value) {
  const call = value.kind === 'RattleTry' ? value.operand : value;
  if (
    call.kind === 'RattleInvocation' &&
    !call.macro &&
    (call.arguments.length || call.name.endsWith('_mut'))
  ) {
    return call.object;
  }
}

function referenceProjection(parent) {
  return (
    parent?.kind === 'Index' ||
    parent?.kind === 'RattleDeref' ||
    (parent?.kind === 'RattleProjection' && /^[0-9]+$/u.test(parent.name))
  );
}

// Mutex::lock(&self) returns a writable guard, even for a shared receiver.
function guardStore(place, assignment) {
  const node = place.kind === 'RattleDeref' ? place.operand : place.object;
  return (
    assignment &&
    ['RattleProjection', 'RattleDeref'].includes(place.kind) &&
    node?.kind === 'RattleInvocation' &&
    node.object &&
    node.name === 'lock' &&
    node.arguments.length === 0
  );
}

function writablePlace(node, writable, receiver, assignment, projection) {
  if (node.kind === 'Name') {
    return writableBinding(node.name, writable, receiver, projection);
  }
  if (node.kind === 'RattleProjection' && !node.object) {
    return writableBinding('self', writable, receiver, node);
  }
  // A plain store may project a reference returned by a call. Follow
  // the receiver (or first argument) back to its binding. A compound
  // update also reads the result and needs a known storage location.
  if (
    assignment &&
    node.kind === 'RattleInvocation' &&
    referenceProjection(projection)
  ) {
    const root = node.object ?? node.arguments[0];
    return root && writablePlace(root, writable, receiver, assignment, node);
  }
  if (
    assignment &&
    projection?.kind === 'RattleInvocation' &&
    node.kind === 'RattleBorrow'
  ) {
    return (
      permissions(false, node).through &&
      writablePlace(node.target, writable, receiver, assignment, node)
    );
  }
  return writableChild(node, writable, receiver, assignment);
}

// An immutable tuple can contain a mutable reference. Dereferencing that
// field is a different operation from replacing the field itself.
function tupleReference(field, writable) {
  if (field?.kind === 'RattleProjection' && field.object?.kind === 'Name') {
    const fields = writable.get(field.object.name)?.fields;
    if (fields && /^[0-9]+$/u.test(field.name)) {
      return fields[field.name] ?? false;
    }
  }
  return undefined;
}

function writableChild(node, writable, receiver, assignment) {
  if (node.kind === 'RattleDeref') {
    const access = tupleReference(node.operand, writable);
    if (access !== undefined) {
      return access;
    }
  }
  if (assignment && node.kind === 'RattleProjection') {
    const root = lookupRoot(node.object);
    if (root) {
      return writablePlace(root, writable, receiver, true, node);
    }
  }
  const child = {
    RattleDeref: 'operand',
    Index: 'array',
    RattleProjection: 'object',
  }[node.kind];
  return (
    guardStore(node, assignment) ||
    (child && writablePlace(node[child], writable, receiver, assignment, node))
  );
}

function assignmentOperator(tokens, cursor) {
  const operator = tokens[cursor.pos]?.word;
  if (shiftAssignment(tokens, cursor.pos)) {
    cursor.pos += 3;
    return `${operator}${operator}=`;
  }
  cursor.pos++;
  if (['+', '-', '*', '/', '%', '&', '|', '^'].includes(operator)) {
    expectToken(tokens, cursor, '=');
    return `${operator}=`;
  }
  if (operator !== '=') {
    invalid('expected assignment');
  }
  return operator;
}

export function methodStatement(
  tokens,
  cursor,
  { scope, writable, receiver },
  target
) {
  if (
    tokens[cursor.pos]?.word === ';' &&
    ([
      'RattleInvocation',
      'RattleGenericCall',
      'Invoke',
      'RattleBlock',
    ].includes(target.kind) ||
      (target.kind === 'RattleProjection' && target.name === 'await'))
  ) {
    cursor.pos++;
    return { kind: 'Evaluate', expression: target };
  }
  if (
    !writableTarget(
      target,
      writable,
      receiver,
      tokens[cursor.pos]?.word === '='
    )
  ) {
    if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
      console.error(
        'Rattle assignment',
        writeBody(target),
        tokens[cursor.pos]?.word
      );
    }
    invalid('field update requires a mutable receiver place');
  }
  const operator = assignmentOperator(tokens, cursor);
  const value = methodValue(tokens, cursor, scope);
  // A trailing assignment evaluates to unit even without a semicolon.
  if (cursor.pos < tokens.length && tokens[cursor.pos].word !== '}') {
    expectToken(tokens, cursor, ';');
  }
  return { kind: 'RattleUpdate', target, operator, value };
}

// These library calls return a mutable reference into their input. They
// grant writes through the local only when the input itself is writable.
function referenceRoot(value) {
  if (value.kind !== 'RattleInvocation' || value.macro) {
    return undefined;
  }
  const [argument] = value.arguments;
  if (
    ['Arc::make_mut', 'Rc::make_mut'].includes(value.name) &&
    value.arguments.length === 1 &&
    argument.kind === 'RattleBorrow' &&
    argument.mode === '&mut'
  ) {
    return argument.target;
  }
  const entry = value.object;
  if (
    value.name === 'or_default' &&
    !value.arguments.length &&
    entry?.kind === 'RattleInvocation' &&
    entry.name === 'entry' &&
    entry.arguments.length === 1
  ) {
    return entry.object;
  }
  return undefined;
}

function localPermissions(local, writable, receiver) {
  const { mutable, annotation, value } = local;
  const access = permissions(mutable, annotation ?? value);
  const root = !annotation && (referenceRoot(value) ?? lookupRoot(value));
  // A builder called on a fresh constructor has no external receiver
  // binding. Its owned result keeps the mutability of the local.
  if (
    root?.kind === 'RattleInvocation' &&
    !root.object &&
    root.name.endsWith('::new')
  ) {
    return access;
  }
  if (root) {
    access.through = Boolean(
      writablePlace(root, writable, receiver, true, value)
    );
  }
  return access;
}

function methodLocal(
  tokens,
  cursor,
  { scope, writable, receiver = '' },
  depth = 0
) {
  expectToken(tokens, cursor, 'let');
  const mutable = tokens[cursor.pos]?.word === 'mut';
  if (mutable) {
    cursor.pos++;
  }
  const name = identifier(tokens[cursor.pos++]);
  const local = { kind: 'RattleLocal', name, mutable };
  if (tokens[cursor.pos]?.word === ':') {
    cursor.pos++;
    local.annotation = readType(tokens, cursor, depth);
  }
  expectToken(tokens, cursor, '=');
  local.value = methodValue(tokens, cursor, scope, depth);
  expectToken(tokens, cursor, ';');
  // A shadowing initializer must resolve against the previous scope.
  if (name !== '_') {
    scope.add(name);
    writable.set(name, localPermissions(local, writable, receiver));
  }
  return local;
}

// An empty or semicolon-terminated arm is a statement block. Keep
// if/else expressions with a tail value in the expression reader.
function guard(tokens, pos) {
  let braces = 0;
  for (; pos < tokens.length; pos++) {
    const token = tokens[pos];
    if (token.word === '{') {
      braces++;
    } else if (token.word === '}' && --braces === 0) {
      return (
        tokens[pos + 1]?.word !== 'else' ||
        ['{', ';'].includes(tokens[pos - 1]?.word)
      );
    }
  }
  return false;
}

export function unitValue(node) {
  if (node.kind === 'RattleProjection' && node.name === 'await') {
    return true;
  }
  if (node.kind === 'RattleChoice') {
    return unitValue(node.then) && unitValue(node.otherwise);
  }
  return [
    'RattleInvocation',
    'RattleGenericCall',
    'Invoke',
    'RattleUnitLiteral',
    'RattleBlock',
  ].includes(node.kind);
}

function methodBlock(tokens, cursor, state, depth) {
  if (depth > 64) {
    invalid('method nesting limit');
  }
  expectToken(tokens, cursor, '{');
  const inner = {
    ...state,
    scope: new Set(state.scope),
    writable: new Map(state.writable),
  };
  const statements = [];
  while (tokens[cursor.pos]?.word !== '}') {
    const first = tokens[cursor.pos];
    const step = methodStep(tokens, cursor, inner, depth);
    if (step) {
      statements.push(step);
    } else {
      const expression = methodValue(tokens, cursor, inner.scope);
      statements.push(
        tokens[cursor.pos]?.word === '}' && unitValue(expression)
          ? { kind: 'RattleYield', expression }
          : methodStatement(tokens, cursor, inner, expression)
      );
    }
    attachLeading(statements.at(-1), first);
  }
  cursor.pos++;
  return { kind: 'Block', statements };
}

export function methodStep(tokens, cursor, state, depth) {
  const word = tokens[cursor.pos]?.word;
  if (word === 'let') {
    return methodLocal(tokens, cursor, state);
  }
  if (word === 'return') {
    cursor.pos++;
    if (tokens[cursor.pos]?.word === ';') {
      cursor.pos++;
      return { kind: 'Return' };
    }
    const value = methodValue(tokens, cursor, state.scope);
    expectToken(tokens, cursor, ';');
    return { kind: 'Return', value };
  }
  const block = () => methodBlock(tokens, cursor, state, depth + 1);
  if (word === 'loop') {
    cursor.pos++;
    return { kind: 'RattleLoop', body: block() };
  }
  if (word === 'while' || (word === 'if' && guard(tokens, cursor.pos))) {
    cursor.pos++;
    const condition = methodValue(tokens, cursor, state.scope);
    if (word === 'while') {
      return { kind: 'While', condition, body: block() };
    }
    const step = { kind: 'If', condition, then: block() };
    readElse(tokens, cursor, state, depth, step, block);
    return step;
  }
  return undefined;
}

function readElse(tokens, cursor, state, depth, step, block) {
  if (tokens[cursor.pos]?.word === 'else') {
    cursor.pos++;
    step.otherwise =
      tokens[cursor.pos]?.word === 'if'
        ? methodStep(tokens, cursor, state, depth + 1)
        : block();
    if (!step.otherwise) {
      invalid('expected else statement block');
    }
  }
}

function writeControl(item, indent) {
  const block = item.kind === 'If' ? item.then : item.body;
  const keyword = item.kind === 'RattleLoop' ? 'loop' : item.kind.toLowerCase();
  const head = item.condition
    ? `${keyword} ${writeBody(item.condition)}`
    : keyword;
  const then = writeStatementBlock(block, indent);
  if (!item.otherwise) {
    return `${head} ${then}`;
  }
  const otherwise =
    item.otherwise.kind === 'If'
      ? writeControl(item.otherwise, indent)
      : writeStatementBlock(item.otherwise, indent);
  return `${head} ${then} else ${otherwise}`;
}

function writeStatementBlock(block, indent) {
  const pad = ' '.repeat(indent);
  const lines = block.statements.map((step) => {
    const comments = writeLeading(step, `${pad}    `);
    return `\n${comments}${pad}    ${writeMethodStatement(step, indent + 4)}`;
  });
  return `{${lines.join('')}\n${pad}}`;
}

export function writeMethodStatement(item, indent) {
  if (['While', 'If', 'RattleLoop'].includes(item.kind)) {
    return writeControl(item, indent);
  }
  if (item.kind === 'Return') {
    return item.value ? `return ${writeBody(item.value)};` : 'return;';
  }
  if (item.kind === 'RattleYield') {
    return writeBody(item.expression);
  }
  if (item.kind === 'Evaluate') {
    return `${writeBody(item.expression)};`;
  }
  if (item.kind === 'RattleLocal') {
    const ty = item.annotation ? `: ${typeText(item.annotation)}` : '';
    const name = identifier({ word: item.name });
    return `let ${item.mutable ? 'mut ' : ''}${name}${ty} = ${writeBody(item.value)};`;
  }
  return `${writeBody(item.target)} ${item.operator} ${writeBody(item.value)};`;
}

function binaryText(node) {
  const op = operators.get(node.operator);
  if (!op) {
    invalid('unknown binary operator');
  }
  // Before < or << a trailing cast can start a generic argument list.
  let last = node.left;
  while (last.kind === 'Binary') {
    last = last.right;
  }
  const groupCast = op.symbol.startsWith('<') && casts.has(last.kind);
  // Match the statement emitter when a grouped condition switches readers.
  const inner = op.symbol === '||' ? 2 : op.rank;
  const left = childText(node.left, groupCast ? 11 : op.rank === 2 ? 3 : inner);
  const right = childText(node.right, Math.max(inner, op.rank + 1));
  const notes = writeLeading({ leadingComments: node.operatorComments });
  return `${left} ${notes}${op.symbol} ${right}`;
}

function invocationArgs(tokens, cursor, read, end = ')') {
  const args = [];
  while (tokens[cursor.pos]?.word !== end) {
    args.push(read());
    if (tokens[cursor.pos]?.word !== end) {
      expectToken(tokens, cursor, ',');
    }
  }
  cursor.pos++;
  return args;
}

function pathOrCall(tokens, index) {
  return (
    ['(', ':'].includes(tokens[index + 1]?.word) ||
    (tokens[index + 1]?.word === '!' && tokens[index + 2]?.word === '(')
  );
}

function genericItem(tokens, cursor, target, typeArguments, read) {
  const item = { kind: 'RattleGenericCall', target, typeArguments };
  const members = [];
  while (
    tokens[cursor.pos]?.word === ':' &&
    tokens[cursor.pos + 1]?.word === ':'
  ) {
    cursor.pos += 2;
    members.push(identifier(tokens[cursor.pos++]));
  }
  if (members.length) {
    item.members = members;
  }
  if (tokens[cursor.pos]?.word === '(') {
    cursor.pos++;
    item.arguments = invocationArgs(tokens, cursor, read);
  }
  return item;
}

function methodArray(tokens, cursor, scope, depth) {
  const growable = tokens[cursor.pos].word === 'vec';
  cursor.pos += growable ? 3 : 1;
  const options = growable ? { growable: true } : { rattleFixed: true };
  const read = () => methodValue(tokens, cursor, scope, depth);
  const elements = [];
  while (tokens[cursor.pos]?.word !== ']') {
    const first = tokens[cursor.pos];
    const item = read();
    attachLeading(item, first);
    if (!elements.length && tokens[cursor.pos]?.word === ';') {
      cursor.pos++;
      const length = read();
      expectToken(tokens, cursor, ']');
      return { kind: 'NewArray', fill: item, length, ...options };
    }
    elements.push(item);
    if (tokens[cursor.pos]?.word !== ',') {
      break;
    }
    cursor.pos++;
  }
  const end = tokens[cursor.pos];
  expectToken(tokens, cursor, ']');
  if (end.leading?.length) {
    options.closingComments = commentNodes(end.leading);
  }
  return { kind: 'ArrayLiteral', elements, ...options };
}

export function valueBlock(tokens, cursor, scope, depth) {
  if (depth > 64) {
    invalid('method nesting limit');
  }
  const unsafe = tokens[cursor.pos].word === 'unsafe';
  if (unsafe) {
    cursor.pos++;
  }
  expectToken(tokens, cursor, '{');
  const inner = { scope: new Set(scope), writable: new Map() };
  const statements = [];
  while (tokens[cursor.pos]?.word !== '}') {
    if (tokens[cursor.pos]?.word === 'let') {
      statements.push(methodLocal(tokens, cursor, inner, depth + 1));
      continue;
    }
    const expression = methodValue(tokens, cursor, inner.scope, depth + 1);
    const yields = tokens[cursor.pos]?.word === '}';
    if (!yields) {
      expectToken(tokens, cursor, ';');
    }
    statements.push({ kind: yields ? 'RattleYield' : 'Evaluate', expression });
  }
  cursor.pos++;
  return {
    kind: 'RattleBlock',
    ...(unsafe && { unsafe }),
    body: { kind: 'Block', statements },
  };
}

function methodAtom(tokens, cursor, scope, depth) {
  const word = tokens[cursor.pos]?.word;
  if (word === '(') {
    cursor.pos++;
    const elements = invocationArgs(tokens, cursor, () =>
      methodValue(tokens, cursor, scope, depth + 1)
    );
    if (!elements.length) {
      return { kind: 'RattleUnitLiteral' };
    }
    return elements.length === 1 && tokens[cursor.pos - 2].word !== ','
      ? elements[0]
      : { kind: 'RattleTuple', elements };
  }
  if (word === 'unsafe' || word === '{') {
    return valueBlock(tokens, cursor, scope, depth);
  }
  if (word === 'if') {
    return choice(tokens, cursor, scope, depth + 1);
  }
  if (
    word === '[' ||
    (word === 'vec' &&
      tokens[cursor.pos + 1]?.word === '!' &&
      tokens[cursor.pos + 2]?.word === '[')
  ) {
    return methodArray(tokens, cursor, scope, depth + 1);
  }
  return methodPrimary(tokens, cursor, scope, depth);
}

export function byteValue({ value, quote, type }) {
  const hex = Array.from(value, (c) =>
    c.charCodeAt(0).toString(16).padStart(2, '0')
  ).join('');
  return makeNode('RattleBytes', {
    value: hex,
    single: quote === "'",
    ...(type === 'cString' && { nulTerminated: true }),
  });
}

// Each pair of hex digits is an octet. Keep the scalar and array forms
// distinct even for single-element arrays.
export function byteLiteral({ value, single, nulTerminated }) {
  if (
    typeof value !== 'string' ||
    !/^(?:[0-9a-fA-F]{2})*$/u.test(value) ||
    (single && value.length !== 2)
  ) {
    invalid('invalid byte literal');
  }
  if (nulTerminated && (single || /^(?:[0-9a-f]{2})*00/iu.test(value))) {
    invalid('invalid C string');
  }
  const quote = single ? "'" : '"';
  let out = nulTerminated ? 'c"' : `b${quote}`;
  for (let i = 0; i < value.length; i += 2) {
    const pair = value.slice(i, i + 2);
    const code = parseInt(pair, 16);
    const char = String.fromCharCode(code);
    if (char === quote || char === '\\') {
      out += `\\${char}`;
    } else {
      out += code >= 32 && code < 127 ? char : `\\x${pair.toLowerCase()}`;
    }
  }
  return out + quote;
}

// The contract scanner separates a byte prefix and raw delimiters. Only
// rejoin adjacent tokens and let the executable lexer decode escapes.
function byteConstant(tokens, cursor) {
  const start = cursor.pos;
  const prefix = tokens[start]?.word;
  if (!['b', 'c', 'br', 'cr'].includes(prefix)) {
    return undefined;
  }
  let i = start + 1;
  while (prefix.endsWith('r') && tokens[i]?.word === '#') {
    i++;
  }
  if (!/^["']/u.test(tokens[i]?.word)) {
    return undefined;
  }
  const hashes = i - start - 1;
  const parts = tokens.slice(start, i + 1 + hashes);
  if (parts.some((part, k) => k && parts[k - 1].end !== part.start)) {
    invalid('separated byte literal');
  }
  const [token] = tokenize(
    parts.map((t) => t.word).join(''),
    languageSyntax('rattle')
  );
  if (!['bytes', 'cString'].includes(token.type)) {
    invalid('invalid byte literal');
  }
  cursor.pos += parts.length;
  return byteValue(token);
}

function methodPrimary(tokens, cursor, scope, depth) {
  const bytes = byteConstant(tokens, cursor);
  if (bytes) {
    return bytes;
  }
  const word = tokens[cursor.pos]?.word;
  const value = readFloat(tokens, cursor);
  if (value) {
    return { kind: 'RattleFloat', value };
  }
  if (pathOrCall(tokens, cursor.pos)) {
    return methodPath(tokens, cursor, scope, depth);
  }
  cursor.pos++;
  return methodLiteral(word, scope);
}

function methodPath(tokens, cursor, scope, depth) {
  if (depth >= 64) {
    invalid('method nesting limit');
  }
  const name = qualifiedName(tokens, cursor);
  const types = methodTypes(tokens, cursor);
  if (types) {
    return genericItem(tokens, cursor, { kind: 'Name', name }, types, () =>
      methodValue(tokens, cursor, scope, depth + 1)
    );
  }
  if (!['!', '('].includes(tokens[cursor.pos]?.word)) {
    return { kind: 'Name', name };
  }
  const macro = tokens[cursor.pos]?.word === '!';
  if (macro) {
    cursor.pos++;
  }
  expectToken(tokens, cursor, '(');
  if (macro && name === 'cfg') {
    const predicate = attributeValue(tokens, cursor);
    cursor.pos += Number(tokens[cursor.pos]?.word === ',');
    expectToken(tokens, cursor, ')');
    return { kind: 'RattleConfiguration', predicate };
  }
  const args = invocationArgs(tokens, cursor, () =>
    methodValue(tokens, cursor, scope, depth + 1)
  );
  return {
    kind: 'RattleInvocation',
    name,
    arguments: args,
    ...(macro && { macro }),
  };
}

function methodLiteral(word, scope) {
  const literal = constLiteral(word);
  if (literal) {
    return literal;
  }
  if (word?.startsWith('"') && word.length > 1) {
    return { kind: 'Text', value: rustString(word.slice(1, -1), 1) };
  }
  if (/^[A-Z]/u.test(word) || scope.has(word)) {
    return { kind: 'Name', name: word };
  }
  if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
    console.error('Rattle unbound value', word);
  }
  return invalid('unknown method value');
}

// Keep the evaluated order of dereferences, indexing and calls in the tree.
// Integer spelling matters for widths that exceed JavaScript's safe range.
function operand(tokens, cursor, scope, depth) {
  if (depth > 64) {
    invalid('method nesting limit');
  }
  if (['-', '!'].includes(tokens[cursor.pos]?.word)) {
    const operator = tokens[cursor.pos++].word === '-' ? 'negate' : 'not';
    return {
      kind: 'Unary',
      operator,
      operand: operand(tokens, cursor, scope, depth + 1),
    };
  }
  if (tokens[cursor.pos]?.word === '*') {
    cursor.pos++;
    return {
      kind: 'RattleDeref',
      operand: operand(tokens, cursor, scope, depth + 1),
    };
  }
  if (tokens[cursor.pos]?.word === '&') {
    const mode = readBorrow(tokens, cursor);
    const target = operand(tokens, cursor, scope, depth + 1);
    return { kind: 'RattleBorrow', mode, target };
  }
  return methodPostfix(tokens, cursor, scope, depth);
}

function rangeStart(tokens, cursor) {
  return (
    tokens[cursor.pos]?.word === '.' && tokens[cursor.pos + 1]?.word === '.'
  );
}

function methodPostfix(tokens, cursor, scope, depth) {
  const node = methodAtom(tokens, cursor, scope, depth);
  return postfix(tokens, cursor, scope, depth, node);
}

function postfix(tokens, cursor, scope, depth, node) {
  let level = depth;
  while (
    !rangeStart(tokens, cursor) &&
    ['.', '[', '(', '?'].includes(tokens[cursor.pos]?.word)
  ) {
    if (++level > 64) {
      invalid('method nesting limit');
    }
    const nested = () => methodValue(tokens, cursor, scope, level);
    const op = tokens[cursor.pos++].word;
    if (op === '?') {
      node = { kind: 'RattleTry', operand: node };
      continue;
    }
    if (op === '(') {
      node = {
        kind: 'Invoke',
        target: node,
        arguments: invocationArgs(tokens, cursor, nested),
      };
      continue;
    }
    if (op === '[') {
      const index = nested();
      node =
        index.kind === 'RattleRange'
          ? { ...index, kind: 'RattleSlice', array: node }
          : { kind: 'Index', array: node, index };
      expectToken(tokens, cursor, ']');
      continue;
    }
    node = methodMember(tokens, cursor, node, nested);
  }
  return node;
}

function methodMember(tokens, cursor, node, nested) {
  const field = tokens[cursor.pos++];
  const types = methodTypes(tokens, cursor);
  if (types) {
    const method = {
      kind: 'Method',
      receiver: node,
      name: identifier(field),
    };
    return genericItem(tokens, cursor, method, types, nested);
  }
  if (tokens[cursor.pos]?.word === '(') {
    const name = identifier(field);
    cursor.pos++;
    const args = invocationArgs(tokens, cursor, nested);
    return { kind: 'RattleInvocation', object: node, name, arguments: args };
  } else {
    const name = /^(?:0|[1-9][0-9]*)$/u.test(field?.word)
      ? field.word
      : identifier(field);
    const implicit = node.kind === 'Name' && node.name === 'self';
    return {
      kind: 'RattleProjection',
      name,
      ...(!implicit && { object: node }),
    };
  }
}

function writeGeneric({
  target,
  typeArguments,
  members = [],
  arguments: args,
}) {
  const receiver =
    target.kind === 'Method' ? `${childText(target.receiver, 12)}.` : '';
  const types = typeArguments.map(typeText).join(', ');
  const path = members.map((word) => `::${identifier({ word })}`).join('');
  const values = args ? `(${args.map(writeBody).join(', ')})` : '';
  return `${receiver}${target.name}::<${types}>${path}${values}`;
}

function writeInvocation(body) {
  const receiver = body.object ? `${childText(body.object, 12)}.` : '';
  return `${receiver}${body.name}${body.macro ? '!' : ''}(${body.arguments.map(writeBody).join(', ')})`;
}

function unaryText(body) {
  if (!['negate', 'not'].includes(body.operator)) {
    invalid('unknown unary operator');
  }
  return (body.operator === 'negate' ? '-' : '!') + childText(body.operand, 11);
}

export function writeBody(body) {
  if (body.kind === 'Binary') {
    return binaryText(body);
  }
  if (body.kind === 'RattleChoice') {
    const branch = (arm) =>
      arm.kind === 'RattleBlock' && !arm.unsafe
        ? writeBody(arm)
        : `{ ${writeLeading(arm)}${writeBody(arm)} }`;
    return `if ${writeBody(body.test)} ${branch(body.then)} else ${branch(body.otherwise)}`;
  }
  if (annotatedCasts.has(body.kind)) {
    return `${childText(body.operand, 10)} as ${typeText(body.annotation)}`;
  }
  switch (body.kind) {
    case 'RattleInferredCast':
      return `${childText(body.operand, 10)} as _`;
    case 'RattleNumericCast':
      return `${childText(body.operand, 10)} as ${body.castType}`;
    case 'RattleClosure':
      return `${closureSignature(body)} ${writeBody(body.body)}`;
    case 'RattleGenericCall':
      return writeGeneric(body);
    case 'Invoke':
      return `(${writeBody(body.target)})(${body.arguments.map(writeBody).join(', ')})`;
    case 'Unary':
      return unaryText(body);
    case 'RattleTry':
      return `${childText(body.operand, 12)}?`;
    case 'RattleUnitLiteral':
      return '()';
    case 'RattleTuple':
      return `(${body.elements.map(writeBody).join(', ')}${body.elements.length === 1 ? ',' : ''})`;
    default:
      return writeAtom(body);
  }
}

function arrayRows({ elements, closingComments }) {
  let rows = '';
  for (const element of elements) {
    if (rows) {
      rows += ', ';
    }
    const notes = writeLeading(element);
    if (notes) {
      rows += `${notes}    `;
    }
    rows += writeBody(element);
  }
  if (closingComments?.length) {
    rows +=
      (rows ? ', ' : '') + writeLeading({ leadingComments: closingComments });
  }
  return rows;
}

function writeArray(body) {
  const items =
    body.kind === 'NewArray'
      ? `${writeBody(body.fill)}; ${writeBody(body.length)}`
      : arrayRows(body);
  return `${body.growable ? 'vec!' : ''}[${items}]`;
}

function writeText(body) {
  if (body.rustCharacter) {
    return characterText(body.value);
  }
  return `"${escapeQuoted(body.value, 'rust')}"`;
}

function writeSlice(body) {
  const left = body.start ? writeBody(body.start) : '';
  const right = body.end ? writeBody(body.end) : '';
  const bounds = `${left}${body.inclusive ? '..=' : '..'}${right}`;
  return body.kind === 'RattleRange'
    ? bounds
    : `${childText(body.array, 12)}[${bounds}]`;
}

function writeAtom(body) {
  switch (body.kind) {
    case 'ArrayLiteral':
    case 'NewArray':
      return writeArray(body);
    case 'Name':
      return body.name;
    case 'RattleDeref':
      return `*${childText(body.operand, 11)}`;
    case 'RattleBorrow':
      return borrowPrefix(body.mode) + childText(body.target, 11);
    case 'Boolean':
      return body.value ? 'true' : 'false';
    case 'RattleBytes':
      return byteLiteral(body);
    case 'Text':
      return writeText(body);
    case 'RattleFloat':
    case 'RattleInteger':
      return body.value;
    case 'RattleRange':
    case 'RattleSlice':
      return writeSlice(body);
    default:
      return writeMember(body);
  }
}

function writeMember(body) {
  switch (body.kind) {
    case 'RattleBlock': {
      const items = body.body.statements.map((statement) =>
        statement.kind === 'RattleYield'
          ? writeBody(statement.expression)
          : writeMethodStatement(statement)
      );
      return `${body.unsafe ? 'unsafe ' : ''}{ ${items.join(' ')} }`;
    }
    case 'Index':
      return `${childText(body.array, 12)}[${writeBody(body.index)}]`;
    case 'RattleProjection':
      return `${body.object ? childText(body.object, 12) : 'self'}.${body.name}`;
    case 'RattleConfiguration':
      return `cfg!(${body.predicate})`;
    case 'RattleInvocation':
      return writeInvocation(body);
    case 'RattleConstruction': {
      const fields = body.fields.map((field) => {
        const { name, value, shorthand, expression } = field;
        return (
          writeLeading(field) +
          (shorthand && name === value
            ? name
            : `${name}: ${expression ? writeBody(expression) : value}`)
        );
      });
      return `${body.name} { ${fields.join(', ')} }`;
    }
    default:
      invalid('unexpected associated expression');
  }
}

export function readInitializers(tokens, scope) {
  const fields = [];
  const names = new Set();
  const cursor = { pos: 0 };
  while (cursor.pos < tokens.length) {
    const name = identifier(tokens[cursor.pos++]);
    if (names.has(name)) {
      invalid('duplicate initializer');
    }
    names.add(name);
    const field = { kind: 'RattleInitializer', name };
    attachLeading(field, tokens[cursor.pos - 1]);
    if (tokens[cursor.pos]?.word !== ':') {
      if (!scope.has(name)) {
        invalid('unknown shorthand initializer');
      }
      field.shorthand = true;
      field.value = name;
    } else {
      cursor.pos++;
      const start = cursor.pos;
      const expression = methodValue(tokens, cursor, scope);
      const value = tokens[start].word;
      if (
        cursor.pos === start + 1 &&
        (scope.has(value) || /^[0-9]+$/u.test(value))
      ) {
        field.value = value;
      } else {
        field.expression = expression;
      }
    }
    fields.push(field);
    if (cursor.pos < tokens.length) {
      expectToken(tokens, cursor, ',');
    }
  }
  return fields;
}

// Constructors have a grouped field list. All postfix operations still
// apply to the resulting value, just as they do after a function call.
export function resultValue(source, tokens, cursor, scope, constructorFields) {
  const start = cursor.pos;
  const borrowed = tokens[start]?.word === '&';
  const mode = borrowed ? readBorrow(tokens, cursor) : undefined;
  const body = tokens[cursor.pos + 1];
  if (body?.word !== '{' || body.end <= body.start + 1) {
    cursor.pos = start;
    return methodValue(tokens, cursor, scope);
  }
  const node = {
    kind: 'RattleConstruction',
    name: identifier(tokens[cursor.pos]),
    fields: constructorFields(source, body, scope),
  };
  cursor.pos += 2;
  const target = postfix(tokens, cursor, scope, 0, node);
  return borrowed ? { kind: 'RattleBorrow', mode, target } : target;
}
