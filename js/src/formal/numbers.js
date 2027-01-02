// Real numbers and the two divisions of the meta language. The operator
// "divide" is integer division (it truncates), "realDivide" is true division
// and gives a real. What a language's `/` means depends on the language:
// true division in the languages below, and in the others integer division
// of two integers and true division as soon as one operand is real.
import { floorDivision, floorModulo } from '../meta/integer-arithmetic.js';
import { decimalIntegerValue, number, numberType } from '../meta/tree.js';

// Compare exact decimals without expanding an exponent. Fractional padding
// and a shift of the point do not change the value that the writer emits.
function decimalKey(text) {
  const [mantissa, exponent = '0'] = text.split(/[eE]/u);
  const [whole, fraction = ''] = mantissa.split('.');
  const digits = whole + fraction;
  const first = digits.search(/[1-9]/u);
  if (first < 0) {
    return '0';
  }
  let end = digits.length;
  while (digits[end - 1] === '0') {
    end--;
  }
  return [
    digits.slice(first, end),
    whole.length - first + Number(exponent),
  ].join('e');
}

// A number as written: 1.5, 2.0 and 1e3 are reals, 7 is an integer.
export function numberLiteral(written, language, suffix) {
  if (language === 'rattle') {
    const width = suffix ? { rattleSuffix: suffix } : {};
    if (suffix === 'f32' || suffix === 'f64' || /[.eE]/u.test(written)) {
      // An f64 approximation can cross an f32 rounding boundary, including
      // for unsuffixed literals whose width comes from the surrounding type.
      const value = Number(written);
      const digits = written.split(/[eE]/u, 1)[0].replace('.', '');
      return {
        ...number(value),
        type: 'real',
        ...width,
        ...(digits.length > 15 &&
          decimalKey(written) !== decimalKey(String(value)) && {
            rattleDecimal: written,
          }),
      };
    }
    return { ...number(decimalIntegerValue(written)), ...width };
  }
  if (/[.eE]/.test(written)) {
    return { ...number(Number(written)), type: 'real' };
  }
  // Keep the token spelling for source-sensitive rules such as C++
  // throw typing. Convert only after excluding real literals.
  if (['c', 'cpp', 'objc'].includes(language) && /^0\d+$/u.test(written)) {
    const digits = written.replace(/^0+/u, '') || '0';
    if (!/^[0-7]{1,22}$/u.test(digits)) {
      throw new SyntaxError('Unsupported C octal integer');
    }
    const value = BigInt(`0o${digits}`);
    if (value > 0xffff_ffff_ffff_ffffn) {
      throw new SyntaxError('Unsupported C octal integer');
    }
    return number(decimalIntegerValue(String(value)));
  }
  const exactIntegers = ['python', 'c', 'cpp', 'objc'].includes(language);
  return number(exactIntegers ? decimalIntegerValue(written) : Number(written));
}

export function negateLiteral(value) {
  if (typeof value === 'number') {
    return -value;
  }
  return value.startsWith('-') ? value.slice(1) : `-${value}`;
}

const sharedBinaryLevels = [
  { or: ['||', 'or'] },
  { and: ['&&', 'and'] },
  { equal: ['==', '==='], notEqual: ['!=', '!==', '~='] },
  { less: ['<'], lessOrEqual: ['<='], greater: ['>'], greaterOrEqual: ['>='] },
  { add: ['+', '..'], subtract: ['-'] },
  { multiply: ['*'], divide: ['/', '//'], remainder: ['%'] },
];

// OpenGML assigns each of these arithmetic operators its own precedence.
const gmlArithmetic = [
  { add: ['+'] },
  { subtract: ['-'] },
  { remainder: ['%', 'mod'] },
  { divide: ['div'] },
  { multiply: ['*'] },
  { realDivide: ['/'] },
];

export const gmlPrecedenceStep = 0.25;

export function gmlPrecedence(operator) {
  const spelling = { modulo: 'remainder', floorDivide: 'divide' };
  const index = gmlArithmetic.findIndex((level) =>
    Object.hasOwn(level, spelling[operator] ?? operator)
  );
  return index < 0 ? undefined : 5 + index * gmlPrecedenceStep;
}

export function binaryLevels(syntax) {
  if (syntax.id === 'gml') {
    return [...sharedBinaryLevels.slice(0, 4), ...gmlArithmetic];
  }
  if (['cpp', 'rattle', 'rust'].includes(syntax.id)) {
    const shifts =
      syntax.id === 'cpp'
        ? { stream: ['<<'], rightShift: ['>>'] }
        : { bitShiftLeft: ['<<'], bitShiftRight: ['>>'] };
    return [
      ...sharedBinaryLevels.slice(0, 4),
      ...(syntax.id === 'cpp'
        ? []
        : [{ bitOr: ['|'] }, { bitXor: ['^'] }, { bitAnd: ['&'] }]),
      shifts,
      ...sharedBinaryLevels.slice(4),
    ];
  }
  return sharedBinaryLevels;
}

const trueDivision = new Set([
  'javascript',
  'typescript',
  'python',
  'lua',
  'php',
  'perl',
  'julia',
  'r',
  'groovy',
  'matlab',
  'pascal',
  'nim',
  'dart',
  'vb',
  'gml',
  'crystal',
  'elixir',
]);

// Whether `/` of two integers gives a real (Python 2 divides integers).
export const slashIsReal = (syntax) =>
  trueDivision.has(syntax.id) &&
  !(syntax.id === 'python' && syntax.version === '2');

// The meta operator a language's `/` stands for.
export const slashOperator = (syntax) =>
  slashIsReal(syntax)
    ? 'realDivide'
    : floorDivision(syntax.id)
      ? 'floorDivide'
      : 'divide';

export function arithmeticOperator(syntax, surface, operator) {
  if (operator === 'divide') {
    return surface === '/'
      ? slashOperator(syntax)
      : floorDivision(syntax.id)
        ? 'floorDivide'
        : 'divide';
  }
  return operator === 'remainder' && floorModulo(syntax.id)
    ? 'modulo'
    : operator;
}

// How a language turns an integer into a real: `{}` stands for the integer.
const casts = {
  c: '(double) {}',
  cpp: '(double) {}',
  objc: '(double) {}',
  csharp: '(double) {}',
  java: '(double) {}',
  d: 'cast(double) {}',
  kotlin: '{}.toDouble()',
  scala: '{}.toDouble',
  ruby: '{}.to_f',
  fortran: 'real({}, 8)',
  python: 'float({})',
  go: 'float64({})',
  rust: '{} as f64',
  rattle: '{} as f64',
  kova: 'f64({})',
  blood: '{}.to_f64()',
  swift: 'Double({})',
  zig: '@as(f64, @floatFromInt({}))',
  ada: 'Long_Float ({})',
  lean: 'Float.ofInt {}',
  rocq: 'real_of_integer {}',
  nim: 'float({})',
  dart: '{}.toDouble()',
};

// Languages that never mix integers and reals in one operation.
const strict = new Set([
  'go',
  'rust',
  'rattle',
  'blood',
  'kova',
  'swift',
  'zig',
  'ada',
  'lean',
  'nim',
  'rocq',
]);
// Languages whose variables take the type of their first value, so a real
// variable starts from a real.
const typedByValue = new Set([...strict, 'kotlin', 'dart']);

// How each typed language spells the meta type "real".
export const realTypes = {
  typescript: 'number',
  python: 'float',
  ruby: 'Float',
  lua: 'number',
  php: 'float',
  c: 'double',
  cpp: 'double',
  csharp: 'double',
  java: 'double',
  go: 'float64',
  rust: 'f64',
  rattle: 'f64',
  kova: 'f64',
  blood: 'f64',
  kotlin: 'Double',
  swift: 'Double',
  dart: 'double',
  scala: 'Double',
  julia: 'Float64',
  r: 'numeric',
  groovy: 'double',
  objc: 'double',
  nim: 'float',
  d: 'double',
  pascal: 'Double',
  fortran: 'real(8)',
  ada: 'Long_Float',
  vb: 'Double',
  matlab: 'double',
  zig: 'f64',
  lean: 'Float',
  rocq: 'float',
};

const arithmetic = new Set([
  'add',
  'subtract',
  'multiply',
  'divide',
  'floorDivide',
  'realDivide',
  'remainder',
  'modulo',
]);
export const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
]);

// Consecutive operators at this level belong to the same chain.
// Parenthesized operands enter a fresh binary expression.
export function binaryFlags(syntax, meaning, spelling, previous) {
  if (meaning === 'floorDivide' && spelling === '/') {
    return { slashDivision: true };
  }
  if (syntax.id === 'rattle' && comparisons.has(previous)) {
    return { rattleChain: true };
  }
}

// The written form of a real literal: 2 is written 2.0, so it stays real.
export function realText(value) {
  if (Object.is(value, -0)) {
    return '-0.0';
  }
  if (
    typeof value === 'string' ||
    (Number.isInteger(value) && Math.abs(value) < 1e21)
  ) {
    return `${value}.0`;
  }
  return String(value);
}

// Whether a meta expression is a real.
export const isReal = (expression) =>
  expression?.type === 'real' ||
  (expression?.kind === 'Number' && numberType(expression) === 'real');

// A number the writer adds, such as the 0 of `let t;`, has no type yet.
const isInteger = (expression) =>
  !isReal(expression) &&
  (expression.type === 'integer' ||
    (expression.kind === 'Number' && expression.type === undefined));

// The integer operand as a real: a literal becomes a real literal, another
// expression is converted.
const asReal = (operand) =>
  operand.kind === 'Number'
    ? { ...operand, type: 'real' }
    : { kind: 'ToReal', operand, type: 'real' };

// Which operands of a binary operation a language must write as reals:
// both integer operands of a true division (only the left one where one
// real operand is enough), and in strict languages every integer operand
// that meets a real.
function convertedSides(expression, syntax) {
  const { operator, left, right } = expression;
  const id = syntax.id;
  // Native Rattle already expresses its own promotions. Portable inference
  // can mistake a user-defined type or an indexed element for an integer.
  if (
    id === 'rattle' &&
    (syntax.preserveBorrows ||
      [left, right].some((n) => n?.rattleSuffix || n?.rattleIndex))
  ) {
    return [false, false];
  }
  if (operator === 'realDivide' && !slashIsReal(syntax)) {
    if (strict.has(id)) {
      return [isInteger(left), isInteger(right)];
    }
    return [isInteger(left) && isInteger(right), false];
  }
  const mixed =
    (arithmetic.has(operator) || comparisons.has(operator)) &&
    (isReal(left) || isReal(right));
  if (strict.has(id) && mixed) {
    return [isInteger(left), isInteger(right)];
  }
  return [false, false];
}

// A binary operation with the operands the language needs as reals marked.
export function withRealOperands(expression, syntax) {
  if (!casts[syntax.id]) {
    return expression;
  }
  const [left, right] = convertedSides(expression, syntax);
  if (!left && !right) {
    return expression;
  }
  return {
    ...expression,
    left: left ? asReal(expression.left) : expression.left,
    right: right ? asReal(expression.right) : expression.right,
  };
}

// Go may fuse multiplication with a later addition, even across a
// statement boundary. A float64 conversion requires the product to round.
export const roundGoProduct = (expression, syntax) =>
  syntax.id === 'go' &&
  expression.kind === 'Binary' &&
  expression.operator === 'multiply' &&
  isReal(expression);

// D can evaluate constant operands and intermediate expressions at a higher
// precision than double. Pass these operands through a double ABI boundary.
const binary64Kinds = new Set(['Number', 'Unary', 'Binary', 'ToReal']);
const binary64Operand = (operand) =>
  binary64Kinds.has(operand.kind) && isReal(operand);

export function needsBinary64Operands(expression, syntax) {
  return (
    syntax.id === 'd' &&
    expression.kind === 'Binary' &&
    (arithmetic.has(expression.operator) ||
      comparisons.has(expression.operator) ||
      expression.operator === 'power') &&
    (binary64Operand(expression.left) || binary64Operand(expression.right))
  );
}

function binary64Operands(expression, syntax) {
  if (syntax.id !== 'd' || expression.kind !== 'Binary') {
    return expression;
  }
  const converted = withRealOperands(expression, syntax);
  if (!needsBinary64Operands(converted, syntax)) {
    return converted;
  }
  const materialize = (operand) =>
    binary64Operand(operand)
      ? { kind: 'Binary64Operand', operand, type: 'real' }
      : operand;
  return {
    ...converted,
    left: materialize(converted.left),
    right: materialize(converted.right),
  };
}

// The first value of a real variable: an integer literal is written as a
// real literal, and another integer expression is converted where the
// language would otherwise give the variable an integer type.
export function realValue(value, type, syntax) {
  if (type !== 'real' || !value || !isInteger(value)) {
    return value;
  }
  return value.kind === 'Number' || typedByValue.has(syntax.id)
    ? asReal(value)
    : value;
}

// `{}` filled with the converted expression; an expression before a suffix
// or after a prefix word is kept whole with parentheses.
export function castText(syntax, written, atomic) {
  const template = casts[syntax.id];
  const tight = template.startsWith('{}') || template.endsWith(' {}');
  return template.replace('{}', tight ? atomic() : written());
}

// Real emitting for the shared emitter: types, literals, conversions.
export const withReals = (Base) =>
  class RealEmitter extends Base {
    type(meta) {
      if (meta === 'real' && this.syntax.types) {
        return realTypes[this.syntax.id] ?? super.type('integer');
      }
      return super.type(meta);
    }

    expression(expression, parent = 0) {
      if (expression.kind === 'ToReal') {
        return this.toReal(expression.operand, parent);
      }
      if (expression.kind === 'Binary64Operand') {
        return this.materializeBinary64(expression.operand);
      }
      return super.expression(
        binary64Operands(expression, this.syntax),
        parent
      );
    }

    number(expression, parent) {
      const { value } = expression;
      const negativeZero = Object.is(value, -0);
      // Even with a single number type, dropping .0 can turn a real
      // while loop into an integer range when the program is read back.
      if (expression.type !== 'real') {
        return super.number(expression, parent);
      }
      let written = realText(value);
      if (this.syntax.id === 'fortran') {
        written = /e/.test(written)
          ? written.replace('e', 'd')
          : `${written}d0`;
      }
      // Ada reads 1e+21 as an integer: a real has a point before the exponent.
      if (this.syntax.id === 'ada' && /^-?\d+e/.test(written)) {
        written = written.replace('e', '.0e');
      }
      return (value < 0 || negativeZero) && parent > 6
        ? `(${written})`
        : written;
    }

    toReal(operand, parent) {
      const written = castText(
        this.syntax,
        () => this.expression(operand),
        () => this.expression(operand, 8)
      );
      // Rust reads `a as f64 < b` as the start of a generic type.
      return (this.syntax.id === 'rust' && parent === 4) ||
        (this.syntax.id === 'lean' && parent > 6)
        ? `(${written})`
        : written;
    }

    binary(expression, parent) {
      return super.binary(withRealOperands(expression, this.syntax), parent);
    }
  };
