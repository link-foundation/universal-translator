// Nullable SQL operations have their own value and truth contracts.
export const sqlBinaryOperators = new Set([
  'add',
  'subtract',
  'multiply',
  'divide',
  'realDivide',
  'remainder',
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
  'and',
  'or',
  'is',
  'isNot',
]);
export const sqlUnaryOperators = new Set([
  'not',
  'negate',
  'isTrue',
  'isFalse',
  'isNotTrue',
  'isNotFalse',
]);

// SQLite's headerless list mode writes a single text column followed by LF.
// The shell may escape ASCII controls other than tabs and line feeds.
export function sqlPrintedLiteral(statement) {
  const { kind, value, newline } = statement;
  if (
    kind !== 'Print' ||
    newline !== true ||
    value?.kind !== 'Text' ||
    typeof value.value !== 'string'
  ) {
    return undefined;
  }
  for (const character of value.value) {
    const code = character.codePointAt(0);
    if (
      (code < 32 && character !== '\n' && character !== '\t') ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return undefined;
    }
  }
  return value.value;
}
