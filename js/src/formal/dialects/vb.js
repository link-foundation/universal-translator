// Visual Basic .NET: a module whose functions and subs end with End
// Function and End Sub, and whose Sub Main is the entry point.

import { functionType } from '../../meta/callables.js';
import { renderLines } from '../../translation/emission-map.js';
import { add, block, node, number, text } from '../../meta/tree.js';
import { defaultValues, keywordParser } from './shared.js';
import { offset } from '../arrays.js';
import { SyntaxError } from '../lexer.js';
import { realValue } from '../numbers.js';
import { literalRangeBound } from '../stepped-range.js';
import {
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
} from '../runtime-operations.js';

// Words before a procedure that do not change what it means.
const modifiers = ['private', 'public', 'shared', 'friend'];
// The operators Visual Basic binds at different levels: * and / above \,
// and \ above Mod.
const multiplicative = ['multiply', 'divide', 'realDivide', 'remainder'];
// The console procedures Imports System.Console lets a program call bare.
const consoleCallees = { writeline: 'WriteLine', write: 'Write' };
const consoleNames = Object.keys(consoleCallees);

// Func places its result last. Action has no result and permits zero inputs.
function delegateType(parser) {
  parser.expect('system');
  parser.expect('.');
  const action = parser.accept('action');
  if (!action) {
    parser.expect('func');
  } else if (!parser.is('(')) {
    return functionType([], 'nothing');
  }
  parser.expect('(');
  parser.expect('of');
  const args = [];
  do {
    const spelling = parser.expectName();
    const type =
      spelling.toLowerCase() === 'double' ? 'real' : parser.typeOf(spelling);
    if (!['integer', 'text', 'real', 'boolean'].includes(type)) {
      throw new SyntaxError(
        'Expected a scalar delegate type',
        parser.peek().line
      );
    }
    args.push(type);
  } while (parser.accept(','));
  parser.expect(')');
  const result = action ? 'nothing' : args.pop();
  return functionType(args, result);
}

function readType(parser, arrayAfterName = false) {
  if (!arrayAfterName && parser.is('system') && parser.is('.', 1)) {
    return delegateType(parser);
  }
  const spelling = parser.expectName();
  const real = spelling.toLowerCase() === 'double';
  const suffix = parser.accept('(');
  if (suffix) {
    parser.expect(')');
  }
  if (arrayAfterName || suffix) {
    if (spelling.toLowerCase() === 'string') {
      return 'array<text>';
    }
    return real ? 'array<real>' : 'array';
  }
  return real ? 'real' : parser.typeOf(spelling);
}

function inLoop(parser, kind, read) {
  const previous = parser.loopKind;
  parser.loopKind = kind;
  try {
    return read();
  } finally {
    parser.loopKind = previous;
  }
}

function loopTransfer(parser) {
  const action = parser.is('continue') ? 'continue' : 'break';
  const { line } = parser.next();
  if (!parser.loopKind || !parser.accept(parser.loopKind)) {
    throw new SyntaxError(
      'Visual Basic loop transfer requires the innermost For or While',
      line
    );
  }
  parser.endStatement();
  return node('LoopControl', { action });
}

// For I As Long = First To Last ... Next: the meta loop stops before
// its end.
function parseVbFor(parser) {
  const variable = parser.expectName();
  const type = parser.accept('as') ? parser.expectName() : undefined;
  parser.expect('=');
  const start = parser.expression();
  parser.expect('to');
  const last = parser.expression();
  const step = parser.accept('step') ? parser.expression() : undefined;
  let end = add(last, number(1));
  if (step) {
    const bound = literalRangeBound(start, last, step, 1);
    if (type?.toLowerCase() !== 'long' || bound === undefined) {
      throw new SyntaxError(
        'Visual Basic For Step requires an As Long counter, a safe literal range, and a nonzero literal integer stride',
        parser.peek().line
      );
    }
    end = number(bound);
  }
  const body = inLoop(parser, 'for', () =>
    block(parser.statementsUntil(() => parser.is('next')))
  );
  parser.expect('next');
  if (parser.peek().type === 'name') {
    parser.next();
  }
  return node('CountingLoop', {
    variable,
    start,
    end,
    ...(step && { step }),
    body,
  });
}

// Statements: Dim, If, While, For, Return, assignments and calls.
const statements = (Base) =>
  class VisualBasicStatements extends Base {
    statement() {
      if (this.accept('dim')) {
        return this.dim();
      }
      if (this.accept('if')) {
        return this.vbIf();
      }
      if (this.accept('while')) {
        const condition = this.expression();
        const body = inLoop(this, 'while', () => this.until('while'));
        return node('While', { condition, body });
      }
      if (this.accept('for')) {
        return parseVbFor(this);
      }
      if (this.is('continue') || this.is('exit')) {
        return loopTransfer(this);
      }
      if (this.accept('return')) {
        const value =
          this.peek().type === 'newline' || this.peek().type === 'end'
            ? undefined
            : this.expression();
        return node('Return', { value });
      }
      const store = this.isElementAssignment();
      if (store) {
        return this.elementAssignment(store);
      }
      if (this.peek().type === 'name') {
        const assignment = this.assignment();
        if (assignment) {
          return assignment;
        }
      }
      return node('Evaluate', {
        expression: this.imported(this.called(this.expression())),
      });
    }

    // After Imports System.Console, WriteLine and Write are the console's.
    imported(expression) {
      const callee = expression.kind === 'Call' ? expression.callee : '';
      const name = consoleNames.find((word) => word === callee.toLowerCase());
      return name && this.consoleImported
        ? { ...expression, callee: `Console.${consoleCallees[name]}` }
        : expression;
    }

    // name = value, name += value, and name \= value for integer division.
    assignment() {
      if (this.is('\\', 1) && this.is('=', 2)) {
        const name = this.next().value;
        this.position += 2;
        return node('Assignment', {
          name,
          operator: '=',
          value: node('Binary', {
            operator: 'divide',
            left: node('Name', { name }),
            right: this.expression(),
          }),
        });
      }
      const operator = ['=', '+=', '-=', '*=', '/='].find((symbol) =>
        this.is(symbol, 1)
      );
      if (!operator) {
        return undefined;
      }
      const name = this.next().value;
      this.next();
      return node('Assignment', { name, operator, value: this.expression() });
    }

    // Dim name As Type = value: the type is kept when the value is missing.
    // Dim name(last) As Long is an array of zeros up to the index last,
    // and Dim name As Long() = {...} an array of the values.
    dim() {
      const name = this.expectName();
      if (this.accept('(')) {
        const last = this.expression();
        this.expect(')');
        this.expect('as');
        const type = readType(this, true);
        const length = offset(last, 1);
        return node('Declaration', {
          name,
          type,
          value: node('NewArray', {
            length,
            fill:
              type === 'array<real>'
                ? node('Number', { value: 0, type: 'real' })
                : number(0),
          }),
          mutable: true,
        });
      }
      const type = this.accept('as') ? readType(this) : undefined;
      const value = this.accept('=')
        ? this.expression()
        : type === 'real'
          ? number(0)
          : defaultValues[type ?? 'integer'];
      return node('Declaration', {
        name,
        value,
        ...(['real', 'array<real>'].includes(type) && { type }),
        mutable: true,
      });
    }

    // The statements of a block up to End While, End If, End Sub, ...
    until(word) {
      const statements = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.expect(word);
      return block(statements);
    }

    // If ... Then ... ElseIf ... Then ... Else ... End If
    vbIf() {
      const condition = this.expression();
      this.expect('then');
      const then = block(
        this.statementsUntil(
          () => this.is('elseif') || this.is('else') || this.is('end')
        )
      );
      if (this.accept('elseif')) {
        return node('If', { condition, then, otherwise: this.vbIf() });
      }
      if (this.accept('else')) {
        return node('If', { condition, then, otherwise: this.until('if') });
      }
      this.expect('end');
      this.expect('if');
      return node('If', { condition, then });
    }
  };

const parser = (Base) =>
  class VisualBasicParser extends statements(keywordParser(Base)) {
    // The writer joins literal lines with the built-in vbLf. A local
    // declaration or a parameter can hide that case-insensitive name.
    primary() {
      if (this.is('ctype') && this.is('(', 1) && this.is('addressof', 2)) {
        const { line } = this.peek();
        this.position += 3;
        const name = this.expectName();
        this.expect(',');
        const type = delegateType(this);
        this.expect(')');
        this.delegateReferences ??= [];
        this.delegateReferences.push({ name, type, line });
        return node('FunctionReference', { name, type });
      }
      if ((this.is('function') || this.is('sub')) && this.is('(', 1)) {
        const kind = this.next().value.toLowerCase();
        const { parameters, returnType } = this.vbSignature(kind);
        return this.lambdaBlock(parameters, returnType, this.until(kind));
      }
      return this.literalLines();
    }

    literalLines() {
      if (
        this.peek().type !== 'text' ||
        this.peek().style !== 'plain' ||
        !this.is('&', 1)
      ) {
        return super.primary();
      }
      this.lfShadowed ??= this.tokens.some(
        (token, i, tokens) =>
          token.type === 'name' &&
          token.value.toLowerCase() === 'vblf' &&
          (tokens[i - 1]?.value !== '&' || tokens[i + 1]?.value !== '&')
      );
      if (this.lfShadowed) {
        return super.primary();
      }
      const lines = [this.next().value];
      while (
        this.is('&') &&
        this.is('vblf', 1) &&
        this.is('&', 2) &&
        this.peek(3).type === 'text' &&
        this.peek(3).style === 'plain'
      ) {
        this.expect('&');
        this.expect('vblf');
        this.expect('&');
        lines.push(this.next().value);
      }
      return text(lines.join('\n'));
    }

    // Imports, then a module (or a class) of procedures; Sub Main is the
    // entry point.
    program() {
      const items = [];
      this.gatherComments(items);
      while (this.is('imports') || this.is('option')) {
        this.consoleImported ||=
          this.is('imports') &&
          this.is('system', 1) &&
          this.is('.', 2) &&
          this.is('console', 3);
        this.skipLine();
        this.gatherComments(items);
      }
      const container = this.is('class') ? 'class' : 'module';
      this.expect(container);
      this.skipLine();
      this.gatherComments(items);
      while (!this.is('end')) {
        items.push(this.procedure());
        this.gatherComments(items);
      }
      this.expect('end');
      this.expect(container);
      this.gatherComments(items);
      for (const { name, type, line } of this.delegateReferences ?? []) {
        const fn = items.find(
          (item) => item.kind === 'Function' && item.name === name
        );
        if (
          !fn ||
          functionType(
            fn.parameters.map((arg) => arg.type),
            fn.returnType
          ) !== type
        ) {
          throw new SyntaxError(
            'Expected a matching Visual Basic delegate signature',
            line
          );
        }
      }
      return node('SourceProgram', { language: this.syntax.id, items });
    }

    // Function Name(a As Long, b As Long) As Long ... End Function, or
    // Sub Name(...) ... End Sub.
    procedure() {
      while (modifiers.some((word) => this.is(word))) {
        this.next();
      }
      const kind = this.next().value.toLowerCase();
      const name = this.expectName();
      return node('Function', {
        name,
        ...this.vbSignature(kind),
        body: this.until(kind),
      });
    }

    vbSignature(kind) {
      const parameters = [];
      this.expect('(');
      while (!this.accept(')')) {
        this.accept('byval');
        const parameter = this.expectName();
        const arrayAfterName = this.accept('(');
        if (arrayAfterName) {
          this.expect(')');
        }
        this.expect('as');
        parameters.push({
          name: parameter,
          type: readType(this, arrayAfterName),
        });
        this.accept(',');
      }
      const returnType =
        kind === 'function' && this.accept('as') ? readType(this) : 'nothing';
      return { parameters, returnType };
    }
  };

// Statements: Dim, If, While, For and output.
const statementEmitter = (Base) =>
  class VisualBasicStatementEmitter extends Base {
    terminator() {
      return '';
    }

    print({ value, newline }) {
      const procedure = newline ? 'Console.WriteLine' : 'Console.Write';
      const empty = value.kind === 'Text' && value.value === '' && newline;
      return `${procedure}(${empty ? '' : this.expression(value)})`;
    }

    returnStatement({ value }) {
      return value ? `Return ${this.expression(value)}` : 'Return';
    }

    declaration({ name, type, value }) {
      const initial = this.expression(
        realValue(
          value ?? defaultValues[type ?? 'integer'] ?? defaultValues.integer,
          type,
          this.syntax
        )
      );
      const written = ['map', 'stack', 'queue'].includes(type)
        ? 'Object'
        : this.type(type ?? 'integer');
      return `Dim ${name} As ${written} = ${initial}`;
    }

    indented(body, loopKind = this.loopKind) {
      const previous = this.loopKind;
      this.loopKind = loopKind;
      this.depth += 1;
      try {
        this.body(body);
      } finally {
        this.depth -= 1;
        this.loopKind = previous;
      }
    }

    compoundStatement(statement, end) {
      if (statement.kind === 'LoopControl' && this.loopKind) {
        const verb = { continue: 'Continue', break: 'Exit' }[statement.action];
        if (typeof verb === 'string') {
          return this.line(`${verb} ${this.loopKind}`);
        }
      }
      return super.compoundStatement(statement, end);
    }

    ifStatement(statement) {
      this.line(`If ${this.expression(statement.condition)} Then`);
      let current = statement;
      this.indented(current.then);
      while (current.otherwise?.kind === 'If') {
        current = current.otherwise;
        this.line(`ElseIf ${this.expression(current.condition)} Then`);
        this.indented(current.then);
      }
      if (current.otherwise) {
        this.line('Else');
        this.indented(current.otherwise);
      }
      this.line('End If');
    }

    whileStatement({ condition, body }) {
      this.line(`While ${this.expression(condition)}`);
      this.indented(body, 'While');
      this.line('End While');
    }

    countingLoop({ variable, start, end, body }) {
      const last = this.expression(add(end, number(-1)));
      const type = this.type('integer');
      this.line(
        `For ${variable} As ${type} = ${this.expression(start)} To ${last}`
      );
      this.indented(body, 'For');
      this.line('Next');
    }
  };

const emitter = (Base) =>
  class VisualBasicEmitter extends statementEmitter(Base) {
    // Text has no escapes: a quote is doubled and a line end is joined in.
    quote(value) {
      return value
        .split('\n')
        .map((line) => `"${line.replace(/"/g, '""')}"`)
        .join(' & vbLf & ');
    }

    interpolation(parts) {
      const pieces = parts.map((part) =>
        part.kind === 'Text'
          ? part.value
              .replace(/"/g, '""')
              .replace(/\{/g, '{{')
              .replace(/\}/g, '}}')
          : `{${this.expression(part)}}`
      );
      return `$"${pieces.join('')}"`;
    }

    // A multiplicative operand with another operator keeps its parentheses.
    binary(expression, parent) {
      if (!multiplicative.includes(expression.operator)) {
        return super.binary(expression, parent);
      }
      const grouped = (side) =>
        side.kind === 'Binary' &&
        multiplicative.includes(side.operator) &&
        side.operator !== expression.operator
          ? { kind: 'Grouped', expression: side }
          : side;
      return super.binary(
        {
          ...expression,
          left: grouped(expression.left),
          right: grouped(expression.right),
        },
        parent
      );
    }

    expression(expression, parent = 0) {
      if (expression.kind === 'Grouped') {
        return `(${this.expression(expression.expression)})`;
      }
      return super.expression(expression, parent);
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      const parameters = item.parameters
        .map(({ name, type }) => `${name} As ${this.type(type)}`)
        .join(', ');
      const kind = item.returnType === 'nothing' ? 'Sub' : 'Function';
      const returns = kind === 'Sub' ? '' : ` As ${this.type(item.returnType)}`;
      this.line(`${kind} ${item.name}(${parameters})${returns}`);
      this.indented(item.body);
      this.line(`End ${kind}`);
    }

    program(program) {
      prepareRuntimeOperations(this, program);
      this.comments(program, 'comments');
      if (program.comments.length) {
        this.line();
      }
      this.line('Module Program');
      this.depth = 1;
      runtimeOperationDefinitions(this).forEach((line) => this.line(line));
      program.functions.forEach((item, index) => {
        this.functionDefinition(item);
        if (this.spacedAfter(program.functions, index)) {
          this.line();
        }
      });
      this.comments(program, 'mainComments');
      this.line('Sub Main()');
      this.indented(program.main);
      this.line('End Sub');
      this.depth = 0;
      this.line('End Module');
      return renderLines(this, this.lines);
    }
  };

export const vb = { parser, emitter };
