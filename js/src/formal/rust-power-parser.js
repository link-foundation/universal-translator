// The unary reader already consumed width casts. Inspect the token spans
// before treating a method with a common name as a primitive operation.
import { SyntaxError } from './lexer.js';
import { node } from '../meta/tree.js';

function grouped(tokens, start, end) {
  if (tokens[start].value !== '(') {
    return false;
  }
  let depth = 0;
  for (let i = start; i < end; i++) {
    if (tokens[i].type !== 'symbol') {
      continue;
    }
    if (tokens[i].value === '(') {
      depth++;
    }
    if (tokens[i].value === ')' && --depth === 0) {
      return i === end - 1;
    }
  }
  return false;
}

function cast(tokens, start, end, value, type) {
  if (
    end - start < 5 ||
    tokens[start].value !== '(' ||
    tokens[end - 1].value !== ')' ||
    tokens[end - 3].value !== 'as' ||
    tokens[end - 2].value !== type
  ) {
    return false;
  }
  if (
    ['Text', 'Boolean', 'ArrayLiteral', 'NamedArgument'].includes(value.kind)
  ) {
    return false;
  }
  // In a + b as f64 only b is converted. A compound infix operand
  // must be parenthesized before the cast.
  return (
    value.kind !== 'Binary' ||
    value.operator === 'power' ||
    grouped(tokens, start + 1, end - 3)
  );
}

function unsignedExponent(value) {
  return (
    value.kind === 'Number' &&
    value.type !== 'real' &&
    Number.isInteger(value.value) &&
    value.value >= 0 &&
    value.value <= 0xffffffff
  );
}

function rustPowerCall(parser) {
  return (
    (parser.syntax.family ?? parser.syntax.id) === 'rust' &&
    parser.is('.') &&
    parser.is('(', 2) &&
    (parser.is('pow', 1) || parser.is('powf', 1))
  );
}
export function rustPower(parser, start, end, left) {
  if (!rustPowerCall(parser)) {
    return;
  }
  const { tokens } = parser;
  if (
    end - start < 5 ||
    tokens[start].value !== '(' ||
    tokens[end - 3].value !== 'as'
  ) {
    return;
  }
  const real = parser.is('powf', 1);
  const line = parser.next().line;
  parser.next();
  const argStart = parser.position;
  const args = parser.callArguments();
  const [right] = args;
  if (
    args.length !== 1 ||
    !cast(tokens, start, end, left, real ? 'f64' : 'i64') ||
    !cast(tokens, argStart, parser.position, right, real ? 'f64' : 'u32') ||
    (!real && (left.type === 'real' || !unsignedExponent(right)))
  ) {
    throw new SyntaxError('Invalid Rust power operands or casts', line);
  }
  return node('Binary', { operator: 'power', left, right });
}
