// Zig: functions write their result type after the parameters, output
// goes through a buffered writer that main opens on standard output, and a
// counting loop can be an integer range or a while with a continue expression.
// Integer division and remainder are the builtins @divTrunc and @rem, and a
// value the program does not use is discarded with `_ =`.

import { add, block, node, number, text, walk } from '../../meta/tree.js';
import { updateBeforeContinue } from '../../meta/loop-control.js';
import { functionType } from '../../meta/callables.js';
import { subprogramPrelude } from '../subprogram-closures.js';
import { neutralName } from '../../meta/names.js';
import { SyntaxError } from '../lexer.js';
import { commonLibraryAccess } from '../common-library.js';
import { sourceType } from '../type-metadata.js';
import {
  buildsText,
  nameTextBuilder,
  textRuntimeLines,
} from '../text-building.js';
import { realValue } from '../numbers.js';
import { standardErrorOutput } from '../standard-error.js';

const arenaOperations = new Set(['TextCharacters', 'FormatIntegerRadix']);
const readOperations = new Set([
  'ReadLine',
  'ReadCharacter',
  'ReadFile',
  'ReadFileBytes',
  'ReadFileLines',
  'RealPath',
  'ListDirectory',
]);

// main opens the writer that every print uses; these lines are layout, not
// part of the program.
const writerSetup = [
  'var buffer: [4096]u8 = undefined;',
  'var writer = std.Io.File.stdout().writer(init.io, &buffer);',
  'out = &writer.interface;',
  'defer out.flush() catch {};',
];
const writerNames = new Set(['out', 'buffer', 'writer']);
const placeholders = {
  integer: '{d}',
  real: '{d}',
  text: '{s}',
  boolean: '{}',
};
const builtins = { divTrunc: 'divide', rem: 'remainder' };
// Arrays of n values live as long as the function, in pages of memory.
const allocator = 'std.heap.page_allocator';
const stderrCall = [')', '.', 'debug', '.', 'print'];
const sliceElements = new Map([
  ['array', 'i64'],
  ['array<real>', 'f64'],
]);

// A slice parameter is writable when the function writes through it,
// returns it as mutable storage, or forwards it to another writer. Follow
// aliases backwards with a work list so recursive calls terminate.
function writableSlices(program) {
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  const aliases = new Map();
  const work = [];
  const key = (scope, name) => `${scope}/${name}`;
  for (const fn of functions.values()) {
    const bind = (dest, value) => {
      if (value?.kind === 'Name') {
        if (!aliases.has(dest)) {
          aliases.set(dest, []);
        }
        aliases.get(dest).push(key(fn.name, value.name));
      }
    };
    walk(fn.body, (item) => {
      if (item.kind === 'IndexAssignment') {
        work.push(key(fn.name, item.name));
      }
      if (
        item.kind === 'Return' &&
        sliceElements.has(fn.returnType) &&
        item.value?.kind === 'Name'
      ) {
        work.push(key(fn.name, item.value.name));
      }
      if (item.kind === 'Declaration' || item.kind === 'Assignment') {
        bind(key(fn.name, item.name), item.value);
      }
      if (item.kind === 'Call') {
        functions.get(item.callee)?.parameters.forEach((parameter, index) => {
          if (sliceElements.has(parameter.type)) {
            bind(key(item.callee, parameter.name), item.arguments[index]);
          }
        });
      }
    });
  }
  const seen = new Set();
  while (work.length) {
    const dest = work.pop();
    if (!seen.has(dest)) {
      seen.add(dest);
      for (const alias of aliases.get(dest) ?? []) {
        work.push(alias);
      }
    }
  }
  const writable = new Set();
  for (const fn of functions.values()) {
    for (const parameter of fn.parameters) {
      const id = key(fn.name, parameter.name);
      if (sliceElements.has(parameter.type) && seen.has(id)) {
        writable.add(id);
      }
    }
  }
  return writable;
}

// Zig's \x escapes supply individual bytes. Decode the whole literal so
// escaped UTF-8 sequences and ordinary Unicode source text can be mixed.
function zigText(raw) {
  const encoder = new globalThis.TextEncoder();
  const bytes = [];
  const escapes = { n: '\n', r: '\r', t: '\t', '\\': '\\', '"': '"', "'": "'" };
  const parts = /[^\\]+|\\(?:x[\da-fA-F]{2}|u\{[\da-fA-F]+\}|.)/guy;
  while (parts.lastIndex < raw.length) {
    const [part] = parts.exec(raw) ?? [];
    if (part?.startsWith('\\x') && part.length === 4) {
      bytes.push(Number.parseInt(part.slice(2), 16));
      continue;
    }
    let value = part;
    if (part?.startsWith('\\u{')) {
      const codePoint = Number.parseInt(part.slice(3, -1), 16);
      if (codePoint >= 0xd800 && codePoint <= 0xdfff) {
        throw new RangeError();
      }
      value = String.fromCodePoint(codePoint);
    } else if (part?.startsWith('\\')) {
      value = escapes[part[1]];
    }
    if (value === undefined) {
      throw new TypeError();
    }
    for (const byte of encoder.encode(value)) {
      bytes.push(byte);
    }
  }
  return new globalThis.TextDecoder('utf-8', {
    fatal: true,
    ignoreBOM: true,
  }).decode(Uint8Array.from(bytes));
}

// The parts of a print format: {d}, {s} and {} take the next value, and
// {{ and }} are braces.
function formatParts(format, values) {
  const parts = [];
  let literal = '';
  for (const piece of format.split(/(\{\{|\}\}|\{[a-z]*\})/)) {
    if (piece === '{{' || piece === '}}') {
      literal += piece[0];
    } else if (/^\{[a-z]*\}$/.test(piece)) {
      if (literal) {
        parts.push(text(literal));
      }
      literal = '';
      parts.push(values.shift());
    } else {
      literal += piece;
    }
  }
  if (literal) {
    parts.push(text(literal));
  }
  return parts;
}

// Whether a statement reads or writes the variable.
function mentions(statement, variable) {
  let found = false;
  walk(statement, (current) => {
    found ||=
      (current.kind === 'Name' && current.name === variable) ||
      (['Assignment', 'Declaration'].includes(current.kind) &&
        current.name === variable);
  });
  return found;
}

// Nested blocks have already been joined. A counting loop binds its own
// index, but its bounds and the surrounding conditions can read an outer one.
function readsCounter(statement, variable) {
  switch (statement.kind) {
    case 'Block':
      return readLater(statement.statements, variable);
    case 'If':
      return (
        mentions(statement.condition, variable) ||
        readsCounter(statement.then, variable) ||
        (statement.otherwise && readsCounter(statement.otherwise, variable))
      );
    case 'While':
      return (
        mentions(statement.condition, variable) ||
        mentions(statement.update, variable) ||
        readsCounter(statement.body, variable)
      );
    case 'CountingLoop':
      return (
        mentions(statement.start, variable) ||
        mentions(statement.end, variable) ||
        (statement.variable !== variable &&
          readsCounter(statement.body, variable))
      );
    default:
      return mentions(statement, variable);
  }
}

// Whether the statements read the variable before they set it again.
function readLater(statements, variable) {
  for (const statement of statements) {
    if (
      ['Assignment', 'Declaration'].includes(statement.kind) &&
      statement.name === variable &&
      (statement.operator ?? '=') === '=' &&
      !mentions(statement.value ?? number(0), variable)
    ) {
      return false;
    }
    if (readsCounter(statement, variable)) {
      return true;
    }
  }
  return false;
}

// `var i: i64 = a;` followed by `while (i < b) : (i += 1)` counts when i
// is not read after the loop.
function isCounting(start, loop, rest) {
  const { condition, update } = loop;
  return (
    ['Declaration', 'Assignment'].includes(start?.kind) &&
    start.name === update.name &&
    (start.operator ?? '=') === '=' &&
    ['less', 'lessOrEqual'].includes(condition.operator) &&
    condition.left.kind === 'Name' &&
    condition.left.name === update.name &&
    update.operator === '+=' &&
    update.value.kind === 'Number' &&
    update.value.value === 1 &&
    !readLater(rest, update.name)
  );
}

// Every other loop with a continue expression runs it before a restart
// or when control reaches the end of its body.
function joinLoops(items) {
  const joined = [];
  items.forEach((item, index) => {
    if (item.kind !== 'While' || !item.update) {
      joined.push(item);
      return;
    }
    const { condition, update, body } = item;
    if (!isCounting(joined.at(-1), item, items.slice(index + 1))) {
      const step = () => node('Assignment', update);
      updateBeforeContinue(body, step);
      joined.push(
        node('While', { condition, body: block([...body.statements, step()]) })
      );
      return;
    }
    const start = joined.pop();
    const end =
      condition.operator === 'less'
        ? condition.right
        : add(condition.right, number(1));
    joined.push(
      node('CountingLoop', {
        variable: update.name,
        start: start.value,
        end,
        body,
      })
    );
  });
  return joined;
}

function callbackType(reader) {
  function scalar() {
    const line = reader.peek().line;
    const type = reader.expectName();
    switch (type) {
      case 'i64':
        return 'integer';
      case 'f64':
        return 'real';
      case 'bool':
        return 'boolean';
      default:
        throw new SyntaxError(`Unsupported callback type ${type}`, line);
    }
  }
  reader.position += 3;
  reader.expect('(');
  const args = [];
  while (!reader.is(')')) {
    args.push(scalar());
    if (!reader.accept(',')) {
      break;
    }
  }
  reader.expect(')');
  return functionType(args, reader.accept('void') ? 'nothing' : scalar());
}

// Items, function heads and types.
const headParser = (Base) =>
  class ZigHeadParser extends Base {
    items(done) {
      return joinLoops(super.items(done));
    }

    // The tokens up to the end of the line.
    restOfLine() {
      const tokens = [];
      while (this.peek().type !== 'newline' && this.peek().type !== 'end') {
        tokens.push(this.next());
      }
      return tokens;
    }

    // `var out ...`, `out = ...` and `defer ...` open and close the writer.
    isWriterSetup() {
      return (
        this.is('defer') ||
        (this.is('out') && this.is('=', 1)) ||
        ((this.is('var') || this.is('const')) &&
          writerNames.has(this.peek(1).value))
      );
    }

    item() {
      if (this.isWriterSetup()) {
        this.restOfLine();
        return node('Statements', { statements: [] });
      }
      // const std = @import("std");
      if (this.is('const') && this.is('=', 2) && this.is('@', 3)) {
        const tokens = this.restOfLine();
        const imported = tokens.map(({ value }) => value).join(' ');
        this.numericLibrary ||=
          imported ===
          'const common_library = @ import ( common_library.zig ) ;';
        return node('Import', { text: imported });
      }
      if (this.is('pub') || this.is('fn')) {
        return this.functionDefinition();
      }
      return super.item();
    }

    // [pub] fn name(a: i64, b: i64) i64 { ... }; Zig before 0.1 wrote
    // `fn main(args: [][]u8) -> %void`.
    functionDefinition() {
      this.accept('pub');
      this.expect('fn');
      const functionName = this.expectName();
      const parameters = this.parameterList();
      this.accept('->');
      const returnType = this.typeExpression();
      const body = this.block();
      return node('Function', {
        name: functionName,
        parameters,
        returnType,
        body,
      });
    }

    // i64, bool, []const u8 and void, as languages.js spells them. An
    // error union (!void, or %void before Zig 0.1) is its value type.
    typeExpression() {
      if (this.is('*') && this.is('const', 1) && this.is('fn', 2)) {
        return callbackType(this);
      }
      while (this.is('!') || this.is('%')) {
        this.next();
      }
      const words = [];
      while (
        !['{', '=', ',', ')', ';'].includes(this.peek().value) &&
        !['newline', 'end'].includes(this.peek().type)
      ) {
        words.push(this.next().value);
      }
      const spelled = words.join('');
      if (
        spelled === '[]const[]constu8' ||
        /^\[\d*\]\[\]constu8$/u.test(spelled)
      ) {
        return 'array<text>';
      }
      const found = Object.entries(this.syntax.types).find(
        ([, written]) => written.replace(/\s+/g, '') === spelled
      );
      return found ? found[0] : sourceType(words.join(' '));
    }
  };

// Statements: allocations, tuples, prints and while loops.
// The print statements of standard output, before Zig 0.1 and after.
const printParser = (Base) =>
  class ZigPrintParser extends headParser(Base) {
    // The values of `.{ a, b }`.
    tuple() {
      this.expect('.');
      this.expect('{');
      const values = [];
      while (!this.accept('}')) {
        values.push(this.expression());
        this.accept(',');
      }
      return values;
    }

    // Zig before 0.1: %%io.stdout.printf("format\n", values) writes to
    // standard output (io is @import("std").io), and %% stops the program
    // on an error. The number of tokens up to the format, or 0.
    legacyPrintLength() {
      let offset = this.is('%') && this.is('%', 1) ? 2 : 0;
      while (this.peek(offset).type === 'name' && this.is('.', offset + 1)) {
        offset += 2;
      }
      return offset >= 2 &&
        this.is('stdout', offset - 2) &&
        this.is('printf', offset) &&
        this.is('(', offset + 1)
        ? offset + 2
        : 0;
    }

    legacyPrint(length) {
      this.position += length;
      const format = this.next();
      const values = [];
      while (this.accept(',')) {
        values.push(this.expression());
      }
      this.expect(')');
      this.endStatement();
      return this.formattedPrint(format, values);
    }

    // out.print("format\n", .{ values }) catch {};
    printStatement() {
      this.position += 3;
      this.expect('(');
      const format = this.next();
      this.expect(',');
      const values = this.tuple();
      for (const word of [')', 'catch', '{', '}']) {
        this.expect(word);
      }
      this.endStatement();
      return this.formattedPrint(format, values);
    }

    isErrorPrint() {
      return (
        this.is('@') &&
        this.is('import', 1) &&
        this.is('(', 2) &&
        this.peek(3).type === 'text' &&
        this.peek(3).value === 'std' &&
        stderrCall.every((word, offset) => this.is(word, offset + 4))
      );
    }

    errorPrintStatement() {
      this.position += 4 + stderrCall.length;
      this.expect('(');
      const format = this.next();
      this.expect(',');
      const values = this.tuple();
      this.expect(')');
      this.endStatement();
      if (format.type === 'text') {
        const written = this.textLiteral(format).value;
        if (
          written === '{s}' &&
          values.length === 1 &&
          values[0].kind === 'Text'
        ) {
          return standardErrorOutput(values[0].value, false);
        }
        if (values.length === 0 && /^(?:[^{}]|\{\{|\}\})*$/u.test(written)) {
          return standardErrorOutput(
            written.replace(/\{\{|\}\}/gu, (pair) => pair[0]),
            false
          );
        }
      }
      throw new SyntaxError(
        'Zig standard error requires a literal text format and arguments',
        format.line
      );
    }

    textLiteral(token) {
      try {
        return text(zigText(token.value));
      } catch {
        throw new SyntaxError(
          'Zig string literal is outside the UTF-8 text subset',
          token.line
        );
      }
    }

    // The text a format token and its values print.
    formattedPrint(format, values) {
      if (format.type !== 'text') {
        throw new SyntaxError('A format must be text', format.line);
      }
      const written = this.textLiteral(format).value;
      const newline = written.endsWith('\n');
      const parts = formatParts(
        newline ? written.slice(0, -1) : written,
        values
      );
      const value =
        parts.length > 1
          ? node('Interpolation', { parts })
          : (parts[0] ?? text(''));
      return node('Print', { value, newline });
    }
  };

const rangeParser = (Base) =>
  class ZigRangeParser extends Base {
    rangeCaptures = [];
    usedRangeNames;
    discardedRangeCount = 0;

    statement() {
      return this.is('for') ? this.rangeLoop() : super.statement();
    }

    rangeLoop() {
      const { line } = this.next();
      this.expect('(');
      const start = this.expression();
      this.expect('..');
      const end = this.expression();
      this.expect(')');
      this.expect('|');
      const variable = this.expectName();
      this.expect('|');

      // Zig evaluates usize bounds once and requires start <= end. A
      // bounded capture is immutable and safe to use as an inner limit.
      const literalBound = ({ kind, value }) =>
        kind === 'Number' &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 0xffffffff;
      const capturedEnd =
        end.kind === 'Name' &&
        end.name !== '_' &&
        this.rangeCaptures.includes(end.name);
      if (
        !literalBound(start) ||
        !(
          (literalBound(end) && start.value <= end.value) ||
          (start.value === 0 && capturedEnd)
        )
      ) {
        throw new SyntaxError(
          'Zig for requires an ordered portable integer range',
          line
        );
      }

      this.rangeCaptures.push(variable);
      try {
        return node('CountingLoop', {
          variable: variable === '_' ? this.discardedRangeName() : variable,
          start,
          end,
          body: this.block(),
        });
      } finally {
        this.rangeCaptures.pop();
      }
    }

    discardedRangeName() {
      this.usedRangeNames ??= new Set(
        this.tokens
          .filter(({ type }) => type === 'name')
          .map(({ value }) => neutralName(value))
      );
      let candidate;
      do {
        candidate = `zig_unused${this.discardedRangeCount++}`;
      } while (this.usedRangeNames.has(neutralName(candidate)));
      return candidate;
    }
  };

function readStoredArray(reader) {
  if (reader.is('.') && reader.is('{', 1)) {
    reader.position += 2;
    return reader.literal('}');
  }
  if (reader.is('&') && reader.is('.', 1) && reader.is('{', 2)) {
    reader.position += 3;
    return reader.literal('}');
  }

  if (
    reader.numericLibrary &&
    reader.is('common_library') &&
    reader.is('.', 1) &&
    ['makeNumbers', 'copyNumbers'].includes(reader.peek(2).value) &&
    reader.is('(', 3) &&
    (['i64', 'f64'].includes(reader.peek(4).value) ||
      ['[', ']', 'const', 'u8'].every((token, i) => reader.is(token, i + 4)))
  ) {
    const copy = reader.is('copyNumbers', 2);
    reader.position += reader.is('[', 4) ? 8 : 5;
    reader.expect(',');
    if (copy) {
      reader.expect('&');
      reader.expect('.');
      reader.expect('{');
      const literal = reader.literal('}');
      reader.expect(')');
      return literal;
    }
    const length = reader.expression();
    reader.expect(',');
    const fill = reader.expression();
    reader.expect(')');
    return node('NewArray', { length, fill });
  }
  return undefined;
}

function powerCall(value, line) {
  if (value.kind !== 'Call' || value.callee !== 'std.math.pow') {
    return value;
  }
  const [type, left, right] = value.arguments;
  if (
    value.arguments.length !== 3 ||
    type.kind !== 'Name' ||
    type.name !== 'f64'
  ) {
    throw new SyntaxError('Expected std.math.pow(f64, base, exponent)', line);
  }
  return { ...value, arguments: [left, right] };
}

const parser = (Base) =>
  class ZigParser extends rangeParser(printParser(Base)) {
    statement() {
      // `_ = f(x);` drops a result, and `_ = x;` marks an unused parameter.
      if (this.is('_') && this.is('=', 1)) {
        this.position += 2;
        const expression = this.expression();
        this.endStatement();
        return expression.kind === 'Name'
          ? node('Statements', { statements: [] })
          : node('Evaluate', { expression });
      }
      if (this.is('out') && this.is('.', 1) && this.is('print', 2)) {
        return this.printStatement();
      }
      if (this.isErrorPrint()) {
        return this.errorPrintStatement();
      }
      const legacy = this.legacyPrintLength();
      if (legacy) {
        return this.legacyPrint(legacy);
      }
      if (this.is('page_allocator', 7) && this.is('alloc', 9)) {
        return this.allocation();
      }
      return super.statement();
    }

    // const a = std.heap.page_allocator.alloc(i64, @intCast(n)) catch
    // unreachable; and the lines after it that free the array and fill it
    // with @memset(a, v): the array of n values v.
    allocation() {
      this.next();
      const variable = this.expectName();
      this.position += 9;
      const element = this.typeExpression();
      this.expect(',');
      const length = this.expression();
      for (const word of [')', 'catch', 'unreachable']) {
        this.expect(word);
      }
      this.endStatement();
      let fill = number(0);
      const skipLines = () => {
        while (this.peek().type === 'newline') {
          this.next();
        }
      };
      skipLines();
      if (this.is('defer') && this.is('std', 1)) {
        this.restOfLine();
        skipLines();
      }
      if (this.is('@') && this.is('memset', 1) && this.is(variable, 3)) {
        this.position += 5;
        fill = this.expression();
        this.expect(')');
        this.endStatement();
      }
      return node('Declaration', {
        name: variable,
        type:
          element === 'text'
            ? 'array<text>'
            : element === 'real'
              ? 'array<real>'
              : 'array',
        value: node('NewArray', { length, fill }),
      });
    }

    // while (condition) : (i += 1) { ... }
    whileStatement() {
      this.next();
      this.expect('(');
      const condition = this.expression();
      this.expect(')');
      let update;
      if (this.accept(':')) {
        this.expect('(');
        update = this.forUpdate();
        this.expect(')');
      }
      return node('While', { condition, update, body: this.block() });
    }

    postfix() {
      const value = super.postfix();
      if (
        this.numericLibrary &&
        value.callee === 'common_library.appendValue'
      ) {
        return { ...value, zigAppend: true };
      }
      if (
        value.kind === 'Call' &&
        value.callee === 'std.unicode.utf8CountCodepoints' &&
        !value.catchUnreachable
      ) {
        this.expect('catch');
        this.expect('unreachable');
        if (
          ![',', ';', ')', '}', ']'].includes(this.peek().value) &&
          this.peek().type !== 'end'
        ) {
          throw new SyntaxError(
            'Group the Zig UTF-8 count before using it in an expression',
            this.peek().line
          );
        }
        return { ...value, catchUnreachable: true };
      }
      return powerCall(value, this.peek().line);
    }

    // @divTrunc(a, b) and @rem(a, b). @intCast(x) and @as(i64, x) only
    // change the integer type, and .{ a, b } is an array literal.
    primary() {
      if (this.closureHandles && this.is('&') && this.peek(1).type === 'name') {
        this.next();
        return node('FunctionReference', { name: this.expectName() });
      }
      if (
        this.is('@') &&
        ['intCast', 'floatFromInt', 'abs'].includes(this.peek(1).value) &&
        this.is('(', 2)
      ) {
        const absolute = this.is('abs', 1);
        this.position += 3;
        const value = this.expression();
        this.expect(')');
        return absolute
          ? node('Call', { callee: '@abs', arguments: [value] })
          : value;
      }
      if (this.is('@') && this.is('as', 1) && this.is('(', 2)) {
        this.position += 3;
        this.expectName();
        this.expect(',');
        const value = this.expression();
        this.expect(')');
        return value;
      }
      const stored = readStoredArray(this);
      if (stored) {
        return stored;
      }
      const operator = builtins[this.peek(1).value];
      if (!this.is('@') || !operator || !this.is('(', 2)) {
        return super.primary();
      }
      this.position += 3;
      const left = this.expression();
      this.expect(',');
      const right = this.expression();
      this.expect(')');
      return node('Binary', { operator, left, right });
    }
  };

// Statements: scoped declarations, prints through the writer and counting
// loops.
const statementEmitter = (Base) =>
  class ZigStatementEmitter extends Base {
    // The names declared in each open block, so that a variable two loops
    // share is declared once.
    declared(identifier) {
      return this.scopes.some((scope) => scope.has(identifier));
    }

    body(statements) {
      this.scopes ??= [];
      this.scopes.push(new Set());
      super.body(statements);
      this.scopes.pop();
    }

    // Zig always puts conditions in parentheses.
    condition(expression) {
      return `(${this.expression(expression)})`;
    }

    print({ value, newline }) {
      const parts = value.kind === 'Interpolation' ? value.parts : [value];
      const values = [];
      const format = parts
        .map((part) => {
          if (part.kind === 'Text') {
            return this.escape(part.value, { format: 'braces' });
          }
          values.push(this.expression(part));
          return placeholders[part.type] ?? '{any}';
        })
        .join('');
      const tuple =
        values.length > 1 ? `.{ ${values.join(', ')} }` : `.{${values}}`;
      const end = newline ? '\\n' : '';
      return `out.print("${format}${end}", ${tuple}) catch {};`;
    }

    statement(statement) {
      const { kind, expression, value, newline } = statement;
      if (kind === 'PrintError') {
        if (value.kind !== 'Text') {
          throw new Error('Zig standard error requires literal text');
        }
        const output = value.value + (newline ? '\n' : '');
        return this.line(
          `@import("std").debug.print("{s}", .{"${this.escape(output)}"});`
        );
      }
      // A result the program does not use is discarded explicitly.
      if (
        kind === 'Evaluate' &&
        expression.type &&
        expression.type !== 'nothing'
      ) {
        return this.line(`_ = ${this.expression(expression)};`);
      }
      return super.statement(statement);
    }

    declaration({ name, type, value, mutable }) {
      const initial = this.expression(
        realValue(value ?? number(0), type, this.syntax)
      );
      if (this.declared(name)) {
        return `${name} = ${initial};`;
      }
      this.scopes.at(-1).add(name);
      const keyword = mutable ? 'var' : 'const';
      return `${keyword} ${name}: ${this.type(type ?? 'integer')} = ${initial};`;
    }

    // A numeric slice that escapes a function must still own live storage
    // when the caller indexes it. Keep allocations in that function in the
    // program arena, including literal initializers and aliased results.
    storedArray(value, element) {
      if (value.kind === 'NewArray') {
        return `common_library.makeNumbers(${element}, @intCast(${this.expression(value.length)}), ${this.expression(value.fill)})`;
      }
      return `common_library.copyNumbers(${element}, &${this.expression(value)})`;
    }

    returnStatement(statement) {
      const { value } = statement;
      if (
        this.returnElement &&
        ['NewArray', 'ArrayLiteral'].includes(value?.kind)
      ) {
        return `return ${this.storedArray(value, this.returnElement)};`;
      }
      return super.returnStatement(statement);
    }

    // An array of values is a Zig array of their count; an array of n
    // values is allocated, freed when the function ends and filled.
    arrayDeclaration(statement) {
      const { name, value } = statement;
      const element =
        statement.type === 'array<text>'
          ? '[]const u8'
          : (sliceElements.get(statement.type) ?? 'i64');
      this.scopes.at(-1).add(name);
      if (
        (this.returnElement || this.writable.size > 0 || this.grows) &&
        ['NewArray', 'ArrayLiteral'].includes(value.kind)
      ) {
        return `${statement.mutable ? 'var' : 'const'} ${name} = ${this.storedArray(value, element)};`;
      }
      if (value.kind === 'NewArray') {
        const length = this.expression(value.length);
        this.line(
          `const ${name} = ${allocator}.alloc(${element}, @intCast(${length})) catch unreachable;`
        );
        this.line(`defer ${allocator}.free(${name});`);
        return `@memset(${name}, ${this.expression(value.fill)});`;
      }
      if (value.kind !== 'ArrayLiteral') {
        return `${statement.mutable ? 'var' : 'const'} ${name} = ${this.expression(value)};`;
      }
      const changes = statement.mutable || statement.elementsAssigned;
      const count = value.elements.length;
      return `${changes ? 'var' : 'const'} ${name}: [${count}]${element} = ${this.expression(value)};`;
    }

    // Signed integers have no %= operator.
    assignment(statement) {
      if (statement.value.operator === 'remainder') {
        return `${statement.name} = ${this.expression(statement.value)};`;
      }
      return super.assignment(statement);
    }

    countingLoop({ variable, start, end, body }) {
      this.statement(
        node('Declaration', { name: variable, value: start, mutable: true })
      );
      // `i <= 10` reads better than `i < 11`, and `i < count` better than
      // `i <= count - 1`.
      const last = add(end, number(-1));
      const condition =
        last.kind === 'Binary'
          ? `${variable} < ${this.expression(end, 5)}`
          : `${variable} <= ${this.expression(last, 5)}`;
      this.openBlock(`while (${condition}) : (${variable} += 1)`);
      this.body(body);
      this.closeBlock();
    }
  };

const emitter = (Base) =>
  class ZigEmitter extends statementEmitter(Base) {
    binary(expression, parent) {
      if (expression.operator !== 'remainder') {
        return super.binary(expression, parent);
      }
      const { left, right } = expression;
      return `@rem(${this.expression(left)}, ${this.expression(right)})`;
    }

    signature(item) {
      const list = item.parameters
        .map(({ name, type }) => {
          const element = sliceElements.get(type);
          const qualifier = this.writable.has(`${item.name}/${name}`)
            ? ''
            : 'const ';
          return `${name}: ${element ? `[]${qualifier}${element}` : this.type(type)}`;
        })
        .join(', ');
      const element = sliceElements.get(item.returnType);
      const returns = element
        ? `[]${element}`
        : this.type(item.returnType ?? 'nothing');
      return `${this.syntax.functionKeyword ?? 'fn'} ${item.name}(${list}) ${returns}`;
    }

    callArgument(value) {
      if (
        this.writable.size > 0 &&
        ['NewArray', 'ArrayLiteral'].includes(value.kind)
      ) {
        return this.storedArray(value, sliceElements.get(value.type) ?? 'i64');
      }
      const written = super.callArgument(value);
      if (value.kind === 'ArrayLiteral') {
        return `&${written}`;
      }
      return value.kind === 'Name' && sliceElements.has(value.type)
        ? `${written}[0..]`
        : written;
    }

    // Zig rejects a parameter that is never read, so it is discarded.
    functionDefinition(item) {
      this.comments(item, 'comments');
      this.openBlock(this.signature(item));
      for (const { name } of item.parameters) {
        if (!item.body.statements.some((part) => mentions(part, name))) {
          this.line(`_ = ${name};`);
        }
      }
      this.returnElement = sliceElements.get(item.returnType);
      this.body(item.body);
      this.returnElement = undefined;
      this.closeBlock();
    }

    interpolation(parts) {
      const values = [];
      const format = parts
        .map((part) => {
          if (part.kind === 'Text') {
            return this.escape(part.value, { format: 'braces' });
          }
          values.push(this.expression(part));
          return placeholders[part.type] ?? '{any}';
        })
        .join('');
      return `${this.textBuilder ?? 'utText'}("${format}", .{${values.join(', ')}})`;
    }

    program(program) {
      this.builtText = buildsText(program);
      this.textBuilder = nameTextBuilder(program, this.id);
      this.writes = false;
      this.allocates = false;
      this.reads = false;
      this.writable = writableSlices(program);
      this.grows = false;
      this.usesArena =
        Boolean(program.subprogramClosures) ||
        this.writable.size > 0 ||
        program.functions.some((fn) => sliceElements.has(fn.returnType));
      walk(program, (current) => {
        this.grows ||= current.callee === 'common_library.appendValue';
        this.usesArena ||= arenaOperations.has(current.kind) || this.grows;
        this.writes ||= current.kind === 'Print';
        this.allocates ||= current.kind === 'NewArray';
        this.reads ||= readOperations.has(current.kind);
      });
      return super.program(program);
    }

    main(program) {
      this.comments(program, 'mainComments');
      const result = program.main.returnType === 'integer' ? 'u8' : 'void';
      const init = this.objpakHasArguments ? this.objpakNativeArgs : 'init';
      this.openBlock(
        this.writes || this.objpakHasArguments
          ? `pub fn main(${init}: std.process.Init) ${result}`
          : 'pub fn main() void'
      );
      if (this.objpakHasArguments) {
        this.line(`common_library.setProcessArguments(${init});`);
      }
      if (this.reads || this.objpakHasArguments || this.usesArena) {
        this.line('defer common_library.releaseInput();');
      }
      if (this.builtText) {
        this.line(`defer ${this.textBuilder}_arena.deinit();`);
      }
      if (this.writes) {
        writerSetup.forEach((line) =>
          this.line(line.replace('init.io', `${init}.io`))
        );
        this.line();
      }
      this.body(program.main);
      this.closeBlock();
    }

    prelude(program) {
      // Printing, allocation, scalar counting and bounded draws use std.
      const lines =
        this.writes ||
        this.objpakHasArguments ||
        this.allocates ||
        this.builtText ||
        [
          'TextLength',
          'TextItem',
          'TextCompare',
          'TextUtf16Length',
          'RandomBelow',
        ].some((kind) => this.runtimeOperations.has(kind))
          ? ['const std = @import("std");']
          : [];
      if (this.writes) {
        lines.push('', 'var out: *std.Io.Writer = undefined;');
      }
      lines.push(...(program.libraryImports ?? []));
      if (this.usesArena && !program.libraryImports?.length) {
        lines.push(...commonLibraryAccess.zig.imports());
      }
      if (this.builtText) {
        lines.push('', ...textRuntimeLines(this.id, this.textBuilder));
      }
      lines.push(...subprogramPrelude(program, 'zig'));
      return lines.length ? [...lines, ''] : lines;
    }
  };

export const zig = { parser, emitter };
