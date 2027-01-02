// SQL selects relations and SQLite scripts can render portable scalar output.
import { deferredField } from '../../meta/map-selections.js';
import { collectionOperations } from '../../meta/collections.js';
import { ioOperations } from '../../meta/io.js';
import { asciiLowercase } from '../../meta/names.js';
import {
  isSqlOutput,
  isSqlText,
  sqlPrintedInteger,
  sqlPrintedBoolean,
  sqlPrintedLength,
  sqlPrintedLiteral,
  sqliteWritesUnescaped,
} from '../../meta/sql-values.js';
import {
  planSqliteCountedOutput,
  planSqlitePeriodicOutput,
  planSqliteProjection,
  planSqliteRecurrences,
} from '../../meta/sql-recurrence.js';
import { planRepetitions } from '../../meta/text-repetition.js';
import { planIntegerList } from '../../meta/sqlite-list.js';
import { planStream, streamOperations } from '../../meta/sqlite-stream.js';
import { readStream, writeStream } from '../sqlite-stream.js';
import { planActions } from '../../meta/sqlite-actions.js';
import { readActions, writeActions } from '../sqlite-actions.js';
import { planFileOperations } from '../../meta/sqlite-files.js';
import { readSqliteFiles, writeSqliteFiles } from '../sqlite-files.js';
import { planIntegerFlow } from '../../meta/sqlite-flow.js';
import { writeIntegerFlow } from '../sqlite-flow.js';
import { planIndexedArray } from '../../meta/sqlite-indexed-array.js';
import { planDrawLoop } from '../../meta/sqlite-draw-loop.js';
import { name, node, rewrite, text } from '../../meta/tree.js';
import { runtimeOperation } from '../../meta/runtime-operations.js';
import { renderLines } from '../../translation/emission-map.js';
import { inheritOrigin } from '../../translation/source-origins.js';
import { SyntaxError } from '../lexer.js';
import { query } from '../query-parser.js';
import { checkAliasReferences, selectItem, tableAlias } from './sql-aliases.js';
import { writeFrame } from './sql-frame.js';
import { writeSteps } from './sql-steps.js';
import { renameDeclared, neutralName, spellName } from '../names.js';
import { writeIndexedArray } from '../sqlite-indexed-array.js';
import { writeDrawLoop } from '../sqlite-draw-loop.js';
import {
  readSqliteRecurrence,
  writeIntegerValue,
  writeIntegerList,
  writeRepetitions,
  writeSqliteCountedOutput,
  writeSqlitePeriodicOutput,
  writeSqliteProjection,
  writeSqliteRecurrence,
} from '../sqlite-recurrence.js';

// In SQLite, NOT binds below comparisons, BETWEEN and IN and above AND. A
// prefix can also occur on a binary operand, so it has its own binding power.
const operators = {
  or: ['or', 1],
  and: ['and', 2],
  '=': ['equal', 4],
  '==': ['equal', 4],
  '<>': ['notEqual', 4],
  '!=': ['notEqual', 4],
  '<': ['less', 5],
  '<=': ['lessOrEqual', 5],
  '>': ['greater', 5],
  '>=': ['greaterOrEqual', 5],
  '+': ['add', 6],
  '-': ['subtract', 6],
  '*': ['multiply', 7],
  '/': ['divide', 7],
  '%': ['remainder', 7],
};

function realExpression(part) {
  return (
    (part.kind === 'Number' && part.type === 'real') ||
    part.operator === 'realDivide' ||
    (['Unary', 'SqlUnary'].includes(part.kind) &&
      part.operator === 'negate' &&
      realExpression(part.operand)) ||
    (['Binary', 'SqlBinary'].includes(part.kind) &&
      ['add', 'subtract', 'multiply', 'remainder'].includes(part.operator) &&
      (realExpression(part.left) || realExpression(part.right)))
  );
}

function sqlIs(left, operator, right) {
  return right.kind === 'Boolean'
    ? node('SqlUnary', {
        operator: `${operator}${right.value ? 'True' : 'False'}`,
        operand: left,
      })
    : node('SqlBinary', { operator, left, right });
}

function isOperator(parser) {
  const negate = parser.accept('not');
  const distinct = parser.accept('distinct');
  if (distinct) {
    parser.expect('from');
  }
  return Boolean(negate) !== Boolean(distinct) ? 'isNot' : 'is';
}

function sqlBinary(operator, left, right) {
  return node('SqlBinary', {
    operator:
      operator === 'divide' && (realExpression(left) || realExpression(right))
        ? 'realDivide'
        : operator,
    left,
    right,
  });
}

function readBetween(parser, value, minimum) {
  if (minimum > 4) {
    return undefined;
  }
  const negated = parser.is('not') && parser.is('between', 1);
  if (negated) {
    parser.next();
  }
  if (!parser.accept('between')) {
    return undefined;
  }
  const lower = sqlExpression(parser, 4);
  parser.expect('and');
  const upper = sqlExpression(parser, 5);
  const range = node('SqlBetween', { value, lower, upper });
  return negated
    ? node('SqlUnary', { operator: 'not', operand: range })
    : range;
}

function readIn(parser, value, minimum) {
  if (minimum > 4) {
    return undefined;
  }
  const negated = parser.is('not') && parser.is('in', 1);
  if (negated) {
    parser.next();
  }
  if (!parser.accept('in')) {
    return undefined;
  }
  parser.expect('(');
  const elements = [];
  if (!parser.accept(')')) {
    do {
      elements.push(sqlExpression(parser));
    } while (parser.accept(','));
    parser.expect(')');
  }
  const membership = node('SqlIn', {
    value,
    choices: node('ArrayLiteral', { elements }),
  });
  return negated
    ? node('SqlUnary', { operator: 'not', operand: membership })
    : membership;
}

function sqlExpression(parser, minimum = 0) {
  let left;
  if (parser.accept('not')) {
    left = node('SqlUnary', {
      operator: 'not',
      operand: sqlExpression(parser, 3),
    });
  } else if (parser.accept('-')) {
    const operand = sqlExpression(parser, 8);
    left =
      operand.kind === 'Number'
        ? { ...operand, value: -operand.value }
        : node('SqlUnary', { operator: 'negate', operand });
  } else {
    left = parser.postfix();
  }
  while (true) {
    const predicate =
      readBetween(parser, left, minimum) ?? readIn(parser, left, minimum);
    if (predicate) {
      left = predicate;
      continue;
    }
    if (minimum <= 4 && parser.accept('is')) {
      const operator = isOperator(parser);
      const right = sqlExpression(parser, 5);
      left = sqlIs(left, operator, right);
      continue;
    }
    const operator = Object.entries(operators).find(([spelling]) =>
      parser.is(spelling)
    )?.[1];
    if (!operator || operator[1] < minimum) {
      return left;
    }
    parser.next();
    const right = sqlExpression(parser, operator[1] + 1);
    left = sqlBinary(operator[0], left, right);
  }
}

const identifier = (value) => `"${value.replaceAll('"', '""')}"`;
const table = (value) => value.split('.').map(identifier).join('.');

const identifierParts = (reference) => reference.parts ?? [reference.name];

function checkQualifier(parts, qualifiers, line) {
  const qualifier = parts.map(asciiLowercase);
  if (
    qualifier.length &&
    !qualifiers.some(
      (candidate) =>
        candidate.length === qualifier.length &&
        candidate.every((part, index) => part === qualifier[index])
    )
  ) {
    throw new SyntaxError(
      `Unknown SQL column qualifier ${parts.join('.')}`,
      line
    );
  }
}

function bindColumns(expression, variable, qualifiers, line) {
  return rewrite(expression, (current) => {
    if (current.kind === 'SqlCast') {
      throw new SyntaxError('Unsupported SQL cast in a relational query', line);
    }
    if (current.kind !== 'Name') {
      return current;
    }
    const parts = identifierParts(current);
    checkQualifier(parts.slice(0, -1), qualifiers, line);
    return node('Index', { array: name(variable), index: text(parts.at(-1)) });
  });
}

function callArguments(value, name, arity) {
  return value?.kind === 'Call' &&
    asciiLowercase(value.callee) === name &&
    value.arguments.length === arity
    ? value.arguments
    : [];
}

function castOperand(value, type) {
  return value?.kind === 'SqlCast' && value.target === type
    ? value.operand
    : undefined;
}

function literalText(value) {
  if (isSqlText(value) && !value.value.includes('\0')) {
    return value;
  }
  const [hex] = callArguments(castOperand(value, 'text'), 'unhex', 1);
  if (
    hex?.kind !== 'Text' ||
    hex.value.length % 2 !== 0 ||
    /[^0-9a-f]/iu.test(hex.value)
  ) {
    return undefined;
  }
  const bytes = Uint8Array.from(hex.value.match(/../gu) ?? [], (byte) =>
    Number.parseInt(byte, 16)
  );
  try {
    return text(
      new globalThis.TextDecoder('utf-8', {
        fatal: true,
        ignoreBOM: true,
      }).decode(bytes)
    );
  } catch {
    return undefined;
  }
}

function scalarLength(operand) {
  const direct = literalText(operand);
  if (direct && !direct.value.includes('\0')) {
    return direct;
  }
  const [unhex] = callArguments(castOperand(operand, 'text'), 'unhex', 1);
  const [hex, zeros, nonzero] = callArguments(unhex, 'replace', 3);
  if (
    zeros?.kind === 'Text' &&
    zeros.value === '00' &&
    nonzero?.kind === 'Text' &&
    nonzero.value === '11'
  ) {
    return literalText(callArguments(hex, 'hex', 1)[0]);
  }
  return undefined;
}

function lengthProjection(value) {
  const [operand] = callArguments(value, 'length', 1);
  const bytes = literalText(castOperand(operand, 'blob'));
  if (bytes) {
    return runtimeOperation('TextUtf8Length', [bytes]);
  }
  const scalars = scalarLength(operand);
  if (scalars) {
    return runtimeOperation('TextLength', [scalars]);
  }
  if (
    value.kind === 'SqlBinary' &&
    value.operator === 'divide' &&
    value.right.kind === 'Number' &&
    value.right.value === 2
  ) {
    const [hex] = callArguments(value.left, 'length', 1);
    const text = literalText(callArguments(hex, 'hex', 1)[0]);
    if (text) {
      return runtimeOperation('TextUtf8Length', [text]);
    }
  }
  return undefined;
}

function writeTextLength(emitter, length) {
  const value = length.arguments[0].value;
  const hasNul = value.includes('\0');
  const literal = hasNul
    ? `CAST(unhex('${Array.from(
        new globalThis.TextEncoder().encode(value),
        (byte) => byte.toString(16).padStart(2, '0')
      ).join('')}') AS TEXT)`
    : emitter.quote(value);
  if (length.kind === 'TextUtf8Length') {
    return `length(CAST(${literal} AS BLOB))`;
  }
  // Changing every pair of zero nibbles removes NUL bytes without changing
  // the continuation-byte class of any byte.
  return hasNul
    ? `length(CAST(unhex(replace(hex(${literal}), '00', '11')) AS TEXT))`
    : `length(${literal})`;
}

function writeSelectItem(emitter, value) {
  return value.kind === 'SqlAlias'
    ? `${emitter.expression(value.value)} AS ${identifier(value.alias)}`
    : emitter.expression(value);
}

function writeProjection(emitter, projection, variable) {
  if (projection.kind === 'Name' && projection.name === variable) {
    return '*';
  }
  if (projection.kind === 'ArrayLiteral') {
    return projection.elements
      .map((value) => writeSelectItem(emitter, value))
      .join(', ');
  }
  return writeSelectItem(emitter, projection);
}

function writeSelection(emitter, expression) {
  const { source, variable, projection, condition } = expression;
  const from = emitter.expression(source);
  const relation = ['Name', 'SqlRelation'].includes(source.kind)
    ? from
    : `(${from})`;
  const selected = writeProjection(emitter, projection, variable);
  const filtered =
    condition.kind === 'Boolean' && condition.value
      ? ''
      : ` WHERE ${emitter.expression(condition.kind === 'SqlTruth' ? condition.operand : condition)}`;
  const select = `SELECT ${selected} FROM ${relation} AS ${identifier(variable)}${filtered}`;
  return deferredField(expression)
    ? `CREATE TEMP VIEW ut_deferred AS ${select} ORDER BY _rowid_`
    : select;
}

function sqlValueText(emitter, expression, binary) {
  if (expression.kind === 'Null') {
    return 'NULL';
  }
  if (expression.kind === 'SqlTruth') {
    return `(${emitter.expression(expression.operand)}) IS TRUE`;
  }
  if (expression.kind === 'SqlBetween') {
    const { value, lower, upper } = expression;
    return `(${emitter.expression(value)} BETWEEN ${emitter.expression(lower)} AND ${emitter.expression(upper)})`;
  }
  if (expression.kind === 'SqlIn') {
    const { value, choices } = expression;
    if (choices.kind !== 'ArrayLiteral') {
      throw new Error('SQL IN requires a literal list of choices');
    }
    const values = choices.elements.map((choice) => emitter.expression(choice));
    return `(${emitter.expression(value)} IN (${values.join(', ')}))`;
  }
  if (expression.kind === 'SqlUnary') {
    const operand = emitter.expression(expression.operand);
    const truth = {
      isTrue: 'IS TRUE',
      isFalse: 'IS FALSE',
      isNotTrue: 'IS NOT TRUE',
      isNotFalse: 'IS NOT FALSE',
    }[expression.operator];
    if (truth) {
      return `(${operand} ${truth})`;
    }
    if (!['not', 'negate'].includes(expression.operator)) {
      throw new Error('Unknown SQL unary operation');
    }
    return `(${expression.operator === 'not' ? 'NOT ' : '-'}(${operand}))`;
  }
  if (expression.kind === 'SqlBinary') {
    if (expression.operator === 'power') {
      return `CAST(pow(${emitter.expression(expression.left)}, ${emitter.expression(expression.right)}) AS INTEGER)`;
    }
    if (['is', 'isNot'].includes(expression.operator)) {
      return `(${emitter.expression(expression.left)} IS${expression.operator === 'isNot' ? ' NOT' : ''} ${emitter.expression(expression.right)})`;
    }
    return `(${binary({ ...expression, kind: 'Binary', operator: expression.operator === 'realDivide' ? 'divide' : expression.operator })})`;
  }
  return undefined;
}

function scriptProjection(projection) {
  if (projection.kind === 'Text') {
    return projection;
  }
  return (
    lengthProjection(projection) ??
    rewrite(projection, (part) => {
      // Only the integer wrapper has portable output. isSqlOutput checks
      // the exponent and every intermediate again after the rewrite.
      if (part.kind === 'SqlCast') {
        const [left, right] = callArguments(
          castOperand(part, 'integer'),
          'pow',
          2
        );
        if (left && right) {
          return node('Binary', { operator: 'power', left, right });
        }
      }
      if (part.kind === 'Number' && part.type !== 'real' && part.value === 0) {
        return { ...part, value: 0 };
      }
      if (part.kind === 'SqlBinary' || part.kind === 'SqlUnary') {
        return { ...part, kind: part.kind.slice(3) };
      }
      return part;
    })
  );
}

function scriptOutput(parser, projection, line) {
  // A bare SQLite predicate prints 0 or 1. Recover a boolean only
  // from the exact text-rendering wrapper around a closed predicate.
  const [test, yes, no] = callArguments(projection, 'iif', 3);
  const wrapped =
    yes?.kind === 'Text' &&
    yes.value === 'true' &&
    no?.kind === 'Text' &&
    no.value === 'false';
  const output = node(parser.redirectToStderr ? 'PrintError' : 'Print', {
    value: scriptProjection(wrapped ? test : projection),
    newline: !parser.fragmentRows,
  });
  if (
    wrapped !== Boolean(sqlPrintedBoolean(output)) ||
    !isSqlOutput(output) ||
    !sqliteWritesUnescaped(sqlPrintedLiteral(output) ?? '')
  ) {
    throw new SyntaxError('Unsupported standalone SQL projection', line);
  }
  return output;
}

function reserveStateBindings(parser, count) {
  const offset = parser.recurrenceBindings;
  parser.recurrenceBindings += count;
  return offset;
}

const fragmentSeparator = '.separator "|" ""';
const lineSeparator = '.separator "|" "\\n"';
const stderrOutput = '.output stderr';
const stdoutOutput = '.output stdout';

// SQLite list mode may display controls in caret notation. The shell's
// .print command decodes octal bytes and always writes a final line feed.
function terminalLine(value) {
  const bytes = new globalThis.TextEncoder().encode(value);
  return `.print "${Array.from(bytes, (b) => `\\${b.toString(8).padStart(3, '0')}`).join('')}"`;
}

function readTerminalLine(command, stderr, line) {
  if (/^\.print "(?:\\[0-3][0-7]{2})+"$/u.test(command)) {
    const bytes = Uint8Array.from(command.match(/[0-7]{3}/gu), (s) =>
      Number.parseInt(s, 8)
    );
    const value = new globalThis.TextDecoder('utf-8', {
      ignoreBOM: true,
    }).decode(bytes);
    const output = node(stderr ? 'PrintError' : 'Print', {
      value: text(value),
      newline: true,
    });
    if (terminalLine(value) === command && isSqlOutput(output)) {
      return output;
    }
  }
  throw new SyntaxError('Unsupported SQLite output directive', line);
}

function validateScriptDirectives(parser, items) {
  if (!parser.directivesUsed) {
    return;
  }
  if (
    items.some(
      ({ kind }) => !['Comment', 'Blank', 'Print', 'PrintError'].includes(kind)
    )
  ) {
    throw new SyntaxError(
      'SQLite output directives require standalone scalar queries',
      1
    );
  }
  if (parser.unterminatedScalar) {
    throw new SyntaxError(
      'SQLite output directives require semicolon-terminated queries',
      1
    );
  }
}

function readCreation(parser) {
  if (!parser.is('temp', 1) || !parser.is('view', 2)) {
    return readSqliteFiles(parser, fragmentSeparator, lineSeparator);
  }
  for (const word of ['create', 'temp', 'view', 'ut_deferred', 'as']) {
    parser.expect(word);
  }
  const { line } = parser.expect('select');
  const expression = parser.selection(parser.projectionList(), line);
  expression.eager = false;
  if (!deferredField(expression)) {
    throw new SyntaxError('Expected a deferred field selection', line);
  }
  parser.expect('order');
  parser.expect('by');
  parser.expect('_rowid_');
  parser.endStatement();
  return node('Evaluate', { expression });
}

function validateView(items) {
  if (
    items.some((item) => deferredField(item.expression)) &&
    items.filter(({ kind }) => !['Blank', 'Comment'].includes(kind)).length !==
      1
  ) {
    throw new SyntaxError('A deferred SQLite view must be standalone', 1);
  }
}

function validateScriptProgram(parser, program) {
  if (parser.fileItems) {
    if (
      parser.directivesUsed ||
      program.items.filter(({ kind }) => !['Comment', 'Blank'].includes(kind))
        .length !== parser.fileItems
    ) {
      throw new SyntaxError(
        'SQLite file operations must be a standalone script',
        1
      );
    }
    return program;
  }
  validateScriptDirectives(parser, program.items);
  validateView(program.items);
  if (
    parser.flowItems &&
    (parser.directivesUsed ||
      program.items.filter(({ kind }) => kind !== 'Comment' && kind !== 'Blank')
        .length !== parser.flowItems)
  ) {
    throw new SyntaxError(
      'An integer flow must be the only query in its script',
      1
    );
  }
  if (
    parser.drawLoop &&
    program.items.filter(({ kind }) => kind !== 'Comment' && kind !== 'Blank')
      .length !== 1
  ) {
    throw new SyntaxError(
      'A bounded draw loop must be the only query in its script',
      1
    );
  }
  if (
    parser.indexedArray &&
    program.items.filter(({ kind }) => kind !== 'Comment' && kind !== 'Blank')
      .length !== 4
  ) {
    throw new SyntaxError(
      'An indexed SQLite recurrence must be the only query in its script',
      1
    );
  }
  if (program.items.filter((item) => item.kind === 'Function').length > 1) {
    throw new SyntaxError(
      'SQL accepts one closed recursive query per script',
      1
    );
  }
  if (
    !parser.flowItems &&
    program.items.some((item) => item.kind === 'Print') &&
    program.items.some((item) => item.kind === 'Evaluate')
  ) {
    throw new SyntaxError('SQL mixes script output and relational queries', 1);
  }
  return program;
}

// A fragment can be a scalar in a SELECT list with names bound by the
// surrounding query. Keep this separate from standalone script output.
const scalarOperators = new Set(Object.values(operators).map(([op]) => op));
// Only pure operations can be embedded in other expressions.
const textOperations = new Map(
  [...streamOperations].filter(([kind]) => kind.startsWith('Text'))
);

function readTextProjection(part) {
  const id = asciiLowercase(part.callee);
  if (id === 'ut_join') {
    return node('Interpolation', { parts: part.arguments, type: 'text' });
  }
  const entry = [...textOperations].find(([, [fn]]) => fn === id);
  return entry && runtimeOperation(entry[0], part.arguments);
}

function integerPart(part) {
  if (part.kind === 'Unary') {
    return part.operator === 'negate' && integerPart(part.operand);
  }
  if (part.kind === 'Binary') {
    return (
      ['add', 'subtract', 'multiply', 'divide', 'remainder'].includes(
        part.operator
      ) &&
      integerPart(part.left) &&
      integerPart(part.right)
    );
  }
  return part.kind === 'Number'
    ? part.type !== 'real' && Number.isSafeInteger(part.value)
    : ['Name', 'Length', 'Index', 'Call'].includes(part.kind) ||
        textOperations.get(part.kind)?.[1] === 'integer';
}

// Free columns get their types from the enclosing query. For known
// arguments, avoid SQLite's implicit conversions of reals and booleans.
function textArgument(part, expected) {
  if (!scalarOperand(part)) {
    return false;
  }
  if (part.kind === 'CollectionCall') {
    const result = collectionOperations.get(part.operation).result;
    return (
      (result === 'element' && !expected) ||
      (result === 'integer' && expected !== 'text')
    );
  }
  const textual =
    ['Name', 'Index', 'Text', 'Interpolation', 'Call'].includes(part.kind) ||
    textOperations.get(part.kind)?.[1] === 'text';
  return (
    (expected !== 'integer' && textual) ||
    (expected !== 'text' && integerPart(part))
  );
}

function textProjection(part) {
  if (part.kind === 'Interpolation') {
    return (
      part.parts.length >= 2 &&
      part.parts.length <= 32 &&
      part.parts.every((p) => textArgument(p))
    );
  }
  const spec = textOperations.get(part.kind);
  return (
    Boolean(spec) &&
    part.arguments.length === spec.length - 2 &&
    part.arguments.every((p, i) => textArgument(p, spec[i + 2]))
  );
}

// Evaluate a stateful projection once, as the whole SELECT item. SQLite
// does not specify an order for the effects in sibling subexpressions.
const inputBindings = new Map(
  ['ReadLine', 'ReadFile', 'ReadFileLines', 'WriteFile'].map((kind) => [
    kind,
    `ut_${ioOperations.get(kind).name.replaceAll('-', '_')}`,
  ])
);
function collectionProjection(part, root) {
  const spec = collectionOperations.get(part.operation);
  const args = part.arguments;
  return (
    spec?.arity === args.length &&
    (root || spec.access === 'read') &&
    (!spec.access || args[0].kind === 'Name') &&
    (!spec.key || ['Name', 'Text'].includes(args[1].kind)) &&
    args.every(scalarOperand)
  );
}

function projection(part) {
  if (inputBindings.has(part.kind)) {
    return (
      part.arguments.length === ioOperations.get(part.kind).parameters.length &&
      part.arguments.every(
        (arg) => ['Name', 'Text'].includes(arg.kind) && scalarOperand(arg)
      )
    );
  }
  switch (part.kind) {
    case 'ProcessArguments':
      return !part.includeProgram;
    case 'TextCharacters':
      return (
        part.arguments.length === 1 && textArgument(part.arguments[0], 'text')
      );
    case 'NewArray':
      return (
        scalarOperand(part.length) &&
        integerPart(part.length) &&
        ['Number', 'Text', 'Name'].includes(part.fill?.kind) &&
        scalarOperand(part.fill)
      );
    case 'CollectionCall':
      return collectionProjection(part, true);
    default:
      return scalarOperand(part);
  }
}

function readHostProjection(part) {
  const id = asciiLowercase(part.callee);
  const args = part.arguments;
  const binding = [...inputBindings].find(([, fn]) => id === fn);
  if (binding) {
    return node(binding[0], { arguments: args });
  }
  if (id === 'ut_collection' && args[0]?.kind === 'Text') {
    return node('CollectionCall', {
      operation: args[0].value,
      arguments: args.slice(1),
    });
  }
  if (id === 'ut_array_fill' && args.length === 2) {
    return node('NewArray', { length: args[0], fill: args[1] });
  }
  if (id === 'ut_scalar_characters' && args.length === 1) {
    return runtimeOperation('TextCharacters', args);
  }
  if (id === 'ut_arguments' && !args.length) {
    return node('ProcessArguments', { includeProgram: false });
  }
}

// Use the SQLite JSON array representation shared with whole programs.
// Only the path format emitted for zero-based integer indices is reversible.
function readScalarCall(part) {
  if (part.kind !== 'Call') {
    return part;
  }
  if (asciiLowercase(part.callee) === 'json_array') {
    return node('ArrayLiteral', { elements: part.arguments });
  }
  const [operand] = callArguments(part, 'abs', 1);
  if (operand) {
    return node('AbsoluteValue', { arguments: [operand] });
  }
  const [source] = callArguments(part, 'json_array_length', 1);
  if (source) {
    return node('Length', { array: source });
  }
  const [array, path] = callArguments(part, 'json_extract', 2);
  const [format, index] = callArguments(path, 'printf', 2);
  return format?.kind === 'Text' && format.value === '$[%d]'
    ? node('Index', { array, index })
    : (readTextProjection(part) ?? readHostProjection(part) ?? part);
}

function scalarCall(part) {
  const call = (callee, args) => node('Call', { callee, arguments: args });
  if (inputBindings.has(part.kind)) {
    return call(inputBindings.get(part.kind), part.arguments);
  }
  if (textOperations.has(part.kind)) {
    return call(textOperations.get(part.kind)[0], part.arguments);
  }
  switch (part.kind) {
    case 'CollectionCall':
      return call('ut_collection', [text(part.operation), ...part.arguments]);
    case 'NewArray':
      return call('ut_array_fill', [part.length, part.fill]);
    case 'TextCharacters':
      return call('ut_scalar_characters', part.arguments);
    case 'ProcessArguments':
      return call('ut_arguments', []);
    case 'Interpolation':
      return call('ut_join', part.parts);
    case 'AbsoluteValue':
      return call('abs', part.arguments);
    case 'ArrayLiteral':
      return call('json_array', part.elements);
    case 'Length':
      return call('json_array_length', [part.array]);
    case 'Index':
      return call('json_extract', [
        part.array,
        call('printf', [text('$[%d]'), part.index]),
      ]);
    default:
      return part;
  }
}

function arrayIndex(part) {
  if (part.kind === 'Number') {
    return (
      part.type !== 'real' &&
      Number.isSafeInteger(part.value) &&
      part.value >= 0
    );
  }
  if (part.kind === 'Name') {
    return scalarOperand(part);
  }
  return (
    part.kind === 'Binary' &&
    ['add', 'subtract', 'multiply', 'divide', 'remainder'].includes(
      part.operator
    ) &&
    arrayIndex(part.left) &&
    arrayIndex(part.right)
  );
}

// A free function belongs to the enclosing application. Pass its name
// as a literal to an explicitly registered dispatcher. This preserves
// case and keeps a user binding such as abs distinct from SQLite abs().
function boundCall(part) {
  const [callee, ...args] = part.arguments;
  return (
    part.callee === 'ut_call' &&
    !part.typeArguments &&
    callee?.kind === 'Text' &&
    /^[A-Za-z_][A-Za-z_0-9]*$/u.test(callee.value) &&
    args.length <= 126 &&
    args.every(scalarOperand)
  );
}

function unbindCall(part) {
  if (part.kind !== 'Call') {
    return part;
  }
  const [callee, ...args] = part.arguments;
  return node('Call', { callee: callee.value, arguments: args });
}

function bindColumn(part, javascript) {
  if (part.kind === 'Call' && !part.typeArguments) {
    return node('Call', {
      callee: 'ut_call',
      arguments: [text(part.callee), ...part.arguments],
    });
  }
  // A free JS binding has no declaration to resolve .length against.
  // As with free indexed columns, its query must provide a JSON array.
  return javascript && part.kind === 'Name' && part.name.endsWith('.length')
    ? node('Length', { array: name(part.name.slice(0, -7)) })
    : part;
}

function scalarOperation(part) {
  switch (part.kind) {
    case 'CollectionCall':
      return collectionProjection(part, false);
    case 'Call':
      return boundCall(part);
    case 'ArrayLiteral':
      return (
        part.elements.length <= 127 &&
        part.elements.every(
          (item) =>
            ['Number', 'Text', 'Name'].includes(item.kind) &&
            scalarOperand(item)
        )
      );
    case 'Length':
    case 'Index':
      return (
        ['Name', 'ArrayLiteral'].includes(part.array.kind) &&
        scalarOperand(part.array) &&
        (part.kind === 'Length' || arrayIndex(part.index))
      );
    case 'AbsoluteValue':
      return part.arguments.length === 1 && scalarOperand(part.arguments[0]);
    default:
      return textProjection(part);
  }
}

function scalarOperand(part) {
  switch (part.kind) {
    case 'Name':
      return !part.parts && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(part.name);
    case 'Number':
    case 'Boolean':
      return true;
    case 'Text':
      return !part.value.includes('\0');
    case 'Unary':
      return (
        ['not', 'negate'].includes(part.operator) && scalarOperand(part.operand)
      );
    case 'Binary':
      return (
        (scalarOperators.has(part.operator) ||
          (part.operator === 'realDivide' &&
            (realExpression(part.left) || realExpression(part.right)))) &&
        scalarOperand(part.left) &&
        scalarOperand(part.right)
      );
    default:
      return scalarOperation(part);
  }
}

function indexedUpdate(name, expression) {
  const [array, path, value] = callArguments(expression, 'json_replace', 3);
  const [format, index] = callArguments(path, 'printf', 2);
  if (
    array?.kind === 'Name' &&
    array.name === name &&
    scalarOperand(array) &&
    format?.kind === 'Text' &&
    format.value === '$[%d]' &&
    arrayIndex(index) &&
    projection(value)
  ) {
    return node('IndexAssignment', {
      name,
      index,
      value: rewrite(value, unbindCall),
    });
  }
}

export function readSqlScalar(parser, receiver) {
  parser.skipNewlines();
  const expression = rewrite(
    scriptProjection(parser.expression()),
    readScalarCall
  );
  parser.skipNewlines();
  if (parser.peek().type !== 'end') {
    return undefined;
  }
  return projection(expression)
    ? rewrite(expression, unbindCall)
    : receiver && indexedUpdate(receiver, expression);
}

export function scalarWriter(emitter, from) {
  const javascript = /^(javascript|typescript)(@|$)/u.test(from);
  return (expression) => {
    const scalar = rewrite(expression, (part) => bindColumn(part, javascript));
    return projection(scalar)
      ? sqlScalar(emitter, rewrite(scalar, scalarCall))
      : undefined;
  };
}

export function writeSqlScalar(emitter, program, from) {
  if (
    program.comments?.length ||
    program.mainComments?.length ||
    program.definitions?.length
  ) {
    return;
  }
  const write = scalarWriter(emitter, from);
  const items = [...program.functions, ...program.main.statements];
  if (items.length !== 1) {
    return;
  }
  const [item] = items;
  if (item.kind !== 'Function' && isSqlOutput(item)) {
    return;
  }
  if (item.kind === 'IndexAssignment' && !arrayIndex(item.index)) {
    return;
  }
  const direct = writeFrame(item, write);
  if (direct) {
    return direct;
  }
  const scoped = renameDeclared(program, (name) =>
    spellName(neutralName(name), 'camel')
  );
  return writeSteps(
    scoped.functions[0] ?? scoped.main.statements[0],
    write,
    arrayIndex
  );
}

const parser = (Base) =>
  class SqlParser extends Base {
    recurrenceBindings = 0;
    indexedArray = false;
    drawLoop = false;
    fragmentRows = false;
    directivesUsed = false;
    redirectToStderr = false;
    unterminatedScalar = false;

    program() {
      return validateScriptProgram(this, super.program());
    }

    expression() {
      return sqlExpression(this);
    }

    primary() {
      if (this.accept('null')) {
        return node('Null');
      }
      if (this.is('(', 1) && this.accept('cast')) {
        this.expect('(');
        const operand = this.expression();
        this.expect('as');
        const target = asciiLowercase(this.expectName());
        this.expect(')');
        return node('SqlCast', { operand, target });
      }
      if (
        this.peek().type === 'name' &&
        (this.is('.', 1) || (!this.is('true') && !this.is('false')))
      ) {
        const parts = [this.expectName()];
        while (this.accept('.')) {
          parts.push(this.expectName());
        }
        return parts.length > 1 || parts[0].includes('.')
          ? node('Name', { name: parts.join('.'), parts })
          : name(parts[0]);
      }
      return super.primary();
    }

    item() {
      if (this.peek().type === 'comment') {
        return super.item();
      }
      if (this.peek().type === 'directive') {
        return this.outputDirective();
      }
      if (this.is('savepoint')) {
        return readActions(this);
      }
      if (this.is('create')) {
        return readCreation(this);
      }
      if (this.is('with') && this.is('ut_stream', 2)) {
        return readStream(this);
      }
      if (this.is('with')) {
        return readSqliteRecurrence(
          this,
          (count) => reserveStateBindings(this, count),
          () => {
            this.indexedArray = true;
          },
          () => {
            this.drawLoop = true;
          }
        );
      }
      const { line } = this.expect('select');
      // A qualified star selects the whole row. A quoted "*" is a column.
      let wildcard;
      if (this.peek().type === 'name' && this.is('.', 1) && this.is('*', 2)) {
        wildcard = this.expectName();
        this.expect('.');
      }
      const projection = this.accept('*') ? undefined : this.projectionList();
      if (projection && !this.is('from')) {
        const output = scriptOutput(this, projection, line);
        this.unterminatedScalar ||= !this.is(';');
        this.endStatement();
        return output;
      }
      const expression = this.selection(projection, line, wildcard);
      this.endStatement();
      return node('Evaluate', { expression });
    }

    outputDirective() {
      const { value, line } = this.next();
      this.directivesUsed = true;
      if (value.startsWith('.print ')) {
        return readTerminalLine(value, this.redirectToStderr, line);
      }
      if (value === fragmentSeparator || value === lineSeparator) {
        this.fragmentRows = value === fragmentSeparator;
      } else if (value === stderrOutput || value === stdoutOutput) {
        this.redirectToStderr = value === stderrOutput;
      } else {
        throw new SyntaxError('Unsupported SQLite output directive', line);
      }
      return node('Statements', { statements: [] });
    }

    selection(projection, line, wildcard) {
      this.expect('from');
      const relation = super.postfix();
      if (relation.kind !== 'Name') {
        throw new SyntaxError('Expected a named SQL relation', line);
      }
      const alias = tableAlias(this);
      const variable =
        alias && /^[A-Za-z_][A-Za-z0-9_]*$/u.test(alias) ? alias : 'row';
      const parts = identifierParts(relation);
      const folded = parts.map(asciiLowercase);
      const qualifiers =
        alias === undefined
          ? [folded, [folded.at(-1)]]
          : [[asciiLowercase(alias)]];
      if (wildcard !== undefined) {
        checkQualifier([wildcard], qualifiers, line);
      }
      const bind = (expression) =>
        bindColumns(expression, variable, qualifiers, line);
      const source = relation.parts
        ? inheritOrigin(node('SqlRelation', { parts }), relation)
        : relation;
      const condition = this.accept('where') ? this.expression() : undefined;
      if (condition && projection) {
        checkAliasReferences(projection, condition, line);
      }
      return query(
        source,
        variable,
        projection ? bind(projection) : name(variable),
        condition && node('SqlTruth', { operand: bind(condition) })
      );
    }

    projectionList() {
      const first = selectItem(this);
      if (!this.accept(',')) {
        return first;
      }
      const elements = [first];
      do {
        elements.push(selectItem(this));
      } while (this.accept(','));
      return node('ArrayLiteral', { elements });
    }
  };

function sqlScalar(emitter, scalar) {
  const expression = rewrite(scalar, (part) =>
    part.kind === 'Binary' || part.kind === 'Unary'
      ? { ...part, kind: `Sql${part.kind}` }
      : part
  );
  return emitter.expression(expression);
}

function writeScriptScalar(emitter, scalar, predicate) {
  const sql = sqlScalar(emitter, scalar);
  return predicate ? `SELECT iif(${sql}, 'true', 'false');` : `SELECT ${sql};`;
}

function tableScript(program) {
  // Whole-file actions materialize the read once and check the write status.
  const actions = planActions(program);
  if (actions) {
    return writeActions(actions);
  }
  const stream = planStream(program);
  if (stream) {
    return writeStream(stream);
  }
  const files = planFileOperations(program);
  if (files) {
    return writeSqliteFiles(files, fragmentSeparator, lineSeparator);
  }
}
const emitter = (Base) =>
  class SqlEmitter extends Base {
    print(statement) {
      return this.outputQuery(statement, this.printQuery(statement));
    }

    printError(statement) {
      const query = `${stderrOutput}\n${this.printQuery(statement)}\n${stdoutOutput}`;
      return this.outputQuery(statement, query);
    }

    outputQuery(statement, query) {
      return statement.newline === false
        ? `${fragmentSeparator}\n${query}\n${lineSeparator}`
        : query;
    }

    printQuery(statement) {
      const length = sqlPrintedLength(statement);
      if (length) {
        return `SELECT ${writeTextLength(this, length)};`;
      }
      const predicate = sqlPrintedBoolean(statement);
      const scalar = predicate ?? sqlPrintedInteger(statement);
      if (scalar) {
        return writeScriptScalar(this, scalar, predicate);
      }
      const literal = sqlPrintedLiteral(statement);
      if (literal === undefined) {
        throw new Error('Unsupported SQLite script output');
      }
      return sqliteWritesUnescaped(literal)
        ? `SELECT ${this.quote(literal)};`
        : terminalLine(literal);
    }

    unary(expression, parent) {
      return expression.operator === 'not'
        ? `(NOT (${this.expression(expression.operand)}))`
        : super.unary(expression, parent);
    }

    quote(value) {
      return `'${value.replaceAll("'", "''")}'`;
    }

    expression(expression, parent = 0) {
      const value = sqlValueText(this, expression, (binary) =>
        super.binary(binary, 0)
      );
      if (value !== undefined) {
        return value;
      }
      if (expression.kind === 'SqlRelation') {
        return expression.parts.map(identifier).join('.');
      }
      if (expression.kind === 'Query') {
        return writeSelection(this, expression);
      }
      if (
        expression.kind === 'Index' &&
        expression.index.kind === 'Text' &&
        expression.array.kind === 'Name'
      ) {
        return `${identifier(expression.array.name)}.${identifier(expression.index.value)}`;
      }
      if (expression.kind === 'Name') {
        return table(expression.name);
      }
      return super.expression(expression, parent);
    }

    program(program) {
      this.comments(program);
      const script = tableScript(program);
      if (script) {
        this.lines.push(script);
        return `${this.lines.join('\n')}\n`;
      }
      const drawLoop = planDrawLoop(program);
      if (drawLoop) {
        this.lines.push(writeDrawLoop(drawLoop, identifier));
        return `${this.lines.join('\n')}\n`;
      }
      const indexedArray = planIndexedArray(program);
      if (indexedArray) {
        this.lines.push(writeIndexedArray(indexedArray, identifier));
        return `${this.lines.join('\n')}\n`;
      }
      const repetitions = planRepetitions(program);
      if (repetitions) {
        this.lines.push(
          writeRepetitions(repetitions, (value) => this.quote(value))
        );
        return `${this.lines.join('\n')}\n`;
      }
      const list = planIntegerList(program);
      if (list) {
        this.lines.push(writeIntegerList(list, (value) => this.quote(value)));
        return `${this.lines.join('\n')}\n`;
      }
      const projection = planSqliteProjection(program);
      if (projection) {
        this.lines.push(
          writeSqliteProjection(projection, (value) => this.quote(value))
        );
        return `${this.lines.join('\n')}\n`;
      }
      const periodicOutput = planSqlitePeriodicOutput(program);
      if (periodicOutput) {
        this.lines.push(
          writeSqlitePeriodicOutput(periodicOutput, (value) =>
            this.quote(value)
          )
        );
        return `${this.lines.join('\n')}\n`;
      }
      const recurrences = planSqliteRecurrences(program);
      if (recurrences) {
        for (const recurrence of recurrences) {
          this.lines.push(writeSqliteRecurrence(recurrence));
        }
      } else {
        const countedOutput = planSqliteCountedOutput(program);
        if (countedOutput) {
          this.lines.push(
            writeSqliteCountedOutput(countedOutput, identifier, (value) =>
              this.quote(value)
            )
          );
        } else {
          const flow = planIntegerFlow(program);
          if (flow) {
            this.lines.push(
              ...writeIntegerFlow(
                flow,
                writeIntegerValue,
                this.quote.bind(this)
              )
            );
            return renderLines(this, this.lines);
          }
          for (const item of program.main.statements) {
            this.statement(item);
          }
        }
      }
      return this.lines.join('\n') + (this.lines.length ? '\n' : '');
    }
  };

export const sql = { parser, emitter };
