// Pascal (Free Pascal): a program heading, procedures and functions with
// their own var sections, and a main block between begin and end.

import { neutralName } from '../../meta/names.js';
import {
  add,
  block,
  node,
  number,
  rewrite,
  text,
  walk,
} from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';
import { descendingRangeError, literalRangeBound } from '../stepped-range.js';
import { buildsText } from '../text-building.js';
import { subprogramPrelude } from '../subprogram-closures.js';
import {
  declaredVariables,
  defaultValues,
  keywordParser,
  readCallbackType,
} from './shared.js';

// Pascal binds "and" like "*" and "or" like "+", above the comparisons, so
// a comparison inside a logical operation keeps its parentheses.
const levels = {
  equal: 1,
  notEqual: 1,
  less: 1,
  lessOrEqual: 1,
  greater: 1,
  greaterOrEqual: 1,
  or: 2,
  add: 2,
  subtract: 2,
  and: 3,
  multiply: 3,
  divide: 3,
  realDivide: 3,
  remainder: 3,
};
const spellings = {
  equal: '=',
  notEqual: '<>',
  less: '<',
  lessOrEqual: '<=',
  greater: '>',
  greaterOrEqual: '>=',
  or: 'or',
  add: '+',
  subtract: '-',
  and: 'and',
  multiply: '*',
  divide: 'div',
  realDivide: '/',
  remainder: 'mod',
};

// Assigning to the function name stores the result while execution continues.
function functionBody(body, routine, type, tokens) {
  const isResult = (name) => name?.toLowerCase() === routine.toLowerCase();
  let assignsResult = false;
  walk(body, (current) => {
    assignsResult ||= current.kind === 'Assignment' && isResult(current.name);
  });
  if (!assignsResult) {
    return block(body);
  }
  const used = new Set(
    tokens
      .filter(({ type }) => type === 'name')
      .map(({ value }) => neutralName(value).replaceAll('-', ''))
  );
  let name = 'pascal_result';
  for (let suffix = 2; used.has(name.replaceAll('_', '')); suffix += 1) {
    name = `pascal_result${suffix}`;
  }
  const value = node('Name', { name });
  const statements = rewrite(body, (current) => {
    if (
      ['Assignment', 'Name'].includes(current.kind) &&
      isResult(current.name)
    ) {
      return { ...current, name };
    }
    if (current.kind === 'Return' && !current.value) {
      return { ...current, value };
    }
    return current;
  });
  const result = node('Declaration', {
    name,
    type,
    value: defaultValues[type] ?? defaultValues.integer,
    mutable: true,
  });
  const last = statements.findLast(
    ({ kind }) => kind !== 'Comment' && kind !== 'Blank'
  );
  if (last?.kind !== 'Return') {
    statements.push(node('Return', { value }));
  }
  return block([result, ...statements]);
}

function readUtf8Literal(parser) {
  const prefix = ['system', '.', 'utf8string', '('];
  if (
    !prefix.every((token, index) => parser.is(token, index)) ||
    parser.peek(4).type !== 'text'
  ) {
    return undefined;
  }
  parser.position += prefix.length;
  const literal = parser.next();
  parser.expect(')');
  return literal.value;
}

function readDiagnosticOutput(parser) {
  const action = parser.peek(2).value.toLowerCase();
  if (
    !['write', 'writeln'].includes(action) ||
    !['system', '.', action, '(', 'system', '.', 'stderr', ','].every(
      (token, offset) => parser.is(token, offset)
    )
  ) {
    return undefined;
  }
  parser.position += 8;
  let output = '';
  do {
    const literal = readUtf8Literal(parser);
    if (literal !== undefined) {
      output += literal;
    } else if (
      ['system', '.', 'chr', '('].every((token, offset) =>
        parser.is(token, offset)
      )
    ) {
      parser.position += 4;
      const code = parser.next();
      if (code.type !== 'number' || !['0', '10', '13'].includes(code.value)) {
        throw new SyntaxError(
          'Unsupported Pascal standard error character',
          code.line
        );
      }
      parser.expect(')');
      output += String.fromCharCode(Number(code.value));
    } else {
      const token = parser.next();
      if (token.type !== 'text') {
        throw new SyntaxError(
          'Pascal standard error requires literal text',
          token.line
        );
      }
      output += token.value;
    }
  } while (parser.accept(','));
  parser.expect(')');
  return node('PrintError', {
    value: text(output),
    newline: action === 'writeln',
  });
}

// The writer clears an array before allocating it. Only fold a reset
// immediately paired with SetLength on the same variable.
function startsArrayAllocation(parser) {
  const name = parser.peek().value;
  return [name, ':=', 'nil', ';', 'setlength', '(', name, ','].every(
    (token, offset) => parser.is(token, offset)
  );
}

// Statements: if, while, for, loop transfers, Exit, assignments and calls.
const statements = (Base) =>
  class PascalStatements extends Base {
    statement() {
      if (this.accept('if')) {
        return this.pascalIf();
      }
      if (this.accept('while')) {
        const condition = this.expression();
        this.expect('do');
        return node('While', { condition, body: this.branch() });
      }
      if (this.accept('for')) {
        return this.pascalFor();
      }
      if (this.accept('exit')) {
        let value;
        if (this.accept('(')) {
          value = this.is(')') ? undefined : this.expression();
          this.expect(')');
        }
        return node('Return', { value });
      }
      const store = this.isElementAssignment();
      if (store) {
        return this.elementAssignment(store);
      }
      if (startsArrayAllocation(this)) {
        this.position += 4;
      } else if (this.peek().type === 'name' && this.is(':=', 1)) {
        const name = this.next().value;
        this.next();
        return node('Assignment', {
          name,
          operator: '=',
          value: this.expression(),
        });
      }
      const builtin = this.loopTransfer() ?? readDiagnosticOutput(this);
      if (builtin) {
        return builtin;
      }
      const expression = this.called(this.expression());
      retainArrayType(this, expression);
      const spelling = this.pascalLoopOverrides.get(
        expression.callee?.toLowerCase()
      );
      if (spelling) {
        expression.callee = spelling;
      }
      return node('Evaluate', { expression });
    }

    loopTransfer() {
      const qualified = this.is('system') && this.is('.', 1);
      const offset = qualified ? 2 : 0;
      const action = this.peek(offset).value.toLowerCase();
      const after = offset + 1;
      if (
        !['break', 'continue'].includes(action) ||
        (!qualified &&
          (this.hasPascalImports || this.pascalLoopOverrides.has(action))) ||
        (!['newline', 'comment', 'end'].includes(this.peek(after).type) &&
          ![';', 'else', 'end'].some((token) => this.is(token, after)))
      ) {
        return undefined;
      }
      this.position += after;
      return node('LoopControl', { action });
    }

    // for I := First to Last do: the meta loop stops before its end.
    pascalFor() {
      const variable = this.expectName();
      this.expect(':=');
      const start = this.expression();
      const descending = this.accept('downto');
      if (!descending) {
        this.expect('to');
      }
      const last = this.expression();
      this.expect('do');
      const step = descending ? number(-1) : undefined;
      let end;
      if (step) {
        const bound = literalRangeBound(start, last, step, 1);
        if (bound === undefined) {
          throw new SyntaxError(descendingRangeError, this.peek().line);
        }
        end = number(bound);
      } else {
        end = add(last, number(1));
      }
      const body = this.branch();
      return node('CountingLoop', {
        variable,
        start,
        end,
        ...(step && { step }),
        body,
      });
    }

    pascalIf() {
      const condition = this.expression();
      this.expect('then');
      const then = this.branch();
      let offset = 0;
      while (this.peek(offset).type === 'newline') {
        offset += 1;
      }
      if (!this.is('else', offset)) {
        return node('If', { condition, then });
      }
      this.position += offset + 1;
      const otherwise = this.accept('if') ? this.pascalIf() : this.branch();
      return node('If', { condition, then, otherwise });
    }

    // A compound statement between begin and end, or a single statement.
    branch() {
      this.skipLines();
      if (!this.accept('begin')) {
        return block([this.statement()]);
      }
      const statements = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      return block(statements);
    }
  };

function retainArrayType(parser, expression) {
  if (
    expression.callee?.toLowerCase() === 'setlength' &&
    expression.arguments[0]?.kind === 'Name' &&
    parser.realArrays.has(expression.arguments[0].name.toLowerCase())
  ) {
    expression.arguments[0].type = 'array<real>';
  }
}

function skipVariables(parser) {
  parser.next();
  while (
    !['begin', 'function', 'procedure', 'var'].some((word) =>
      parser.is(word)
    ) &&
    parser.peek().type !== 'end'
  ) {
    // SetLength does not carry the element type of its zero fill.
    if (
      parser.peek().type === 'name' &&
      parser.is(':', 1) &&
      ((parser.is('array', 2) &&
        parser.is('of', 3) &&
        parser.is('double', 4)) ||
        parser.typeAliases.get(parser.peek(2).value.toLowerCase()) ===
          'array<real>')
    ) {
      parser.realArrays.add(parser.peek().value.toLowerCase());
    }
    parser.next();
  }
}

function readTypeAlias(parser) {
  const alias = parser.expectName().toLowerCase();
  parser.expect('=');
  const type = parser.accept('array')
    ? parser.readArrayElement()
    : readCallbackType(parser, ':');
  parser.expect(';');
  parser.typeAliases.set(alias, type);
}

const parser = (Base) =>
  class PascalParser extends statements(keywordParser(Base)) {
    typeAliases = new Map();
    realArrays = new Set();

    primary() {
      const literal = readUtf8Literal(this);
      if (literal !== undefined) {
        return text(literal);
      }
      return this.accept('@')
        ? node('FunctionReference', { name: this.expectName() })
        : super.primary();
    }

    readRoutineType() {
      const spelling = this.expectName();
      return spelling.toLowerCase() === 'double'
        ? 'real'
        : (this.typeAliases.get(spelling.toLowerCase()) ??
            this.typeOf(spelling));
    }

    readParameterType(readOnly) {
      const array = this.accept('array');
      if (!array) {
        return this.readRoutineType();
      }
      if (!readOnly) {
        throw new SyntaxError(
          'Pascal open array parameters require const',
          array.line
        );
      }
      return this.readArrayElement();
    }

    readArrayElement() {
      this.expect('of');
      const element = this.peek();
      const type = this.readRoutineType();
      if (type === 'text') {
        return 'array<text>';
      }
      if (type !== 'real' && type !== 'integer') {
        throw new SyntaxError(
          `Unsupported Pascal open array element type ${element.value}`,
          element.line
        );
      }
      return type === 'real' ? 'array<real>' : 'array';
    }

    program() {
      const items = [];
      this.gatherComments(items);
      this.expect('program');
      this.skipLine();
      this.skipLines();
      while (this.peek().type !== 'end') {
        this.gatherComments(items);
        this.skipLines();
        if (this.is('uses')) {
          this.next();
          do {
            const unit = this.expectName();
            this.hasPascalImports ||= unit.toLowerCase() !== 'system';
            items.push(node('Import', { text: `uses ${unit}` }));
          } while (this.accept(','));
          this.accept(';');
        } else if (this.accept('type')) {
          readTypeAlias(this);
        } else if (this.is('function') || this.is('procedure')) {
          const routine = this.routine();
          if (routine) {
            items.push(routine);
          }
        } else if (this.is('var')) {
          skipVariables(this);
        } else if (this.accept('begin')) {
          items.push(...this.statementsUntil(() => this.is('end')));
          this.expect('end');
          this.expect('.');
          break;
        } else if (this.peek().type !== 'end') {
          this.statement();
        }
      }
      return node('SourceProgram', { language: this.syntax.id, items });
    }

    // function Name(A, B: Int64; C: String): Int64; ... begin ... end;
    // A heading followed by `forward;` only announces a later definition.
    routine() {
      const isFunction = this.next().value.toLowerCase() === 'function';
      const name = this.expectName();
      const binding = name.toLowerCase();
      if (binding === 'break' || binding === 'continue') {
        this.pascalLoopOverrides.set(binding, name);
      }
      const parameters = [];
      if (this.accept('(')) {
        while (!this.is(')')) {
          const readOnly = this.accept('const');
          const names = [this.expectName()];
          while (this.accept(',')) {
            names.push(this.expectName());
          }
          this.expect(':');
          const type = this.readParameterType(readOnly);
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
        ? (this.expect(':'), this.readRoutineType())
        : 'nothing';
      this.expect(';');
      this.skipLines();
      if (this.accept('forward')) {
        // Its separator is taken here: a comment may be the next line.
        this.accept(';');
        return undefined;
      }
      const outer = this.realArrays;
      this.realArrays = new Set();
      while (this.is('var')) {
        skipVariables(this);
      }
      this.expect('begin');
      const body = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.accept(';');
      this.realArrays = outer;
      return node('Function', {
        name,
        parameters,
        returnType,
        body: isFunction
          ? functionBody(body, name, returnType, this.tokens)
          : block(body),
      });
    }

    pascalLoopOverrides = new Map();
    hasPascalImports = false;
  };

function quotePart(part) {
  const literal = `'${part.replace(/'/gu, "''")}'`;
  // A bare non-ASCII literal uses the output code page even with {$codepage utf8}.
  return /[^\p{ASCII}]/u.test(part) ? `System.UTF8String(${literal})` : literal;
}

function literalParts(value) {
  return value
    .split(/([\0\n\r])/u)
    .map((part, index) =>
      index % 2 ? `System.Chr(${part.charCodeAt(0)})` : quotePart(part)
    );
}

function formatDiagnosticOutput({ value, newline }) {
  if (value.kind !== 'Text') {
    throw new Error('Pascal standard error requires literal text');
  }
  const written = literalParts(value.value);
  return `System.${newline ? 'WriteLn' : 'Write'}(System.StdErr, ${written.join(', ')});`;
}

// Dynamic arrays can be anonymous in a var section, but a result needs
// a named type that is visible even in a forward declaration.
const resultArrays = new Map([
  ['array', 'UtIntegerArray'],
  ['array<real>', 'UtRealArray'],
  ['array<text>', 'UtTextArray'],
]);

// An open array is a view. Keep the dynamic array when the body stores
// through the parameter, returns it or assigns it to a local binding.
function needsDynamicArray(body, name) {
  let needed = false;
  walk(body, (current) => {
    needed ||=
      (current.kind === 'IndexAssignment' && current.name === name) ||
      (current.value?.kind === 'Name' &&
        current.value.name === name &&
        ['Assignment', 'Declaration', 'Return'].includes(current.kind));
  });
  return needed;
}

function formatParameter(emitter, { name, type }, body) {
  const alias = resultArrays.get(type);
  if (alias && needsDynamicArray(body, name)) {
    emitter.uses.add(alias);
    return `${name}: ${alias}`;
  }
  const qualifier = ['array', 'array<real>', 'array<text>'].includes(type)
    ? 'const '
    : '';
  return `${qualifier}${name}: ${emitter.type(type)}`;
}

function declareTypes(emitter, program, lines) {
  for (const [type, name] of resultArrays) {
    if (
      emitter.uses.has(name) ||
      program.functions.some((item) => item.returnType === type)
    ) {
      lines.push(`type ${name} = ${emitter.type(type)};`, '');
    }
  }
  for (const { declaration } of emitter.callbackTypes?.values() ?? []) {
    lines.push(declaration, '');
  }
}

function withUnit(program, unit) {
  const imports = program.libraryImports ?? [];
  const uses = imports.find((line) => line.startsWith('uses '));
  return {
    ...program,
    libraryImports: uses
      ? imports.map((line) =>
          line === uses ? line.replace(/;$/u, `, ${unit};`) : line
        )
      : [...imports, `uses ${unit};`],
  };
}

const emitter = (Base) =>
  class PascalEmitter extends Base {
    quote(value) {
      const parts = literalParts(value);
      return parts.length === 1
        ? parts[0]
        : `System.Concat(${parts.join(', ')})`;
    }

    // Operands of "or" are parenthesized like in the other languages, so
    // `(A and B) or C` reads the same everywhere.
    binary({ operator, left, right }, parent) {
      const level = levels[operator];
      const inner = operator === 'or' ? levels.and + 1 : level;
      const result = `${this.expression(left, inner)} ${this.syntax.operators?.[operator] ?? spellings[operator]} ${this.expression(right, Math.max(inner, level + 1))}`;
      return level < parent ? `(${result})` : result;
    }

    print({ value, newline }) {
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      const written = parts.map((part) => this.printed(part)).join(', ');
      return `${newline ? 'WriteLn' : 'Write'}(${written});`;
    }

    printError(statement) {
      return formatDiagnosticOutput(statement);
    }

    program(program) {
      this.builtText = buildsText(program);
      return super.program(program);
    }

    type(type) {
      if (type === 'text' && this.uses.has('utf8-strings')) {
        return 'UTF8String';
      }
      return this.builtText && type === 'text'
        ? 'AnsiString'
        : super.type(type);
    }

    interpolation(parts) {
      const values = parts.map((part) => {
        if (part.type === 'text' || part.kind === 'Text') {
          return this.expression(part);
        }
        if (part.type === 'real') {
          return this.printed(part);
        }
        this.uses.add('text-sysutils');
        const value = this.expression(part);
        return part.type === 'boolean'
          ? `SysUtils.LowerCase(SysUtils.BoolToStr(${value}, True))`
          : `SysUtils.IntToStr(${value})`;
      });
      if (values.length < 2) {
        values.unshift("''");
      }
      return `System.Concat(${values.join(', ')})`;
    }

    prelude(program) {
      const units = this.uses.has('Math') ? withUnit(program, 'Math') : program;
      const lines = super.prelude(
        this.uses.has('text-sysutils') ? withUnit(units, 'SysUtils') : units
      );
      declareTypes(this, program, lines);
      lines.push(...subprogramPrelude(program, 'pascal'));
      return lines;
    }

    returnStatement({ value }) {
      return value ? `Exit(${this.expression(value)});` : 'Exit;';
    }

    declaration({ name, value }) {
      return `${name} := ${this.expression(value ?? number(0))};`;
    }

    // begin ... end, with the text that follows end (";", "." or nothing).
    compound(statements, after = ';') {
      this.line('begin');
      this.depth += 1;
      this.body(statements);
      this.depth -= 1;
      this.line(`end${after}`);
    }

    ifStatement(statement) {
      this.line(`if ${this.expression(statement.condition)} then`);
      let current = statement;
      while (current.otherwise?.kind === 'If') {
        this.compound(current.then, '');
        current = current.otherwise;
        this.line(`else if ${this.expression(current.condition)} then`);
      }
      if (current.otherwise) {
        this.compound(current.then, '');
        this.line('else');
        this.compound(current.otherwise);
      } else {
        this.compound(current.then);
      }
    }

    whileStatement({ condition, body }) {
      this.line(`while ${this.expression(condition)} do`);
      this.compound(body);
    }

    countingLoop({ variable, start, end, body }) {
      const last = this.expression(add(end, number(-1)));
      this.line(`for ${variable} := ${this.expression(start)} to ${last} do`);
      this.compound(body);
    }

    // var
    //     Name: Int64;
    variables(body) {
      const variables = declaredVariables(body);
      if (variables.size === 0) {
        return;
      }
      this.line('var');
      this.depth += 1;
      for (const [variable, type] of variables) {
        this.line(`${variable}: ${this.type(type)};`);
      }
      this.depth -= 1;
    }

    heading(item) {
      const parameters = item.parameters
        .map((parameter) => formatParameter(this, parameter, item.body))
        .join('; ');
      const list = parameters ? `(${parameters})` : '';
      return item.returnType === 'nothing'
        ? `procedure ${item.name}${list};`
        : `function ${item.name}${list}: ${resultArrays.get(item.returnType) ?? this.type(item.returnType)};`;
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      this.line(this.heading(item));
      this.variables(item.body);
      this.compound(item.body);
    }

    forwardDeclaration(item) {
      return `${this.heading(item)} forward;`;
    }

    main(program) {
      this.variables(program.main);
      if (this.lines.at(-1) !== '' && this.lines.length) {
        this.line();
      }
      this.line('begin');
      this.depth += 1;
      this.comments(program, 'mainComments');
      this.body(program.main);
      this.depth -= 1;
      this.line('end.');
    }
  };

export const pascal = { parser, emitter };
