import { node } from '../../meta/tree.js';
import { offset } from '../arrays.js';
import { SyntaxError } from '../lexer.js';

export const adaTypes = new Map([
  ['integer_array', 'array'],
  ['real_array', 'array<real>'],
  ['text_array', 'array<text>'],
  ['long_float', 'real'],
]);
export const arrayTypes = new Map([
  ['array', ['array', 'Integer_Array']],
  ['array<integer>', ['array', 'Integer_Array']],
  ['array<real>', ['real_array', 'Real_Array']],
  ['array<text>', ['text_array', 'Text_Array']],
]);

export function vectorPackage(parser, [type, owner, item, array]) {
  if (!parser.commonLibrary) {
    throw new SyntaxError('Missing Common_Library', parser.peek().line);
  }
  for (const token of [
    'package',
    owner,
    'is',
    'new',
    'Common_Library',
    '.',
    'Growing_Arrays',
    '(',
    item,
    ',',
    array,
    ')',
    ';',
  ]) {
    parser.expect(token);
  }
  parser.vectorTypes ??= new Map();
  parser.vectorTypes.set(owner.toLowerCase(), type);
}

export function localArray(parser, name) {
  parser.accept('constant');
  const arrayType = parser.expectName().toLowerCase();
  const type = parser.vectorTypes?.get(arrayType);
  if (type) {
    for (const token of ['.', 'Vector', ':=', arrayType, '.', 'Create', '(']) {
      parser.expect(token);
    }
    const value = parser.expression();
    parser.expect(')');
    return node('Declaration', { name, type, value, growing: true });
  }
  const length = parser.is('(') ? arrayConstraint(parser) : undefined;
  parser.expect(':=');
  return node('Declaration', {
    name,
    type: adaTypes.get(arrayType) ?? 'array',
    value: length ? parser.aggregate(length) : parser.expression(),
  });
}

// Recover a single owned array only when the pool, access type, allocator
// and renaming all agree. An arbitrary pointer alias is not a declaration.
export function poolArray(parser, pool) {
  if (!parser.localPool) {
    throw new SyntaxError('Missing System.Pool_Local', parser.peek().line);
  }
  const expect = (...tokens) => tokens.forEach((token) => parser.expect(token));
  expect('system', '.', 'pool_local', '.', 'unbounded_reclaim_pool', ';');
  parser.skipLines();
  parser.expect('type');
  const pointer = parser.expectName();
  expect('is', 'access');
  const array = parser.expectName();
  const type = adaTypes.get(array.toLowerCase());
  if (!arrayTypes.has(type)) {
    throw new SyntaxError('Expected an Ada array type', parser.peek().line);
  }
  parser.expect(';');
  parser.skipLines();
  expect('for', pointer, "'", 'storage_pool', 'use', pool, ';');
  parser.skipLines();
  const name = parser.expectName();
  expect(':', array, 'renames', pointer, "'", '(', 'new', array, "'", '[');
  const length = arrayLength(parser);
  parser.expect('=>');
  const fill = parser.expression();
  expect(']', ')', '.', 'all');
  return node('Declaration', {
    name,
    type,
    value: node('NewArray', { length, fill }),
  });
}

function arrayConstraint(parser) {
  parser.expect('(');
  const length = arrayLength(parser);
  parser.expect(')');
  return length;
}

// The meta language indexes arrays from zero. Do not silently shift
// the declared range while leaving element accesses unchanged.
function arrayLength(parser) {
  const first = parser.next();
  if (first.type !== 'number' || first.value !== '0') {
    throw new SyntaxError('Ada array indices must start at zero', first.line);
  }
  parser.expect('..');
  return offset(parser.expression(), 1);
}

// Read the initializers of objects whose types the portable ontology knows.
export function objectDeclaration(parser, items) {
  let end = 0;
  while (parser.peek(end).type === 'name' && parser.is(',', end + 1)) {
    end += 2;
  }
  const mutable = !parser.is('constant', end + 2);
  const typeOffset = end + (mutable ? 2 : 3);
  const type = parser.typeOf(parser.peek(typeOffset).value);
  const bounded = arrayTypes.has(type) && parser.is('(', typeOffset + 1);
  if (
    parser.peek(end).type !== 'name' ||
    !parser.is(':', end + 1) ||
    !type ||
    (!bounded && !parser.is(':=', typeOffset + 1))
  ) {
    parser.skipDeclaration();
    return;
  }
  const names = [];
  for (let index = 0; index <= end; index += 2) {
    names.push(parser.peek(index).value);
  }
  parser.position += typeOffset + 1;
  const length = bounded ? arrayConstraint(parser) : undefined;
  if (!parser.accept(':=')) {
    parser.expect(';');
    return;
  }
  const value = bounded ? parser.aggregate(length) : parser.expression();
  parser.expect(';');
  for (const name of names) {
    items.push(node('Declaration', { name, type, value, mutable }));
  }
}
