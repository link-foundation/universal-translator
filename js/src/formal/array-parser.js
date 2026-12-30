// How the shared parser reads arrays: literals, the constructors written as
// syntax (`new int[n]`, `[v; n]`, `vec![v; n]`, `[Int](repeating: v, count: n)`),
// indexing with brackets and element assignment. Library
// calls that create or measure an array are read by the rules in arrays.js.

import { SyntaxError } from './lexer.js';
import { block, name, node, number, text, walk } from '../meta/tree.js';
import { sigiled } from './callbacks.js';
import { conditionalValue } from './function-forms.js';
import { sourceType } from './type-metadata.js';
import {
  cRealElements,
  kotlinTextFill,
  offset,
  parenthesesIndex,
} from './arrays.js';
import { isCppStringVector } from './cpp-library.js';

// Languages whose array literals are written between braces.
const braceLiterals = new Set([
  'c',
  'objc',
  'cpp',
  'csharp',
  'java',
  'lua',
  'vb',
]);
// Type words a C cast may name: (int) value.
const castTypes = new Set(['int', 'long', 'size_t']);

function compoundCast(parser, family) {
  const starts = (...tokens) => tokens.every((token, i) => parser.is(token, i));
  if (['c', 'objc'].includes(family) && starts('(', 'unsigned', 'char', ')')) {
    parser.position += 4;
    return node('CUnsignedCharCast', { operand: parser.unary() });
  }
  if (
    ['c', 'objc'].includes(parser.syntax.id) &&
    starts('(', 'long', 'long', ')', '(')
  ) {
    parser.position += 4;
    return { ...parser.unary(), cWideCast: true };
  }
  return undefined;
}

// IndexAssignment expands updates to a load and a store. Only duplicate
// indices whose evaluation cannot mutate state or invoke user code.
const postfixLanguages = new Set([
  'go',
  'javascript',
  'typescript',
  'c',
  'cpp',
  'objc',
  'java',
  'csharp',
  'd',
  'kotlin',
  'php',
]);
const repeatableIndexKinds = new Set([
  'Name',
  'Index',
  'Number',
  'Binary',
  'Unary',
]);
function updateValue(parser, index) {
  walk(index, (part) => {
    if (!repeatableIndexKinds.has(part.kind)) {
      throw new SyntaxError(
        'Cannot repeat an effectful update index',
        parser.peek().line
      );
    }
  });
  return number(1);
}

// An empty subscript can only be used as the target of a PHP append.
function phpAppend(parser) {
  if (
    parser.syntax.id !== 'php' ||
    !sigiled(parser.peek()) ||
    !parser.is(']', 2)
  ) {
    return undefined;
  }
  const variable = parser.next().value;
  parser.expect('[');
  parser.expect(']');
  parser.expect('=');
  const value = parser.expression();
  parser.endStatement();
  return node('ArrayAppend', { array: name(variable), value });
}

const assignmentSymbols = ['=', '+=', '-=', '*=', '/=', '%='];
function elementStoreAt(parser, close) {
  const pos = close + 1;
  if (parser.is('++', pos) || parser.is('--', pos)) {
    return (
      postfixLanguages.has(parser.syntax.id) &&
      parser.peek(close).line === parser.peek(pos).line
    );
  }
  const symbols = [...assignmentSymbols, parser.syntax.assignment];
  return symbols.some((symbol) => symbol && parser.is(symbol, pos));
}

function matchingStore(parser, start, open, close) {
  let depth = 0;
  for (let index = start; parser.peek(index).type !== 'end'; index += 1) {
    const { value } = parser.peek(index);
    depth += value === open ? 1 : value === close ? -1 : 0;
    if (depth === 0) {
      return elementStoreAt(parser, index) ? close : undefined;
    }
  }
  return undefined;
}

const compoundMeanings = {
  '+=': 'add',
  '-=': 'subtract',
  '*=': 'multiply',
  '/=': 'divide',
  '%=': 'remainder',
};
// The method that reads each constructor, by the word it starts with.
const constructorReaders = {
  new: 'newConstructor',
  'vec!': 'vecMacro',
  IntArray: 'kotlinArray',
  LongArray: 'kotlinArray',
  DoubleArray: 'kotlinArray',
  Array: 'scalaArrayFill',
  sizeof: 'sizeOf',
  cast: 'namedCast',
};

const isLiteralLength = (length) =>
  length.kind === 'Number' &&
  length.type !== 'real' &&
  Number.isSafeInteger(length.value) &&
  length.value >= 0;

// C initializes any omitted elements to zero. A fill with individual
// stores keeps the model proportional to the source even for a large bound.
function cArrayInitializer(declaration, length, line) {
  const { elements } = declaration.value;
  if (!isLiteralLength(length)) {
    throw new SyntaxError('C array initializer requires a literal bound', line);
  }
  if (elements.length > length.value) {
    throw new SyntaxError('Too many elements in C array initializer', line);
  }
  if (elements.length === length.value) {
    return declaration;
  }
  if (declaration.type === 'array<text>') {
    throw new SyntaxError(
      'C text arrays cannot represent implicit null pointers',
      line
    );
  }
  const filled = {
    ...declaration,
    value: node('NewArray', { length, fill: number(0) }),
  };
  const stores = elements.flatMap((value, index) =>
    value.kind === 'Number' && Object.is(value.value, 0)
      ? []
      : [
          node('IndexAssignment', {
            name: declaration.name,
            index: number(index),
            value,
          }),
        ]
  );
  return stores.length
    ? node('Statements', { statements: [filled, ...stores] })
    : filled;
}

function readCCompoundArray(parser) {
  const tokens = ['(', 'const', 'char', '*', '[', ']', ')', '{'];
  if (
    ['c', 'objc'].includes(parser.syntax.id) &&
    tokens.every((token, i) => parser.is(token, i))
  ) {
    const { line } = parser.peek();
    parser.position += tokens.length;
    const elements = parser.elementList('}');
    if (
      !elements.length ||
      elements.some((element) => element.kind !== 'Text')
    ) {
      throw new SyntaxError(
        'C compound arrays require nonempty text literals',
        line
      );
    }
    return node('ArrayLiteral', { elements, type: 'array<text>' });
  }
  return readCNumericArray(parser);
}

function readCNumericArray(parser) {
  const castType = parser.peek(1).value;
  const wide =
    ['c', 'objc'].includes(parser.syntax.id) &&
    castType === 'long' &&
    parser.is('long', 2);
  const words = wide ? ['long', 'long'] : [castType];
  if (
    (parser.syntax.family ?? parser.syntax.id) !== 'c' ||
    (!wide && !['int', 'double'].includes(castType)) ||
    !['(', ...words, '[', ']', ')', '{'].every((value, index) =>
      parser.is(value, index)
    )
  ) {
    return undefined;
  }
  const { line } = parser.peek();
  parser.position += 5 + words.length;
  const elements = parser.elementList('}');
  if (castType === 'double') {
    if (!cRealElements(elements)) {
      throw new SyntaxError(
        'C compound arrays require independent real elements',
        line
      );
    }
    return node('ArrayLiteral', { elements, type: 'array<real>' });
  }
  if (
    !elements.length ||
    elements.some(
      (element) =>
        element.kind !== 'Number' || !Number.isFinite(Number(element.value))
    )
  ) {
    throw new SyntaxError(
      'C compound arrays require nonempty numeric literals',
      line
    );
  }
  return node('ArrayLiteral', {
    elements: elements.map(({ value }) => {
      const converted = Math.trunc(value);
      if (
        !Number.isSafeInteger(converted) ||
        (!wide && (converted < -2147483648 || converted > 2147483647))
      ) {
        throw new SyntaxError(
          'C compound array element is outside int range',
          line
        );
      }
      return number(converted + 0);
    }),
  });
}

function typedArrayConstructor(parser, element) {
  const language = parser.syntax.id === 'java' ? 'Java' : 'C#';
  const text = language === 'Java' ? 'String' : 'string';
  const type = sourceType(`${element}[]`);
  if (parser.accept(']')) {
    if (!['int', 'long', 'double', text].includes(element)) {
      throw new SyntaxError(
        `Unsupported ${language} array element type`,
        parser.peek().line
      );
    }
    parser.expect('{');
    const elements = parser.elementList('}');
    if (
      elements.some(
        (part) =>
          part.kind === 'Boolean' ||
          (part.kind === 'Text' && element !== text) ||
          (part.kind === 'Number' &&
            (element === text ||
              (['int', 'long'].includes(element) && part.type === 'real')))
      )
    ) {
      throw new SyntaxError(
        `Incompatible ${language} array literal`,
        parser.peek().line
      );
    }
    return node('ArrayLiteral', { elements, type });
  }
  // Reference arrays contain null until all elements are assigned.
  if (element === text) {
    const length = parser.expression();
    parser.expect(']');
    return node('NewArray', { length, fill: node('Null'), type });
  }
  return undefined;
}

function namedObject(parser) {
  // A Java constructor can use a fully qualified class name.
  if (parser.peek(1).type === 'name') {
    let next = 2;
    if (parser.syntax.id === 'java') {
      // Leave anonymous classes to the callback reader.
      if (parser.is(')', 3) && parser.is('{', 4)) {
        return undefined;
      }
      while (parser.is('.', next) && parser.peek(next + 1).type === 'name') {
        next += 2;
      }
    }
    if (parser.is('(', next)) {
      parser.next();
      let className = parser.next().value;
      for (let part = 2; part < next; part += 2) {
        className += parser.next().value + parser.next().value;
      }
      return name(`new ${className}`);
    }
  }
  return undefined;
}

// Kotlin primitive arrays and Array<String>(n) { v }.
function readKotlinArray(parser, strings) {
  if (!parser.is('(', 1)) {
    return undefined;
  }
  parser.position += 2;
  const length = parser.expression();
  parser.expect(')');
  parser.expect('{');
  const fill = parser.expression();
  parser.expect('}');
  if (strings && !kotlinTextFill(fill)) {
    throw new SyntaxError(
      'Expected a constant string initializer',
      parser.peek().line
    );
  }
  return node('NewArray', { length, fill });
}

// Arrays built by a named constructor, a cast or a Perl list.
const withArrayConstructors = (Base) =>
  class ArrayConstructorParser extends Base {
    // The reader of a constructor named by its first word, if any.
    namedConstructor(word) {
      const reader = Object.hasOwn(constructorReaders, word)
        ? constructorReaders[word]
        : undefined;
      return reader ? this[reader]() : undefined;
    }

    newConstructor() {
      if (this.syntax.id === 'csharp' && this.is('[', 1) && this.is(']', 2)) {
        this.position += 3;
        this.expect('{');
        return node('ArrayLiteral', { elements: this.elementList('}') });
      }
      // Java, Groovy and D: new int[n], filled with zeros.
      if (this.peek(1).type === 'name' && this.is('[', 2)) {
        const element = this.peek(1).value;
        this.position += 3;
        const typed =
          ['java', 'csharp'].includes(this.syntax.id) &&
          typedArrayConstructor(this, element);
        if (typed) {
          return typed;
        }
        const length = this.expression();
        this.expect(']');
        if (this.syntax.id === 'd' && element === 'string') {
          return node('NewArray', {
            length,
            fill: text(''),
            type: 'array<text>',
          });
        }
        return node('NewArray', {
          length,
          fill:
            sourceType(element) === 'real'
              ? { ...number(0), type: 'real' }
              : number(0),
        });
      }
      return namedObject(this);
    }

    // Rust: vec![a, b] and vec![v; n].
    vecMacro() {
      if (!this.is('[', 1)) {
        return undefined;
      }
      this.next();
      this.next();
      return this.rustArray(true);
    }

    kotlinArray() {
      return this.syntax.id === 'kotlin'
        ? readKotlinArray(this, false)
        : undefined;
    }

    // Array is shared with the Scala Array.fill(n)(v) constructor.
    scalaArrayFill() {
      if (
        this.syntax.id === 'kotlin' &&
        this.is('<', 1) &&
        this.is('String', 2) &&
        this.is('>', 3) &&
        this.is('(', 4)
      ) {
        this.position += 3;
        return readKotlinArray(this, true);
      }
      if (!this.is('.', 1) || !this.is('fill', 2)) {
        return undefined;
      }
      this.position += 3;
      this.expect('(');
      const length = this.expression();
      this.expect(')');
      this.expect('(');
      const fill = this.expression();
      this.expect(')');
      return node('NewArray', { length, fill });
    }

    // C: sizeof a.
    sizeOf() {
      this.next();
      if (
        this.is('(') &&
        (castTypes.has(this.peek(1).value) ||
          (this.syntax.id === 'cpp' && this.is('char', 1))) &&
        this.is(')', 2)
      ) {
        const type = this.peek(1).value;
        this.position += 3;
        return node('SizeOf', { operand: name(type) });
      }
      return node('SizeOf', { operand: this.unary() });
    }

    // D: cast(long) value.
    namedCast() {
      if (!this.is('(', 1) || !this.is(')', 3)) {
        return undefined;
      }
      const real = this.is('double', 2) && this.syntax.id === 'd';
      this.position += 4;
      const operand = this.unary();
      return real ? node('ToReal', { operand, type: 'real' }) : operand;
    }

    // C and C++: (int) value.
    cast() {
      const castType = this.peek(1).value;
      const cppChar = this.syntax.id === 'cpp' && castType === 'char';
      const family = this.syntax.family ?? this.syntax.id;
      const compound = compoundCast(this, family);
      if (compound) {
        return compound;
      }
      if (
        this.is('(') &&
        castType === 'double' &&
        this.is(')', 2) &&
        ['c', 'objc', 'cpp', 'java', 'csharp'].includes(this.syntax.id)
      ) {
        this.position += 3;
        return node('ToReal', { operand: this.unary(), type: 'real' });
      }
      if (
        this.is('(') &&
        (castTypes.has(castType) || cppChar) &&
        this.is(')', 2) &&
        ['c', 'objc', 'cpp'].includes(family)
      ) {
        this.position += 3;
        const operand = this.unary();
        return cppChar ||
          ['CppCharacter', 'CppIntegralCast'].includes(operand.kind)
          ? node('CppIntegralCast', { castType, operand })
          : operand;
      }
      return undefined;
    }

    // Perl: (a, b, c), and (v) x n for n copies of v.
    perlList(listContext = false) {
      this.next();
      const elements = this.elementList(')');
      if (this.accept('x')) {
        if (elements.length !== 1) {
          throw new SyntaxError(
            'Perl repetition needs a single fill value',
            this.peek().line
          );
        }
        return node('NewArray', { length: this.unary(), fill: elements[0] });
      }
      return elements.length === 1 && !listContext
        ? elements[0]
        : node('ArrayLiteral', { elements });
    }
  };

function pythonSliceBound(parser, array, bound) {
  if (
    bound.kind === 'Number' &&
    bound.type !== 'real' &&
    Number.isSafeInteger(bound.value)
  ) {
    return bound;
  }
  // Only a simple variable can be read again without repeating a call
  // or a property lookup. Select the relative position before clipping.
  if (bound.kind !== 'Name' || bound.name.includes('.')) {
    throw new SyntaxError(
      'Expected an integer or name as slice bound',
      parser.peek().line
    );
  }
  const adjusted = node('Binary', {
    operator: 'add',
    left: node('Length', { array }),
    right: bound,
  });
  return conditionalValue(
    parser,
    parser.position - 1,
    node('If', {
      condition: node('Binary', {
        operator: 'less',
        left: bound,
        right: number(0),
      }),
      then: block([node('Return', { value: adjusted })]),
      otherwise: block([node('Return', { value: bound })]),
    })
  );
}

function pythonSlice(parser, array, index) {
  const double = parser.accept('::');
  if (!double) {
    parser.expect(':');
  }
  const end =
    double || parser.is(']') || parser.is(':')
      ? undefined
      : parser.expression();
  if ((double || parser.accept(':')) && !parser.is(']')) {
    if (parser.peek().type !== 'number' || parser.peek().value !== '1') {
      throw new SyntaxError('Expected a unit slice step', parser.peek().line);
    }
    parser.next();
  }
  parser.expect(']');
  // Only type inference can distinguish a string from a list.
  return node('Index', {
    array,
    index: pythonSliceBound(parser, array, index),
    pythonSliceEnd: end
      ? pythonSliceBound(parser, array, end)
      : node('Length', { array }),
  });
}

function zigFullSlice(parser) {
  return (
    parser.syntax.id === 'zig' &&
    parser.peek().type === 'number' &&
    parser.peek().value === '0' &&
    parser.is('..', 1) &&
    parser.is(']', 2)
  );
}

function perlIndexArrow(parser, expression) {
  return (
    parser.syntax.id === 'perl' &&
    expression.kind === 'Name' &&
    parser.is('->') &&
    parser.is('[', 1)
  );
}

export function rattleIndex(parser, array) {
  const range = () => parser.is('..') || parser.is('..=');
  const start = range() ? undefined : parser.binary(0);
  if (!range()) {
    parser.expect(']');
    return node('Index', { array, index: start, rattleIndex: true });
  }
  const inclusive = parser.next().value === '..=';
  const end = !inclusive && parser.is(']') ? undefined : parser.expression();
  parser.expect(']');
  return node('RattleSlice', {
    array,
    ...(start && { start }),
    ...(end && { end }),
    ...(inclusive && { inclusive }),
  });
}

// Read the brackets that follow an array name, including Perl references.
function indexAfterName(parser, expression) {
  if (perlIndexArrow(parser, expression)) {
    parser.next();
  }
  const python = parser.syntax.id === 'python';
  while (
    (expression.kind === 'Name' || (python && expression.kind === 'Text')) &&
    parser.is('[') &&
    !parenthesesIndex.has(parser.syntax.id)
  ) {
    parser.next();
    if (zigFullSlice(parser)) {
      parser.position += 3;
      continue;
    }
    if (parser.syntax.preserveBorrows) {
      return rattleIndex(parser, expression);
    }
    const scalar = parser.syntax.id === 'r' && parser.accept('[');
    const atSlice = () => python && (parser.is(':') || parser.is('::'));
    const index = atSlice() ? number(0) : parser.expression();
    if (atSlice()) {
      return pythonSlice(parser, expression, index);
    }
    parser.expect(']');
    if (scalar) {
      parser.expect(']');
    }
    expression = node('Index', {
      array: expression,
      index: offset(arrayOperand(index), -(parser.syntax.arrayBase ?? 0)),
    });
  }
  return expression;
}

function perlArrayPrimary(parser) {
  if (
    parser.is('push') &&
    parser.is('(', 1) &&
    parser.is('@', 2) &&
    parser.is('{', 3)
  ) {
    parser.position += 2;
    const array = parser.perlArrayReference();
    parser.expect(',');
    return node('Call', {
      callee: 'push',
      arguments: [array, ...parser.elementList(')')],
      perlArrayReference: true,
    });
  }
  if (parser.is('scalar') && parser.is('(', 1) && parser.is('@', 2)) {
    parser.position += 2;
    let array = parser.perlArrayReference();
    if (!array) {
      parser.expect('@');
      array = name(parser.expectName());
    }
    parser.expect(')');
    return node('Length', { array });
  }
  if (parser.is('\\') && parser.is('@', 1) && parser.peek(2).type === 'name') {
    parser.position += 2;
    return name(parser.next().value);
  }
  if (parser.is('@') && parser.peek(1).type === 'name') {
    parser.next();
    return name(parser.next().value);
  }
  return parser.is('(') ? parser.perlList() : undefined;
}

function perlBracket(parser) {
  const close = parser.closingParenthesis(0);
  if (close !== undefined && parser.is('x', close + 1)) {
    const repeated = parser.perlList();
    parser.expect(']');
    return repeated;
  }
  return parser.literal(']');
}

function swiftArray(parser) {
  if (
    parser.peek().type === 'name' &&
    parser.is(']', 1) &&
    parser.is('(', 2) &&
    (parser.is('repeating', 3) ||
      (parser.syntax.id === 'swift' &&
        parser.syntax.version === '1' &&
        parser.is('count', 3)))
  ) {
    parser.next();
    parser.next();
    parser.next();
    const values = {};
    const labels = parser.is('count')
      ? ['count', 'repeatedValue']
      : ['repeating', 'count'];
    for (const label of labels) {
      parser.expect(label);
      parser.expect(':');
      values[label] = parser.expression();
      parser.accept(',');
    }
    parser.expect(')');
    return node('NewArray', {
      length: values.count,
      fill: values.repeating ?? values.repeatedValue,
    });
  }
  return undefined;
}

function crystalArray(parser) {
  if (!parser.is(']') || parser.peek(1).value !== 'of') {
    return parser.literal(']');
  }
  parser.next();
  parser.next();
  let type = 'array';
  if (parser.accept('Float64')) {
    type = 'array<real>';
  } else if (parser.accept('String')) {
    type = 'array<text>';
  } else {
    parser.expect('Int64');
  }
  return node('ArrayLiteral', { elements: [], type });
}

// The portable array adapters reinsert their own usize conversion.
// A fixed repeat, slice or native read needs the original cast in the tree.
function arrayOperand(value) {
  return value.kind === 'RattleNumericCast' && value.castType === 'usize'
    ? value.operand
    : value;
}

function rustRepeat(parser, growable, first, length, options) {
  // A numeric literal is also safe in emitters that use a fill loop.
  const validFixedOperands = first.kind === 'Number' && isLiteralLength(length);
  if (!growable && parser.syntax.preserveBorrows && !validFixedOperands) {
    // The native expression evaluates its operand once, even for zero elements.
    return node('RattleRepeat', { length, fill: first });
  }
  if (!growable && !validFixedOperands) {
    throw new SyntaxError(
      'Rust array repetition requires a numeric literal and a nonnegative literal length',
      parser.peek().line
    );
  }
  return node('NewArray', {
    length: growable ? arrayOperand(length) : length,
    fill: first,
    ...options,
  });
}

export function operatorComments(parser, key) {
  if (parser.syntax.id === 'rust' || parser.syntax.id === 'rattle') {
    parser.skipNewlines();
  }
  if (parser.syntax.preserveBorrows && parser.peek().type === 'comment') {
    return { [key]: rustComments(parser) };
  }
}

export function rustComments(parser) {
  const leadingComments = [];
  while (parser.syntax.preserveBorrows && parser.peek().type === 'comment') {
    leadingComments.push(parser.item());
    parser.skipNewlines();
  }
  return leadingComments;
}

function rustArrayOptions(syntax, growable) {
  if (growable) {
    return { growable: true };
  }
  return syntax.preserveBorrows ? { rattleFixed: true } : {};
}

// Array expressions: literals, indexing and the length operator.
const withArrayExpressions = (Base) =>
  class ArrayExpressionParser extends Base {
    // a, b, c up to the closing symbol.
    elementList(close, readElement = () => this.expression()) {
      const elements = [];
      this.skipLineEnds();
      while (!this.is(close)) {
        elements.push(readElement());
        this.skipLineEnds();
        if (!this.accept(',')) {
          break;
        }
        this.skipLineEnds();
      }
      this.expect(close);
      return elements;
    }

    skipLineEnds() {
      while (this.peek().type === 'newline') {
        this.next();
      }
    }

    literal(close) {
      return node('ArrayLiteral', { elements: this.elementList(close) });
    }

    rustArray(growable) {
      const options = rustArrayOptions(this.syntax, growable);
      this.skipLineEnds();
      const elements = [];
      for (;;) {
        const comments = rustComments(this);
        if (this.accept(']')) {
          if (comments.length) {
            options.closingComments = comments;
          }
          break;
        }
        const value = this.expression();
        if (comments.length) {
          value.leadingComments = comments;
        }
        this.skipLineEnds();
        if (!elements.length && this.accept(';')) {
          this.skipLineEnds();
          const length = this.expression();
          this.skipLineEnds();
          this.expect(']');
          return rustRepeat(this, growable, value, length, options);
        }
        elements.push(value);
        if (!this.accept(',')) {
          this.expect(']');
          break;
        }
        this.skipLineEnds();
      }
      return node('ArrayLiteral', { elements, ...options });
    }

    primary() {
      const perl =
        this.syntax.id === 'perl' ? perlArrayPrimary(this) : undefined;
      const read = perl ?? this.arrayPrimary();
      return indexAfterName(this, read ?? super.primary());
    }

    arrayPrimary() {
      const id = this.syntax.family ?? this.syntax.id;
      const token = this.peek();
      if (id === 'cpp' && token.quote === "'") {
        return node('CppCharacter', { raw: this.next().value });
      }
      if (this.is('[')) {
        return this.bracketPrimary();
      }
      if (this.is('{') && braceLiterals.has(id)) {
        this.next();
        return this.literal('}');
      }
      // Nim: @[a, b].
      if (this.is('@') && this.is('[', 1)) {
        this.next();
        this.next();
        return this.literal(']');
      }
      if (token.type !== 'name') {
        return readCCompoundArray(this) ?? this.cast();
      }
      return this.namedConstructor(token.value);
    }

    // @{$array} dereferences an array reference in list context.
    perlArrayReference() {
      if (this.syntax.id !== 'perl' || !this.is('@') || !this.is('{', 1)) {
        return undefined;
      }
      this.position += 2;
      const array = this.expression();
      this.expect('}');
      return array;
    }

    // [a, b], Go's []int{a, b} and []int, Swift's [Int](repeating:count:).
    bracketPrimary() {
      this.next();
      if (
        ['javascript', 'typescript'].includes(this.syntax.id) &&
        this.accept('...')
      ) {
        return spreadIndices(this);
      }
      if ((this.syntax.family ?? this.syntax.id) === 'rust') {
        return this.rustArray(false);
      }
      if (this.syntax.id === 'perl') {
        return perlBracket(this);
      }
      if (this.syntax.id === 'crystal') {
        return crystalArray(this);
      }
      if (this.is(']') && this.peek(1).type === 'name') {
        this.next();
        const type = sourceType(`[]${this.next().value}`);
        if (this.is('{')) {
          this.next();
          return { ...this.literal('}'), type };
        }
        return node('ArrayType', { type });
      }
      return swiftArray(this) ?? this.literal(']');
    }

    unary() {
      // Lua: #a is the length of a.
      if (this.syntax.id === 'lua' && this.accept('#')) {
        return node('Length', { array: this.unary() });
      }
      const value = super.unary();
      if (rustUnaryCast(this.syntax, value) && this.accept('as')) {
        const type = this.expectName();
        if (value.rustCharacter) {
          return rustCharacterCast(value.value, type, this.peek().line);
        }
        // A named value might be a character. Dropping its cast as a
        // width-only numeric conversion would silently retain text.
        if (
          value.kind !== 'Number' &&
          (this.hasRustCharacters ??= this.tokens.some(
            (token) => token.quote === "'"
          ))
        ) {
          throw new SyntaxError(
            'Unsupported Rust character conversion',
            this.peek().line
          );
        }
      }
      return value;
    }
  };

function rustUnaryCast(syntax, value) {
  return (
    (syntax.family ?? syntax.id) === 'rust' &&
    (syntax.id !== 'rattle' || value.rustCharacter)
  );
}

function cArrayStart(parser) {
  if (!['c', 'objc'].includes(parser.syntax.family ?? parser.syntax.id)) {
    return undefined;
  }
  const followedByArray = (offset) =>
    parser.peek(offset).type === 'name' && parser.is('[', offset + 1);
  if (
    parser.is('const') &&
    parser.is('char', 1) &&
    parser.is('*', 2) &&
    followedByArray(3)
  ) {
    return 'text';
  }
  if (
    ['c', 'objc'].includes(parser.syntax.id) &&
    parser.is('long') &&
    parser.is('long', 1) &&
    followedByArray(2)
  ) {
    return 'wide';
  }
  return (castTypes.has(parser.peek().value) ||
    sourceType(parser.peek().value) === 'real') &&
    followedByArray(1)
    ? 'c'
    : undefined;
}

function declaredArrayType(parser, start) {
  const element = parser.peek(start === 'vector' ? 4 : 0).value;
  return start === 'text' || start === 'textVector'
    ? 'array<text>'
    : sourceType(element) === 'real'
      ? 'array<real>'
      : 'array';
}

// Array statements: declarations and element assignments.
const withArrayStatements = (Base) =>
  class ArrayStatementParser extends Base {
    // Perl: my @name = (...).
    declaration() {
      if (
        this.syntax.id === 'perl' &&
        this.is('@', 1) &&
        this.peek(2).type === 'name'
      ) {
        this.next();
        this.next();
        const variable = this.expectName();
        this.expect('=');
        const value = this.is('(') ? this.perlList(true) : this.expression();
        this.endStatement();
        return node('Declaration', { name: variable, type: 'array', value });
      }
      return super.declaration();
    }

    // The tokens of a C array declaration: int a[] = ..., int a[n];
    // C++ vectors: std::vector<int> a = ..., std::vector<int> a(n, v);
    arrayDeclarationStart() {
      if (
        this.syntax.id === 'cpp' &&
        ['std', '::', 'vector', '<'].every((word, index) =>
          this.is(word, index)
        )
      ) {
        if (['int', 'double'].includes(this.peek(4).value) && this.is('>', 5)) {
          return 'vector';
        }
        if (
          ['std', '::', 'int64_t', '>'].every((word, index) =>
            this.is(word, index + 4)
          )
        ) {
          return 'wideVector';
        }
        if (isCppStringVector(this)) {
          return 'textVector';
        }
      }
      return cArrayStart(this);
    }

    // `std::vector<int> a(n, v);` is a declaration, not a prototype.
    announcementLength() {
      return this.arrayDeclarationStart() ? 0 : super.announcementLength();
    }

    isTypedDeclaration() {
      return (
        Boolean(this.arrayDeclarationStart()) || super.isTypedDeclaration()
      );
    }

    typedDeclaration() {
      const start = this.arrayDeclarationStart();
      if (!start) {
        return super.typedDeclaration();
      }
      let value;
      let variable;
      let length;
      const type = declaredArrayType(this, start);
      if (['vector', 'wideVector', 'textVector'].includes(start)) {
        this.position += start === 'vector' ? 6 : 8;
        variable = this.expectName();
        if (this.accept('(')) {
          const length = this.expression();
          this.expect(',');
          const fill = this.expression();
          this.expect(')');
          value = node('NewArray', { length, fill });
        } else if (this.is('{')) {
          value = this.arrayPrimary();
        } else {
          value = node('ArrayLiteral', { elements: [] });
        }
      } else {
        this.position += start === 'text' ? 3 : start === 'wide' ? 2 : 1;
        variable = this.expectName();
        this.expect('[');
        length = this.is(']') ? undefined : this.expression();
        this.expect(']');
        // int a[n]; holds no values until a loop fills it.
        value =
          length &&
          node('NewArray', {
            length,
            fill: start === 'text' ? text('') : number(0),
          });
      }
      if (this.accept('=')) {
        value = this.expression();
      }
      const line = this.peek().line;
      this.endStatement();
      const declaration = node('Declaration', { name: variable, type, value });
      return length && value?.kind === 'ArrayLiteral'
        ? cArrayInitializer(declaration, length, line)
        : declaration;
    }

    simpleStatement() {
      const store = this.isElementAssignment();
      return store ? this.elementAssignment(store) : super.simpleStatement();
    }

    // name[index] = value, or name(index) = value where parentheses index.
    // Returns the closing symbol of the index.
    isElementAssignment() {
      // Native updates evaluate their target once and retain the written operator.
      if (this.syntax.preserveBorrows || this.peek().type !== 'name') {
        return undefined;
      }
      if (this.syntax.id === 'matlab' && this.is('{', 1)) {
        return matchingStore(this, 1, '{', '}');
      }
      const [open, close] = parenthesesIndex.has(this.syntax.id)
        ? ['(', ')']
        : ['[', ']'];
      const start = this.syntax.id === 'perl' && this.is('->', 1) ? 2 : 1;
      if (!this.is(open, start)) {
        return undefined;
      }
      return matchingStore(this, start, open, close);
    }

    elementAssignment(close) {
      const append = phpAppend(this);
      if (append) {
        return append;
      }
      const variable = this.next().value;
      if (this.syntax.id === 'perl') {
        this.accept('->');
      }
      this.next();
      const written = arrayOperand(this.expression());
      this.expect(close);
      const index = offset(written, -(this.syntax.arrayBase ?? 0));
      const symbol = this.next().value;
      const step = symbol === '++' || symbol === '--';
      let value = step ? updateValue(this, index) : this.expression();
      const operator = compoundMeanings[step ? `${symbol[0]}=` : symbol];
      if (operator) {
        value = node('Binary', {
          operator,
          left: node('Index', { array: name(variable), index }),
          right: value,
        });
      } else if (symbol !== '=' && symbol !== this.syntax.assignment) {
        throw new SyntaxError(
          `Unsupported element assignment "${symbol}"`,
          this.peek().line
        );
      }
      this.endStatement();
      return node('IndexAssignment', { name: variable, index, value });
    }
  };

export const withArrays = (Base) =>
  withArrayStatements(withArrayExpressions(withArrayConstructors(Base)));

// Rust integer casts truncate a Unicode code point to the target width.
function rustCharacterCast(value, type, line) {
  const point = value.codePointAt(0);
  switch (type) {
    case 'u8':
      return number(point & 255);
    case 'u16':
      return number(point & 65535);
    case 'i8':
      return number((point << 24) >> 24);
    case 'i16':
      return number((point << 16) >> 16);
    default:
      if (/^[iu](?:32|64|128|size)$/u.test(type)) {
        return number(point);
      }
      throw new SyntaxError('Unsupported Rust character conversion', line);
  }
}

// Array(n) has holes, but keys() visits every index. Bound literal expansion
// so a short source cannot force allocation of an arbitrarily large tree.
function spreadIndices(parser) {
  const { line } = parser.expect('Array');
  parser.expect('(');
  const size = parser.next();
  for (const token of [')', '.', 'keys', '(', ')', ']']) {
    parser.expect(token);
  }
  if (
    size.type !== 'number' ||
    !/^(?:0|[1-9][0-9]*)$/u.test(size.value) ||
    Number(size.value) + (parser.expandedIndices ?? 0) > 1024 ||
    parser.tokens.some(
      (token, i) =>
        token.type === 'name' &&
        token.value === 'Array' &&
        (parser.tokens[i + 1]?.value !== '(' ||
          parser.tokens[i - 1]?.value === 'function')
    )
  ) {
    throw new SyntaxError(
      'Expected unshadowed Array with a bounded literal length',
      line
    );
  }
  parser.expandedIndices = (parser.expandedIndices ?? 0) + Number(size.value);
  return node('ArrayLiteral', {
    elements: Array.from({ length: Number(size.value) }, (_, index) =>
      number(index)
    ),
  });
}
