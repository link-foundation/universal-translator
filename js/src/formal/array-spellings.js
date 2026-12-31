// How the shared emitter writes arrays of integers in each language: the
// literal, the array of n equal values, an element, the length, the type
// and, where an array is declared differently from other values (C, C++,
// Perl), the declaration. Languages without a filled array constructor get
// the array and a fill loop from expandArrayFills (arrays.js) instead, and
// languages that count from 1 add 1 to every index here.
//
// Small C arrays expose their length through sizeof. The storage and
// length passes carry counts for heap buffers and array parameters.

import { sourceOrigin } from '../translation/source-origins.js';
import { realText, realValue } from './numbers.js';
import {
  computedArray,
  cRealElements,
  goFillFunction,
  kotlinTextFill,
  offset,
} from './arrays.js';

const realArray = 'array<real>';
const sharedNumber = new Set([
  'javascript',
  'typescript',
  'lua',
  'matlab',
  'gml',
]);

function crystalInteger(emitter, value) {
  const written = emitter.expression(value);
  if (value.kind === 'Number' && written.endsWith('_i64')) {
    return written;
  }
  return /^-?\d+$/u.test(written) ? `${written}_i64` : `Int64.new(${written})`;
}

export function arrayValue(emitter, value, type) {
  // Crystal infers Int32 for small literals. Use the same element type as
  // [] of Int64 when a caller passes an empty array to the same function.
  if (
    emitter.syntax.id === 'crystal' &&
    type !== realArray &&
    value.type === 'integer'
  ) {
    return crystalInteger(emitter, value);
  }
  if (
    emitter.id === 'python' &&
    value.kind === 'Number' &&
    sourceOrigin(value)?.pythonInteger
  ) {
    return emitter.expression({ ...value, type: 'integer' });
  }
  if (type === 'array<text>' && emitter.id === 'rust') {
    return emitter.expression(emitter.owned(value));
  }
  if (
    type === realArray &&
    value.kind === 'Number' &&
    sharedNumber.has(emitter.id)
  ) {
    return realText(value.value);
  }
  return emitter.expression(
    realValue(value, type === realArray ? 'real' : undefined, emitter.syntax)
  );
}

// Each language's spellings. `literal(elements, type)` and `create(length, fill)`
// receive written code; `length(array)` receives the written array name and
// returns code that binds like a unary operation or tighter, unless
// `loose` says it needs parentheses as an operand.
const spellings = {
  javascript: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `new Array(${length}).fill(${fill})`,
    length: (array) => `${array}.length`,
  },
  gml: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `array_create(${length}, ${fill})`,
    length: (array) => `array_length(${array})`,
  },
  python: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `[${fill}] * ${length}`,
    createParent: 7,
    length: (array) => `len(${array})`,
  },
  blood: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) =>
      `Vec.filled(${/^\d+$/u.test(length) ? length : `(${length}).to_u64()`}, ${fill})`,
    length: (array) => `${array}.len().to_i64()`,
    index: (index) => `(${index}).to_u64()`,
  },
  kova: {
    literal: (elements) =>
      elements ? `List<i64>.from([${elements}])` : 'List<i64>.new()',
    create: (length, fill) => `List<i64>.filled(usize(${length}), ${fill})`,
    length: (array) => `i64(${array}.len())`,
    index: (index) => `usize(${index})`,
  },
  elixir: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `List.duplicate(${fill}, ${length})`,
    length: (array) => `length(${array})`,
  },
  crystal: {
    literal(elements, type) {
      if (elements) {
        return `[${elements}]`;
      }
      if (type === realArray) {
        return '[] of Float64';
      }
      return type === 'array<text>' ? '[] of String' : '[] of Int64';
    },
    create: (length, fill) => `Array.new(${length}, ${fill})`,
    length: (array) => `${array}.size`,
  },
  ruby: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `Array.new(${length}, ${fill})`,
    length: (array) => `${array}.length`,
  },
  lua: {
    literal: (elements) => `{${elements}}`,
    length: (array) => `#${array}`,
  },
  php: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `array_fill(0, ${length}, ${fill})`,
    length: (array) => `count(${array})`,
  },
  c: {
    literal: (elements) => `{${elements}}`,
    length: (array) => `(int) (sizeof ${array} / sizeof ${array}[0])`,
    loose: true,
  },
  cpp: {
    literal: (elements) => `{${elements}}`,
    length: (array) => `(int) ${array}.size()`,
    loose: true,
  },
  csharp: {
    literal: (elements) => `{${elements}}`,
    create: (length, fill, emitter) =>
      `new ${emitter.syntax.types.integer}[${length}]`,
    length: (array) => `${array}.Length`,
  },
  java: {
    literal: (elements) => `{${elements}}`,
    create: (length, fill, emitter) =>
      `new ${emitter.syntax.types.integer}[${length}]`,
    length: (array) => `${array}.length`,
  },
  go: {
    literal: (elements) => `[]int{${elements}}`,
    length: (array) => `len(${array})`,
  },
  rust: {
    literal: (elements) => `vec![${elements}]`,
    create: (length, fill) => `vec![${fill}; ${length} as usize]`,
    lengthParent: 8,
    index: (index) => `${index} as usize`,
    indexParent: 8,
    length: (array) => `${array}.len() as i64`,
    loose: true,
  },
  kotlin: {
    literal: (elements, type, emitter) =>
      `${emitter.syntax.types.integer.toLowerCase()}ArrayOf(${elements})`,
    create: (length, fill, emitter) =>
      `${emitter.syntax.types.integer}Array(${length}) { ${fill} }`,
    length: (array) => `${array}.size`,
  },
  swift: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `[Int](repeating: ${fill}, count: ${length})`,
    length: (array) => `${array}.count`,
  },
  perl: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `[(${fill}) x ${length}]`,
    lengthParent: 7,
    open: '->[',
    length: (array) => `scalar(@{${array}})`,
  },
  dart: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `List.filled(${length}, ${fill}, growable: true)`,
    length: (array) => `${array}.length`,
  },
  scala: {
    literal: (elements) => `Array(${elements})`,
    create: (length, fill) => `Array.fill(${length}.toInt)(${fill})`,
    lengthParent: 8,
    index: (index) => `${index}.toInt`,
    indexParent: 8,
    open: '(',
    close: ')',
    length: (array) => `${array}.length`,
  },
  julia: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `fill(${fill}, ${length})`,
    length: (array) => `length(${array})`,
  },
  r: {
    literal: (elements) => `c(${elements})`,
    create: (length, fill) => `rep(${fill}, ${length})`,
    length: (array) => `length(${array})`,
  },
  groovy: {
    literal: (elements) => `[${elements}]`,
    create: (length, fill) => `[${fill}] * ${length}`,
    createParent: 7,
    length: (array) => `${array}.size()`,
  },
  nim: {
    literal: (elements) => `@[${elements}]`,
    create: (length, fill) => `newSeqWith(${length}, ${fill})`,
    uses: 'sequtils',
    length: (array) => `${array}.len`,
  },
  d: {
    literal: (elements) => `[${elements}]`,
    create: (length) => `new long[${length}]`,
    length: (array) => `cast(long) ${array}.length`,
    loose: true,
  },
};
spellings.typescript = spellings.javascript;
spellings.pascal = {
  literal: (elements) => `[${elements}]`,
  length: (array) => `Length(${array})`,
};
spellings.vb = {
  literal: (elements) => `{${elements}}`,
  open: '(',
  close: ')',
  length: (array) => `${array}.Length`,
};
// Bash writes array literals as words (dialects/bash.js).
spellings.bash = {
  length: (array) => `\${#${array}[@]}`,
};
spellings.ada = {
  open: ' (',
  close: ')',
  length: (array) => `${array}'Length`,
};
spellings.zig = {
  literal: (elements) => (elements ? `.{ ${elements} }` : '.{}'),
  index: (index) => `@intCast(${index})`,
  length: (array) => `@as(i64, @intCast(${array}.len))`,
};
spellings.fortran = {
  literal: (elements) => `[${elements}]`,
  create: (length, fill) => `spread(${fill}, 1, ${length})`,
  open: '(',
  close: ')',
  length: (array) => `size(${array}, kind=8)`,
};
spellings.matlab = {
  literal: (elements) => `[${elements}]`,
  create: (length, fill) => `repmat(${fill}, 1, ${length})`,
  open: '(',
  close: ')',
  length: (array) => `numel(${array})`,
};

// Spellings that a version of a language changes, by "id@version".
const versionSpellings = {
  // Array.prototype.fill is ES6: the array is created, then filled by a loop.
  'javascript@es5': {
    ...spellings.javascript,
    create: (length) => `new Array(${length})`,
  },
  // The [...] spelling of an array came with PHP 5.4.
  'php@5': {
    ...spellings.php,
    literal: (elements) => `array(${elements})`,
  },
};

// The type of an array where a declaration or signature names it.
const arrayTypes = {
  typescript: 'number[]',
  cpp: 'std::vector<int>',
  csharp: 'int[]',
  java: 'int[]',
  go: '[]int',
  rust: 'Vec<i64>',
  kotlin: 'IntArray',
  swift: '[Int]',
  dart: 'List<int>',
  scala: 'Array[Long]',
  groovy: 'List<Long>',
  nim: 'seq[int]',
  d: 'long[]',
  pascal: 'array of Int64',
  vb: 'Long()',
  lean: 'Array Int',
  rocq: 'list Z',
};

const textArrayTypes = {
  cpp: 'std::vector<std::string>',
  java: 'String[]',
  go: '[]string',
  rust: 'Vec<String>',
  kotlin: 'Array<String>',
  csharp: 'string[]',
  scala: 'Array[String]',
  d: 'string[]',
  groovy: 'List<String>',
  nim: 'seq[string]',
  vb: 'String()',
  pascal: 'array of UTF8String',
  swift: '[String]',
  dart: 'List<String>',
  zig: '[]const []const u8',
};

function arrayType(emitter, meta) {
  const types = {
    array: arrayTypes,
    [realArray]: realArrayTypes,
    'array<text>': textArrayTypes,
  };
  const written = types[meta]?.[emitter.id];
  if (written && emitter.id === 'cpp') {
    emitter.uses.add('vector');
    if (meta === 'array<text>') {
      emitter.uses.add('string');
    }
  }
  if (meta === 'array' && emitter.id === 'cpp') {
    return `std::vector<${emitter.syntax.types.integer}>`;
  }
  if (meta === 'array' && emitter.id === 'kotlin') {
    return `${emitter.syntax.types.integer}Array`;
  }
  if (meta === 'array' && ['java', 'csharp'].includes(emitter.id)) {
    return `${emitter.syntax.types.integer}[]`;
  }
  return written;
}

// Languages that declare an array whose elements change like a variable
// that changes: `let mut`, `var`.
const realArrayTypes = {
  typescript: 'number[]',
  cpp: 'std::vector<double>',
  csharp: 'double[]',
  java: 'double[]',
  go: '[]float64',
  rust: 'Vec<f64>',
  kotlin: 'DoubleArray',
  swift: '[Double]',
  dart: 'List<double>',
  scala: 'Array[Double]',
  groovy: 'List<Double>',
  nim: 'seq[float]',
  d: 'double[]',
  pascal: 'array of Double',
  vb: 'Double()',
  lean: 'Array Float',
  rocq: 'list float',
};

const textLiterals = {
  kova: (elements) =>
    elements ? `List<String>.from([${elements}])` : 'List<String>.new()',
  matlab: (elements) => `{${elements}}`,
  go: (elements) => `[]string{${elements}}`,
  kotlin: (elements) => `arrayOf(${elements})`,
};

const realLiterals = {
  kova: (elements) =>
    elements ? `List<f64>.from([${elements}])` : 'List<f64>.new()',
  go: (elements) => `[]float64{${elements}}`,
  kotlin: (elements) => `doubleArrayOf(${elements})`,
};

const realConstructors = {
  kova: (length, fill) => `List<f64>.filled(usize(${length}), ${fill})`,
  csharp: (length) => `new double[${length}]`,
  java: (length) => `new double[${length}]`,
  kotlin: (length, fill) => `DoubleArray(${length}) { ${fill} }`,
  swift: (length, fill) => `[Double](repeating: ${fill}, count: ${length})`,
  d: (length) => `new double[${length}]`,
};

const arrayConstructors = {
  [realArray]: realConstructors,
  'array<text>': {
    swift: (length, fill) => `[String](repeating: ${fill}, count: ${length})`,
    kova: (size, value) => `List<String>.filled(usize(${size}), ${value})`,
  },
};

const mutableContainers = new Set(['rust', 'swift', 'nim']);

function emptyGrowingArray(
  emitter,
  { name, value, elementsAssigned, type: kind }
) {
  if (
    ['swift', 'nim'].includes(emitter.id) &&
    elementsAssigned &&
    value.kind === 'ArrayLiteral' &&
    !value.elements.length
  ) {
    return `var ${name}: ${emitter.type(kind)} = ${emitter.expression(value)}`;
  }
  return undefined;
}

function arrayElement(emitter, type) {
  return type === 'array<text>'
    ? emitter.type('text')
    : type === realArray
      ? emitter.type('real')
      : emitter.type('integer');
}

function filledArrayDeclaration(emitter, name, value, type) {
  switch (emitter.id) {
    case 'cpp':
      emitter.uses.add('vector');
      return `${emitter.type(type)} ${name}(${emitter.expression(value.length)}, ${emitter.expression(value.fill)});`;
    case 'pascal':
      // Pascal hoists locals out of loops. SetLength alone preserves old elements.
      return `${name} := nil; SetLength(${name}, ${emitter.expression(value.length)});`;
    case 'vb':
      // The bound in a VB declaration is the last index, inclusive.
      return `Dim ${name}(${emitter.expression(offset(value.length, -1))}) As ${arrayElement(emitter, type)}`;
    default:
      return undefined;
  }
}

function textAllocation(emitter, length, fill) {
  if (emitter.id === 'kotlin') {
    if (!kotlinTextFill(fill)) {
      throw new Error('Expected a constant string initializer');
    }
    return `Array<String>(${emitter.expression(length)}) { ${emitter.expression(fill)} }`;
  }
  if (emitter.id === 'matlab') {
    return `repmat({${emitter.expression(fill)}}, 1, ${emitter.expression(length)})`;
  }
  if (['java', 'csharp'].includes(emitter.id)) {
    if (fill.kind !== 'Null') {
      throw new Error(
        `${emitter.syntax.label} needs a declaration to fill a text array`
      );
    }
    return `new ${emitter.type('text')}[${emitter.expression(length)}]`;
  }
  if (fill.kind !== 'Text' || fill.value !== '') {
    throw new Error(
      `${emitter.syntax.label} needs a declaration to fill nonempty strings`
    );
  }
  return `new string[${emitter.expression(length)}]`;
}

function goAllocation(emitter, length, fill, type) {
  const element =
    type === realArray ? 'float64' : type === 'array<text>' ? 'string' : 'int';
  const size = emitter.expression(length);
  if (
    (fill.kind === 'Number' && fill.value === 0) ||
    (fill.kind === 'Text' && fill.value === '')
  ) {
    return `make([]${element}, ${size})`;
  }
  return `${goFillFunction(element)}(${size}, ${arrayValue(emitter, fill, type)})`;
}

function newArray(emitter, { length, fill, type }, parent) {
  if (emitter.id === 'go') {
    return goAllocation(emitter, length, fill, type);
  }
  if (
    type === 'array<text>' &&
    ['java', 'csharp', 'd', 'matlab', 'kotlin'].includes(emitter.id)
  ) {
    return textAllocation(emitter, length, fill);
  }
  if (emitter.id === 'swift' && emitter.syntax.version === '1') {
    const element = arrayElement(emitter, type);
    return `[${element}](count: ${emitter.expression(length)}, repeatedValue: ${arrayValue(emitter, fill, type)})`;
  }
  const spelling = emitter.spelling();
  const create = arrayConstructors[type]?.[emitter.id] ?? spelling.create;
  if (!create) {
    throw new Error(`${emitter.syntax.id} cannot write a filled array`);
  }
  if (spelling.uses) {
    emitter.uses.add(spelling.uses);
  }
  const result = create(
    emitter.expression(
      length,
      spelling.lengthParent ?? spelling.createParent ?? 0
    ),
    arrayValue(emitter, fill, type),
    emitter
  );
  return spelling.createParent && parent > 6 ? `(${result})` : result;
}

function cArrayDeclaration(emitter, statement, type) {
  const { name, value } = statement;
  if (statement.fileBuffer) {
    const buffer = type === 'array<text>' ? 'ut_file_lines' : 'ut_file_bytes';
    return `${buffer} ${name} = ${emitter.expression(value)};`;
  }
  const element = arrayElement(emitter, type);
  return value.kind === 'NewArray'
    ? `${element} ${name}[${emitter.expression(value.length)}];`
    : `${element} ${name}[] = ${emitter.expression(value)};`;
}

function arrayDeclaration(emitter, statement) {
  const { name, value } = statement;
  const real = statement.type === realArray;
  const type =
    statement.type === 'array<text>'
      ? statement.type
      : real
        ? realArray
        : 'array';
  if (value.kind === 'NewArray') {
    const filled = filledArrayDeclaration(emitter, name, value, type);
    if (filled) {
      return filled;
    }
  }
  const mutable = statement.mutable || statement.elementsAssigned;
  switch (emitter.id) {
    case 'c':
      return cArrayDeclaration(emitter, statement, type);
    case 'rust':
      if (value.rattleFixed && emitter.syntax.id === 'rattle') {
        return `let ${mutable ? 'mut ' : ''}${name} = ${emitter.expression(value)};`;
      }
      return `let ${mutable ? 'mut ' : ''}${name}: ${emitter.type(type)} = ${emitter.expression(value)};`;
    default:
      break;
  }
  return emitter.declaration({
    ...statement,
    type,
    mutable:
      statement.mutable ||
      (statement.elementsAssigned && mutableContainers.has(emitter.id)),
  });
}

function cCompoundLiteral(emitter, value) {
  if (value.type === 'array<text>') {
    if (
      !value.elements.length ||
      value.elements.some((element) => element.kind !== 'Text')
    ) {
      throw new Error('C compound arrays require nonempty text literals');
    }
    return `(const char *[])${emitter.expression(value)}`;
  }
  if (value.type === realArray) {
    if (
      !cRealElements(value.elements) ||
      value.elements.some(
        (part) => part.kind !== 'Number' && part.type !== 'real'
      )
    ) {
      throw new Error('C compound arrays require independent real elements');
    }
    return `(double[])${emitter.expression(value)}`;
  }
  const wide = emitter.type('integer') === 'long long';
  if (
    !value.elements.length ||
    value.elements.some(
      (element) =>
        element.kind !== 'Number' ||
        element.type !== 'integer' ||
        !Number.isSafeInteger(element.value) ||
        (!wide && (element.value < -2147483648 || element.value > 2147483647))
    )
  ) {
    throw new Error('C compound arrays require nonempty numeric literals');
  }
  return `(${emitter.type('integer')}[])${emitter.expression(value)}`;
}

function computedElement(writer, array, index) {
  const target = writer.expression(array);
  const offset = writer.writtenIndex(index);
  const { open = '[', close = ']' } = writer.spelling();
  return writer.id === 'elixir'
    ? `Enum.fetch!(${target}, ${offset})`
    : `${target}${open}${offset}${close}`;
}

function isArrayDeclaration(statement, id) {
  return (
    statement.kind === 'Declaration' &&
    (statement.fileBuffer ||
      statement.type === 'array' ||
      statement.type === realArray ||
      // A returned text array can need a mutable binding even without a literal.
      (statement.type === 'array<text>' &&
        statement.elementsAssigned &&
        ['swift', 'nim'].includes(id)) ||
      statement.value?.kind === 'ArrayLiteral' ||
      statement.value?.kind === 'NewArray')
  );
}

function indexAssignment(emitter, { name, index, value, type }) {
  if (emitter.id === 'elixir') {
    return `${name} = List.replace_at(${name}, ${emitter.writtenIndex(index)}, ${emitter.expression(value)})`;
  }
  const operator = emitter.syntax.assignment ?? '=';
  const text = (type ?? value.type) === 'text';
  const element = emitter.element(name, index, text);
  const stored = arrayValue(
    emitter,
    value,
    type === 'real' ? realArray : type === 'text' ? 'array<text>' : undefined
  );
  const copy =
    text && value.kind === 'Index' && ['blood', 'kova'].includes(emitter.id);
  return `${element} ${operator} ${stored}${copy ? '.clone()' : ''}${emitter.terminator()}`;
}

export const withArrays = (Base) =>
  class ArrayEmitter extends Base {
    returnStatement(statement) {
      const { value } = statement;
      if (
        ['java', 'csharp'].includes(this.id) &&
        value?.kind === 'ArrayLiteral'
      ) {
        return `return ${this.callArgument(value)}${this.terminator()}`;
      }
      return super.returnStatement(statement);
    }

    callArgument(value) {
      if (
        this.id === 'swift' &&
        ['mutable-reference', 'reborrow'].includes(value.passing)
      ) {
        return `&${this.expression(value)}`;
      }
      // A bare braced initializer is only valid in a declaration.
      if (
        ['java', 'csharp'].includes(this.id) &&
        value.kind === 'ArrayLiteral'
      ) {
        return `new ${this.type(value.type ?? 'array')}${this.expression(value)}`;
      }
      if (this.id === 'c' && value.kind === 'ArrayLiteral') {
        return cCompoundLiteral(this, value);
      }
      return this.expression(value);
    }

    spelling() {
      return (
        versionSpellings[`${this.id}@${this.syntax.version}`] ??
        spellings[this.syntax.id] ??
        spellings[this.id] ??
        {}
      );
    }

    type(meta) {
      return arrayType(this, meta) ?? super.type(meta);
    }

    expression(expression, parent = 0) {
      if (expression.rattleFixed && this.syntax.id === 'rattle') {
        return super.expression(expression, parent);
      }
      switch (expression.kind) {
        case 'ArrayLiteral':
          return this.arrayLiteral(expression.elements, expression.type);
        case 'NewArray':
          return newArray(this, expression, parent);
        case 'Index':
          return this.indexed(expression);
        case 'Length':
          return this.lengthOf(expression, parent);
        default:
          return super.expression(expression, parent);
      }
    }

    arrayLiteral(elements, type) {
      const literal =
        (type === 'array<text>' && textLiterals[this.id]) ||
        (type === realArray && realLiterals[this.id]) ||
        this.spelling().literal;
      const write = (element) => arrayValue(this, element, type);
      return literal(elements.map(write).join(', '), type, this);
    }

    // The written index of an element: counted from 1 where arrays start
    // at 1.
    writtenIndex(index) {
      const spelling = this.spelling();
      const shifted = offset(index, this.syntax.arrayBase ?? 0);
      const written = this.expression(shifted, spelling.indexParent ?? 0);
      // A number needs no conversion: a[0], not a[0 as usize].
      return spelling.index && shifted.kind !== 'Number'
        ? spelling.index(written)
        : written;
    }

    element(array, index, cell = false) {
      // A cell subscript returns the text, while parentheses retain the cell.
      if (this.id === 'matlab' && cell) {
        return `${this.variable(array)}{${this.writtenIndex(index)}}`;
      }
      if (this.id === 'elixir') {
        return `Enum.fetch!(${array}, ${this.writtenIndex(index)})`;
      }
      const { open = '[', close = ']' } = this.spelling();
      return `${this.variable(array)}${open}${this.writtenIndex(index)}${close}`;
    }

    indexed({ array, index, type }) {
      if (computedArray(array.kind)) {
        return computedElement(this, array, index);
      }
      // An input scalar can contain a raw NUL. Extract the element of
      // the list, as single brackets would leave a one-element list.
      if (this.id === 'r' && type === 'text' && this.uses.has('input-lines')) {
        return `${this.variable(array.name)}[[${this.writtenIndex(index)}]]`;
      }
      return this.element(array.name, index, array.type === 'array<text>');
    }

    lengthOf({ array }, parent) {
      const spelling = this.spelling();
      const owner = this.variable(array.name);
      const result = this.pythonNames?.has('len')
        ? `${owner}.__len__()`
        : spelling.length(owner);
      if (this.id === 'kotlin' && this.syntax.numberSuffix === 'L') {
        return `${result}.toLong()`;
      }
      return spelling.loose && parent > 7 ? `(${result})` : result;
    }

    statement(statement) {
      if (statement.kind === 'IndexAssignment') {
        return this.line(this.indexAssignment(statement));
      }
      if (isArrayDeclaration(statement, this.id)) {
        const empty = emptyGrowingArray(this, statement);
        return this.line(empty ?? this.arrayDeclaration(statement));
      }
      return super.statement(statement);
    }

    indexAssignment(statement) {
      return indexAssignment(this, statement);
    }

    arrayDeclaration(statement) {
      return arrayDeclaration(this, statement);
    }

    prelude(program) {
      const lines = super.prelude(program);
      if (this.id === 'cpp' && this.syntax.types.integer === 'std::int64_t') {
        this.uses.add('cstdint');
      }
      const extra = {
        cstdint: ['#include <cstdint>', /^#(include|import) /],
        vector: ['#include <vector>', /^#(include|import) /],
        sequtils: ['import std/sequtils', /^import /],
      };
      for (const [use, [line, pattern]] of Object.entries(extra)) {
        if (!this.uses.has(use) || lines.includes(line)) {
          continue;
        }
        const last = lines.findLastIndex((written) => pattern.test(written));
        if (last >= 0) {
          lines.splice(last + 1, 0, line);
        } else {
          lines.unshift(line, '');
        }
      }
      return lines;
    }
  };

// A bare cast before < starts a generic argument list in Rust. This also
// covers a larger expression ending with a cast of a collection length.
export function groupLengthCast(language, operator, left) {
  return language === 'rust' && operator === 'less' && left.endsWith(' as i64')
    ? `(${left})`
    : left;
}
