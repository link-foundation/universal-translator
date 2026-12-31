import { emitOutputImports } from './fortran/output-imports.js';
// Fortran (free form, Fortran 2018): a main program whose variables are
// declared before its statements, and procedures after `contains`.

import { mappedText, renderLines } from '../../translation/emission-map.js';
import { updateBeforeContinue } from '../../meta/loop-control.js';
import { runtimeOperation } from '../../meta/runtime-operations.js';
import {
  add,
  block,
  name,
  node,
  number,
  subtract,
  text as textNode,
} from '../../meta/tree.js';
import { integerAppendValue } from '../c-array-growth.js';
import { offset } from '../arrays.js';
import { guardedAccess, readGuard } from './fortran/guards.js';
import { arrayArguments, readArrayBlock } from './fortran/arguments.js';
import { nameTextBuilder, textRuntimeLines } from '../text-building.js';
import {
  prepareRuntimeOperations,
  runtimeOperationDefinitions,
} from '../runtime-operations.js';
import { SyntaxError } from '../lexer.js';
import { commentNode, declaredVariables, keywordParser } from './shared.js';

import {
  typeWords,
  controlCharacters,
  fortranScope,
  readCharacterImport,
  readErrorImport,
  readDeclaration,
} from './fortran/declarations.js';

const format = "'(*(g0))'";

// A typed constructor admits an empty integer vector and widens integer
// literals when concatenating a vector with a single scalar.
function integerConstructor(parser) {
  if (
    !['[', 'integer', '(', '8', ')', '::'].every((token, i) =>
      i === 3
        ? parser.peek(i).type === 'number' && parser.peek(i).value === '8'
        : parser.is(token, i)
    )
  ) {
    return;
  }
  parser.position += 6;
  const elements = parser.elementList(']');
  if (!elements.length) {
    return node('ArrayLiteral', { elements });
  }
  const [array, value] = elements;
  const typeOf = (item) => {
    if (item?.kind === 'Call') {
      parser.fortranAppendCalls.push([
        item.callee.toLowerCase(),
        item.arguments.length,
        parser.peek().line,
      ]);
      return 'integer';
    }
    return (
      item?.kind === 'Name' &&
      parser.fortranTextScope?.types[item.name.toLowerCase()]
    );
  };
  if (
    elements.length !== 2 ||
    typeOf(array) !== 'array' ||
    !integerAppendValue(value, typeOf)
  ) {
    throw new SyntaxError(
      'Expected an integer array and scalar',
      parser.peek().line
    );
  }
  return node('Call', {
    callee: '$fortranAppend',
    arguments: elements,
    type: 'array',
  });
}

// A constructor can call an integer procedure declared later in CONTAINS.
// Check its full signature before treating the constructor as an append.
function checkAppendCalls(calls, items) {
  if (!calls.length) {
    return;
  }
  const arities = new Map();
  for (const item of items) {
    if (item.kind === 'Function') {
      const key = item.name.toLowerCase();
      const valid =
        !arities.has(key) &&
        item.returnType === 'integer' &&
        item.parameters.every((p) => p.type === 'integer');
      arities.set(key, valid ? item.parameters.length : -1);
    }
  }
  for (const [key, count, line] of calls) {
    if (arities.get(key) !== count) {
      throw new SyntaxError('Expected an integer array and scalar', line);
    }
  }
}

function readSubroutine(parser) {
  const expression = parser.called(parser.expression());
  if (
    !parser.commonLibrary ||
    expression.callee?.toLowerCase() !== 'ut_append_text'
  ) {
    return node('Evaluate', { expression });
  }
  const [array] = expression.arguments;
  if (
    expression.arguments.length !== 2 ||
    array.kind !== 'Name' ||
    !parser.fortranTextScope.boxedArrays.has(array.name.toLowerCase())
  ) {
    throw new SyntaxError(
      'Expected a ut_key array and text',
      parser.peek().line
    );
  }
  return node('Assignment', {
    name: array.name,
    operator: '=',
    value: node('Call', {
      callee: '$fortranAppend',
      arguments: expression.arguments,
      type: 'array<text>',
    }),
  });
}

function readTextArray(parser) {
  if (parser.commonLibrary && parser.is('ut_fill_text') && parser.is('(', 1)) {
    parser.position += 2;
    const length = parser.expression();
    parser.expect(',');
    const fill = parser.expression();
    parser.expect(')');
    return node('NewArray', { length, fill });
  }
  if (
    parser.commonLibrary &&
    ['[', 'ut_key', '::'].every((token, i) => parser.is(token, i))
  ) {
    parser.position += 3;
    if (parser.accept(']')) {
      return node('ArrayLiteral', { elements: [] });
    }
    const array = parser.expectName();
    if (!parser.fortranTextScope.boxedArrays.has(array.toLowerCase())) {
      throw new SyntaxError('Expected a ut_key array', parser.peek().line);
    }
    parser.expect(',');
    parser.expect('ut_key');
    parser.expect('(');
    const value = parser.expression();
    parser.expect(')');
    parser.expect(']');
    return node('Call', {
      callee: '$fortranAppend',
      arguments: [name(array), value],
      type: 'array<text>',
    });
  }
  if (
    (parser.is('ut_map_key_text') ||
      (parser.commonLibrary &&
        (parser.is('ut_key') || parser.is('ut_make_key')))) &&
    parser.is('(', 1)
  ) {
    parser.position += 2;
    const element = parser.expression();
    parser.expect(')');
    return element;
  }
}

function readArrayIndex(parser) {
  const token = parser.peek();
  const binding = token.value.toLowerCase();
  if (
    token.type !== 'name' ||
    !parser.is('(', 1) ||
    !parser.fortranTextScope?.types[binding]?.startsWith('array')
  ) {
    return undefined;
  }
  parser.position += 2;
  const index = offset(parser.expression(), -1);
  parser.expect(')');
  return node('Index', { array: name(token.value), index });
}

function readDiagnosticWrite(parser) {
  const unitOffset = parser.is('unit') && parser.is('=', 1) ? 2 : 0;
  const unit = parser.peek(unitOffset);
  if (
    unit.type !== 'name' ||
    !parser.fortranTextScope.errorAliases.has(unit.value.toLowerCase())
  ) {
    return undefined;
  }
  parser.position += unitOffset + 1;
  parser.expect(',');
  if (parser.accept('fmt')) {
    parser.expect('=');
  }
  const formatToken = parser.next();
  if (
    formatToken.type !== 'text' ||
    formatToken.value.toLowerCase() !== '(a)'
  ) {
    throw new SyntaxError(
      'Fortran standard error requires the (A) text format',
      formatToken.line
    );
  }
  let newline = true;
  if (parser.accept(',')) {
    parser.expect('advance');
    parser.expect('=');
    const advance = parser.next();
    const mode = advance.value.toLowerCase();
    if (advance.type !== 'text' || !['yes', 'no'].includes(mode)) {
      throw new SyntaxError(
        'Fortran standard error requires explicit advance mode',
        advance.line
      );
    }
    newline = mode === 'yes';
  }
  parser.expect(')');
  const token = parser.next();
  if (
    token.type !== 'text' ||
    !['newline', 'comment', 'end'].includes(parser.peek().type)
  ) {
    throw new SyntaxError(
      'Fortran standard error requires one literal text item',
      token.line
    );
  }
  return node('PrintError', { value: textNode(token.value), newline });
}

function fitsInteger(value) {
  return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
}

// Fortran establishes the iteration count in the kind of the DO variable.
function exactDoStep(start, last, step) {
  const controls = [start, last, step];
  if (
    !controls.every(
      ({ kind, type, value }) =>
        kind === 'Number' &&
        type !== 'real' &&
        fitsInteger(value) &&
        value !== -2147483648
    ) ||
    step.value === 0
  ) {
    return false;
  }
  const difference = last.value - start.value;
  const numerator = difference + step.value;
  const count = Math.trunc(numerator / step.value);
  return (
    [difference, numerator, count].every(fitsInteger) &&
    fitsInteger(start.value + Math.max(count, 0) * step.value)
  );
}

function readSteppedDo(parser, variable, start, last) {
  const step = parser.expression();
  const scope = parser.fortranTextScope;
  const binding = variable.toLowerCase();
  const line = parser.peek().line;
  if (scope.ordinaryDo.has(binding)) {
    throw new SyntaxError(
      'Fortran DO variable is shared by ordinary and explicit-step loops',
      line
    );
  }
  if (!scope.defaultIntegers.has(binding) || !exactDoStep(start, last, step)) {
    throw new SyntaxError(
      'Explicit Fortran DO step requires exact, nonzero default-integer literal controls',
      line
    );
  }
  if (
    !scope.steppedDo.has(binding) &&
    parser.tokens.some(
      ({ type, value }) =>
        type === 'name' && value !== variable && value.toLowerCase() === binding
    )
  ) {
    throw new SyntaxError(
      'Explicit Fortran DO variable requires consistent spelling',
      line
    );
  }
  scope.steppedDo.add(binding);
  const body = parser.until('do');
  const assign = (value) =>
    node('Assignment', { name: variable, operator: '=', value });
  const advance = () => assign(add(name(variable), step));
  updateBeforeContinue(body, advance);
  body.statements.push(advance());
  return node('Statements', {
    statements: [
      assign(start),
      node('While', {
        condition: node('Binary', {
          operator: step.value > 0 ? 'lessOrEqual' : 'greaterOrEqual',
          left: name(variable),
          right: last,
        }),
        body,
      }),
    ],
  });
}

function readTextIntrinsic(parser) {
  const intrinsic = parser.peek().value.toLowerCase();
  const text = parser.peek(2).value;
  const scope = parser.fortranTextScope;
  if (
    !scope?.intrinsics.has(intrinsic) ||
    !scope.byteText.has(text.toLowerCase()) ||
    parser.peek().type !== 'name' ||
    !parser.is('(', 1) ||
    parser.peek(2).type !== 'name'
  ) {
    return undefined;
  }
  if (intrinsic === 'len' && parser.is(')', 3)) {
    parser.position += 4;
    return runtimeOperation('TextUtf8Length', [name(text)]);
  }
  return intrinsic === 'iachar'
    ? readTextOctet(parser, text, scope)
    : undefined;
}

function readTextOctet(parser, text, scope) {
  const position = parser.peek(4).value;
  const binding = position.toLowerCase();
  if (
    !parser.is('(', 3) ||
    parser.peek(4).type !== 'name' ||
    scope.types[binding] !== 'integer' ||
    !parser.is(':', 5) ||
    parser.peek(6).value.toLowerCase() !== binding ||
    !parser.is(')', 7) ||
    !parser.is(')', 8)
  ) {
    return undefined;
  }
  parser.position += 9;
  return runtimeOperation('TextUtf8Byte', [
    name(text),
    subtract(name(position), number(1)),
  ]);
}

// Output statements and the statement lists around them.
const output = (Base) =>
  class FortranOutput extends Base {
    // write (unit, format, advance='no') items: a write ends its line
    // unless it says advance='no'. A format given by the label of a format
    // statement prints its text.
    fortranWrite() {
      this.expect('(');
      const diagnostic = readDiagnosticWrite(this);
      if (diagnostic) {
        return diagnostic;
      }
      let position = 0;
      let label;
      let advance = true;
      while (!this.accept(')')) {
        if (this.is('advance') && this.is('=', 1)) {
          this.position += 2;
          advance = this.next().value.toLowerCase() !== 'no';
        } else if (position === 1 && this.peek().type === 'number') {
          label = this.next().value;
        } else {
          this.skipControlItem();
        }
        if (this.accept(',')) {
          position += 1;
        }
      }
      if (label === undefined) {
        return this.output(advance ? 'print' : 'write', true);
      }
      const text = this.formats?.get(label);
      if (text === undefined) {
        throw new SyntaxError(
          `No format statement labelled ${label}`,
          this.peek().line
        );
      }
      if (this.peek().type !== 'newline' && this.peek().type !== 'end') {
        throw new SyntaxError(
          'Items written with a format statement',
          this.peek().line
        );
      }
      return node('Evaluate', {
        expression: node('Call', {
          callee: advance ? 'print' : 'write',
          arguments: [text],
        }),
      });
    }

    // One item of a control list, up to the next "," or ")" outside
    // parentheses.
    skipControlItem() {
      let depth = 0;
      while (depth > 0 || (!this.is(',') && !this.is(')'))) {
        const token = this.next();
        if (token.value === '(') {
          depth += 1;
        } else if (token.value === ')') {
          depth -= 1;
        }
      }
    }

    // A statement label (`100 format (...)`, `10 continue`) is read and
    // dropped; format statements were read with the program. A stop that
    // is the last statement of the main program ends it as its end does.
    statementsUntil(done, main = false) {
      const statements = [];
      this.skipLines();
      while (!done() && this.peek().type !== 'end') {
        if (this.peek().type === 'number') {
          this.next();
        }
        if (this.peek().type === 'comment') {
          statements.push(commentNode(this.next()));
        } else if (this.is('format')) {
          this.skipLine();
        } else if (this.is('stop') && this.isLastStatement()) {
          this.skipLine();
        } else {
          const statement = this.statement();
          if (statement.kind === 'Statements') {
            if (!main) {
              throw new SyntaxError(
                'Explicit Fortran DO step requires a top-level main-program loop',
                this.peek().line
              );
            }
            statements.push(...statement.statements);
          } else {
            statements.push(statement);
          }
        }
        this.skipLines(statements);
      }
      return statements;
    }

    // Whether only comments, labelled format statements and the end of the
    // main program follow this line.
    isLastStatement() {
      let offset = 1;
      const at = () => this.peek(offset);
      while (at().type !== 'end') {
        if (at().type === 'newline' || at().type === 'comment') {
          offset += 1;
        } else if (at().type === 'number' && this.is('format', offset + 1)) {
          while (!['newline', 'end'].includes(at().type)) {
            offset += 1;
          }
        } else {
          return (
            this.is('end', offset) &&
            !this.is('if', offset + 1) &&
            !this.is('do', offset + 1) &&
            this.result === undefined
          );
        }
      }
      return false;
    }

    // print '(*(g0))', a, b and write (...) a, b print their items one
    // after another.
    output(callee, afterControlList = false) {
      const values = [];
      if (afterControlList && this.peek().type !== 'newline') {
        values.push(this.expression());
      }
      while (this.accept(',')) {
        values.push(this.expression());
      }
      return node('Evaluate', {
        expression: node('Call', { callee, arguments: values }),
      });
    }
  };

function readControlStatement(parser) {
  if (parser.is('=', 1) || parser.is('(', 1)) {
    return undefined;
  }
  const terminates = (offset) =>
    parser.is(';', offset) ||
    ['newline', 'comment', 'end'].includes(parser.peek(offset).type);
  const action = parser.is('cycle') ? 'continue' : 'break';
  if (parser.accept('cycle') || parser.accept('exit')) {
    if (!terminates(0)) {
      throw new SyntaxError(
        'Named Fortran loop transfers are unsupported',
        parser.peek().line
      );
    }
    return node('LoopControl', { action });
  }
  if (parser.is('continue') && terminates(1)) {
    parser.next();
    return node('Blank', { lines: 1 });
  }
  return undefined;
}

function readStatement(parser) {
  if (parser.is('block') && parser.peek(1).type === 'newline') {
    return parser.is('logical', 2) ? readGuard(parser) : readArrayBlock(parser);
  }
  if (parser.accept('if')) {
    return parser.fortranIf();
  }
  if (parser.accept('do')) {
    return parser.fortranDo();
  }
  return parser.actionStatement();
}

function quietStop(parser) {
  if (
    parser.result !== undefined ||
    !parser.is('stop') ||
    parser.peek(1).type !== 'number' ||
    !parser.is(',', 2)
  ) {
    return undefined;
  }
  parser.next();
  const value = parser.expression();
  parser.expect(',');
  parser.expect('quiet');
  parser.expect('=');
  parser.expect('.true.');
  return node('Return', { value });
}

// Free-form statements and procedures.
const statements = (Base) =>
  class FortranStatements extends output(Base) {
    statement() {
      return quietStop(this) ?? readStatement(this);
    }

    actionStatement(conditional = false) {
      const control = readControlStatement(this);
      if (control) {
        return control;
      }
      if (this.accept('print')) {
        this.next();
        return this.output('print');
      }
      if (this.accept('write')) {
        return this.fortranWrite();
      }
      if (this.accept('call')) {
        return readSubroutine(this);
      }
      if (this.accept('return')) {
        return node('Return', {});
      }
      const store = this.isElementAssignment();
      if (store) {
        return this.elementAssignment(store);
      }
      const name = this.expectName();
      this.expect('=');
      const value = this.expression();
      // A function returns by setting its result variable and leaving.
      if (name.toLowerCase() === this.result?.toLowerCase()) {
        if (conditional) {
          throw new SyntaxError(
            'Conditional assignment to a Fortran function result is unsupported',
            this.peek().line
          );
        }
        this.skipLines();
        this.accept('return');
        return node('Return', { value });
      }
      return node('Assignment', { name, operator: '=', value });
    }

    // A literal stepped DO keeps its loop variable after the loop.
    fortranDo() {
      if (this.accept('while')) {
        const condition = this.expression();
        return node('While', { condition, body: this.until('do') });
      }
      const variable = this.expectName();
      this.expect('=');
      const start = this.expression();
      this.expect(',');
      const last = this.expression();
      const scope = this.fortranTextScope;
      const binding = variable.toLowerCase();
      if (this.accept(',')) {
        return readSteppedDo(this, variable, start, last);
      }
      if (scope.steppedDo.has(binding)) {
        throw new SyntaxError(
          'Fortran DO variable is shared by ordinary and explicit-step loops',
          this.peek().line
        );
      }
      scope.ordinaryDo.add(binding);
      const body = this.until('do');
      return node('CountingLoop', {
        variable,
        start,
        end: add(last, number(1)),
        body,
      });
    }

    // The statements of a block up to `end do` or `end if`.
    until(word) {
      const statements = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.expect(word);
      return block(statements);
    }

    // A logical IF guards one action. A block IF chain shares one END IF.
    fortranIf(requiresThen = false) {
      this.expect('(');
      const condition = this.expression();
      this.expect(')');
      if (
        !requiresThen &&
        (!this.is('then') || this.is('=', 1) || this.is('(', 1))
      ) {
        return node('If', {
          condition,
          then: block([this.actionStatement(true)]),
        });
      }
      this.expect('then');
      const then = block(
        this.statementsUntil(() => this.is('else') || this.is('end'))
      );
      if (!this.accept('else')) {
        this.expect('end');
        this.expect('if');
        return node('If', { condition, then });
      }
      if (this.accept('if')) {
        return node('If', { condition, then, otherwise: this.fortranIf(true) });
      }
      return node('If', { condition, then, otherwise: this.until('if') });
    }

    // mod(a, b) is the remainder, and logical constants are dotted words.
    primary() {
      const expression =
        integerConstructor(this) ??
        readTextIntrinsic(this) ??
        readTextArray(this) ??
        readArrayIndex(this);
      if (expression) {
        return expression;
      }
      const token = this.peek();
      if (
        token.type === 'name' &&
        this.fortranTextScope?.characterAliases.has(token.value.toLowerCase())
      ) {
        this.next();
        return textNode(
          this.fortranTextScope.characterAliases.get(token.value.toLowerCase())
        );
      }
      if (token.type === 'symbol' && /^\.(true|false)\.$/i.test(token.value)) {
        this.next();
        return node('Boolean', {
          value: token.value.toLowerCase() === '.true.',
        });
      }
      // new_line('a') is the line end character.
      if (this.is('new_line') && this.is('(', 1)) {
        this.position += 2;
        this.skipControlItem();
        this.expect(')');
        return textNode('\n');
      }
      if (this.is('mod') && this.is('(', 1)) {
        this.position += 2;
        const left = this.expression();
        this.expect(',');
        const right = this.expression();
        this.expect(')');
        return node('Binary', { operator: 'remainder', left, right });
      }
      return super.primary();
    }
  };

// gfortran warns about implicit truncation of constant integer quotients.
// Subtract the remainder first, then recover the original division on input.
function integerConstant(value) {
  if (value.type === 'real') {
    return null;
  }
  if (value.kind === 'Number' && /^\d+(?:_8)?$/u.test(value.value)) {
    return BigInt(String(value.value).replace(/_8$/u, ''));
  }
  if (
    value.kind !== 'Binary' ||
    !['add', 'subtract', 'multiply'].includes(value.operator)
  ) {
    return null;
  }
  const a = integerConstant(value.left);
  const b = integerConstant(value.right);
  if (a === null || b === null) {
    return null;
  }
  const result =
    value.operator === 'add'
      ? a + b
      : value.operator === 'subtract'
        ? a - b
        : a * b;
  return BigInt.asIntN(64, result) === result ? result : null;
}

function needsRemainder(left, right) {
  const a = integerConstant(left);
  const b = integerConstant(right);
  return a !== null && b !== null && b !== 0n && a % b !== 0n;
}

function readQuotient(value) {
  const { left, right } = value;
  const mod = left?.right;
  if (
    value.operator === 'divide' &&
    left?.operator === 'subtract' &&
    mod?.operator === 'remainder' &&
    needsRemainder(left.left, right) &&
    integerConstant(left.left) === integerConstant(mod.left) &&
    integerConstant(right) === integerConstant(mod.right)
  ) {
    return { ...value, left: left.left };
  }
  return value;
}

function readProcedures(parser, items) {
  if (parser.accept('contains')) {
    parser.gatherComments(items);
    while (!parser.is('end')) {
      items.push(parser.procedure());
      parser.gatherComments(items);
    }
  }
}

const parser = (Base) =>
  class FortranParser extends statements(keywordParser(Base)) {
    // Logical equivalence binds less tightly than OR and AND in Fortran.
    expression() {
      let left = super.expression();
      while (this.is('.eqv.') || this.is('.neqv.')) {
        const operator =
          this.next().value.toLowerCase() === '.eqv.' ? 'equal' : 'notEqual';
        left = node('Binary', { operator, left, right: super.expression() });
      }
      return readQuotient(left);
    }
    program() {
      this.formats = this.formatStatements();
      this.fortranAppendCalls = [];
      const items = [];
      this.gatherComments(items);
      this.expect('program');
      this.skipLine();
      this.specification(items);
      this.fortranHostScope = this.fortranTextScope;
      items.push(
        ...this.statementsUntil(
          () => this.is('contains') || this.is('end'),
          true
        )
      );
      readProcedures(this, items);
      this.expect('end');
      this.skipLine();
      this.skipLines();
      checkAppendCalls(this.fortranAppendCalls, items);
      return node('SourceProgram', { language: this.syntax.id, items });
    }

    // The text of each labelled format statement, by label: its quoted
    // texts, with a line end for each "/" (fixed-form programs write
    // `100 format (' Hello World! ' /)`).
    formatStatements() {
      const formats = new Map();
      this.tokens.forEach((token, index) => {
        const before = this.tokens[index - 1];
        const word = this.tokens[index + 1];
        if (
          token.type !== 'number' ||
          (before && before.type !== 'newline') ||
          word?.type !== 'name' ||
          word.value.toLowerCase() !== 'format'
        ) {
          return;
        }
        let text = '';
        let at = index + 3;
        for (let depth = 1; ; at += 1) {
          const item = this.tokens[at];
          if (item.type === 'text') {
            text += item.value;
          } else if (item.value === '/' || item.value === '//') {
            text += '\n'.repeat(item.value.length);
          } else if (item.value === '(') {
            depth += 1;
          } else if (item.value === ')' && --depth === 0) {
            break;
          } else if (item.value !== ',') {
            throw new SyntaxError(
              `Edit descriptor "${item.value}" in a format statement`,
              item.line
            );
          }
        }
        formats.set(token.value, textNode(text));
      });
      return formats;
    }

    // use, implicit none and declarations, which the first assignments
    // declare again; the types of dummy arguments are returned.
    specification(items) {
      const scope = fortranScope(this.fortranHostScope);
      this.fortranTextScope = scope;
      while (true) {
        this.skipLines();
        if (this.accept('use')) {
          if (
            !readCharacterImport(this, scope) &&
            !readErrorImport(this, scope)
          ) {
            const module = this.expectName();
            this.commonLibrary ||= module.toLowerCase() === 'common_library';
            items.push(node('Import', { text: `use ${module}` }));
          }
        } else if (this.is('implicit')) {
          this.skipLine();
        } else if (this.lineHas('::')) {
          readDeclaration(this, scope);
        } else {
          return scope.types;
        }
      }
    }

    lineHas(symbol) {
      for (let offset = 0; this.peek(offset).type !== 'newline'; offset += 1) {
        if (this.peek(offset).type === 'end' || this.is('[', offset)) {
          return false;
        }
        if (this.is(symbol, offset)) {
          return true;
        }
      }
      return false;
    }

    // recursive integer(8) function name(a, b) result(name_result) or
    // recursive subroutine name(a, b), up to end function or end subroutine.
    procedure() {
      let returnType = 'nothing';
      while (!this.is('function') && !this.is('subroutine')) {
        const word = this.next().value.toLowerCase();
        returnType = typeWords[word] ?? returnType;
      }
      const kind = this.next().value.toLowerCase();
      const name = this.expectName();
      const names = [];
      if (this.accept('(')) {
        while (!this.accept(')')) {
          names.push(this.expectName());
          this.accept(',');
        }
      }
      this.result = name;
      if (this.accept('result')) {
        this.expect('(');
        this.result = this.expectName();
        this.expect(')');
      }
      const types = this.specification([]);
      for (const local of [...names, this.result]) {
        this.fortranTextScope.characterAliases.delete(local.toLowerCase());
        this.fortranTextScope.errorAliases.delete(local.toLowerCase());
      }
      const body = this.statementsUntil(() => this.is('end'));
      this.expect('end');
      this.expect(kind);
      this.skipLine();
      const resultType = types[this.result.toLowerCase()] ?? returnType;
      this.result = undefined;
      return node('Function', {
        name,
        parameters: names.map((parameter) => ({
          name: parameter,
          type: types[parameter.toLowerCase()] ?? 'integer',
        })),
        returnType: resultType,
        body: block(body),
      });
    }
  };

// Declared types: deferred-length text is allocated by its assignment.
const declaredTypes = {
  'thread-handle': 'integer(8)',
  'tcp-listener': 'integer(8)',
  'tcp-stream': 'integer(8)',
  map: 'integer(8)',
  stack: 'integer(8)',
  queue: 'integer(8)',
  integer: 'integer(8)',
  real: 'real(8)',
  boolean: 'logical',
  text: 'character(len=:), allocatable',
  // An array is allocated by its first assignment.
  array: 'integer(8), allocatable, dimension(:)',
  'array<real>': 'real(8), allocatable, dimension(:)',
  'array<ut-key>': 'type(ut_key), allocatable, dimension(:)',
  'array<text>': 'character(len=:), allocatable, dimension(:)',
};

function parameterType(type, boxTextArrays) {
  switch (type) {
    case 'text':
      return 'character(len=*), intent(in)';
    case 'array':
      return 'integer(8), dimension(:)';
    case 'array<real>':
      return 'real(8), dimension(:)';
    case 'array<text>':
      return boxTextArrays
        ? 'type(ut_key), dimension(:)'
        : 'character(len=*), dimension(:)';
    default:
      return `${declaredTypes[type]}, value`;
  }
}

// Free-form Fortran 2018 limits a physical line to 132 characters.
// Prefer breaks between tokens. Two consecutive apostrophes inside a
// literal toggle the quote state twice without exposing a break point.
const encoding = new globalThis.TextEncoder();

// A continued literal needs adjacent ampersands without added spaces.
// Leave room for the rest of a UTF-8 scalar or a doubled quote.
function literalBreak(bytes, index, width, quote, hasSpace) {
  return quote && !hasSpace && width >= 126 && (bytes[index] & 0xc0) !== 0x80;
}

function wrapFortran(line) {
  const parts = [];
  let start = 0;
  let prefix = '';
  let lastSpace = -1;
  let quote = '';
  const bytes = encoding.encode(line);
  if (bytes.length <= 132 || /^\s*[!#]/u.test(line)) {
    return [line];
  }
  const decoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
  const slice = (end) => decoder.decode(bytes.subarray(start, end));
  for (let i = 0; i < bytes.length; i++) {
    if (
      literalBreak(
        bytes,
        i,
        prefix.length + i - start,
        quote,
        lastSpace > start
      )
    ) {
      parts.push(`${prefix}${slice(i)}&`);
      start = i;
      prefix = '    &';
    }
    const ch = String.fromCharCode(bytes[i]);
    if (quote) {
      if (ch === quote) {
        quote = '';
      }
    } else if (['"', "'"].includes(ch)) {
      quote = ch;
    } else if (ch === '!') {
      break;
    } else if (ch === ' ' && i > start && bytes[i - 1] !== 32) {
      lastSpace = i;
    }
    if (prefix.length + i - start >= (quote ? 126 : 130) && lastSpace > start) {
      parts.push(`${prefix}${slice(lastSpace)} &`);
      start = lastSpace + 1;
      prefix = '    & ';
    }
  }
  parts.push(prefix + slice(bytes.length));
  return parts;
}

function physicalLines(line) {
  return line
    .split('\n')
    .flatMap((text) => wrapFortran(text).map((part) => mappedText(part, line)));
}

// Statements: if, do, print, call and the result variable of functions.
const statementEmitter = (Base) =>
  class FortranStatementEmitter extends Base {
    print({ value, newline }) {
      // Evaluate a function which can itself print before opening the
      // output record. Recursive I/O on the same unit can deadlock.
      if (
        this.separateOutput &&
        value.kind === 'Call' &&
        ['text', 'integer'].includes(value.type)
      ) {
        const write = value.type === 'integer' ? 'write_integer' : 'write_text';
        return `call ${newline ? 'print_line' : write}(${this.expression(value)})`;
      }
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      const items = parts.map((part) => this.printed(part)).join(', ');
      return newline
        ? `print ${format}, ${items}`
        : `write (*, ${format}, advance='no') ${items}`;
    }

    printError({ value, newline }) {
      if (value.kind !== 'Text' || /[\0\n\r]/u.test(value.value)) {
        throw new Error(
          'Fortran standard error requires a single-line text literal without NUL'
        );
      }
      const advance = newline ? '' : ", advance='no'";
      return `write (${this.errorAlias}, '(A)'${advance}) ${this.quote(value.value)}`;
    }

    statement(statement) {
      if (arrayArguments(this, statement) || guardedAccess(this, statement)) {
        return;
      }
      if (statement.kind === 'Evaluate') {
        return this.line(`call ${this.expression(statement.expression)}`);
      }
      return super.statement(statement);
    }

    returnStatement({ value }) {
      // Fortran 2018 quiet termination sets the status without an extra diagnostic.
      if (
        this.result === undefined &&
        value?.kind === 'Number' &&
        Number.isInteger(value.value) &&
        value.value >= 0 &&
        value.value <= 255
      ) {
        return `stop ${value.value}, quiet=.true.`;
      }
      if (value) {
        this.line(`${this.result} = ${this.expression(value)}`);
      }
      return 'return';
    }

    declaration({ name, value }) {
      return `${name} = ${this.expression(value ?? number(0))}`;
    }

    ifStatement(statement) {
      this.line(`if (${this.expression(statement.condition)}) then`);
      let current = statement;
      this.indented(current.then);
      while (current.otherwise?.kind === 'If') {
        current = current.otherwise;
        this.line(`else if (${this.expression(current.condition)}) then`);
        this.indented(current.then);
      }
      if (current.otherwise) {
        this.line('else');
        this.indented(current.otherwise);
      }
      this.line('end if');
    }

    indented(body) {
      this.depth += 1;
      this.body(body);
      this.depth -= 1;
    }

    whileStatement({ condition, body }) {
      this.line(`do while (${this.expression(condition)})`);
      this.indented(body);
      this.line('end do');
    }

    countingLoop({ variable, start, end, body }) {
      const last = this.expression(add(end, number(-1)));
      this.line(`do ${variable} = ${this.expression(start)}, ${last}`);
      this.indented(body);
      this.line('end do');
    }
  };

const textEmitter = (Base) =>
  class FortranTextEmitter extends statementEmitter(Base) {
    terminator() {
      return '';
    }

    line(content = '') {
      for (const line of content.split('\n')) {
        super.line(line);
      }
    }

    // Keep record separators and tabs out of physical source lines.
    quote(value) {
      const characters = new Map([
        ['\n', "new_line('a')"],
        ...controlCharacters.map(([character]) => [
          character,
          this.controlAliases?.get(character) ??
            `achar(${character.charCodeAt(0)})`,
        ]),
      ]);
      return value
        .split(/([\n\0\r\t])/u)
        .filter((part) => part || !value)
        .map((part) => characters.get(part) ?? `'${part.replace(/'/g, "''")}'`)
        .join(` ${this.syntax.operators.concatenate} `);
    }

    interpolation(parts) {
      const values = parts.map((part) => {
        if (part.type === 'text' || part.kind === 'Text') {
          return this.expression(part, 6);
        }
        if (part.type === 'real') {
          return this.printed(part);
        }
        const value = this.argument(part);
        if (part.type === 'boolean') {
          return `trim(merge('true ', 'false', ${value}))`;
        }
        this.uses.add('text-building');
        return `${this.textBuilder ?? 'ut_text'}(${value})`;
      });
      if (values.length < 2) {
        values.unshift("''");
      }
      const operator = this.syntax.operators.concatenate;
      const joined = values.join(` ${operator} `);
      if (joined.length <= 88) {
        return `(${joined})`;
      }
      return `(${values.join(` ${operator} &\n    & `)})`;
    }
  };

const expressionEmitter = (Base) =>
  class FortranExpressionEmitter extends textEmitter(Base) {
    unary(expression, parent) {
      if (expression.operator !== 'not') {
        return super.unary(expression, parent);
      }
      const result = `.not. ${this.expression(expression.operand, 7)}`;
      return parent > 7 ? `(${result})` : result;
    }

    binary(expression, parent) {
      if (
        ['equal', 'notEqual'].includes(expression.operator) &&
        expression.left.type === 'boolean'
      ) {
        const operator = expression.operator === 'equal' ? '.eqv.' : '.neqv.';
        return `(${this.expression(expression.left)} ${operator} ${this.expression(expression.right)})`;
      }
      if (
        expression.operator === 'divide' &&
        needsRemainder(expression.left, expression.right)
      ) {
        const a = this.expression(expression.left, 7);
        const b = this.expression(expression.right, 7);
        return `((${a} - mod(${a}, ${b})) / ${b})`;
      }
      if (expression.operator !== 'remainder') {
        return super.binary(expression, parent);
      }
      const { left, right } = expression;
      return `mod(${this.argument(left)}, ${this.argument(right)})`;
    }

    // A constant expression such as 0 - 100 needs the same kind as a
    // bare literal. Let the ordinary expression writer handle precedence.
    argument(value) {
      return this.expression(argumentKinds(value));
    }

    appendConstructor(expression) {
      return `[integer(8) :: ${expression.arguments
        .map((item) => this.expression(item))
        .join(', ')}]`;
    }

    expression(expression, parent = 0) {
      // Variables are integer(8). A constructor mixing variables and default
      // literals is invalid even when assigned to an integer(8) vector.
      if (expression.kind === 'ArrayLiteral' && expression.type === 'array') {
        const items = expression.elements.map((value) => this.argument(value));
        return items.length ? `[${items.join(', ')}]` : '[integer(8) ::]';
      }
      if (
        expression.kind === 'Call' &&
        expression.callee === '$fortranAppend'
      ) {
        return this.appendConstructor(expression);
      }
      if (
        this.boxTextArrays &&
        expression.kind === 'ArrayLiteral' &&
        expression.type === 'array<text>'
      ) {
        const keys = expression.elements.map(
          (item) => `ut_key(${this.expression(item)})`
        );
        return keys.length ? `[${keys.join(', ')}]` : '[ut_key ::]';
      }
      if (
        ['Index', 'Length'].includes(expression.kind) &&
        ['ProcessArguments', 'ReadFileLines', 'TextCharacters'].includes(
          expression.array?.kind
        )
      ) {
        throw new Error(
          'Fortran requires a named text array before indexing or iteration'
        );
      }
      if (!['Call', 'CollectionCall'].includes(expression.kind)) {
        return super.expression(expression, parent);
      }
      const values = expression.arguments.map((value) => this.argument(value));
      return `${expression.callee}(${values.join(', ')})`;
    }
  };

const emitter = (Base) =>
  class FortranEmitter extends expressionEmitter(Base) {
    // integer(8) :: name, one declaration per variable.
    variables(body, known = []) {
      const variables = declaredVariables(body);
      const lines = [...variables]
        .filter(([variable]) => !known.includes(variable))
        .map(([variable, type]) => `${declaredTypes[type]} :: ${variable}`);
      lines.forEach((line) => this.line(line));
      return lines.length;
    }

    functionDefinition(item) {
      this.comments(item, 'comments');
      const list = item.parameters.map(({ name }) => name).join(', ');
      const subroutine = item.returnType === 'nothing';
      const kind = subroutine ? 'subroutine' : 'function';
      // Allocatable results need a separate declaration with their attributes.
      const declareResult =
        item.returnType === 'text' || item.returnType.startsWith('array');
      const prefix =
        subroutine || declareResult ? '' : `${declaredTypes[item.returnType]} `;
      this.result = `${item.name}_result`;
      const result = subroutine ? '' : ` result(${this.result})`;
      this.line(`recursive ${prefix}${kind} ${item.name}(${list})${result}`);
      this.depth += 1;
      for (const { name, type } of item.parameters) {
        this.line(`${parameterType(type, this.boxTextArrays)} :: ${name}`);
      }
      if (declareResult) {
        const type =
          this.boxTextArrays && item.returnType === 'array<text>'
            ? 'array<ut-key>'
            : item.returnType;
        this.line(`${declaredTypes[type]} :: ${this.result}`);
      }
      const names = item.parameters.map(({ name }) => name);
      if (item.parameters.length + this.variables(item.body, names)) {
        this.line();
      }
      this.body(item.body);
      this.depth -= 1;
      this.line(`end ${kind} ${item.name}`);
    }

    program(program) {
      this.nameRealPrinter(program);
      this.textBuilder = nameTextBuilder(program, this.id);
      prepareRuntimeOperations(this, program);
      this.comments(program, 'comments');
      if (program.comments.length) {
        this.line();
      }
      this.line('program main');
      this.depth += 1;
      emitOutputImports(this, program);
      for (const text of program.libraryImports ?? []) {
        this.line(text);
      }
      this.line('implicit none');
      this.variables(program.main);
      this.line();
      this.comments(program, 'mainComments');
      this.result = program.fragmentResult;
      this.body(program.main);
      const unicodeRoutines = runtimeOperationDefinitions(this);
      // The routine that writes a real is the last internal procedure: a
      // function may be the first to print one.
      if (
        program.functions.length ||
        this.uses.has('text-building') ||
        this.realPrinterLines().length ||
        unicodeRoutines.length
      ) {
        this.depth -= 1;
        this.line();
        this.line('contains');
        this.depth += 1;
        program.functions.forEach((item, index) => {
          if (index === 0 || this.spacedAfter(program.functions, index - 1)) {
            this.line();
          }
          this.functionDefinition(item);
        });
        if (this.uses.has('text-building')) {
          this.line();
          textRuntimeLines(this.id, this.textBuilder).forEach((line) =>
            this.line(line)
          );
        }
        if (unicodeRoutines.length) {
          this.line();
          for (const line of unicodeRoutines.slice(0, -1)) {
            if (line.startsWith('#')) {
              this.lines.push(line);
            } else {
              this.line(line);
            }
          }
        }
        const routine = this.realPrinterLines();
        if (routine.length) {
          this.line();
          routine.forEach((line) => this.line(line));
        }
      }
      this.depth -= 1;
      this.line('end program main');
      return renderLines(this, this.lines.flatMap(physicalLines));
    }
  };

export const fortran = { parser, emitter };

function argumentKinds(value) {
  if (
    value.kind === 'Number' &&
    value.type !== 'real' &&
    (typeof value.value === 'string' || Number.isInteger(value.value))
  ) {
    return { ...value, value: `${value.value}_8` };
  }
  if (value.kind === 'Unary') {
    return { ...value, operand: argumentKinds(value.operand) };
  }
  // MOD emits its operands as separate arguments.
  if (value.kind === 'Binary' && value.operator !== 'remainder') {
    return {
      ...value,
      left: argumentKinds(value.left),
      right: argumentKinds(value.right),
    };
  }
  return value;
}
