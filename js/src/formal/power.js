import { librarySpellings } from '../meta/ontology.js';

// Carets denote exponentiation only in these grammars. D uses two
// carets, keeping a single caret distinct from exponentiation.
const caret = new Set(['lua', 'julia', 'r', 'matlab', 'vb']);
const stars = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'php',
  'perl',
  'crystal',
  'elixir',
  'groovy',
  'fortran',
  'ada',
  'bash',
]);

export function powerSymbol(id) {
  return id === 'd'
    ? '^^'
    : caret.has(id)
      ? '^'
      : stars.has(id)
        ? '**'
        : undefined;
}

export const leftPower = (id) => id === 'matlab' || id === 'vb';

const dependencies = new Map(
  Object.entries({
    c: 'math.h',
    objc: 'math.h',
    cpp: 'cmath',
    csharp: 'System',
    go: 'math',
    swift: 'Foundation',
    dart: 'dart:math',
    nim: 'std/math',
    pascal: 'Math',
  })
);

function libraryPower(emitter, { left, right }) {
  const id = emitter.syntax.id;
  const [callee] = librarySpellings('library-power', 'call', id);
  if (!callee) {
    throw new Error(`Exponentiation is not supported in ${id}`);
  }
  const dependency = dependencies.get(id);
  if (dependency) {
    emitter.uses.add(dependency);
  }
  const operand = (item) =>
    emitter.expression(
      item.type === 'integer' &&
        ['go', 'kotlin', 'swift', 'nim', 'zig', 'blood', 'kova'].includes(id)
        ? { kind: 'ToReal', operand: item, type: 'real' }
        : item
    );
  const prefix = id === 'zig' ? 'f64, ' : '';
  return `${callee}(${prefix}${operand(left)}, ${operand(right)})`;
}

function rustPower(emitter, expression) {
  const { left, right } = expression;
  if (
    expression.type !== 'real' &&
    right.kind === 'Number' &&
    Number(right.value) > 0xffffffff
  ) {
    throw new Error('Rust integer exponents must fit u32');
  }
  // Rust casts bind more tightly than infix arithmetic.
  const castOperand = (value) =>
    emitter.expression(value, value.kind === 'Binary' ? 9 : 0);
  if (expression.type === 'real') {
    return `(${castOperand(left)} as f64).powf(${castOperand(right)} as f64)`;
  }
  return `(${castOperand(left)} as i64).pow(${castOperand(right)} as u32)`;
}

export function writePower(emitter, expression, parent) {
  const { left, right } = expression;
  if (emitter.id === 'rust') {
    return rustPower(emitter, expression);
  }
  const symbol = powerSymbol(emitter.syntax.id);
  if (
    !symbol ||
    (emitter.id === 'javascript' && emitter.syntax.version === 'es5')
  ) {
    return libraryPower(emitter, expression);
  }
  // Keep both nested operands explicit for left-associative grammars
  // and Ada, where an unparenthesized chain is invalid.
  const rightLevel = leftPower(emitter.id) || emitter.id === 'ada' ? 9 : 8;
  // An integer base and exponent would truncate negative powers in Fortran.
  const base =
    emitter.id === 'fortran' &&
    expression.type === 'real' &&
    left.type === 'integer' &&
    right.type === 'integer'
      ? { kind: 'ToReal', operand: left, type: 'real' }
      : left;
  const result = `${emitter.expression(base, 9)} ${symbol} ${emitter.expression(right, rightLevel)}`;
  // A command such as puts (a ** b) ** c can parse as a call followed
  // by exponentiation. Keep its entire argument inside the parentheses.
  const command =
    parent === 0 &&
    ['ruby', 'crystal'].includes(emitter.id) &&
    result.startsWith('(');
  return parent > 8 || command ? `(${result})` : result;
}
