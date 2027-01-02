import { inlineScanner } from './sqlite-scanner.js';
import { lowerRadix } from './sqlite-radix.js';
import { specializeContinuations } from './sqlite-continuations.js';
import { specializeArrayInputs } from './sqlite-array-inputs.js';
import { specializeTextInputs } from './sqlite-text-inputs.js';
import { specializeVectors } from './sqlite-array-calls.js';
import { planStream, usesFilesystem } from './sqlite-stream.js';
import { planActions } from './sqlite-actions.js';
import { planRecursion } from './sqlite-recursions.js';
import { fixedPoint } from './sqlite-fixed.js';
import { specializeCalls } from './sqlite-specialize.js';
import { inlineIntegerHelper } from './sqlite-helper.js';
import { eagerCalls } from './sqlite-eager.js';
import { planIntegerFlow } from './sqlite-flow.js';
import { name, node, number, rewrite, text, walk } from './tree.js';

// Nullable SQL operations have their own value and truth contracts.
export const sqlBinaryOperators = new Set([
  'add',
  'subtract',
  'multiply',
  'divide',
  'realDivide',
  'remainder',
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
  'and',
  'or',
  'is',
  'isNot',
]);
export const sqlUnaryOperators = new Set([
  'not',
  'negate',
  'isTrue',
  'isFalse',
  'isNotTrue',
  'isNotFalse',
]);

// SQLite's shell may escape ASCII controls other than tabs and line feeds.
export function sqliteWritesUnescaped(text) {
  for (const character of text) {
    const code = character.codePointAt(0);
    if (
      (code < 32 && character !== '\n' && character !== '\t') ||
      (code >= 0xd800 && code <= 0xdfff)
    ) {
      return false;
    }
  }
  return true;
}

export function sqlPrintedLiteral(statement) {
  const { kind, value, newline } = statement;
  if (
    (kind === 'Print' || kind === 'PrintError') &&
    typeof newline === 'boolean' &&
    value?.kind === 'Text' &&
    typeof value.value === 'string' &&
    (sqliteWritesUnescaped(value.value) ||
      (newline &&
        sqliteWritesUnescaped(
          value.value.replaceAll('\x07', '').replaceAll('\x1b', '')
        )))
  ) {
    return value.value;
  }
  return undefined;
}

const isLayout = ({ kind }) => kind === 'Comment' || kind === 'Blank';
const isTextLength = ({ kind }) =>
  kind === 'TextLength' || kind === 'TextUtf8Length';

export function isSqlSelection({ kind, expression }) {
  if (kind !== 'Evaluate' || expression?.kind !== 'Query') {
    return false;
  }
  // Core text length operations are available in standalone script output.
  let hasTextLength = false;
  walk(expression, (part) => {
    hasTextLength ||= isTextLength(part);
  });
  return !hasTextLength;
}

export function isSqlText(value) {
  return (
    value?.kind === 'Text' &&
    typeof value.value === 'string' &&
    !/[\uD800-\uDFFF]/u.test(value.value)
  );
}

export function sqlPrintedLength(statement) {
  const { kind, value, newline } = statement;
  return kind === 'Print' &&
    typeof newline === 'boolean' &&
    value &&
    isTextLength(value) &&
    value.arguments?.length === 1 &&
    isSqlText(value.arguments[0])
    ? value
    : undefined;
}

function safeInteger(value) {
  return Number.isSafeInteger(value) && !Object.is(value, -0)
    ? value
    : undefined;
}

// Prove that SQLite integer arithmetic and binary64 arithmetic agree at
// every step. Emit the original expression, keeping its recursive meaning.
function portableIntegerResult(expression) {
  if (expression?.kind === 'Number' && expression.type !== 'real') {
    return safeInteger(expression.value);
  }
  if (expression?.kind === 'Unary' && expression.operator === 'negate') {
    return safeInteger(-portableIntegerResult(expression.operand));
  }
  if (expression?.kind !== 'Binary') {
    return undefined;
  }
  const left = portableIntegerResult(expression.left);
  const right = portableIntegerResult(expression.right);
  if (left === undefined || right === undefined) {
    return undefined;
  }
  return integerOperation(expression.operator, left, right);
}

function integerOperation(operator, left, right) {
  switch (operator) {
    case 'add':
      return safeInteger(left + right);
    case 'subtract':
      return safeInteger(left - right);
    case 'multiply':
      return safeInteger(left * right);
    case 'power':
      return right >= 0 && right <= 32 ? safeInteger(left ** right) : undefined;
    case 'remainder':
      return safeInteger(left % right);
    default:
      return undefined;
  }
}

export function sqlPrintedInteger({ kind, value, newline }) {
  return kind === 'Print' &&
    typeof newline === 'boolean' &&
    portableIntegerResult(value) !== undefined
    ? value
    : undefined;
}

// Only closed, non-null predicates are safe to recover from SQLite's
// three-valued logic. Require like operands to avoid implicit coercions.
function portableBoolean(value) {
  if (value?.kind === 'Boolean') {
    return typeof value.value === 'boolean';
  }
  if (value?.kind === 'Unary' && value.operator === 'not') {
    return portableBoolean(value.operand);
  }
  if (value?.kind !== 'Binary') {
    return false;
  }
  return booleanBinary(value);
}

function booleanBinary({ operator, left, right }) {
  switch (operator) {
    case 'and':
    case 'or':
      return portableBoolean(left) && portableBoolean(right);
    case 'equal':
    case 'notEqual':
      return (
        (portableBoolean(left) && portableBoolean(right)) ||
        integerPair(left, right)
      );
    case 'less':
    case 'lessOrEqual':
    case 'greater':
    case 'greaterOrEqual':
      return integerPair(left, right);
    default:
      return false;
  }
}

function integerPair(left, right) {
  return (
    portableIntegerResult(left) !== undefined &&
    portableIntegerResult(right) !== undefined
  );
}

export function sqlPrintedBoolean({ kind, value, newline }) {
  return kind === 'Print' &&
    typeof newline === 'boolean' &&
    portableBoolean(value)
    ? value
    : undefined;
}

export function isSqlOutput(statement) {
  return (
    sqlPrintedLiteral(statement) !== undefined ||
    sqlPrintedLength(statement) !== undefined ||
    sqlPrintedBoolean(statement) !== undefined ||
    sqlPrintedInteger(statement) !== undefined
  );
}

const functionFields = new Set([
  'kind',
  'name',
  'parameters',
  'returnType',
  'body',
  'comments',
  'blankAfter',
]);

function inlineOutput(statement, bindings) {
  if (isLayout(statement) || isSqlOutput(statement)) {
    return statement;
  }
  const value = statement.value;
  const [argument] = value?.arguments ?? [];
  if (statement.kind !== 'Print' || argument?.kind !== 'Name') {
    return undefined;
  }
  const result = {
    ...statement,
    value: { ...value, arguments: [bindings.get(argument.name)] },
  };
  return value.arguments.length === 1 && sqlPrintedLength(result)
    ? result
    : undefined;
}

function textExpression(expr, slots, literals) {
  const part = (expr) => {
    if (isSqlText(expr)) {
      return expr;
    }
    return expr.kind === 'Name' ? slots.get(expr.name) : undefined;
  };
  if (!expr) {
    return;
  }
  const parts = (expr.kind === 'Interpolation' ? expr.parts : [expr]).map(part);
  if (!parts.length || parts.length > 32 || !parts.every(Boolean)) {
    return;
  }
  const value = node('Interpolation', { parts, type: 'text' });
  return literals ? literalSegments(value) : value;
}

// After substitution, adjacent strings form a single template literal
// segment on readback. Keep numbers and variable references separate.
function literalSegments(value) {
  const parts = [];
  for (const part of value.parts) {
    const last = parts.at(-1);
    if (last?.kind === 'Text' && part.kind === 'Text') {
      parts[parts.length - 1] = text(last.value + part.value);
    } else {
      parts.push(part);
    }
  }
  return parts.length === 1 && parts[0].kind === 'Text'
    ? parts[0]
    : { ...value, parts };
}

// Each invocation gets its own text columns. Keep interpolation and rebinding
// in the SQLite program so both operations survive readback.
function textResult(statement, fn, bindings, index, literals = false) {
  const slots = new Map();
  const body = [];
  function declare(key, value) {
    const id = `uttext${index}x${slots.size}`;
    slots.set(key, name(id));
    body.push(
      node('Declaration', { name: id, type: 'text', mutable: true, value })
    );
  }
  for (const [key, value] of bindings) {
    if (literals) {
      slots.set(key, value);
    } else {
      declare(key, value);
    }
  }
  const items = fn.body.statements;
  for (const item of items) {
    const value = textExpression(item.value, slots, literals);
    if (!value) {
      return;
    }
    if (item.kind === 'Return' && item === items.at(-1)) {
      return [...body, { ...statement, value }];
    }
    if (
      item.kind === 'Declaration' &&
      item.type === 'text' &&
      !slots.has(item.name)
    ) {
      declare(item.name, value);
    } else if (
      !literals &&
      item.kind === 'Assignment' &&
      item.operator === '=' &&
      slots.has(item.name)
    ) {
      body.push({ ...item, name: slots.get(item.name).name, value });
    } else {
      return;
    }
  }
}

const isStandalone = (item) => isLayout(item) || isSqlOutput(item);

function inlineCall(statement, functions, index) {
  if (isStandalone(statement)) {
    return [statement];
  }
  const printed = statement.kind === 'Print' && statement.newline;
  const call = printed ? statement.value : statement.expression;
  if ((!printed && statement.kind !== 'Evaluate') || call?.kind !== 'Call') {
    return undefined;
  }
  const fn = functions.get(call.callee);
  if (
    !fn ||
    fn.returnType !== (printed ? 'text' : 'nothing') ||
    call.arguments.length !== fn.parameters.length ||
    !call.arguments.every(isSqlText)
  ) {
    return undefined;
  }
  const bindings = new Map(
    fn.parameters.map(({ name }, index) => [name, call.arguments[index]])
  );
  if (printed) {
    return textResult(statement, fn, bindings, index);
  }
  const outputs = fn.body.statements.map((item) =>
    inlineOutput(item, bindings)
  );
  return outputs.every(Boolean) ? outputs : undefined;
}

function outputFunctions(functions, integers = false) {
  const byName = new Map();
  for (const fn of functions) {
    if (
      byName.has(fn.name) ||
      fn.kind !== 'Function' ||
      !['nothing', 'text'].includes(fn.returnType) ||
      fn.comments?.length ||
      !fn.body?.statements ||
      !fn.parameters?.every(
        ({ type }) => type === 'text' || (integers && type === 'integer')
      ) ||
      !Object.keys(fn).every((field) => functionFields.has(field))
    ) {
      return undefined;
    }
    byName.set(fn.name, fn);
  }
  return byName;
}

function recordBindings(fn, call) {
  if (
    call.callee !== fn.name ||
    call.arguments.length !== fn.parameters.length
  ) {
    return;
  }
  const bindings = new Map();
  for (const [i, parameter] of fn.parameters.entries()) {
    const value = call.arguments[i];
    if (
      parameter.annotations?.length ||
      bindings.has(parameter.name) ||
      !(parameter.type === 'text'
        ? isSqlText(value)
        : value.kind === 'Number' && portableIntegerResult(value) !== undefined)
    ) {
      return;
    }
    bindings.set(parameter.name, value);
  }
  return bindings;
}

function recordHelper(functions, main) {
  if (
    functions?.length !== 1 ||
    !main?.statements ||
    functions[0].returnType !== 'text' ||
    !outputFunctions(functions, true)
  ) {
    return;
  }
  let reserved = false;
  walk(main, (item) => {
    reserved ||= [item.name, item.variable].some((key) =>
      key?.startsWith?.('uttext')
    );
  });
  return reserved ? undefined : functions[0];
}

function fileWrite(item) {
  const op = item.expression;
  return (
    item.kind === 'Evaluate' &&
    ['WriteFile', 'AppendFile'].includes(op?.kind) &&
    op.arguments.length === 2
  );
}

// Literal arguments need no temporary columns. Keep each local in a
// separate column and each write at its original point in the stream.
function inlineRecords(program) {
  const { main, functions } = program;
  const fn = recordHelper(functions, main);
  if (!fn || !main.statements.some(fileWrite)) {
    return;
  }
  const statements = [];
  let calls = 0;
  for (const item of main.statements) {
    const op = item.expression;
    const write = fileWrite(item);
    const call = write
      ? op.arguments[1]
      : item.kind === 'Declaration' && item.value;
    if (call?.kind !== 'Call') {
      statements.push(item);
      continue;
    }
    const args = recordBindings(fn, call);
    const body = args && textResult(item, fn, args, calls++, true);
    if (!body) {
      return;
    }
    if (write) {
      const { value } = body.pop();
      body.push({
        ...item,
        expression: { ...op, arguments: [op.arguments[0], value] },
      });
    }
    statements.push(...body);
  }
  const result = { ...program, functions: [], main: { ...main, statements } };
  if (calls && planStream(result)) {
    return result;
  }
}

// SQLite emits a newline per result row. Accumulate fragments in execution
// order only if the closed flow can prove that the single row fits its limits.
function bufferedLine(program) {
  const items = program.main?.statements;
  const last = items?.at(-1);
  if (
    program.functions?.length ||
    last?.kind !== 'Print' ||
    last.newline === false ||
    last.value?.kind !== 'Text' ||
    last.value.value !== ''
  ) {
    return undefined;
  }
  const body = items.slice(0, -1);
  const used = new Set();
  let fragments = 0;
  let lines = 0;
  walk(body, (item) => {
    used.add(item.name);
    used.add(item.variable);
    if (item.kind === 'Print') {
      if (item.newline === false && item.value) {
        fragments++;
      } else {
        lines++;
      }
    }
  });
  if (!fragments || lines) {
    return undefined;
  }
  let key = 'utline';
  for (let i = 1; used.has(key); i++) {
    key = `utline${i}`;
  }
  const statements = [
    node('Declaration', {
      name: key,
      mutable: true,
      type: 'text',
      value: text(''),
    }),
    ...rewrite(body, (item) => {
      if (item.kind !== 'Print') {
        return item;
      }
      const parts =
        item.value.kind === 'Interpolation' ? item.value.parts : [item.value];
      return node('Assignment', {
        name: key,
        operator: '=',
        value: node('Interpolation', {
          type: 'text',
          parts: [name(key), ...parts],
        }),
      });
    }),
    { ...last, value: name(key) },
  ];
  const result = { ...program, main: { ...program.main, statements } };
  return planIntegerFlow(result) ? result : undefined;
}

// Keep path calls in order before specializing literal calls to vectors.
function orderedPathCalls(program) {
  return (
    program.functions?.length === 1 &&
    usesFilesystem(program.functions[0].body) &&
    planStream(program)?.helper?.literalArity
  );
}

// SQLite scripts can specialize output procedures with inert arguments.
export function lowerSqlOutput(program, target, onRejection) {
  if (target !== 'sql') {
    return program;
  }
  if (
    program.imports?.length &&
    program.imports.every((line) =>
      [
        'use strict',
        'use warnings',
        'package main',
        'import "fmt"',
        'import "math/rand"',
      ].includes(line)
    )
  ) {
    program = { ...program, imports: [] };
  }
  if (planActions(program)) {
    return program;
  }
  program = rewrite(program, (expr) => {
    // The SQL reader canonicalizes underscores in column identifiers.
    if (typeof expr.name === 'string' && expr.name.startsWith('ut_used_')) {
      return { ...expr, name: expr.name.replaceAll('_', '-') };
    }
    // SQLite truncates division. A second remainder gives the divisor's
    // sign. Only duplicate inert divisors and let the planner check overflow.
    if (
      expr.kind !== 'Binary' ||
      expr.operator !== 'modulo' ||
      expr.type === 'real' ||
      !['Name', 'Number'].includes(expr.right.kind)
    ) {
      return expr;
    }
    const rem = { ...expr, operator: 'remainder' };
    return { ...rem, left: { ...expr, operator: 'add', left: rem } };
  });
  // A fragment's enclosing query supplies the columns. Whole-program
  // specialization can scale real arrays without restoring their values.
  if (program.statementFragment || orderedPathCalls(program)) {
    return program;
  }
  return specializeProgram(program, onRejection);
}

function pathArgument(value, argv) {
  return (
    value.kind === 'Text' ||
    (value.kind === 'Index' &&
      value.array.kind === 'Name' &&
      value.array.name === argv &&
      value.index.kind === 'Number')
  );
}

// Emit a separate set of private columns per call. A free name also
// receives the prefix, so the planner rejects it as an unbound variable.
function procedureCall(fn, call, index, argv, integer) {
  if (
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    fn.parameters.length !== call.arguments.length
  ) {
    return;
  }
  const prefix = `${integer ? 'utproc' : 'utpath'}${index}x`;
  const args = [];
  for (const [i, parameter] of fn.parameters.entries()) {
    const value = call.arguments[i];
    const valid = integer
      ? value.kind === 'Number' &&
        value.type !== 'real' &&
        safeInteger(value.value) !== undefined
      : pathArgument(value, argv);
    if (parameter.annotations?.length || !valid) {
      return;
    }
    args.push(
      node('Declaration', {
        name: prefix + parameter.name,
        type: parameter.type,
        mutable: true,
        value,
      })
    );
  }
  const body = rewrite(fn.body, (item) => {
    for (const field of ['name', 'variable']) {
      if (typeof item[field] === 'string') {
        item[field] = prefix + item[field];
      }
    }
    return item;
  });
  return [...args, ...body.statements];
}

function procedureKind(functions) {
  if (
    functions?.length !== 1 ||
    functions[0].returnType !== 'nothing' ||
    !outputFunctions(functions, true)
  ) {
    return;
  }
  const [fn] = functions;
  const kind = usesFilesystem(fn.body) ? 'text' : 'integer';
  if (kind === 'integer' && !fn.parameters.length) {
    return;
  }
  return fn.parameters.every((p) => p.type === kind) ? kind : undefined;
}

function procedureArguments(item) {
  return (
    item.kind === 'Declaration' &&
    item.value.kind === 'ProcessArguments' &&
    !item.name.startsWith('utpath')
  );
}

function inlineProcedures(program, onRejection) {
  const { functions, main } = program;
  const kind = procedureKind(functions);
  if (!main?.statements || !kind) {
    return;
  }
  const [fn] = functions;
  const integer = kind === 'integer';
  const statements = [];
  let calls = 0;
  let argv;
  for (const item of main.statements) {
    if (!integer && !statements.length && procedureArguments(item)) {
      argv = item.name;
      statements.push(item);
      continue;
    }
    const body =
      item.kind === 'Evaluate' &&
      procedureCall(fn, item.expression, calls++, argv, integer);
    if (!body || calls > 16) {
      return;
    }
    statements.push(...body);
  }
  const result = { ...program, functions: [], main: { ...main, statements } };
  // Check the complete sequence so the calls share one execution budget.
  const plan = integer
    ? planIntegerFlow(result, { onRejection })
    : planStream(result);
  return calls && plan ? result : undefined;
}

function specializeProgram(program, onRejection) {
  return (
    inlineScanner(program, functionFields, planStream) ??
    inlineProcedures(program, onRejection) ??
    inlineRecords(program) ??
    inlineStreamPrinter(program) ??
    bufferedLine(program) ??
    planRecursion(program)?.program ??
    specializeCalls(program) ??
    fixedPoint(program) ??
    specializeVectors(program, onRejection) ??
    lowerRadix(specializeOutput(program, onRejection))
  );
}
// Substitute a stream value only at the single use of a text parameter.
// Duplicating a read would silently consume the next row.
function streamPrinter(fn) {
  if (
    fn.returnType !== 'nothing' ||
    !outputFunctions([fn]) ||
    fn.parameters.length !== 1 ||
    fn.parameters[0].annotations?.length ||
    fn.body.statements.length !== 1
  ) {
    return false;
  }
  const [item] = fn.body.statements;
  return (
    item.kind === 'Print' &&
    item.newline &&
    item.value.kind === 'Name' &&
    item.value.name === fn.parameters[0].name
  );
}

function inlineStreamPrinter(program) {
  if (program.functions?.length !== 2 || !program.main) {
    return;
  }
  const printer = program.functions.find(streamPrinter);
  if (!printer) {
    return;
  }
  const functions = program.functions.filter((fn) => fn !== printer);
  if (functions[0].name === printer.name) {
    return;
  }
  let calls = 0;
  const main = rewrite(program.main, (item) => {
    const call = item.expression;
    if (
      item.kind === 'Evaluate' &&
      call?.kind === 'Call' &&
      call.callee === printer.name &&
      call.arguments.length === 1 &&
      ['ReadLine', 'ReadCharacter', 'Name'].includes(call.arguments[0].kind)
    ) {
      calls += 1;
      return node('Print', { value: call.arguments[0], newline: true });
    }
    return item;
  });
  const normalized = rewrite(functions, (expr) =>
    expr.kind === 'Unary' &&
    expr.operator === 'negate' &&
    expr.type === 'integer'
      ? node('Binary', {
          operator: 'subtract',
          left: number(0),
          right: expr.operand,
          type: 'integer',
        })
      : expr
  );
  const result = { ...program, functions: normalized, main };
  if (calls && planStream(result)) {
    return result;
  }
}

function specializeOutput(program, onRejection) {
  const { functions, main } = program;
  if (
    !functions?.length ||
    !main?.statements ||
    main.parameters?.length ||
    program.definitions?.length ||
    program.imports?.length
  ) {
    return program;
  }
  return (
    specializeTextInputs(program, functionFields, onRejection) ??
    specializeArrayInputs(program, functionFields) ??
    specializeContinuations(program, functionFields) ??
    specializeIntegerCalls(program, onRejection) ??
    inlineOutputCalls(program)
  );
}

function specializeIntegerCalls(program, onRejection) {
  return (
    inlineIntegerHelper(program, functionFields) ??
    eagerCalls(program, functionFields, onRejection)
  );
}

function inlineOutputCalls(program) {
  const { functions, main } = program;
  const byName = outputFunctions(functions);
  if (!byName) {
    return program;
  }
  const outputs = main.statements.map((item, i) => inlineCall(item, byName, i));
  if (!outputs.every(Boolean)) {
    return program;
  }
  return {
    ...program,
    functions: [],
    main: { ...main, statements: outputs.flat() },
  };
}
