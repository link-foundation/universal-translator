import { readGroup, writeTest } from './bash-conditions.js';
import { bashRealHelper, bashOperators } from '../../meta/real-reductions.js';
// Bash: functions read their arguments into local variables and leave
// their value in REPLY; integers are computed inside (( )) and $(( )).
// A call inside a value runs first as a command of its own, so `f(g(x))`
// becomes `g "$x"` and then `f "$REPLY"`. A value is a word: a number,
// literal text, "$name" or $((arithmetic)).

import { block, node, number, text, rewrite, walk } from '../../meta/tree.js';
import { SyntaxError, bashDelimiterEnd, tokenize } from '../lexer.js';
import { countingLoop } from '../loop-parser.js';
import { ioOperations } from '../../meta/io.js';
import { bashLibrary } from '../io.js';
import {
  adjacent,
  atCommandEnd,
  bashNumber,
  commandWord,
  numericArray,
  readOutput,
  readCommandSubstitution,
  variableWord,
} from './bash-output.js';
import { keywordParser } from './shared.js';
import { nestedParser } from '../../translation/concrete-syntax.js';
import { inheritOrigin } from '../../translation/source-origins.js';
import { mappedLine } from '../../translation/emission-map.js';

// Inside double quotes a backslash only escapes these characters.
const quotedEscapes = '$"\\`';
const ansiEscapes = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'" };
const ansiCharacters = new Map(
  Object.entries(ansiEscapes).map(([escape, byte]) => [byte, escape])
);

function ansiQuoted(value) {
  const escaped = value.replace(
    /[\\'\n\t\r]/g,
    (byte) => `\\${ansiCharacters.get(byte)}`
  );
  return `$'${escaped}'`;
}
// The variable a function leaves its value in, and the variables that keep
// a value while the next call runs.
const reply = 'REPLY';
const byteReply = 'REPLY_BYTES';
const arrayBinding = (name) => (name === byteReply ? reply : name);
const isKept = (name) => /^REPLY_\d+$/.test(name);
// REPLY_1=$REPLY keeps the value of the call before it.
const keeps = ({ name, value }) =>
  isKept(name ?? '') && value?.kind === 'Name' && value.name === reply;
// The statements whose values may use REPLY, and the fields that hold them.
const statementKinds = new Set([
  'Print',
  'Return',
  'Declaration',
  'Assignment',
  'IndexAssignment',
  'ArrayAppend',
  'Evaluate',
  'If',
  'While',
  'CountingLoop',
]);
const valueFields = [
  'index',
  'value',
  'expression',
  'condition',
  'start',
  'end',
];
const shellUpdates = new Set([
  'Declaration',
  'Assignment',
  'IndexAssignment',
  'CountingLoop',
]);
const numericCommands = new Set([
  'AbsoluteValue',
  'TextLength',
  'TextUtf8Length',
  'TextUtf16Length',
  'TextCompare',
]);
const commands = new Set([
  'WriteByte',
  'ThreadStart',
  'ThreadJoin',
  'TcpListen',
  'TcpLocalPort',
  'TcpConnect',
  'TcpAccept',
  'TcpSend',
  'TcpReceive',
  'TcpClose',
  'Call',
  'TextCharacters',
  'ProcessArguments',
]);
for (const [kind, spec] of ioOperations) {
  if (spec.stream || spec.filesystem) {
    commands.add(kind);
  }
}

const lazyDrawError =
  'Bash arithmetic expands a bounded draw before evaluating a short-circuit operand';

function hasLazyDraw(term, isDraw) {
  if (term.kind !== 'Binary' || !['and', 'or'].includes(term.operator)) {
    return false;
  }
  let found = false;
  walk(term.right, (operand) => {
    found ||= isDraw(operand);
  });
  return found;
}

function validateLengthBindings(body, line) {
  const updated = new Set();
  const measured = new Set();
  walk(body, (term) => {
    if (shellUpdates.has(term.kind)) {
      updated.add(term.name ?? term.variable);
    } else if (term.kind === 'ArrayAppend') {
      updated.add(term.array.name);
    } else if (term.kind === 'TextLength' || term.kind === 'TextUtf8Length') {
      measured.add(term.arguments[0].name);
    }
  });
  for (const binding of measured) {
    if (updated.has(binding)) {
      throw new SyntaxError(
        `Bash text length requires an unchanged scalar parameter "${binding}"`,
        line
      );
    }
  }
}

// Put the calls back into the values that read REPLY or a kept value.
function restore(expression, values) {
  switch (expression?.kind) {
    case 'Name':
      if (expression.name === reply && values.current) {
        values.used = true;
        return values.current;
      }
      return values.kept.get(expression.name) ?? expression;
    case 'Binary':
      return inheritOrigin(
        {
          ...expression,
          left: restore(expression.left, values),
          right: restore(expression.right, values),
        },
        expression
      );
    case 'Index':
      return inheritOrigin(
        { ...expression, index: restore(expression.index, values) },
        expression
      );
    case 'Unary':
      return inheritOrigin(
        { ...expression, operand: restore(expression.operand, values) },
        expression
      );
    case 'Call':
      return inheritOrigin(
        {
          ...expression,
          arguments: expression.arguments.map((part) => restore(part, values)),
        },
        expression
      );
    case 'Interpolation':
      return inheritOrigin(
        {
          ...expression,
          parts: expression.parts.map((part) => restore(part, values)),
        },
        expression
      );
    default:
      return expression;
  }
}

// A call followed by a statement that reads REPLY is a call inside that
// statement; a call whose value nobody reads is a statement of its own.
export function joinReplies(statements) {
  const joined = [];
  const values = { current: undefined, kept: new Map(), used: false };
  const flush = () => {
    if (values.current) {
      joined.push(node('Evaluate', { expression: values.current }));
    }
    values.current = undefined;
  };
  for (const statement of statements.flatMap((item) =>
    item.kind === 'Statements' ? item.statements : [item]
  )) {
    if (statement.kind === 'Skip') {
      continue;
    }
    if (!statementKinds.has(statement.kind)) {
      flush();
      joined.push(statement);
      continue;
    }
    if (keeps(statement) && values.current) {
      values.kept.set(statement.name, values.current);
      values.current = undefined;
      continue;
    }
    values.used = false;
    const restored = inheritOrigin({ ...statement }, statement);
    for (const field of valueFields) {
      if (statement[field]?.kind) {
        restored[field] = restore(statement[field], values);
      }
    }
    if (!values.used) {
      flush();
    }
    values.current = undefined;
    if (restored.kind === 'Evaluate' && restored.expression.kind === 'Call') {
      values.current = restored.expression;
    } else {
      joined.push(restored);
    }
  }
  flush();
  return joined;
}

// Numeric vectors travel as one space-separated word. Only a positional
// array binding may unpack that word, so ordinary text stays text.
function numericVector(parser) {
  const token = parser.next();
  if (token.type === 'text' && token.quote === '"') {
    const match = /^\$\{([a-zA-Z_]\w*)\[\*\]\}$/u.exec(token.value);
    if (match) {
      return node('Name', { name: arrayBinding(match[1]) });
    }
  }
  if (token.type === 'text' && token.quote === "'") {
    const words = token.value === '' ? [] : token.value.split(' ');
    const elements = words.map((word) => {
      const value = Number(word);
      if (Number.isSafeInteger(value) && String(value) === word) {
        return number(value);
      }
      const real = { ...number(value), type: 'real' };
      return Number.isFinite(value) &&
        word.includes('.') &&
        bashNumber(real) === word
        ? real
        : undefined;
    });
    if (elements.every(Boolean)) {
      return node('ArrayLiteral', { elements });
    }
  }
  throw new SyntaxError('Expected a packed Bash numeric array', token.line);
}

// A count followed by separate words preserves empty and multiword entries.
// Read the count only at a declared text vector position.
function textVector(parser) {
  const token = parser.next();
  if (token.type === 'text' && token.quote === '"') {
    const match = /^\$\{#([a-zA-Z_]\w*)\[@\]\}$/u.exec(token.value);
    const next = parser.peek();
    if (match && next.quote === '"' && next.value === `\${${match[1]}[@]}`) {
      parser.next();
      return node('Name', { name: match[1] });
    }
  }
  if (token.type !== 'number' || !/^(?:0|[1-9]\d*)$/u.test(token.value)) {
    throw new SyntaxError('Expected a Bash text array count', token.line);
  }
  const elements = [];
  while (elements.length < Number(token.value)) {
    if (atCommandEnd(parser) || parser.is(')')) {
      throw new SyntaxError('Missing Bash text array element', token.line);
    }
    elements.push(parser.word());
  }
  return node('ArrayLiteral', { elements });
}

function readTextParameter(
  parser,
  expected,
  parameter,
  names,
  texts,
  parameters
) {
  if (
    parser.peek().quote === '"' &&
    parser.peek().value === `\${@:${expected + 1}:$${expected}}`
  ) {
    if (names.has(parameter) || expected > 9) {
      throw new SyntaxError(
        'Invalid Bash text array parameter',
        parser.peek().line
      );
    }
    names.add(parameter);
    texts.add(parameters.length);
    parameters.push({ name: parameter, type: 'array<text>' });
    parser.next();
    parser.expect(')');
    parser.expect(';');
    parser.expect('builtin');
    parser.expect('shift');
    const count = parser.next();
    if (
      count.quote !== '"' ||
      count.value !== `$(($${expected}+${expected}))`
    ) {
      throw new SyntaxError('Expected shift past Bash text array', count.line);
    }
    return true;
  }
  return false;
}

function commandArgument(parser, callee, index) {
  if (parser.textVectors?.get(callee)?.has(index)) {
    return textVector(parser);
  }
  return parser.vectorPositions?.get(callee)?.has(index)
    ? numericVector(parser)
    : parser.word();
}

function positionalLocal(parser) {
  if (!parser.is('local')) {
    return false;
  }
  const start = parser.is('(', 3) ? 4 : 3;
  return (
    (parser.is('$', start) && parser.peek(start + 1).type === 'number') ||
    (start === 4 &&
      parser.peek(start).quote === '"' &&
      parser.peek(start).value.startsWith('${@:'))
  );
}

function bracedValue(parser) {
  // ${#a[@]}: the length of the array a.
  if (parser.accept('#')) {
    const array = node('Name', { name: parser.expectName() });
    for (const symbol of ['[', '@', ']', '}']) {
      parser.expect(symbol);
    }
    return node('Length', { array });
  }
  const name = node('Name', { name: parser.expectName() });
  if (parser.accept('[')) {
    const index = parser.expression();
    parser.expect(']');
    parser.expect('}');
    return node('Index', { array: name, index });
  }
  parser.expect('}');
  return name;
}

function booleanWord(parser) {
  // Double negation records the Boolean sort without retyping bare 0 and 1.
  if (
    ['$', '(', '(', '!', '!'].every((t, i) => parser.is(t, i)) &&
    Object.values(parser.syntax.words).includes(parser.peek(5).value) &&
    parser.is(')', 6) &&
    parser.is(')', 7)
  ) {
    const value = parser.peek(5).value === parser.syntax.words.true;
    for (let i = 0; i < 8; i++) {
      parser.next();
    }
    return node('Boolean', { value });
  }
}

function quotedWord(parser, token) {
  const part = parser.quoted(token);
  const suffix = parser.peek();
  // An adjacent empty literal forces a text word even for one field.
  // A space before the literal starts a separate argument.
  if (suffix.quote === "'" && suffix.value === '' && adjacent(token, suffix)) {
    parser.next();
    return part.kind === 'Interpolation'
      ? part
      : node('Interpolation', { parts: [part] });
  }
  return part;
}

// Words: what a command receives as arguments and what $(( )) computes
// with.
const words = (Base) =>
  class BashWords extends Base {
    // A parser for code embedded in text.
    inner(token, start, end) {
      const code = token.value.slice(start, end);
      const parser = new this.constructor(
        tokenize(code, this.syntax),
        this.syntax
      );
      parser.scalarParameters = this.scalarParameters;
      parser.vectorPositions = this.vectorPositions;
      parser.textVectors = this.textVectors;
      parser.randomDrawBindings = this.randomDrawBindings;
      const base = token.rawSpan && token.rawSpan[0] + 1 + start;
      return nestedParser(this, parser, base);
    }

    primary() {
      if (this.is('$')) {
        return this.substitution();
      }
      const token = this.peek();
      if (token.type === 'text') {
        this.next();
        if (token.quote === "'") {
          return text(token.value);
        }
        return quotedWord(this, token);
      }
      return super.primary();
    }

    // $((arithmetic)), $(command; echo $REPLY), $name, ${name} and $'text'.
    substitution() {
      this.expect('$');
      if (this.is('(') && this.is('(', 1)) {
        this.position += 2;
        const value = this.expression();
        this.expect(')');
        this.expect(')');
        return value;
      }
      if (this.accept('(')) {
        return readCommandSubstitution(this, reply);
      }
      if (this.accept('{')) {
        return bracedValue(this);
      }
      const token = this.next();
      if (token.type === 'name') {
        return node('Name', { name: token.value });
      }
      if (token.type === 'text' && token.quote === "'") {
        return text(
          token.value.replace(/\\(.)/g, (_, code) => ansiEscapes[code] ?? code)
        );
      }
      throw new SyntaxError(`Unexpected "$${token.value}"`, token.line);
    }

    // One argument; a minus sign before a number belongs to it.
    word() {
      const boolean = booleanWord(this);
      if (boolean) {
        return boolean;
      }
      // (a b c): an array of the words.
      if (this.accept('(')) {
        const token = this.peek();
        const copy =
          token.type === 'text' &&
          token.quote === '"' &&
          /^\$\{([a-zA-Z_]\w*)\[@\]\}$/u.exec(token.value);
        if (copy && this.is(')', 1)) {
          this.next();
          this.next();
          return node('Name', { name: arrayBinding(copy[1]) });
        }
        const elements = [];
        while (!this.accept(')')) {
          elements.push(this.word());
        }
        return node('ArrayLiteral', { elements });
      }
      if (this.is('-') && this.peek(1).type === 'number') {
        this.next();
        return number(-Number(this.next().value));
      }
      if (this.peek().type === 'name') {
        return text(this.next().value);
      }
      return this.primary();
    }

    // A command and its arguments, up to the end of the command.
    command() {
      const callee = this.expectName();
      const values = [];
      while (!this.is(')') && !atCommandEnd(this)) {
        values.push(commandArgument(this, callee, values.length));
      }
      return node('Call', { callee, arguments: values });
    }

    // "Text with $name, ${name} and $((arithmetic))".
    quoted(token) {
      const value = token.value;
      const parts = [];
      let literal = '';
      const flush = () => {
        if (literal) {
          parts.push(text(literal));
        }
        literal = '';
      };
      let index = 0;
      while (index < value.length) {
        const rest = value.slice(index);
        if (rest[0] === '\\') {
          literal += quotedEscapes.includes(rest[1])
            ? rest[1]
            : rest.slice(0, 2);
          index += 2;
        } else if (rest.startsWith('${')) {
          const end = bashDelimiterEnd(value, index + 2, '}');
          if (end === undefined) {
            throw new SyntaxError('Unclosed Bash array length', token.line);
          }
          flush();
          parts.push(this.inner(token, index, end).substitution());
          index = end;
        } else if (rest.startsWith('$(')) {
          const end = bashDelimiterEnd(value, index + 2, ')');
          if (end === undefined) {
            throw new SyntaxError('Unclosed "(" in Bash text', token.line);
          }
          flush();
          parts.push(this.inner(token, index, end).substitution());
          index = end;
        } else if (/^\$[A-Za-z_]/.test(rest)) {
          const [found] = /^\$\w+/.exec(rest);
          flush();
          parts.push(
            this.inner(token, index, index + found.length).substitution()
          );
          index += found.length;
        } else {
          literal += rest[0];
          index += 1;
        }
      }
      flush();
      if (parts.length <= 1) {
        return parts[0] ?? text('');
      }
      return node('Interpolation', { parts });
    }
  };

function readLoopTransfer(parser) {
  const qualified = parser.is('builtin');
  const token = parser.peek(Number(qualified));
  if (
    token.type !== 'name' ||
    !['break', 'continue'].includes(token.value) ||
    (!qualified && parser.hasBuiltinOverride(token.value))
  ) {
    return undefined;
  }
  parser.position += 1 + Number(qualified);
  if (parser.peek().type === 'number' && parser.peek().value === '1') {
    parser.next();
  }
  if (!atCommandEnd(parser)) {
    throw new SyntaxError(
      'Bash loop transfers require the nearest loop',
      parser.peek().line
    );
  }
  return node('LoopControl', { action: token.value });
}

const testOperators = new Map([
  ['eq', 'equal'],
  ['ne', 'notEqual'],
  ['lt', 'less'],
  ['le', 'lessOrEqual'],
  ['gt', 'greater'],
  ['ge', 'greaterOrEqual'],
]);

function numericTestOperand(parser) {
  const negative = parser.is('-') && adjacent(parser.peek(), parser.peek(1));
  const token = parser.peek(Number(negative));
  const literal = token.type === 'number' && /^\d+$/.test(token.value);
  if (literal || (parser.is('$') && parser.is('(', 1) && parser.is('(', 2))) {
    return parser.word();
  }
  throw new SyntaxError(
    'Expected a Bash integer test operand',
    parser.peek().line
  );
}

function readCondition(parser) {
  if (!parser.accept('[')) {
    return parser.arithmetic();
  }
  const left = numericTestOperand(parser);
  const joined = adjacent(parser.peek(), parser.peek(1));
  parser.expect('-');
  const { value, line, type } = parser.next();
  const operator = joined && type === 'name' && testOperators.get(value);
  if (!operator) {
    throw new SyntaxError(`Unsupported Bash test operator "-${value}"`, line);
  }
  const right = numericTestOperand(parser);
  parser.expect(']');
  return node('Binary', { operator, left, right });
}

function readTest(p) {
  return p.is('{') ? readGroup(p, joinReplies) : readCondition(p);
}

function readCommandStatement(parser) {
  // f arguments; return
  const call = parser.command();
  return parser.returns()
    ? node('Return', { value: call })
    : node('Evaluate', { expression: call });
}

// Statements: assignments, local declarations, loops, if, output and commands.
// Only direct initializers establish an array on every path to an append.
function validateAppends(items, line) {
  const arrays = new Set();
  for (const item of items) {
    if (item.kind === 'Function') {
      validateAppends(item.body.statements, line);
      continue;
    }
    walk(item, (term) => {
      if (shellUpdates.has(term.kind) && term.kind !== 'IndexAssignment') {
        arrays.delete(term.name ?? term.variable);
      } else if (term.kind === 'ArrayAppend' && !arrays.has(term.array.name)) {
        throw new SyntaxError('Expected Bash array binding', line);
      }
    });
    if (
      ['Declaration', 'Assignment'].includes(item.kind) &&
      item.value?.kind === 'ArrayLiteral'
    ) {
      arrays.add(item.name);
    }
  }
}

const statements = (Base) =>
  class BashStatements extends Base {
    isArrayAppend() {
      // Parentheses distinguish indexed array growth from scalar concatenation.
      return (
        this.peek().type === 'name' &&
        this.is('+=', 1) &&
        this.is('(', 2) &&
        adjacent(this.peek(), this.peek(1)) &&
        adjacent(this.peek(1), this.peek(2))
      );
    }

    readAppend() {
      const array = node('Name', { name: this.expectName() });
      this.next();
      const splits =
        this.is('$', 1) &&
        !this.peek(1).quote &&
        !(this.is('(', 2) && this.is('(', 3));
      const words = this.word();
      if (
        splits ||
        words.kind !== 'ArrayLiteral' ||
        words.elements.length !== 1 ||
        words.elements[0].kind === 'ArrayLiteral' ||
        !atCommandEnd(this)
      ) {
        throw new SyntaxError('Expected one Bash element', this.peek().line);
      }
      return node('ArrayAppend', { array, value: words.elements[0] });
    }

    statement() {
      if (this.accept('if')) {
        return this.bashIf();
      }
      if (this.accept('while')) {
        const condition = readTest(this);
        return node('While', { condition, body: this.doBlock() });
      }
      if (this.accept('for')) {
        return this.bashFor();
      }
      if (this.accept('return')) {
        return node('Return', {});
      }
      if (this.accept('local')) {
        // `local i` before a loop keeps its counter inside the function.
        if (!this.is('=', 1)) {
          this.next();
          return node('Skip');
        }
        const name = this.expectName();
        this.expect('=');
        return node('Declaration', { name, value: this.word(), mutable: true });
      }
      // a[index]=value
      if (this.isElementAssignment()) {
        const name = this.next().value;
        this.next();
        const index = this.expression();
        this.expect(']');
        this.expect('=');
        return node('IndexAssignment', { name, index, value: this.word() });
      }
      if (this.isArrayAppend()) {
        return this.readAppend();
      }
      if (this.peek().type === 'name' && this.is('=', 1)) {
        const name = this.next().value;
        this.next();
        const value = this.word();
        // REPLY=value; return
        return name === reply && this.returns()
          ? node('Return', { value })
          : node('Assignment', { name, operator: '=', value });
      }
      return (
        readOutput(this) ?? readLoopTransfer(this) ?? readCommandStatement(this)
      );
    }

    // `; return` on the line of the command that leaves the value.
    returns() {
      if (this.is(';') && this.is('return', 1)) {
        this.position += 2;
        return true;
      }
      return false;
    }

    // (( expression ))
    arithmetic() {
      this.expect('(');
      this.expect('(');
      const value = this.expression();
      this.expect(')');
      this.expect(')');
      return value;
    }

    // The statements of a block up to the word that ends it.
    upTo(...ends) {
      const found = this.statementsUntil(() =>
        ends.some((end) => this.is(end))
      );
      return block(joinReplies(found));
    }

    // ; do ... done
    doBlock() {
      this.skipLines();
      this.expect('do');
      const body = this.upTo('done');
      this.expect('done');
      return body;
    }

    // if condition; then ... elif condition; then ... else ... fi
    bashIf() {
      const condition = readTest(this);
      this.skipLines();
      this.expect('then');
      const then = this.upTo('elif', 'else', 'fi');
      if (this.accept('elif')) {
        return node('If', { condition, then, otherwise: this.bashIf() });
      }
      const otherwise = this.accept('else') ? this.upTo('fi') : undefined;
      this.expect('fi');
      return node('If', { condition, then, otherwise });
    }

    // for (( i = a; condition; update )); do ... done
    bashFor() {
      this.expect('(');
      this.expect('(');
      const variable = this.expectName();
      this.expect('=');
      const initial = node('Assignment', {
        name: variable,
        operator: '=',
        value: this.expression(),
      });
      this.expect(';');
      const condition = this.expression();
      this.expect(';');
      const update = this.forUpdate(true);
      this.expect(')');
      this.expect(')');
      return countingLoop(initial, condition, update, this.doBlock());
    }
  };

const parser = (Base) =>
  class BashParser extends statements(words(keywordParser(Base))) {
    // A shell function can override the bare builtin spelling.
    hasBuiltinOverride(action) {
      return this.tokens.some(
        (token, index) =>
          token.type === 'name' &&
          token.value === action &&
          this.tokens[index + 1]?.value === '(' &&
          this.tokens[index + 2]?.value === ')' &&
          this.tokens[index + 3]?.value === '{'
      );
    }

    // The script runs from top to bottom; `name() { ... }` defines a
    // function, and `source` loads the common library.
    program() {
      const items = [];
      this.vectorPositions = new Map();
      this.textVectors = new Map();
      while (this.peek().type !== 'end') {
        this.gatherComments(items);
        if (this.peek().type === 'end') {
          break;
        }
        if ((this.is('source') || this.is('.')) && !this.is('=', 1)) {
          const start = this.position;
          this.skipLine();
          const used = this.tokens.slice(start, this.position);
          const line = used
            .map(({ value, quote }) => (quote ? quote + value + quote : value))
            .join(' ');
          if (
            line === bashLibrary &&
            !this.hasBuiltinOverride('write_file_bytes')
          ) {
            this.vectorPositions.set('write_file_bytes', new Set([1]));
          }
          items.push(node('Import', { text: line }));
        } else if (this.is('(', 1) && this.is(')', 2)) {
          items.push(this.functionDefinition());
        } else {
          items.push(this.statement());
        }
        this.skipLines(items);
      }
      // The #! line names the interpreter; it is not a comment.
      const program = joinReplies(items).filter(
        (item) => item.kind !== 'Comment' || !item.text.startsWith('!')
      );
      const source = node('SourceProgram', {
        language: this.syntax.id,
        items: program,
      });
      if (this.randomDrawBindings?.size) {
        walk(source, (term) => {
          if (
            hasLazyDraw(term, (operand) =>
              this.randomDrawBindings.has(operand.callee)
            )
          ) {
            throw new SyntaxError(lazyDrawError, this.peek().line);
          }
        });
      }
      if (this.tokens.some((token) => token.value === '+=')) {
        validateAppends(program, this.peek().line);
      }
      return source;
    }

    // The leading local commands bind the function's positional arguments.
    functionDefinition() {
      const name = this.expectName();
      this.expect('(');
      this.expect(')');
      this.expect('{');
      this.skipLines();
      const parameters = [];
      const statements = [];
      this.gatherComments(statements);
      this.scalarParameters = new Set();
      const vectors = new Set();
      const texts = new Set();
      let position = 0;
      const names = new Set();
      while (positionalLocal(this)) {
        this.next();
        while (this.peek().type === 'name' && this.is('=', 1)) {
          const parameter = this.next().value;
          this.expect('=');
          const vector = this.accept('(');
          const expected = ++position;
          if (
            vector &&
            readTextParameter(
              this,
              expected,
              parameter,
              names,
              texts,
              parameters
            )
          ) {
            position = 0;
            break;
          }
          this.expect('$');
          const argument = this.next();
          if (
            expected > 9 ||
            argument.type !== 'number' ||
            argument.value !== String(expected)
          ) {
            throw new SyntaxError(
              `Expected Bash positional argument $${expected}`,
              argument.line
            );
          }
          if (names.has(parameter)) {
            throw new SyntaxError(
              `Duplicate Bash parameter "${parameter}"`,
              argument.line
            );
          }
          names.add(parameter);
          if (vector) {
            this.expect(')');
            vectors.add(parameters.length);
            parameters.push({ name: parameter, type: 'array' });
          } else {
            this.scalarParameters.add(parameter);
            parameters.push({ name: parameter });
          }
        }
        if (
          !this.is(';') &&
          !['newline', 'comment'].includes(this.peek().type)
        ) {
          throw new SyntaxError(
            'Expected end of Bash local declaration',
            this.peek().line
          );
        }
        this.skipLines(statements);
        this.gatherComments(statements);
      }
      this.vectorPositions.set(name, vectors);
      this.textVectors.set(name, texts);
      statements.push(...this.statementsUntil(() => this.is('}')));
      const body = block(joinReplies(statements));
      validateLengthBindings(body, this.peek().line);
      this.scalarParameters = undefined;
      this.expect('}');
      return node('Function', { name, parameters, body });
    }
  };

// Whether a tree holds the very node given.
function holds(tree, target) {
  if (tree === target) {
    return true;
  }
  if (!tree || typeof tree !== 'object') {
    return false;
  }
  return Object.values(tree).some((value) => holds(value, target));
}

const wordEmitter = (Base) =>
  class BashWordEmitter extends Base {
    terminator() {
      return '';
    }

    variable(identifier) {
      return identifier;
    }

    // Plain text in single quotes; text with a line end in $'...'.
    quote(value) {
      if (/[\n\t\r]/.test(value)) {
        return ansiQuoted(value);
      }
      if (!/['\\]/.test(value)) {
        return `'${value}'`;
      }
      return `"${value.replace(/[$"\\`]/g, '\\$&')}"`;
    }

    // Arithmetic: names are bare. A call that cannot run before the
    // statement (in a loop condition) runs in a subshell that prints REPLY.
    expression(expression, parent = 0) {
      if (
        hasLazyDraw(expression, (operand) => operand.kind === 'RandomBelow')
      ) {
        throw new Error(lazyDrawError);
      }
      if (numericCommands.has(expression.kind)) {
        const callee = this.runtimeOperations?.get(
          expression.kind === 'AbsoluteValue'
            ? expression.type === 'real'
              ? 'RealAbs'
              : 'IntegerAbs'
            : expression.kind
        );
        if (callee) {
          return `$(${this.command({ callee, arguments: expression.arguments })})`;
        }
      }
      if (
        ['IsFile', 'IsDirectory', 'IsSymlink', 'FileSize'].includes(
          expression.kind
        )
      ) {
        return `$(${this.command(expression)}; echo $${reply})`;
      }
      switch (expression.kind) {
        case 'Boolean':
          return `(!!${this.syntax.words[String(expression.value)]})`;
        case 'RandomBelow':
          return this.expression(this.randomCall(expression), parent);
        case 'Call':
          return `$(${this.command(expression, true)}; echo $${reply})`;
        case 'Text':
        case 'Interpolation':
          throw new Error('Bash arithmetic cannot hold text');
        default:
          return super.expression(expression, parent);
      }
    }

    randomCall({ arguments: values }) {
      return node('Call', {
        callee: this.runtimeOperations.get('RandomBelow'),
        arguments: values,
      });
    }

    // A command with its arguments. Inside quotes or another command the
    // arguments are not quoted again.
    command({ callee, arguments: values }, nested = false) {
      return [
        callee,
        ...values.map((value) => commandWord(this, value, nested)),
      ].join(' ');
    }

    // A value as one word.
    word(value, nested = false) {
      const quoted = (inner) => (nested ? inner : `"${inner}"`);
      if (numericCommands.has(value.kind)) {
        return quoted(this.expression(value));
      }
      switch (value.kind) {
        case 'Number':
          return bashNumber(value);
        case 'Boolean':
          return `$((!!${this.syntax.words[String(value.value)]}))`;
        case 'Text':
          return this.quote(value.value);
        case 'Name':
          return variableWord(value, nested);
        case 'Call':
        case 'RandomBelow':
          return quoted(this.expression(value));
        case 'Interpolation':
          return this.interpolation(value.parts);
        case 'ArrayLiteral':
          return `(${value.elements.map((element) => this.word(element)).join(' ')})`;
        case 'Index':
          if (['text', 'real'].includes(value.type)) {
            return quoted(`\${${this.expression(value)}}`);
          }
          return `$((${this.expression(value)}))`;
        case 'Length':
          return quoted(this.expression(value));
        default: {
          // $(((a ... reads as $(( (a ..., so the inner bracket stands apart.
          const inner = this.expression(value);
          return inner.startsWith('(') ? `$(( ${inner} ))` : `$((${inner}))`;
        }
      }
    }

    // "Text with $name and $((arithmetic))".
    interpolation(parts) {
      const pieces = parts.map((part, index) => {
        if (part.kind === 'Text') {
          return part.value.replace(/[$"\\`]/g, '\\$&');
        }
        // A bare digit after $name would become part of the variable name.
        // Arithmetic expansion preserves the field on read-back as well.
        if (
          part.kind === 'Number' &&
          part.type === 'integer' &&
          Number.isSafeInteger(part.value)
        ) {
          return `$((${bashNumber(part)}))`;
        }
        if (part.kind === 'Name') {
          const following = parts[index + 1];
          const joined =
            following?.kind === 'Text' && /^\w/.test(following.value);
          return joined ? `\${${part.name}}` : `$${part.name}`;
        }
        if (part.kind === 'Interpolation') {
          throw new Error('Bash text cannot hold other text');
        }
        return this.word(part, true);
      });
      const suffix = parts.length === 1 && parts[0].kind !== 'Text' ? "''" : '';
      return `"${pieces.join('')}"${suffix}`;
    }
  };

const commandEmitter = (Base) =>
  class BashCommandEmitter extends wordEmitter(Base) {
    // Calls inside a value run first, innermost first; each leaves its
    // value in REPLY, which the next call or the statement reads.
    lift(expression) {
      const helper = expression && bashRealHelper(expression);
      if (helper) {
        const code = bashOperators[helper].indexOf(expression.operator) + 1;
        const args =
          expression.kind === 'Unary'
            ? [expression.operand]
            : [expression.left, expression.right];
        return this.liftCall(
          node('Call', {
            callee: this.runtimeOperations.get(helper),
            arguments: [number(code), ...args],
          })
        );
      }
      if (
        ['TextItem', 'TextSlice', 'ReadByte', 'WriteByte'].includes(
          expression?.kind
        )
      ) {
        return this.lift(
          node('Call', {
            callee: this.runtimeOperations.get(expression.kind),
            arguments: expression.arguments,
          })
        );
      }
      if (numericCommands.has(expression?.kind)) {
        return {
          ...expression,
          arguments: expression.arguments.map((part) => this.lift(part)),
        };
      }
      if (commands.has(expression?.kind)) {
        return this.liftCall(expression);
      }
      switch (expression?.kind) {
        case 'Binary':
          return {
            ...expression,
            left: this.lift(expression.left),
            right: this.lift(expression.right),
          };
        case 'Index':
          return { ...expression, index: this.lift(expression.index) };
        case 'Unary':
          return { ...expression, operand: this.lift(expression.operand) };
        case 'Interpolation':
          return {
            ...expression,
            parts: expression.parts.map((part) => this.lift(part)),
          };
        default:
          return expression;
      }
    }

    liftCall(expression) {
      if (expression.kind === 'ThreadStart') {
        const [worker] = expression.arguments;
        if (worker.kind !== 'FunctionReference') {
          throw new Error('Bash needs a named worker');
        }
        expression = { ...expression, arguments: [text(worker.name)] };
      }
      if (expression.kind === 'TcpReceive') {
        this.uses.add('input-lines');
      }
      if (expression.kind === 'TextCharacters') {
        expression = {
          ...expression,
          callee: this.runtimeOperations.get(expression.kind),
        };
      }
      if (expression.kind === 'ProcessArguments') {
        this.uses.add('input-lines');
        expression = {
          ...expression,
          arguments: [number(expression.includeProgram ? 1 : 0)],
        };
      }
      const values = expression.arguments.map((part) => this.lift(part));
      this.run({ ...expression, arguments: values });
      const bytes =
        [
          'ReadFileBytes',
          'ProcessArguments',
          'ReadFileLines',
          'ListDirectory',
          'TextCharacters',
        ].includes(expression.kind) || expression.operation === 'map-keys';
      this.pending = node('Name', {
        name: bytes ? byteReply : reply,
        ...(bytes ||
        (expression.kind === 'Call' && numericArray(expression.type))
          ? { type: 'array' }
          : {}),
      });
      return this.pending;
    }

    // A command line. A value in REPLY that this command does not read is
    // kept in a variable of its own first.
    run(call) {
      if (this.pending && !holds(call, this.pending)) {
        this.keep();
      }
      this.pending = undefined;
      this.line(this.command(call));
    }

    keep() {
      this.kept += 1;
      const name = `${reply}_${this.kept}`;
      this.line(
        `${this.inFunction ? 'local ' : ''}${name}=${this.word(this.pending, true)}`
      );
      this.pending.name = name;
      this.pending = undefined;
    }
  };

// Statements: assignments, if, while, for and output.
const statementEmitter = (Base) =>
  class BashStatementEmitter extends commandEmitter(Base) {
    statement(statement) {
      this.pending = undefined;
      this.kept = 0;
      switch (statement.kind) {
        case 'Evaluate':
          if (statement.expression.kind === 'RandomBelow') {
            return this.line(
              this.command(this.randomCall(statement.expression))
            );
          }
          if (!commands.has(statement.expression.kind)) {
            break;
          }
          this.lift(statement.expression);
          this.pending = undefined;
          return undefined;
        case 'Print':
        case 'Declaration':
        case 'Assignment':
        case 'IndexAssignment':
          return super.statement({
            ...statement,
            ...(statement.kind === 'IndexAssignment'
              ? { index: this.lift(statement.index) }
              : {}),
            value: this.lift(statement.value),
          });
        case 'Return':
          return this.returnValue(statement.value);
        case 'If':
          return this.ifStatement({
            ...statement,
            condition: this.lift(statement.condition),
          });
        case 'CountingLoop':
          return this.countingLoop(statement);
        default:
          break;
      }
      return super.statement(statement);
    }

    // A function leaves its value in REPLY; `f x; return` returns the value
    // f left there.
    returnValue(value) {
      if (!value) {
        return this.line('return');
      }
      const lifted = this.lift(value);
      if (lifted === this.pending) {
        const last = this.lines.length - 1;
        this.lines[last] = mappedLine(
          this,
          `${this.lines[last]}; return`,
          this.lines[last]
        );
        return undefined;
      }
      return this.line(`${reply}=${this.word(lifted, true)}; return`);
    }

    print({ value, newline }) {
      if (this.uses.has('input-lines') && value.kind !== 'Text') {
        return `${newline ? 'print_line' : 'write_text'} ${this.word(value)}`;
      }
      const empty = value.kind === 'Text' && value.value === '';
      if (newline) {
        if (numericCommands.has(value.kind)) {
          return `printf '%s\\n' ${this.word(value)}`;
        }
        return empty ? 'echo' : `echo ${this.word(value)}`;
      }
      return `printf '%s' ${this.word(value)}`;
    }

    printError({ value, newline }) {
      if (value.kind !== 'Text' || value.value.includes('\0')) {
        throw new Error('Bash standard error requires NUL-free literal text');
      }
      const format = newline ? '%s\\n' : '%s';
      return `builtin printf '${format}' ${ansiQuoted(value.value)} >&2`;
    }

    // Variables of a function are local to it.
    declaration({ name, value }) {
      const written = this.word(value ?? number(0), true);
      if (this.inFunction && /^\$\([^(]/u.test(written)) {
        this.line(`local ${name}`);
        return `${name}=${written}`;
      }
      return `${this.inFunction ? 'local ' : ''}${name}=${written}`;
    }

    assignment({ name, value, operator }) {
      if (operator === '+=') {
        return `${name}+=(${this.word(value)})`;
      }
      return `${name}=${this.word(value, true)}`;
    }

    // The index is one word: a[i+1]=value.
    indexAssignment({ name, index, value }) {
      const written = this.expression(index).replace(/ /g, '');
      return `${name}[${written}]=${this.word(value, true)}`;
    }

    indented(body) {
      this.depth += 1;
      this.body(body);
      if (body.statements.length === 0) {
        this.line(':');
      }
      this.depth -= 1;
    }

    ifStatement(statement) {
      this.line(`if (( ${this.expression(statement.condition)} )); then`);
      let current = statement;
      this.indented(current.then);
      while (current.otherwise?.kind === 'If') {
        current = current.otherwise;
        writeTest(this, 'elif', current.condition, 'then');
        this.indented(current.then);
      }
      if (current.otherwise) {
        this.line('else');
        this.indented(current.otherwise);
      }
      this.line('fi');
    }

    whileStatement({ condition, body }) {
      writeTest(this, 'while', condition, 'do');
      this.indented(body);
      this.line('done');
    }

    // The bounds are computed once, before the loop; the body may change
    // REPLY, so a bound from a call keeps its value in a variable.
    countingLoop({ variable, start, end, body }) {
      if (this.inFunction) {
        this.line(`local ${variable}`);
      }
      const first = this.lift(start);
      const bound = this.lift(end);
      if (this.pending) {
        this.keep();
      }
      const from = this.expression(first);
      const to = this.expression(bound, 5);
      this.line(
        `for (( ${variable} = ${from}; ${variable} < ${to}; ${variable}++ )); do`
      );
      this.indented(body);
      this.line('done');
    }
  };

const emitter = (Base) =>
  class BashEmitter extends statementEmitter(Base) {
    functionDefinition(item) {
      this.comments(item, 'comments');
      this.line(`${item.name}() {`);
      if (item.parameters.length) {
        const locals = [];
        for (const { name, type } of item.parameters) {
          const index = locals.length + 1;
          if (type === 'array<text>') {
            locals.push(`${name}=("\${@:${index + 1}:$${index}}")`);
            this.line(
              `${this.unit}local ${locals.join(' ')}; builtin shift "$(($${index}+${index}))"`
            );
            locals.length = 0;
          } else {
            locals.push(
              numericArray(type) ? `${name}=($${index})` : `${name}=$${index}`
            );
          }
        }
        if (locals.length) {
          this.line(`${this.unit}local ${locals.join(' ')}`);
        }
      }
      this.inFunction = true;
      this.indented(item.body);
      this.inFunction = false;
      this.line('}');
    }

    program(program) {
      const commands = rewrite(program, (item) =>
        item.kind === 'CollectionCall' ? { ...item, kind: 'Call' } : item
      );
      return `#!/usr/bin/env bash\n${super.program(commands)}`;
    }
  };

export const bash = { parser, emitter };
