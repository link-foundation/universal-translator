// MATLAB and GNU Octave: a script whose functions come first (Octave
// defines them as the script runs, so `1;` keeps the file a script), and
// whose output goes through fprintf with a format. A function returns by
// setting its output variable and leaving with `return`. Numbers are
// doubles: fix(a / b) divides and rem(a, b) is the remainder.

import { renderLines } from '../../translation/emission-map.js';
import { add, block, node, number, text } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';
import { offset } from '../arrays.js';
import { loopControlAction } from '../loop-control.js';
import { isReal } from '../numbers.js';
import {
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
} from '../runtime-operations.js';
import { literalRangeBound } from '../stepped-range.js';
import { eachStatement, keywordParser } from './shared.js';

// The output variable of every function that returns a value.
const result = 'result';
const rangeError =
  'MATLAB stepped ranges require literal 32-bit integer controls and a nonzero stride';

function steppedBound(start, bound, step, inclusive) {
  const shifted = literalRangeBound(start, bound, step, inclusive ? 1 : -1);
  const last = inclusive ? bound.value : shifted;
  // Keep the distance and the individual terms exact in the native double range.
  return shifted !== undefined &&
    [start.value, last, step.value].every(
      (value) => value >= -2147483648 && value <= 2147483647
    )
    ? shifted
    : undefined;
}

// MATLAB assigns a whole column on each iteration. A row provides one scalar
// per iteration, including when the original vector was a column or empty.
function iterationVector(expression) {
  if (expression.kind !== 'Call' || expression.callee !== 'builtin') {
    return undefined;
  }
  const [callee, array, rows, columns] = expression.arguments;
  return expression.arguments.length === 4 &&
    callee.kind === 'Text' &&
    callee.value === 'reshape' &&
    rows.kind === 'Number' &&
    rows.value === 1 &&
    columns.kind === 'ArrayLiteral' &&
    columns.elements.length === 0
    ? array
    : undefined;
}

// Escapes of a format: a line end, a tab, a backslash.
const formatEscapes = { n: '\n', t: '\t', r: '\r', '\\': '\\' };

// The parts of a format and its values: %d, %g and %s take the next value.
function formatParts(format, values, line) {
  const parts = [];
  let literal = '';
  let index = 0;
  const pattern = /%%|%[cdgs]|\\./y;
  while (index < format.length) {
    pattern.lastIndex = index;
    const found = pattern.exec(format)?.[0];
    if (!found) {
      literal += format[index];
      index += 1;
      continue;
    }
    index += found.length;
    if (found === '%%') {
      literal += '%';
    } else if (found === '%c') {
      const value = values.shift();
      if (value?.kind !== 'Number' || value.value !== 0) {
        throw new SyntaxError('MATLAB %c requires a literal zero', line);
      }
      literal += '\x00';
    } else if (found.startsWith('\\')) {
      literal += formatEscapes[found[1]] ?? found;
    } else {
      if (literal) {
        parts.push(text(literal));
      }
      literal = '';
      parts.push(values.shift());
    }
  }
  if (literal) {
    parts.push(text(literal));
  }
  return parts;
}

function validateErrorFormat(format, values, line) {
  const pattern = /%%|%[cs]|\\[ntr\\]|[%\\]/gu;
  let index = 0;
  const fail = () =>
    new SyntaxError(
      'MATLAB standard error requires a literal format and values',
      line
    );
  for (const [part] of format.matchAll(pattern)) {
    if (part === '%' || part === '\\') {
      throw fail();
    }
    if (part === '%c') {
      index += 1; // formatParts checks that %c receives a literal zero.
    } else if (part === '%s' && values[index++]?.kind !== 'Text') {
      throw fail();
    }
  }
  if (values.length !== index) {
    throw fail();
  }
}

// fprintf writes to stdout by default and to stderr for file identifier 2.
function readOutput(parser) {
  const callee = parser.next().value;
  parser.expect('(');
  if (callee === 'disp') {
    const value = parser.expression();
    parser.expect(')');
    return node('Print', { value, newline: true });
  }
  const file = parser.peek();
  const stderr = file.type === 'number' && file.value === '2';
  if (stderr) {
    parser.next();
    parser.expect(',');
  }
  const line = parser.peek().line;
  const [format, ...values] = parser.formatted();
  if (stderr) {
    validateErrorFormat(format, values, line);
  }
  const newline = /(?:^|[^\\])(?:\\\\)*\\n$/u.test(format);
  const parts = formatParts(
    newline ? format.slice(0, -2) : format,
    values,
    line
  );
  const value =
    parts.length > 1 || parts[0]?.kind === 'Text'
      ? node('Interpolation', { parts })
      : (parts[0] ?? text(''));
  return node(stderr ? 'PrintError' : 'Print', {
    value: parser.merged(value),
    newline,
  });
}

function readCell(parser) {
  if (parser.accept('{')) {
    const elements = parser.elementList('}');
    if (
      elements.some((item) =>
        ['Number', 'Boolean', 'ArrayLiteral'].includes(item.kind)
      )
    ) {
      throw new SyntaxError('Expected a text cell vector', parser.peek().line);
    }
    return node('ArrayLiteral', { elements, type: 'array<text>' });
  }
  if (parser.peek().type !== 'name' || !parser.is('{', 1)) {
    return undefined;
  }
  const array = node('Name', { name: parser.expectName() });
  parser.expect('{');
  const index = offset(parser.expression(), -1);
  parser.expect('}');
  return node('Index', { array, index });
}

// Statements: if, while, for, fprintf, return, assignments and calls.
const statements = (Base) =>
  class MatlabStatements extends Base {
    statement() {
      const token = this.peek();
      const action =
        token.type === 'name' && loopControlAction(this.syntax.id, token.value);
      if (action) {
        this.next();
        this.endStatement();
        return node('LoopControl', { action });
      }
      if (this.accept('if')) {
        return this.matlabIf();
      }
      if (this.accept('while')) {
        const condition = this.expression();
        return node('While', { condition, body: this.untilEnd() });
      }
      if (this.accept('for')) {
        return this.matlabFor();
      }
      if (this.accept('return')) {
        return node('Return', {});
      }
      if (this.is('fprintf') || this.is('disp')) {
        return readOutput(this);
      }
      const store = this.isElementAssignment();
      if (store) {
        return this.elementAssignment(store);
      }
      if (this.peek().type === 'name' && this.is('=', 1)) {
        const name = this.next().value;
        this.next();
        const value = this.expression();
        // A function returns by setting its output variable and leaving.
        if (name === this.result) {
          this.skipLines();
          this.accept('return');
          return node('Return', { value });
        }
        return node('Assignment', { name, operator: '=', value });
      }
      return node('Evaluate', { expression: this.called(this.expression()) });
    }

    // Text in one piece is plain text.
    merged(value) {
      if (value.kind !== 'Interpolation') {
        return value;
      }
      return value.parts.every((part) => part.kind === 'Text')
        ? text(value.parts.map((part) => part.value).join(''))
        : value;
    }

    // The format (as written) and the values of fprintf or sprintf, after
    // the opening bracket.
    formatted() {
      const format = this.next();
      if (format.type !== 'text') {
        throw new SyntaxError('A format must be text', format.line);
      }
      const values = [];
      while (this.accept(',')) {
        values.push(this.expression());
      }
      this.expect(')');
      return [format.value, ...values];
    }

    // The colon range includes its last bound when the stride reaches it.
    matlabFor() {
      const variable = this.expectName();
      this.expect('=');
      const start = this.expression();
      if (!this.accept(':')) {
        const array = iterationVector(start);
        if (!array) {
          throw new SyntaxError(
            'MATLAB iteration expects a scalar range or a row vector',
            this.peek().line
          );
        }
        // MATLAB loops bind a one-cell array for each text column.
        this.skipLines();
        const unpack = [variable, '=', variable, '{', '1', '}', ';'];
        if (unpack.every((token, index) => this.peek(index).value === token)) {
          this.position += unpack.length;
        }
        return node('ForEach', { variable, array, body: this.untilEnd() });
      }
      const control = this.expression();
      const range = this.accept(':')
        ? this.steppedRange(start, control)
        : { end: add(control, number(1)) };
      return node('CountingLoop', {
        variable,
        start,
        ...range,
        body: this.untilEnd(),
      });
    }

    steppedRange(start, step) {
      const last = this.expression();
      const end = steppedBound(start, last, step, true);
      if (end === undefined) {
        throw new SyntaxError(rangeError, this.peek().line);
      }
      return { end: number(end), step };
    }

    untilEnd() {
      const statements = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      return block(statements);
    }

    // if ... elseif ... else ... end: the chain shares one `end`.
    matlabIf() {
      const condition = this.expression();
      const then = block(
        this.statementsUntil(
          () => this.is('elseif') || this.is('else') || this.is('end')
        )
      );
      if (this.accept('elseif')) {
        return node('If', { condition, then, otherwise: this.matlabIf() });
      }
      if (this.accept('else')) {
        return node('If', { condition, then, otherwise: this.untilEnd() });
      }
      this.expect('end');
      return node('If', { condition, then });
    }

    // rem(a, b) is the remainder and sprintf(format, ...) is text.
    primary() {
      if (this.accept('@')) {
        if (!this.is('(')) {
          return node('FunctionReference', { name: this.expectName() });
        }
        const parameters = this.parameterList().map((p) => p.name);
        return node('Lambda', { parameters, body: this.expression() });
      }
      if (this.is('rem') && this.is('(', 1)) {
        this.position += 2;
        const left = this.expression();
        this.expect(',');
        const right = this.expression();
        this.expect(')');
        return node('Binary', { operator: 'remainder', left, right });
      }
      if (this.is('sprintf') && this.is('(', 1)) {
        this.position += 2;
        const line = this.peek().line;
        const [format, ...values] = this.formatted();
        const parts = formatParts(format, values, line);
        return this.merged(node('Interpolation', { parts }));
      }
      return readCell(this) ?? super.primary();
    }
  };

const parser = (Base) =>
  class MatlabParser extends statements(keywordParser(Base)) {
    // `1;`, functions, then the statements of the script; source(...)
    // loads the common library.
    program() {
      const items = [];
      while (this.peek().type !== 'end') {
        this.gatherComments(items);
        if (this.peek().type === 'end') {
          break;
        }
        if (this.peek().type === 'number' && this.is(';', 1)) {
          this.next();
        } else if (this.is('source') && this.is('(', 1)) {
          const start = this.position;
          this.skipLine();
          const used = this.tokens.slice(start, this.position);
          // Keep the distinction between mfilename('fullpath') and
          // mfilename(fullpath) when recognizing an adjacent library.
          const path = used.map(({ type, value }) =>
            type === 'text' ? `'${value.replaceAll("'", "''")}'` : value
          );
          items.push(node('Import', { text: path.join('') }));
        } else if (this.accept('function')) {
          items.push(this.functionDefinition());
        } else {
          items.push(this.statement());
        }
        this.skipLines(items);
      }
      return node('SourceProgram', { language: this.syntax.id, items });
    }

    // function output = name(a, b) ... end, or function name(a, b) ... end.
    functionDefinition() {
      this.result = this.is('=', 1) ? this.next().value : undefined;
      if (this.result) {
        this.expect('=');
      }
      const name = this.expectName();
      const parameters = [];
      if (this.accept('(')) {
        while (!this.accept(')')) {
          parameters.push({ name: this.expectName() });
          this.accept(',');
        }
      }
      const body = this.untilEnd();
      this.result = undefined;
      return node('Function', { name, parameters, body });
    }
  };

// Text in a format: % and \ are doubled, a line end is \n.
function formatText(value, values) {
  return value
    .replace(/'/g, "''")
    .replace(/%/g, '%%')
    .replace(/\\/g, '\\\\')
    .replaceAll('\0', () => {
      values.push('0');
      return '%c';
    })
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/\r/g, '\\r');
}

// Statements: if, while, for, fprintf and the output variable.
const statementEmitter = (Base) =>
  class MatlabStatementEmitter extends Base {
    // Text literals go in the format. Text and formatted reals use %s.
    format(parts, ending = '') {
      const values = [];
      const pieces = parts.map((part) => {
        if (part.kind === 'Text') {
          return formatText(part.value, values);
        }
        values.push(this.printed(part));
        return part.type === 'text' || isReal(part) ? '%s' : '%d';
      });
      return [`'${pieces.join('')}${ending}'`, ...values].join(', ');
    }

    print({ value, newline }) {
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      return `fprintf(${this.format(parts, newline ? '\\n' : '')});`;
    }

    printError({ value, newline }) {
      if (value.kind !== 'Text') {
        throw new Error('MATLAB standard error requires literal text');
      }
      return `fprintf(2, ${this.format([value], newline ? '\\n' : '')});`;
    }

    returnStatement({ value }) {
      if (value) {
        this.line(
          `${this.fragmentResult ?? result} = ${this.expression(value)};`
        );
      }
      return 'return;';
    }

    declaration({ name, value }) {
      return `${name} = ${this.expression(value ?? number(0))};`;
    }

    indented(body) {
      this.depth += 1;
      this.body(body);
      this.depth -= 1;
    }

    ifStatement(statement) {
      this.line(`if ${this.expression(statement.condition)}`);
      let current = statement;
      this.indented(current.then);
      while (current.otherwise?.kind === 'If') {
        current = current.otherwise;
        this.line(`elseif ${this.expression(current.condition)}`);
        this.indented(current.then);
      }
      if (current.otherwise) {
        this.line('else');
        this.indented(current.otherwise);
      }
      this.line('end');
    }

    whileStatement({ condition, body }) {
      this.line(`while ${this.expression(condition)}`);
      this.indented(body);
      this.line('end');
    }

    countingLoop({ variable, start, end, step, body }) {
      const last = step
        ? steppedBound(start, end, step, false)
        : this.expression(add(end, number(-1)));
      if (last === undefined) {
        throw new Error(rangeError);
      }
      const stride = step ? `${this.expression(step)}:` : '';
      this.line(`for ${variable} = ${this.expression(start)}:${stride}${last}`);
      this.indented(body);
      this.line('end');
    }
  };

const emitter = (Base) =>
  class MatlabEmitter extends statementEmitter(Base) {
    // Single quotes keep backslashes; text with a line end is a format.
    quote(value) {
      if (value.includes('\0') || /[\n\t\r]/u.test(value)) {
        return `sprintf(${this.format([text(value)])})`;
      }
      return `'${value.replace(/'/g, "''")}'`;
    }

    interpolation(parts) {
      return `sprintf(${this.format(parts)})`;
    }

    binary(expression, parent) {
      if (expression.operator !== 'remainder') {
        return super.binary(expression, parent);
      }
      const { left, right } = expression;
      return `rem(${this.expression(left)}, ${this.expression(right)})`;
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      let returns = false;
      eachStatement(item.body, (statement) => {
        returns ||= statement.kind === 'Return' && Boolean(statement.value);
      });
      const list = item.parameters.map(({ name }) => name).join(', ');
      const output = returns ? `${result} = ` : '';
      this.line(`function ${output}${item.name}(${list})`);
      this.indented(item.body);
      this.line('end');
    }

    program(program) {
      prepareRuntimeOperations(this, program);
      this.nameRealPrinter(program);
      this.comments(program, 'comments');
      if (program.comments.length) {
        this.line();
      }
      // A file whose first statement defines a function is a function file.
      this.line('1;');
      for (const line of program.libraryImports ?? []) {
        this.line(line);
      }
      const runtimeStart = this.lines.length;
      const helpers = runtimeOperationDefinitions(this);
      if (helpers.length) {
        this.line();
        helpers.forEach((line) => this.line(line));
      }
      program.functions.forEach((item, index) => {
        if (
          index === 0
            ? !helpers.length
            : this.spacedAfter(program.functions, index - 1)
        ) {
          this.line();
        }
        this.functionDefinition(item);
      });
      this.line();
      this.comments(program, 'mainComments');
      this.fragmentResult = program.fragmentResult;
      this.body(program.main);
      const routine = this.realPrinterLines();
      if (routine.length) {
        this.lines.splice(runtimeStart, 0, '', ...routine);
      }
      return renderLines(this, this.lines);
    }
  };

export const matlab = { parser, emitter };
