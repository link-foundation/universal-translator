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

export function writePower(emitter, expression, parent) {
  const { left, right } = expression;
  if (emitter.id === 'rust') {
    // Rust casts bind more tightly than infix arithmetic.
    const castOperand = (value) =>
      emitter.expression(value, value.kind === 'Binary' ? 9 : 0);
    if (expression.type === 'real') {
      return `(${castOperand(left)} as f64).powf(${castOperand(right)} as f64)`;
    }
    return `(${castOperand(left)} as i64).pow(${castOperand(right)} as u32)`;
  }
  const symbol = powerSymbol(emitter.id);
  if (!symbol) {
    throw new Error(`Exponentiation is not supported in ${emitter.id}`);
  }
  if (emitter.id === 'javascript' && emitter.syntax.version === 'es5') {
    return `Math.pow(${emitter.expression(left)}, ${emitter.expression(right)})`;
  }
  // Keep both nested operands explicit for left-associative grammars
  // and Ada, where an unparenthesized chain is invalid.
  const rightLevel = leftPower(emitter.id) || emitter.id === 'ada' ? 9 : 8;
  const result = `${emitter.expression(left, 9)} ${symbol} ${emitter.expression(right, rightLevel)}`;
  // A command such as puts (a ** b) ** c can parse as a call followed
  // by exponentiation. Keep its entire argument inside the parentheses.
  const command =
    parent === 0 &&
    ['ruby', 'crystal'].includes(emitter.id) &&
    result.startsWith('(');
  return parent > 8 || command ? `(${result})` : result;
}
