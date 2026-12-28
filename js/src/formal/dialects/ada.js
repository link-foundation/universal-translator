// Ada (GNAT): a main procedure whose declarative part holds the
// subprograms and variables, and whose statements follow begin.

import { renderLines } from '../../translation/emission-map.js';
import { subprogramPrelude, unusedParameters } from '../subprogram-closures.js';
import {
  add,
  block,
  laterCalls,
  node,
  number,
  text,
  walk,
} from '../../meta/tree.js';
import { ioOperations } from '../../meta/io.js';
import { instance, vectors, readVectors } from '../ada-vectors.js';
import { offset } from '../arrays.js';
import { SyntaxError } from '../lexer.js';
import {
  needsIntegerPower,
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
  writeRuntimeOperation,
} from '../runtime-operations.js';
import { adaControls, buildsText } from '../text-building.js';
import { comparisons, isReal, realValue } from '../numbers.js';
import { descendingRangeError, literalRangeBound } from '../stepped-range.js';
import {
  declaredVariables,
  keywordParser,
  readCallbackType,
} from './shared.js';

// The output procedures of Ada.Text_IO and of an Integer_IO instance.
const outputWords = new Set(['put', 'put_line', 'new_line']);
const adaTypes = new Map([
  ['integer_array', 'array'],
  ['real_array', 'array<real>'],
  ['text_array', 'array<text>'],
  ['long_float', 'real'],
]);
const arrayTypes = new Map([
  ['array', ['array', 'Integer_Array']],
  ['array<integer>', ['array', 'Integer_Array']],
  ['array<real>', ['real_array', 'Real_Array']],
  ['array<text>', ['text_array', 'Text_Array']],
]);

function printedOperand(value) {
  if (
    value.kind === 'Call' &&
    value.callee.toLowerCase() === 'ada.characters.handling.to_lower' &&
    value.arguments.length === 1 &&
    value.arguments[0].kind === 'AdaTextImage'
  ) {
    return value.arguments[0].value;
  }
  return value;
}

function readGnatOutput(parser) {
  const word = parser.peek(4).value.toLowerCase();
  const stream = parser.peek(10).value.toLowerCase();
  const prefix = [
    'gnat',
    '.',
    'io',
    '.',
    word,
    '(',
    'gnat',
    '.',
    'io',
    '.',
    stream,
    ',',
  ];
  if (
    !parser.gnatIO ||
    (word !== 'put' && word !== 'put_line') ||
    (stream !== 'standard_output' && stream !== 'standard_error') ||
    !prefix.every((token, index) => parser.is(token, index))
  ) {
    return undefined;
  }
  parser.position += prefix.length;
  const value = parser.expression();
  parser.expect(')');
  parser.expect(';');
  const stderr = stream === 'standard_error';
  if (stderr && value.kind !== 'Text') {
    throw new SyntaxError(
      'Ada standard error requires literal text',
      parser.peek().line
    );
  }
  return node(stderr ? 'PrintError' : 'Print', {
    value,
    newline: word === 'put_line',
  });
}

// for I in T range First .. Last loop: the meta loop stops before its end.
function parseAdaFor(parser) {
  const variable = parser.expectName();
  parser.expect('in');
  const reverse = parser.accept('reverse');
  if (parser.is('range', 1)) {
    parser.position += 2;
  }
  const first = parser.expression();
  parser.expect('..');
  const last = parser.expression();
  if (reverse) {
    const step = number(-1);
    const end = literalRangeBound(last, first, step, 1);
    if (end === undefined) {
      throw new SyntaxError(descendingRangeError, parser.peek().line);
    }
    return node('CountingLoop', {
      variable,
      start: last,
      end: number(end),
      step,
      body: parser.loopBody(),
    });
  }
  return node('CountingLoop', {
    variable,
    start: first,
    end: add(last, number(1)),
    body: parser.loopBody(),
  });
}

// Statements: if, while, for, return, null, assignments, calls and output.
const statements = (Base) =>
  class AdaStatements extends Base {
    statement() {
      if (this.accept('if')) {
        return this.adaIf();
      }
      if (this.accept('while')) {
        const condition = this.expression();
        return node('While', { condition, body: this.loopBody() });
      }
      if (this.accept('for')) {
        return parseAdaFor(this);
      }
      if (this.accept('exit')) {
        const transfer = node('LoopControl', { action: 'break' });
        const result = this.accept('when')
          ? node('If', {
              condition: this.expression(),
              then: block([transfer]),
            })
          : transfer;
        this.expect(';');
        return result;
      }
      if (this.accept('return')) {
        const value = this.is(';') ? undefined : this.expression();
        return node('Return', { value });
      }
      const output = readGnatOutput(this);
      if (output) {
        return output;
      }
      if (outputWords.has(this.peek().value.toLowerCase())) {
        return this.output();
      }
      if (this.accept('declare')) {
        return this.declareBlock();
      }
      const store = this.isElementAssignment();
      if (store) {
        return this.elementAssignment(store);
      }
      if (this.peek().type === 'name' && this.is(':=', 1)) {
        const name = this.next().value;
        this.next();
        return node('Assignment', {
          name,
          operator: '=',
          value: this.expression(),
        });
      }
      return node('Evaluate', { expression: this.called(this.expression()) });
    }

    // declare Name : Integer_Array (0 .. Last) := ...; begin ... end; holds
    // arrays and the statements after them, which the meta program lists
    // in the same block.
    declareBlock() {
      const statements = [];
      this.skipLines();
      while (!this.accept('begin')) {
        const variable = this.expectName();
        this.expect(':');
        statements.push(
          this.is('system')
            ? poolArray(this, variable)
            : localArray(this, variable)
        );
        this.expect(';');
        this.skipLines();
      }
      statements.push(...this.statementsUntil(() => this.is('end')));
      this.expect('end');
      return node('Sequence', { statements: readVectors(statements) });
    }

    // Put (A, 0); Put (": "); Put_Line (B); on one line print one line.
    output() {
      const parts = [];
      while (outputWords.has(this.peek().value.toLowerCase())) {
        const word = this.next().value.toLowerCase();
        if (word === 'new_line') {
          this.accept(';');
          return node('Print', { value: this.joined(parts), newline: true });
        }
        this.expect('(');
        const value = this.expression();
        parts.push(printedOperand(value));
        // The width of an integer, or the layout of a real.
        while (this.accept(',')) {
          this.expression();
        }
        this.expect(')');
        this.accept(';');
        if (word === 'put_line') {
          return node('Print', { value: this.joined(parts), newline: true });
        }
      }
      return node('Print', { value: this.joined(parts), newline: false });
    }

    joined(parts) {
      if (parts.length === 0) {
        return text('');
      }
      return parts.length === 1
        ? parts[0]
        : node('Interpolation', { parts, type: 'text' });
    }

    loopBody() {
      this.expect('loop');
      const body = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.expect('loop');
      return block(body);
    }

    // if ... then ... elsif ... then ... else ... end if;
    adaIf() {
      const condition = this.expression();
      this.expect('then');
      const then = block(
        this.statementsUntil(
          () => this.is('elsif') || this.is('else') || this.is('end')
        )
      );
      if (this.accept('elsif')) {
        return node('If', { condition, then, otherwise: this.adaIf() });
      }
      let otherwise;
      if (this.accept('else')) {
        otherwise = block(this.statementsUntil(() => this.is('end')));
      }
      this.expect('end');
      this.expect('if');
      return node('If', { condition, then, otherwise });
    }
  };

// Expressions: array aggregates and attributes.
function specialPrimary(parser) {
  if (
    parser.inputs?.has(parser.peek().value.toLowerCase()) &&
    parser.is('(', 1)
  ) {
    parser.position += 2;
    const value = parser.expression();
    parser.expect(')');
    return value;
  }
  if (
    parser.peek().type === 'name' &&
    parser.is('.', 1) &&
    parser.is('all', 2)
  ) {
    const callee = parser.expectName();
    parser.position += 2;
    return node('Call', { callee, arguments: [] });
  }
  return parser.emptyArray();
}

const expressions = (Base) =>
  class AdaExpressions extends Base {
    // [others => V] is the array of n values V; [A, B] and [0 => A] list
    // the values. Ada 2022 writes array aggregates in square brackets;
    // the older parentheses are read too.
    aggregate(length) {
      const close = this.accept('[') ? ']' : (this.expect('('), ')');
      if (this.accept('others')) {
        this.expect('=>');
        const fill = this.expression();
        this.expect(close);
        return length.kind === 'Number' && length.value === 0
          ? node('ArrayLiteral', { elements: [] })
          : node('NewArray', { length, fill });
      }
      if (this.peek().type === 'number' && this.is('=>', 1)) {
        this.position += 2;
      }
      return this.literal(close);
    }

    emptyArray() {
      // The null range avoids the predecessor of the index type's minimum,
      // which GNAT uses for a bare empty aggregate of an unconstrained array.
      if (
        this.is('[') &&
        this.peek(1).type === 'number' &&
        this.peek(1).value === '0' &&
        this.is('..', 2) &&
        this.is('-', 3) &&
        this.peek(4).type === 'number' &&
        this.peek(4).value === '1' &&
        ['=>', '<', '>', ']'].every((token, index) => this.is(token, index + 5))
      ) {
        this.position += 9;
        return node('ArrayLiteral', { elements: [] });
      }
      return undefined;
    }

    qualifiedArray() {
      this.expect("'");
      this.expect('[');
      const elements = [];
      do {
        const index = this.next();
        if (
          index.type !== 'number' ||
          index.value !== String(elements.length)
        ) {
          throw new SyntaxError(
            'Ada array literal indices must start at zero and be consecutive',
            index.line
          );
        }
        this.expect('=>');
        elements.push(this.expression());
      } while (this.accept(','));
      this.expect(']');
      return node('ArrayLiteral', { elements });
    }

    primary() {
      const special = specialPrimary(this);
      if (special) {
        return special;
      }
      const value = super.primary();
      const name = value.kind === 'Name' ? value.name.toLowerCase() : '';
      if (!name || !this.is("'")) {
        return value;
      }
      if (name === 'long_long_integer' && this.is('(', 1)) {
        this.position += 2;
        const operand = this.expression();
        this.expect(')');
        return operand;
      }
      if (this.is('access', 1)) {
        this.position += 2;
        return node('FunctionReference', { name: value.name });
      }
      if (arrayTypes.has(adaTypes.get(name)) && this.is('[', 1)) {
        return this.qualifiedArray();
      }
      if (
        ['long_long_integer', 'boolean'].includes(name) &&
        this.is('image', 1)
      ) {
        this.position += 2;
        this.expect('(');
        const operand = this.expression();
        this.expect(')');
        return node('AdaTextImage', { value: operand });
      }
      return value;
    }

    // Both names and function results can be array attribute prefixes.
    postfix() {
      const value = super.postfix();
      if (this.is("'") && this.is('length', 1)) {
        this.position += 2;
        return value.kind === 'Name'
          ? node('Length', { array: value })
          : node('AdaArrayLength', { value });
      }
      return value;
    }
  };

function vectorPackage(parser, [type, owner, item, array]) {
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

function localArray(parser, name) {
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
function poolArray(parser, pool) {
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
function objectDeclaration(parser, items) {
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

const parser = (Base) =>
  class AdaParser extends statements(expressions(keywordParser(Base))) {
    typeOf(spelling) {
      return adaTypes.get(spelling.toLowerCase()) ?? super.typeOf(spelling);
    }

    // `null;` stands for a block without statements.
    statementsUntil(done) {
      return super
        .statementsUntil(() => {
          while (this.accept('null')) {
            this.skipLines();
          }
          return done();
        })
        .flatMap((statement) =>
          statement.kind === 'Sequence' ? statement.statements : [statement]
        );
    }

    // "and then" and "or else" are single operators.
    constructor(tokens, syntax) {
      const merged = [];
      for (const token of tokens) {
        const previous = merged.at(-1)?.value.toLowerCase();
        const word = token.value?.toLowerCase?.();
        if (
          token.type === 'name' &&
          ((previous === 'and' && word === 'then') ||
            (previous === 'or' && word === 'else'))
        ) {
          merged.at(-1).value = `${previous} ${word}`;
        } else {
          merged.push({ ...token });
        }
      }
      super(merged, syntax);
    }

    registerUnit(unit) {
      this.commonLibrary ||= unit === 'common_library';
      this.gnatIO ||= unit === 'gnat.io';
      this.localPool ||= unit === 'system.pool_local';
    }

    program() {
      const items = [];
      this.gatherComments(items);
      while (this.is('with') || this.is('use')) {
        if (this.accept('with')) {
          do {
            let unit = this.expectName();
            while (this.accept('.')) {
              unit += `.${this.expectName()}`;
            }
            unit = unit.toLowerCase();
            this.registerUnit(unit);
            items.push(node('Import', { text: `with ${unit}` }));
          } while (this.accept(','));
          this.expect(';');
        } else {
          this.skipDeclaration();
        }
        this.gatherComments(items);
      }
      this.expect('procedure');
      this.expectName();
      this.expect('is');
      while (!this.accept('begin')) {
        this.gatherComments(items);
        this.skipLines();
        const vector =
          this.is('package') && vectors.find(([, owner]) => this.is(owner, 1));
        if (vector) {
          vectorPackage(this, vector);
        } else if (this.is('function') || this.is('procedure')) {
          const routine = readInputFunction(this) ? undefined : this.routine();
          if (routine) {
            items.push(routine);
          }
        } else if (!this.is('begin')) {
          objectDeclaration(this, items);
        }
      }
      items.push(...this.statementsUntil(() => this.is('end')));
      this.expect('end');
      this.skipLine();
      this.skipLines();
      return node('SourceProgram', { language: this.syntax.id, items });
    }

    // A variable, a package instance or a use clause, up to its semicolon.
    skipDeclaration() {
      while (!this.accept(';')) {
        this.next();
      }
    }

    // function Name (A, B : T; C : T) return T is ... begin ... end Name;
    // A heading that ends with a semicolon only announces the body.
    routine() {
      const isFunction = this.next().value.toLowerCase() === 'function';
      const name = this.expectName();
      const parameters = [];
      if (this.accept('(')) {
        while (!this.is(')')) {
          const names = [this.expectName()];
          while (this.accept(',')) {
            names.push(this.expectName());
          }
          this.expect(':');
          this.accept('in');
          const type = this.accept('access')
            ? readCallbackType(this, 'return')
            : this.typeOf(this.expectName());
          names.forEach((parameter) =>
            parameters.push({ name: parameter, type })
          );
          if (!this.accept(';')) {
            break;
          }
        }
        this.expect(')');
      }
      const returnType = isFunction
        ? (this.expect('return'), this.typeOf(this.expectName()))
        : 'nothing';
      if (this.accept(';')) {
        return undefined;
      }
      this.expect('is');
      const declarations = [];
      this.gatherComments(declarations);
      while (!this.accept('begin')) {
        objectDeclaration(this, declarations);
        this.gatherComments(declarations);
      }
      const body = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.skipLine();
      // `Number := Initial_Number;` first declares the copy of a parameter.
      const copied = (statement) =>
        statement.kind === 'Assignment' &&
        !declarations.some(
          ({ kind, name }) =>
            kind === 'Declaration' &&
            name.toLowerCase() === statement.name.toLowerCase()
        ) &&
        parameters.some(({ name: source }) => source === statement.value.name);
      for (let index = 0; body[index] && copied(body[index]); index += 1) {
        const { name: copy, value } = body[index];
        body[index] = node('Declaration', { name: copy, value, mutable: true });
      }
      return node('Function', {
        name,
        parameters,
        returnType,
        body: block([...declarations, ...body]),
      });
    }
  };

// Output statements, which Ada writes one item at a time.
const outputEmitter = (Base) =>
  class AdaOutputEmitter extends Base {
    // Integers are written by an Integer_IO instance, without padding.
    put(part, last) {
      const value = this.expression(part);
      if (part.kind === 'Text' || part.type === 'text') {
        this.uses.add('text_io');
        return `${last ? 'Put_Line' : 'Put'} (${this.builtText ? this.asString(value) : value});`;
      }
      this.uses.add('text_io');
      // A real is written as the text the routine makes of it.
      if (isReal(part)) {
        return `${last ? 'Put_Line' : 'Put'} (${this.printed(part)});`;
      }
      if (part.type === 'boolean') {
        this.uses.add('text-handling');
        return `${last ? 'Put_Line' : 'Put'} (Ada.Characters.Handling.To_Lower (Boolean'Image (${value})));`;
      }
      this.uses.add('integer_io');
      const written = `Put (${value}, 0);`;
      return last ? `${written} New_Line;` : written;
    }

    rawOutput(value) {
      // GNAT.IO writes the integer without Ada.Text_IO closing the line at exit.
      if (
        value.kind === 'Number' &&
        Number.isInteger(value.value) &&
        value.value >= -2147483648 &&
        value.value <= 2147483647
      ) {
        this.uses.add('gnat_io');
        return `GNAT.IO.Put (GNAT.IO.Standard_Output, ${this.expression(value)});`;
      }
      if (
        value.kind !== 'Interpolation' &&
        (value.kind === 'Text' || value.type === 'text')
      ) {
        this.uses.add('gnat_io');
        const item = this.expression(value);
        return `GNAT.IO.Put (GNAT.IO.Standard_Output, ${this.builtText ? this.asString(item) : item});`;
      }
      return undefined;
    }

    print({ value, newline }) {
      if (!newline) {
        const raw = this.rawOutput(value);
        if (raw) {
          return raw;
        }
      }
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      if (newline && parts.length === 1 && parts[0].kind === 'Text') {
        this.uses.add('text_io');
        return parts[0].value === ''
          ? 'New_Line;'
          : `Put_Line (${this.quote(parts[0].value)});`;
      }
      return parts
        .map((part, index) =>
          this.put(part, newline && index === parts.length - 1)
        )
        .join(' ');
    }

    printError({ value, newline }) {
      if (
        value.kind !== 'Text' ||
        [...value.value].some(
          (character) => character < ' ' || character === '\x7f'
        )
      ) {
        throw new Error('Ada standard error requires a printable text literal');
      }
      this.uses.add('gnat_io');
      const call = newline ? 'Put_Line' : 'Put';
      return `GNAT.IO.${call} (GNAT.IO.Standard_Error, ${this.quote(value.value)});`;
    }
  };

// Whether a statement after an array's declaration stores into it. GNAT
// (-gnatwk) wants an array that nothing stores into to be constant.
const changes = (statements, name) => {
  let found = false;
  walk({ kind: 'Block', statements }, (current) => {
    if (
      (current.kind === 'IndexAssignment' || current.kind === 'Assignment') &&
      current.name === name
    ) {
      found = true;
    }
  });
  return found;
};

const isArrayDeclaration = (statement) =>
  statement.kind === 'Declaration' &&
  (arrayTypes.has(statement.type) ||
    ['ArrayLiteral', 'NewArray'].includes(statement.value?.kind));

// Keep small static arrays on the stack. GNAT reclaims the other
// allocations when the local pool leaves scope, including on return.
function freshPrefix(program, base) {
  const names = new Set();
  walk(program, ({ name, variable, callee }) => {
    for (const word of [name, variable, callee]) {
      if (typeof word === 'string') {
        names.add(word.toLowerCase());
      }
    }
  });
  let prefix = `${base}_`;
  let suffix = 2;
  while ([...names].some((name) => name.startsWith(prefix.toLowerCase()))) {
    prefix = `${base}${suffix++}_`;
  }
  return prefix;
}

// Keep comparisons and negations of initialized locals dynamic. GNAT
// otherwise diagnoses the source program's branches as constant (-gnatwc).
function testedLocals(body) {
  const names = new Set();
  walk(body, ({ operator, operand, left, right, condition }) => {
    if (operator === 'not' && operand?.kind === 'Name') {
      names.add(operand.name);
    }
    if (condition?.kind === 'Name') {
      names.add(condition.name);
    }
    if (comparisons.has(operator)) {
      if (left?.kind === 'Name' && ['Name', 'Number'].includes(right?.kind)) {
        names.add(left.name);
      } else if (left?.kind === 'Number' && right?.kind === 'Name') {
        names.add(right.name);
      }
    }
  });
  return names;
}

function inputFunction(name, type) {
  return `function ${name} (Item : ${type}) return ${type} is (Item);`;
}

// Only unwrap calls after recognizing the complete generated definition.
function readInputFunction(parser) {
  const name = parser.peek(1).value;
  if (!/^ut_input[0-9]*_(?:boolean|integer)$/iu.test(name)) {
    return false;
  }
  const type = /boolean$/iu.test(name) ? 'Boolean' : 'Long_Long_Integer';
  const tokens = inputFunction(name, type).match(/\w+|[^\s]/gu);
  if (!tokens.every((word, index) => parser.is(word, index))) {
    return false;
  }
  parser.position += tokens.length;
  parser.inputs ??= new Set();
  parser.inputs.add(name.toLowerCase());
  return true;
}

function literalValues(emitter, elements, real) {
  const values = elements.map((element) =>
    emitter.expression(
      realValue(element, real ? 'real' : undefined, emitter.syntax)
    )
  );
  return values.length === 1 ? `[0 => ${values[0]}]` : `[${values.join(', ')}]`;
}

function allocatedArray(emitter, name, kind, bounds, fill) {
  emitter.uses.add('ada-local-pool');
  const pool = `${emitter.poolPrefix}${name}_Pool`;
  const pointer = `${emitter.poolPrefix}${name}_Access`;
  emitter.line(`${pool} : System.Pool_Local.Unbounded_Reclaim_Pool;`);
  emitter.line(`type ${pointer} is access ${kind};`);
  emitter.line(`for ${pointer}'Storage_Pool use ${pool};`);
  return `${name} : ${kind} renames ${pointer}'(new ${kind}'[${bounds} => ${fill}]).all;`;
}

function qualifyIndices(expression, indices) {
  // A loop index has a constrained subtype. Qualify it with the full
  // integer type so GNAT accepts comparisons outside that range.
  if (expression.kind === 'Binary' && expression.type === 'boolean') {
    for (const side of ['left', 'right']) {
      const part = expression[side];
      if (part.kind === 'Name' && indices.includes(part.name)) {
        expression = {
          ...expression,
          [side]: { ...part, name: `Long_Long_Integer'(${part.name})` },
        };
      }
    }
  }
  return expression;
}

const textEmitter = (Base) =>
  class AdaTextEmitter extends outputEmitter(Base) {
    quote(value) {
      let literal = '"';
      for (const character of value) {
        const code = character.codePointAt(0);
        if (code < 32 || code === 127) {
          this.uses.add('text-latin-1');
          const name = adaControls[code === 127 ? 32 : code];
          literal += `" & Ada.Characters.Latin_1.${name} & "`;
        } else {
          literal += character === '"' ? '""' : character;
        }
      }
      return `${literal}"`;
    }

    type(type) {
      if (this.builtText && type === 'text') {
        this.uses.add('unbounded-use');
        return 'Unbounded_String';
      }
      return super.type(type);
    }

    asText(value) {
      return `Ada.Strings.Unbounded.To_Unbounded_String (${value})`;
    }

    asString(value) {
      return `Ada.Strings.Unbounded.To_String (${value})`;
    }

    interpolation(parts) {
      this.uses.add('unbounded-use');
      const values = parts.map((part) => {
        if (part.type === 'text' || part.kind === 'Text') {
          return this.expression(part);
        }
        if (part.type === 'real') {
          return this.asText(this.printed(part));
        }
        const value = this.expression(part);
        if (part.type === 'boolean') {
          this.uses.add('text-handling');
          return this.asText(
            `Ada.Characters.Handling.To_Lower (Boolean'Image (${value}))`
          );
        }
        this.uses.add('text-fixed');
        return this.asText(
          `Ada.Strings.Fixed.Trim (Long_Long_Integer'Image (${value}), Ada.Strings.Left)`
        );
      });
      if (values.length < 2) {
        values.unshift(this.asText('""'));
      }
      return `(${values.join(` ${this.syntax.operators.concatenate} `)})`;
    }

    fileOrStream(expression) {
      if (
        expression.kind === 'ReadLine' ||
        expression.kind === 'ReadCharacter'
      ) {
        const call =
          expression.kind === 'ReadLine'
            ? 'Common_Library.Read_Line'
            : 'Common_Library.Read_Character';
        return this.builtText ? this.asText(call) : call;
      }
      const spec = ioOperations.get(expression.kind);
      if (spec?.filesystem || spec?.stream) {
        const bytes = ['ReadFileBytes', 'WriteFileBytes'].includes(
          expression.kind
        );
        const values = expression.arguments.map((part, index) => {
          const value = this.expression(part);
          const parameter = spec.parameters[index];
          const string =
            parameter !== 'size' && !(bytes && parameter === 'contents');
          return this.builtText && string ? this.asString(value) : value;
        });
        const prefix = bytes ? '' : 'Common_Library.';
        const call = `${prefix}${expression.callee} (${values.join(', ')})`;
        return this.builtText && spec.result === 'text'
          ? this.asText(call)
          : call;
      }
      return undefined;
    }

    // Ada writes a space between a subprogram and its arguments, and calls
    // a subprogram without parameters by its name alone.
    expression(expression, parent = 0) {
      if (needsIntegerPower(expression)) {
        return writeRuntimeOperation(this, {
          kind: 'IntegerPower',
          arguments: [expression.left, expression.right],
        });
      }
      expression = qualifyIndices(expression, this.indices);
      if (expression.kind === 'ProcessArguments') {
        return writeRuntimeOperation(this, expression);
      }
      const call = this.fileOrStream(expression);
      if (call) {
        return call;
      }
      if (this.builtText && expression.kind === 'Text') {
        return this.asText(this.quote(expression.value));
      }
      if (!['Call', 'CollectionCall'].includes(expression.kind)) {
        return super.expression(expression, parent);
      }
      const values = expression.arguments.map((part) => {
        const value = this.expression(part);
        return this.builtText &&
          (expression.library === 'common' ||
            expression.kind === 'CollectionCall') &&
          part.type === 'text'
          ? this.asString(value)
          : value;
      });
      const written = values.length
        ? `${expression.callee} (${values.join(', ')})`
        : expression.callee;
      return this.builtText &&
        expression.kind === 'CollectionCall' &&
        expression.type === 'text'
        ? this.asText(written)
        : written;
    }
  };

// Statements and the declarative parts of subprograms.
function vectorDeclaration(emitter, type, name, value) {
  const owner = instance(type);
  if (type === 'array<text>') {
    emitter.uses.add('unbounded-use');
  }
  emitter.uses.add(owner);
  return `${name} : ${owner}.Vector := ${owner}.Create (${emitter.expression(value)});`;
}

// The loop declares its own variable, of the type its range names
// (literal bounds alone would make it an Integer).
function writeCountingLoop(emitter, { variable, start, end, body }) {
  const last = emitter.expression(add(end, number(-1)));
  const range = `${emitter.type('integer')} range ${emitter.expression(start)} .. ${last}`;
  emitter.line(`for ${variable} in ${range} loop`);
  emitter.indices.push(variable);
  try {
    emitter.indented(body);
  } finally {
    emitter.indices.pop();
  }
  emitter.line('end loop;');
}

function scalarDeclaration(emitter, name, type, value) {
  const written = emitter.expression(value ?? number(0));
  // Stream reads are already dynamic. Keep each read at its assignment.
  if (
    value?.kind !== 'ReadByte' &&
    emitter.tested.has(name) &&
    ['integer', 'boolean'].includes(type)
  ) {
    emitter.uses.add(`ada-input-${type}`);
    return `${name} := ${emitter.inputPrefix}${type} (${written});`;
  }
  return `${name} := ${written};`;
}

const statementEmitter = (Base) =>
  class AdaStatementEmitter extends textEmitter(Base) {
    // An array is declared, with its bounds, in a declare block that holds
    // the statements after it.
    body(statements) {
      if (statements.statements.length === 0) {
        this.line('null;');
      }
      const all = statements.statements;
      const first = all.findIndex(isArrayDeclaration);
      if (first < 0) {
        super.body(statements);
        return;
      }
      super.body({ ...statements, statements: all.slice(0, first) });
      let last = first;
      while (last < all.length && isArrayDeclaration(all[last])) {
        last += 1;
      }
      this.line('declare');
      this.depth += 1;
      const remaining = all.slice(last);
      for (const statement of all.slice(first, last)) {
        const constant = !changes(remaining, statement.name);
        this.line(this.arrayDeclaration(statement, constant));
      }
      this.depth -= 1;
      this.line('begin');
      this.indented({ ...statements, statements: remaining });
      this.line('end;');
    }

    // Name : Integer_Array (0 .. Last) := [others => V], or the values.
    arrayDeclaration({ name, value, type, growing }, constant = false) {
      const real = type === 'array<real>';
      const kind = this.routineType(type ?? 'array');
      if (growing) {
        return vectorDeclaration(this, type, name, value);
      }
      const written = `${constant ? 'constant ' : ''}${kind}`;
      // An existing array or a subprogram result supplies its own bounds.
      if (!['ArrayLiteral', 'NewArray'].includes(value.kind)) {
        return `${name} : ${written} := ${this.expression(value)};`;
      }
      const length =
        value.kind === 'NewArray'
          ? value.length
          : number(value.elements.length);
      const bounds = `0 .. ${this.expression(offset(length, -1))}`;
      let values;
      if (value.kind === 'NewArray' || value.elements.length === 0) {
        const fill =
          value.fill ?? (type === 'array<text>' ? text('') : number(0));
        const item = this.expression(
          realValue(fill, real ? 'real' : undefined, this.syntax)
        );
        if (length.kind !== 'Number' || length.value >= 65536) {
          return allocatedArray(this, name, kind, bounds, item);
        }
        values = `[others => ${item}]`;
      } else {
        values = literalValues(this, value.elements, real);
      }
      return `${name} : ${written} (${bounds}) := ${values};`;
    }

    declaration({ name, value, type = 'integer' }) {
      return scalarDeclaration(this, name, type, value);
    }

    indented(body) {
      this.depth += 1;
      this.body(body);
      this.depth -= 1;
    }

    ifStatement(statement) {
      this.line(`if ${this.expression(statement.condition)} then`);
      let current = statement;
      this.indented(current.then);
      while (current.otherwise?.kind === 'If') {
        current = current.otherwise;
        this.line(`elsif ${this.expression(current.condition)} then`);
        this.indented(current.then);
      }
      if (current.otherwise) {
        this.line('else');
        this.indented(current.otherwise);
      }
      this.line('end if;');
    }

    whileStatement({ condition, body }) {
      this.line(`while ${this.expression(condition)} loop`);
      this.indented(body);
      this.line('end loop;');
    }

    indices = [];

    countingLoop(loop) {
      writeCountingLoop(this, loop);
    }

    // Name : Long_Long_Integer;
    variables(body) {
      this.tested = testedLocals(body);
      const variables = declaredVariables(body, { loops: false });
      for (const [variable, type] of variables) {
        if (arrayTypes.has(type)) {
          variables.delete(variable);
          continue;
        }
        this.line(`${variable} : ${this.type(type)};`);
      }
      return variables.size;
    }

    routineType(type) {
      if (arrayTypes.has(type)) {
        const [key, name] = arrayTypes.get(type);
        this.uses.add(key);
        return name;
      }
      return this.type(type);
    }

    arrayLiteral(elements, type = 'array') {
      if (!arrayTypes.has(type)) {
        throw new Error(`Ada cannot write an inline ${type} literal`);
      }
      if (elements.length === 0) {
        return '[0 .. -1 => <>]';
      }
      const real = type === 'array<real>' ? 'real' : undefined;
      const values = elements.map(
        (element, index) =>
          `${index} => ${this.expression(realValue(element, real, this.syntax))}`
      );
      return `${this.routineType(type)}'[${values.join(', ')}]`;
    }

    heading(item) {
      const parameters = item.parameters
        .map(({ name, type }) => `${name} : ${this.routineType(type)}`)
        .join('; ');
      const list = parameters ? ` (${parameters})` : '';
      return item.returnType === 'nothing'
        ? `procedure ${item.name}${list}`
        : `function ${item.name}${list} return ${this.routineType(item.returnType)}`;
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      this.line(`${this.heading(item)} is`);
      this.depth += 1;
      unusedParameters(this, item);
      this.variables(item.body);
      this.depth -= 1;
      this.line('begin');
      this.indented(item.body);
      this.line(`end ${item.name};`);
    }
  };

function runtimePackages(uses, printsReal, closures) {
  return [
    ...(printsReal ? ['Ada.Numerics.Big_Numbers.Big_Integers'] : []),
    ...(printsReal || uses.has('text-fixed') ? ['Ada.Strings.Fixed'] : []),
    ...(uses.has('text-handling') ? ['Ada.Characters.Handling'] : []),
    ...(uses.has('text-latin-1') ? ['Ada.Characters.Latin_1'] : []),
    ...(uses.has('ada-utf8-encoding')
      ? ['Ada.Strings.UTF_Encoding.Wide_Wide_Strings']
      : []),
    ...(closures || uses.has('ada-local-pool') ? ['System.Pool_Local'] : []),
    ...(uses.has('ada-command-line') ? ['Ada.Command_Line'] : []),
    ...(uses.has('ada-discrete-random')
      ? ['Ada.Numerics.Discrete_Random']
      : []),
    ...(uses.has('gnat_io') ? ['GNAT.IO'] : []),
  ];
}

function inputFunctions(emitter) {
  for (const type of ['boolean', 'integer']) {
    if (emitter.uses.has(`ada-input-${type}`)) {
      emitter.line(
        `    ${inputFunction(emitter.inputPrefix + type, emitter.type(type))}`
      );
      emitter.line();
    }
  }
}

const emitter = (Base) =>
  class AdaEmitter extends statementEmitter(Base) {
    // The subprograms come first, announced by their specifications when
    // an earlier one calls them, then the variables of the main procedure.
    program(program) {
      this.nameRealPrinter(program);
      this.builtText = buildsText(program);
      this.poolPrefix = freshPrefix(program, 'Ut_Heap');
      this.inputPrefix = freshPrefix(program, 'Ut_Input');
      walk(program, ({ kind, type, library }) => {
        if (
          kind === 'CollectionCall' ||
          /^(Thread|Tcp)/u.test(kind) ||
          kind === 'ReadFileBytes' ||
          kind === 'WriteFileBytes' ||
          library === 'common'
        ) {
          this.uses.add('ada-library-use');
        }
        if (
          (kind === 'Declaration' && type === 'text') ||
          type === 'array<text>'
        ) {
          this.builtText = true;
        }
      });
      prepareRuntimeOperations(this, program);
      this.depth = 1;
      const announced = this.announcements(program.functions);
      program.functions.forEach((item, index) => {
        this.functionDefinition(item);
        if (this.spacedAfter(program.functions, index)) {
          this.line();
        }
      });
      if (this.variables(program.main)) {
        this.line();
      }
      this.depth = 0;
      this.line('begin');
      this.depth = 1;
      this.comments(program, 'mainComments');
      this.body(program.main);
      this.depth = 0;
      this.line('end Main;');
      const body = this.lines;
      this.lines = [];
      this.comments(program, 'comments');
      if (program.comments.length) {
        this.line();
      }
      this.prelude(program);
      return renderLines(this, [...this.lines, ...announced, ...body]);
    }

    announcements(functions) {
      const lines = laterCalls(functions).map(
        (item) => `    ${this.heading(item)};`
      );
      return lines.length ? [...lines, ''] : [];
    }

    importUnits(program) {
      const units = [
        ...(this.uses.has('text_io') ? ['Ada.Text_IO'] : []),
        ...(this.builtText ? ['Ada.Strings.Unbounded'] : []),
        ...(program.libraryImports ?? []),
      ];
      if (
        vectors.some(([, owner]) => this.uses.has(owner)) &&
        !units.includes('Common_Library')
      ) {
        units.push('Common_Library');
      }
      // A linked Text_Array may only need fully qualified conversions.
      const linked = units.includes('Common_Library');
      for (const unit of units) {
        const qualified =
          (unit === 'Ada.Strings.Unbounded' &&
            !this.uses.has('unbounded-use') &&
            (linked || !this.uses.has('text_array'))) ||
          (unit === 'Common_Library' &&
            !this.uses.has('ada-library-use') &&
            !this.uses.has('text_array') &&
            !this.uses.has('array'));
        this.line(qualified ? `with ${unit};` : `with ${unit}; use ${unit};`);
      }
      return units;
    }

    vectorPackages() {
      for (const [, owner, item, array] of vectors) {
        if (this.uses.has(owner)) {
          this.line(
            `    package ${owner} is new Common_Library.Growing_Arrays (${item}, ${array});`
          );
          this.line();
        }
      }
    }

    // with clauses, the main procedure and the Integer_IO instance.
    prelude(program) {
      const units = this.importUnits(program);
      // The routine that writes a real names what it uses in full.
      const routine = this.realPrinterLines();
      const needed = runtimePackages(
        this.uses,
        routine.length > 0,
        program.subprogramClosures
      );
      for (const unit of needed.filter((unit) => !units.includes(unit))) {
        this.line(`with ${unit};`);
      }
      if (units.length + needed.length) {
        this.line();
      }
      this.line('procedure Main is');
      if (this.uses.has('integer_io')) {
        this.line(
          '    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;'
        );
        this.line();
      }
      if (this.uses.has('array') && !units.includes('Common_Library')) {
        this.line(
          '    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;'
        );
        this.line();
      }
      if (this.uses.has('real_array')) {
        this.line(
          '    type Real_Array is array (Long_Long_Integer range <>) of Long_Float;'
        );
        this.line();
      }
      if (this.uses.has('text_array') && !units.includes('Common_Library')) {
        this.line(
          '    type Text_Array is array (Long_Long_Integer range <>) of Unbounded_String;'
        );
        this.line();
      }
      inputFunctions(this);
      this.vectorPackages();
      for (const line of subprogramPrelude(program, 'ada')) {
        this.line(line);
      }
      if (routine.length) {
        for (const line of routine) {
          this.line(line && `    ${line}`);
        }
        this.line();
      }
      for (const line of runtimeOperationDefinitions(this)) {
        this.line(line && `    ${line}`);
      }
    }
  };

export const ada = { parser, emitter };
