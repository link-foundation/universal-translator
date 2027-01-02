// Rust spells a text in two ways: a borrowed `&str` for a literal or a
// parameter, and an owned `String` for a text built at run time. The meta
// language only knows `text`, so the writer infers which variables and
// functions hold a built text, and the reader takes the spellings of
// ownership (`String::new()`, `String::from`, `.clone()`, `push_str`,
// `format!`) back to the same meta program.

import { commentLines } from './emitter-syntax.js';
import { byteValue, byteLiteral } from './rattle-values.js';
import {
  bracedTerm,
  clauseText,
  macroInvocation,
  macroText,
  outerAttributes,
} from './rattle-macros.js';
import { block, name, node, rewrite, text, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { usedNames } from '../meta/for-each.js';
import { rustPrintParts } from './rust-print.js';
import { splitVersion } from './versions.js';
import { realText } from './numbers.js';
import {
  typeText,
  invalid,
  closureWrites,
  closureSignature,
  readType,
  typeTokens,
  patternText,
  identifier as rattleIdentifier,
} from './rattle-types.js';
import { rattleCastType, rustIntegerType } from './type-metadata.js';

// The scope of the statements outside every function.
export const mainScope = '';

// The library of the common library route, as its calls name it.
const commonLibrary = 'common';

const isFunction = (item) => item.kind === 'Function';

function needsOwnedReturn(item) {
  // Rust can elide an output lifetime when one input carries a borrow.
  return (
    item.returnType === 'text' &&
    (item.parameters ?? []).filter(
      ({ type }) => type === 'text' || type?.startsWith('source:&')
    ).length !== 1
  );
}

// The texts a program builds at run time: per scope the variables that hold
// one, and the functions that return one. A variable is built when a value
// it receives is built, or when it is returned where a built text is.
export function builtTexts(program) {
  const functions = (program.functions ?? []).filter(isFunction);
  const scopes = [
    ...functions.map((item) => ({ id: item.name, trees: [item.body] })),
    {
      id: mainScope,
      trees: [
        program.main,
        ...(program.functions ?? []).filter((item) => !isFunction(item)),
      ],
    },
  ];
  const variables = new Map(scopes.map(({ id }) => [id, new Set()]));
  const returning = new Set(
    functions.filter(needsOwnedReturn).map((item) => item.name)
  );
  const isBuilt = (value, scope) =>
    isBuiltText(value, variables.get(scope), returning);
  let changed = true;
  const add = (set, value) => {
    if (!set.has(value)) {
      set.add(value);
      changed = true;
    }
  };
  while (changed) {
    changed = false;
    for (const { id, trees } of scopes) {
      const declared = new Set();
      const returned = [];
      for (const tree of trees) {
        walk(tree, (current) => {
          if (current.kind === 'Declaration') {
            declared.add(current.name);
          }
          if (
            ['Declaration', 'Assignment'].includes(current.kind) &&
            isBuilt(current.value, id)
          ) {
            add(variables.get(id), current.name);
          }
          if (current.kind === 'Return' && current.value && id !== mainScope) {
            returned.push(current.value);
          }
        });
      }
      if (returned.some((value) => isBuilt(value, id))) {
        add(returning, id);
      }
      if (returning.has(id)) {
        for (const value of returned) {
          if (value.kind === 'Name' && declared.has(value.name)) {
            add(variables.get(id), value.name);
          }
        }
      }
    }
  }
  const parameters = new Map(
    functions.map((item) => [item.name, item.parameters ?? []])
  );
  return { variables, returning, parameters };
}

function returnsBuiltText(value, returning) {
  return (
    value.type === 'source:String' ||
    ['format!', 'std::format!', 'alloc::format!'].includes(value.callee) ||
    returning.has(value.callee)
  );
}

function isBuiltText(value, variables, returning) {
  switch (value?.kind) {
    case 'Interpolation':
    case 'ReadCharacter':
    case 'ReadLine':
    case 'ReadFile':
    case 'RealPath':
    case 'TcpReceive':
    case 'TextItem':
    case 'TextSlice':
      return true;
    case 'Index':
      return value.array.type === 'array<text>';
    case 'Name':
      return Boolean(variables?.has(value.name));
    case 'Call':
      return returnsBuiltText(value, returning);
    default:
      return false;
  }
}

const mentions = (tree, identifier) => {
  let found = false;
  walk(tree, (current) => {
    found ||= current.kind === 'Name' && current.name === identifier;
  });
  return found;
};

const call = (callee, values) => node('Call', { callee, arguments: values });

// Only a direct <[T]>::method(...) uses the dedicated slice call node.
// References and nested element types use the general qualified path.
function directSliceCall(parser) {
  return (
    parser.is('<') &&
    parser.is('[', 1) &&
    parser.is(']', 3) &&
    parser.is('(', 7)
  );
}

function sliceExpression(emitter, { array, start, end, inclusive }) {
  if (inclusive && !end) {
    throw new Error('Inclusive Rattle slice needs an upper bound');
  }
  const lower = start ? emitter.expression(start) : '';
  const upper = end ? emitter.expression(end) : '';
  const bounds = `${lower}${inclusive ? '..=' : '..'}${upper}`;
  return array ? `${emitter.expression(array, 10)}[${bounds}]` : bounds;
}

function commentedText(emitter, comments, value) {
  const lines = (comments ?? []).flatMap((comment) =>
    commentLines(emitter.syntax, emitter.id, comment.text, comment)
  );
  return [...lines, value].join('\n');
}

function arrayElement(emitter, item) {
  return commentedText(emitter, item.leadingComments, emitter.expression(item));
}

// Borrowing preserves the storage and the type passed to the callee.
function borrowOperand(emitter, value) {
  // An inferred &mut Vec parameter needs the ordinary vector constructor.
  if (emitter.syntax.id === 'rust' && value.passing === 'mutable-reference') {
    return emitter.expression(value, 9);
  }
  // Array growth normalization consumes growable. Fixed storage remains explicit.
  const vector =
    emitter.syntax.id === 'rattle' &&
    !value.rattleFixed &&
    value.kind !== 'RattleRepeat';
  const prefix = vector ? 'vec!' : '';
  if (value.kind === 'ArrayLiteral') {
    const items = value.elements.map((item) => arrayElement(emitter, item));
    const comma = items.length && value.closingComments?.length ? ', ' : '';
    const end = commentedText(emitter, value.closingComments, ']');
    return `${prefix}[${items.join(', ')}${comma}${end}`;
  }
  if (value.kind === 'NewArray' || value.kind === 'RattleRepeat') {
    return `${prefix}[${arrayElement(emitter, value.fill)}; ${emitter.expression(value.length)}]`;
  }
  return emitter.expression(value, 9);
}

function genericCall(
  emitter,
  { target, typeArguments, members = [], arguments: values }
) {
  let path;
  if (target.kind === 'Method') {
    path = `${emitter.expression(target.receiver, 10)}.${target.name}`;
  } else if (['Name', 'FunctionReference'].includes(target.kind)) {
    path = target.name;
  } else if (
    !target.arguments &&
    (target.kind === 'RattleQualifiedValue' ||
      (target.kind === 'RattleGenericCall' && target.members?.length))
  ) {
    path = emitter.expression(target);
  }
  if (!path || !Array.isArray(typeArguments)) {
    throw new Error('Invalid Rattle generic call');
  }
  path += `::<${typeArguments.map(typeText).join(', ')}>`;
  for (const word of members) {
    path += `::${rattleIdentifier({ word })}`;
  }
  if (!values) {
    return path;
  }
  const args = values.map((value) => emitter.expression(value)).join(', ');
  return `${path}(${args})`;
}

function typedNumber(expression) {
  if (expression.type === 'real') {
    if (
      (expression.rattleSuffix &&
        rattleCastType(expression.rattleSuffix) !== 'real') ||
      !Number.isFinite(expression.value)
    ) {
      throw new Error('Invalid Rattle real literal');
    }
    const { rattleDecimal, value, rattleSuffix = '' } = expression;
    if (
      typeof rattleDecimal === 'string' &&
      /^\d+(?:\.\d*(?:[eE][+-]?\d+)?|[eE][+-]?\d+)$/u.test(rattleDecimal) &&
      Number(rattleDecimal) === Math.abs(value)
    ) {
      return (
        (value < 0 || Object.is(value, -0) ? '-' : '') +
        rattleDecimal +
        rattleSuffix
      );
    }
    return realText(value) + rattleSuffix;
  }
  if (
    !rustIntegerType.test(expression.rattleSuffix) ||
    !/^-?\d+$/u.test(expression.value)
  ) {
    throw new Error('Invalid Rattle integer literal');
  }
  return String(expression.value) + expression.rattleSuffix;
}

// The trailing comma distinguishes a singleton from a grouped expression.
function tupleText(items) {
  return `(${items.join(', ')}${items.length === 1 ? ',' : ''})`;
}

function readProjection(parser) {
  const tokens = typeTokens(parser, '::');
  parser.expect('::');
  tokens.push({ word: ':' }, { word: ':' }, { word: parser.expectName() });
  const cursor = { pos: 0 };
  const projection = readType(tokens, cursor);
  if (
    projection.kind !== 'RattleProjectedType' ||
    cursor.pos !== tokens.length
  ) {
    invalid('expected qualified value');
  }
  return projection;
}

function projectedValue(parser) {
  const absolute = parser.accept('::');
  const root = absolute ? { absolute } : { projection: readProjection(parser) };
  const members = absolute ? [parser.expectName()] : [];
  while (parser.is('::') && parser.peek(1).type === 'name') {
    parser.next();
    members.push(parser.expectName());
  }
  const args = parser.accept('(') ? { arguments: parser.elementList(')') } : {};
  return { kind: 'RattleQualifiedValue', ...root, members, ...args };
}

function projectedText(emitter, value) {
  const parts = value.members.map((word) => rattleIdentifier({ word }));
  const root = value.absolute ? '' : typeText(value.projection);
  const path = [root, ...parts].join('::');
  if (!value.arguments) {
    return path;
  }
  const args = value.arguments.map((arg) => emitter.expression(arg));
  return `${path}(${args.join(', ')})`;
}

function nativeFor(emitter, loop) {
  const names = bindingNames(loop.bindings);
  const pattern =
    (loop.byRef ? '&' : '') + (loop.tuple ? tupleText(names) : names[0]);
  const end = loop.limit
    ? (loop.inclusive ? '..=' : '..') + emitter.expression(loop.limit)
    : '';
  emitter.openBlock(
    `${loop.label ? `'${loop.label}: ` : ''}for ${pattern} in ${emitter.expression(loop.source)}${end}`
  );
  emitter.body(loop.body);
  emitter.closeBlock();
}

function writeRustStatement(emitter, statement, fallback) {
  if (statement.kind === 'RattleAttributed') {
    emitter.line(statement.attributes);
    return emitter.statement(statement.value);
  }
  if (statement.kind === 'While' && statement.label) {
    emitter.openBlock(
      `'${statement.label}: while ${emitter.condition(statement.condition)}`
    );
    emitter.body(statement.body);
    return emitter.closeBlock();
  }
  if (statement.kind === 'RattleFor') {
    return nativeFor(emitter, statement);
  }
  if (
    statement.kind === 'Return' &&
    emitter.syntax.preserveBorrows &&
    statement.rattleImplicit
  ) {
    return emitter.line(emitter.expression(statement.value));
  }
  const binding = nativeBinding(emitter, statement);
  if (binding !== undefined) {
    return emitter.line(binding);
  }
  return fallback(statement);
}

function nativeBinding(emitter, statement) {
  switch (statement.kind) {
    case 'Import':
      return emitter.syntax.id === 'rattle' &&
        statement.text?.startsWith('use ')
        ? `${statement.text};`
        : undefined;
    case 'RattleJump':
      return `${jumpText(emitter, statement)};`;
    case 'RattlePatternBinding':
    case 'RattleTupleBinding':
      return tupleBinding(emitter, statement);
    case 'RattleYield':
      return emitter.expression(statement.expression);
    case 'RattleProof':
      return `prove! ${bracedTerm(statement.term)};`;
    case 'RattleDiscard':
      return `let _ = ${emitter.expression(statement.value)};`;
    case 'RattlePatternStore':
      return `${patternText(statement.pattern)} = ${emitter.expression(statement.value)};`;
    case 'RattleStore':
      return `${emitter.expression(statement.target)} ${statement.operator ?? '='} ${emitter.expression(statement.value)};`;
    default:
      return undefined;
  }
}

function bindingNames(bindings) {
  return bindings.map((item) =>
    item.kind === 'RattlePattern'
      ? patternText(item)
      : (item.byRef ? '&' : '') + (item.mutable ? 'mut ' : '') + item.name
  );
}

function tupleBinding(
  emitter,
  { bindings, pattern, annotation, value, otherwise }
) {
  const target = pattern
    ? patternText(pattern)
    : tupleText(bindingNames(bindings));
  const suffix = annotation ? `: ${typeText(annotation)}` : '';
  const initial = value ? ` = ${emitter.expression(value)}` : '';
  const fallback = otherwise ? ` else ${closureBlock(emitter, otherwise)}` : '';
  return `let ${target}${suffix}${initial}${fallback};`;
}

function pointerType(annotation) {
  return (
    ['RattlePointerType', 'RattleReferenceType'].includes(annotation?.kind) ||
    (annotation?.kind === 'RattleNamedType' && annotation.arguments?.length)
  );
}

function pointerCast(emitter, expression) {
  const { annotation, operand } = expression;
  if (expression.kind === 'RattleArrayCast') {
    if (annotation?.kind !== 'RattleArrayType') {
      throw new Error('Invalid Rattle array cast');
    }
  } else if (expression.kind === 'RattleNamedCast') {
    if (annotation?.kind !== 'RattleNamedType') {
      throw new Error('Invalid Rattle named cast');
    }
  } else if (expression.kind === 'RattlePointerCast') {
    if (!pointerType(annotation)) {
      throw new Error('Invalid Rattle pointer cast');
    }
  } else if (
    annotation?.kind !== 'RattleCallableType' ||
    annotation.name !== 'fn'
  ) {
    throw new Error('Invalid Rattle function pointer cast');
  }
  return `(${emitter.expression(operand, 9)} as ${typeText(annotation)})`;
}

function numericCast(emitter, expression) {
  if (!rattleCastType(expression.castType)) {
    throw new Error('Invalid Rattle numeric cast');
  }
  return `(${emitter.expression(expression.operand, 9)} as ${expression.castType})`;
}

function projectedField(emitter, { object, name: field }) {
  if (!/^(?:0|[1-9]\d*)$/u.test(field)) {
    rattleIdentifier({ word: field });
  }
  const value = emitter.expression(object, 10);
  return `${value}.${field}`;
}

function rattleMethodCall(emitter, expression) {
  if (!/^[A-Za-z_]\w*$/u.test(expression.method)) {
    throw new Error('Invalid Rattle method');
  }
  const receiver = emitter.expression(expression.receiver, 10);
  const args = expression.arguments.map((value) => emitter.expression(value));
  return `${receiver}.${expression.method}(${args.join(', ')})`;
}

function hasRattleNumberFormat(expression) {
  return (
    expression.kind === 'Number' &&
    (expression.rattleSuffix || expression.rattleDecimal)
  );
}

function receiverNumber(expression, parent) {
  const value = typedNumber(expression);
  return parent >= 9 && value.startsWith('-') ? `(${value})` : value;
}

function recordText(emitter, expression) {
  const generic = expression.genericPath;
  if (generic && (generic.kind !== 'RattleGenericCall' || generic.arguments)) {
    throw new Error('Invalid Rattle record constructor');
  }
  const path = expression.genericPath
    ? genericCall(emitter, expression.genericPath)
    : expression.name
        .split('::')
        .map((word) => rattleIdentifier({ word }))
        .join('::');
  const fields = expression.fields.map(
    ({ name: word, value, shorthand, leadingComments }) => {
      const field =
        !shorthand && /^(?:0|[1-9]\d*)$/u.test(word)
          ? word
          : rattleIdentifier({ word });
      const text =
        shorthand && value.kind === 'Name' && value.name === field
          ? field
          : `${field}: ${emitter.expression(value)}`;
      return commentedText(emitter, leadingComments, text);
    }
  );
  if (expression.base) {
    fields.push(
      commentedText(
        emitter,
        expression.baseComments,
        `..${emitter.expression(expression.base)}`
      )
    );
  }
  const closing = commentedText(emitter, expression.closingComments, '}');
  return `${path} { ${fields.join(', ')} ${closing}`;
}

function jumpText(emitter, jump) {
  const label = jump.label ? ` '${jump.label}` : '';
  const tail = jump.value ? ` ${emitter.expression(jump.value)}` : '';
  return jump.action + label + tail;
}

function matchText(emitter, expression, parent) {
  const multiline = expression.arms.some((item) => item.kind === 'Comment');
  const indent = emitter.unit.repeat(emitter.depth);
  const line = `\n${indent}${emitter.unit}`;
  let value = `match ${emitter.expression(expression.value)} {`;
  for (const arm of expression.arms) {
    if (arm.kind === 'Comment') {
      const lines = commentLines(emitter.syntax, emitter.id, arm.text, arm);
      value += (arm.trailing || line) + lines.join(line);
      continue;
    }
    const { pattern, guard, body, attributes } = arm;
    const condition = guard ? ` if ${emitter.expression(guard)}` : '';
    const prefix = attributes ? `${attributes} ` : '';
    const result =
      body.kind === 'RattleJump'
        ? jumpText(emitter, body)
        : closureValue(emitter, body);
    value += `${multiline ? line : ' '}${prefix}${patternText(pattern)}${condition} => ${result},`;
  }
  if (!multiline && expression.arms.length) {
    value = value.slice(0, -1);
  }
  value += multiline ? `\n${indent}}` : ' }';
  return parent ? `(${value})` : value;
}

function rattleAggregate(emitter, expression, parent) {
  if (expression.kind === 'RattleTry') {
    return `${emitter.expression(expression.operand, 10)}?`;
  }
  if (expression.kind === 'RattleRange') {
    const range = sliceExpression(emitter, expression);
    return parent ? `(${range})` : range;
  }
  if (emitter.syntax.id === 'rattle' && expression.kind === 'Method') {
    if (!/^[A-Za-z_]\w*$/u.test(expression.name)) {
      throw new Error('Invalid Rattle field');
    }
    return `${emitter.expression(expression.receiver, 10)}.${expression.name}`;
  }
  if (expression.kind === 'RattleRepeat') {
    return borrowOperand(emitter, expression);
  }
  if (expression.kind === 'RattleRecord') {
    const record = recordText(emitter, expression);
    return parent && Math.floor(parent) !== 9 ? `(${record})` : record;
  }
  if (expression.kind === 'RattleLet') {
    return `let ${patternText(expression.pattern)} = ${emitter.expression(expression.value, 3)}`;
  }
  if (expression.kind === 'RattleMatches') {
    const { value, pattern, guard } = expression;
    const condition = guard ? ` if ${emitter.expression(guard)}` : '';
    return `matches!(${emitter.expression(value)}, ${patternText(pattern)}${condition})`;
  }
  if (expression.kind === 'RattleMatch') {
    return matchText(emitter, expression, parent);
  }
}

function rattleBlock(emitter, expression) {
  if (expression.do) {
    return `do ${closureBlock(emitter, expression.body)} finally ${closureBlock(emitter, expression.finalizer)}`;
  }
  const label = expression.label ? `'${expression.label}: ` : '';
  const qualifier = ['loop', 'unsafe', 'const', 'async', 'move']
    .filter((word) => expression[word])
    .map((word) => `${word} `)
    .join('');
  return (
    label +
    qualifier +
    [
      ...(expression.conditions ?? []).map(clauseText),
      closureBlock(emitter, expression.body),
    ].join(' ')
  );
}

function rattleFlow(emitter, expression, parent) {
  if (expression.kind === 'NamedArgument' && emitter.syntax.id === 'rattle') {
    return `${expression.name} = ${emitter.expression(expression.value)}`;
  }
  if (expression.kind === 'RattleAttributed') {
    return `${expression.attributes} ${emitter.expression(expression.value, parent)}`;
  }
  if (expression.kind === 'RattleJump' || expression.kind === 'RattleUpdate') {
    const update =
      expression.kind === 'RattleJump'
        ? jumpText(emitter, expression)
        : closureValue(emitter, expression);
    return parent > 0 ? `(${update})` : update;
  }
  if (expression.kind === 'RattleBlock') {
    // A block at the start of a statement can end it before an operator.
    const block = rattleBlock(emitter, expression);
    return parent && Math.floor(parent) !== 9 ? `(${block})` : block;
  }
  if (expression.kind === 'RattleIfValue') {
    const test = emitter.expression(expression.test);
    const then = closureBlock(emitter, expression.then);
    const other = expression.otherwise
      ? ` else ${closureValue(emitter, expression.otherwise)}`
      : '';
    const value = `if ${test} ${then}${other}`;
    return parent > 0 ? `(${value})` : value;
  }
}

function nativeToken(parser) {
  if (parser.peek().type === 'macroTree') {
    return macroInvocation(parser.next().value);
  }
  if (['bytes', 'cString'].includes(parser.peek().type)) {
    return byteValue(parser.next());
  }
}

function nativeArray(expression) {
  return (
    ['ArrayLiteral', 'NewArray'].includes(expression.kind) &&
    (expression.rattleFixed ||
      expression.closingComments ||
      expression.fill?.leadingComments ||
      expression.elements?.some((item) => item.leadingComments))
  );
}

function rattleExpression(emitter, expression, parent) {
  const flow = rattleFlow(emitter, expression, parent);
  if (flow !== undefined) {
    return flow;
  }
  if (expression.kind === 'RattleInvocation' && expression.tokens) {
    return macroText(expression);
  }
  if (expression.kind === 'RattleBytes') {
    return byteLiteral(expression);
  }
  const aggregate = rattleAggregate(emitter, expression, parent);
  if (aggregate !== undefined) {
    return aggregate;
  }
  if (
    emitter.syntax.id === 'rattle' &&
    expression.kind === 'FunctionReference'
  ) {
    return expression.name;
  }
  if (expression.kind === 'Index' && expression.rattleIndex) {
    return `${emitter.expression(expression.array, 10)}[${emitter.expression(expression.index)}]`;
  }
  if (expression.kind === 'RattleClosure') {
    return writeClosure(emitter, expression, parent);
  }
  if (hasRattleNumberFormat(expression)) {
    return receiverNumber(expression, parent);
  }
  if (nativeArray(expression)) {
    return borrowOperand(emitter, expression);
  }
  return rattleCallOrValue(emitter, expression, parent);
}

function rattleCallOrValue(emitter, expression, parent) {
  if (expression.kind === 'RattleGenericCall') {
    return genericCall(emitter, expression);
  }
  if (expression.kind === 'RattleSlice') {
    return sliceExpression(emitter, expression);
  }
  if (
    [
      'RattleArrayCast',
      'RattleFunctionCast',
      'RattleNamedCast',
      'RattlePointerCast',
    ].includes(expression.kind)
  ) {
    return pointerCast(emitter, expression);
  }
  if (expression.kind === 'RattleInferredCast') {
    return `(${emitter.expression(expression.operand, 9)} as _)`;
  }
  if (expression.kind === 'RattleNumericCast') {
    return numericCast(emitter, expression);
  }

  if (expression.kind === 'RattleTuple') {
    return tupleText(
      expression.elements.map((item) => emitter.expression(item))
    );
  }
  if (expression.kind === 'RattleUnitLiteral') {
    return '()';
  }
  if (expression.kind === 'RattleMethodCall') {
    return rattleMethodCall(emitter, expression);
  }
  if (expression.kind === 'RattleProjection') {
    return projectedField(emitter, expression);
  }
  if (expression.kind === 'RattleDeref') {
    const value = `*${emitter.expression(expression.operand, 9)}`;
    return parent >= 10 ? `(${value})` : value;
  }
  if (expression.kind === 'RattleQualifiedValue') {
    return projectedText(emitter, expression);
  }
  if (expression.kind === 'RattleSliceCall') {
    const { elementType, method } = expression;
    if (![elementType, method].every((word) => /^[A-Za-z_]\w*$/u.test(word))) {
      throw new Error('Invalid Rattle slice call');
    }
    const args = expression.arguments.map((value) => emitter.expression(value));
    return `<[${elementType}]>::${method}(${args.join(', ')})`;
  }
}

// The writer of the owned spellings. It rewrites the values of the
// statements where ownership matters and leaves their layout to the shared
// emitter.
export const withOwnedTexts = (Base) =>
  class OwnedTextEmitter extends Base {
    program(program) {
      this.texts = builtTexts(program);
      this.textScope = mainScope;
      return super.program(program);
    }

    functionDefinition(item) {
      this.textScope = item.name;
      try {
        return super.functionDefinition(item);
      } finally {
        this.textScope = mainScope;
      }
    }

    isBuiltVariable(identifier) {
      return (
        this.texts?.variables.get(this.textScope)?.has(identifier) ?? false
      );
    }

    isBuilt(value) {
      return this.texts
        ? isBuiltText(
            value,
            this.texts.variables.get(this.textScope),
            this.texts.returning
          )
        : false;
    }

    // The value as an owned text. A built variable is copied unless the
    // statement gives it away; a borrowed value is converted.
    owned(value, { given = false, parameter = false } = {}) {
      if (value.kind === 'Text' && value.value === '') {
        return call('String::new', []);
      }
      if (parameter || !this.isBuilt(value)) {
        return call('String::from', [value]);
      }
      return value.kind === 'Index' || (value.kind === 'Name' && !given)
        ? call('.clone', [value])
        : value;
    }

    // The value where a `&str` is expected.
    borrowed(value) {
      return this.isBuilt(value)
        ? node('RustBorrow', { operand: value })
        : value;
    }

    statement(statement) {
      return writeRustStatement(this, statement, (value) =>
        super.statement(value)
      );
    }

    expression(expression, parent = 0) {
      const native = rattleExpression(this, expression, parent);
      if (native !== undefined) {
        return native;
      }
      if (expression.rustCharacter) {
        return `'\\u{${expression.value.codePointAt(0).toString(16)}}'`;
      }
      if (expression.kind === 'RustBorrow') {
        const value = `&${borrowQualifier(expression)}${borrowOperand(this, expression.operand)}`;
        return parent >= 10 ? `(${value})` : value;
      }
      return super.expression(expression, parent);
    }

    // `-> String` for a function that returns a built text.
    signature(item) {
      return super.signature(
        this.texts?.returning.has(item.name) && item.returnType === 'text'
          ? { ...item, returnType: 'source:String' }
          : item
      );
    }

    // `let mut text = text;` copies a parameter, which is borrowed, into a
    // variable of the same name.
    declaration(statement) {
      const { name: identifier, value } = statement;
      if (!value || !this.isBuiltVariable(identifier)) {
        return super.declaration(statement);
      }
      const parameter = value.kind === 'Name' && value.name === identifier;
      return super.declaration({
        ...statement,
        value: this.owned(value, { parameter }),
      });
    }

    // `result = result + text` appends to the owned text it already is.
    assignment(statement) {
      const { name: identifier, value } = statement;
      // Native Rattle bodies skip assignment lowering. The stored RHS of
      // x += y is y, and replacing x = x + y could select a different trait.
      if (this.syntax.preserveBorrows) {
        const operator = statement.operator ?? '=';
        if (!closureWrites.has(operator)) {
          invalid('unknown native assignment');
        }
        return `${this.variable(identifier)} ${operator} ${this.expression(value)}${this.terminator()}`;
      }
      if (!this.isBuiltVariable(identifier)) {
        return super.assignment(statement);
      }
      const [first, appended, ...rest] =
        value.kind === 'Interpolation' ? value.parts : [];
      if (
        appended &&
        rest.length === 0 &&
        first.kind === 'Name' &&
        first.name === identifier &&
        (appended.kind === 'Text' || appended.type === 'text') &&
        !mentions(appended, identifier)
      ) {
        const part = this.expression(this.borrowed(appended));
        return `${this.variable(identifier)}.push_str(${part})${this.terminator()}`;
      }
      return super.assignment({ ...statement, value: this.owned(value) });
    }

    returnStatement(statement) {
      const { value } = statement;
      if (value?.passing === 'clone') {
        return super.returnStatement({
          ...statement,
          value: call('.clone', [value]),
        });
      }
      return super.returnStatement(
        value && this.texts?.returning.has(this.textScope)
          ? { ...statement, value: this.owned(value, { given: true }) }
          : statement
      );
    }

    // A text parameter is a `&str`, so a built text is passed as `&text`:
    // to a function of the program, and to an operation of the common
    // library, which writes the text it is given.
    call(expression) {
      const library = expression.library === commonLibrary;
      const parameters = this.texts?.parameters.get(expression.callee);
      return super.call(
        library || parameters
          ? {
              ...expression,
              arguments: expression.arguments.map((value, index) => {
                if (library || parameters[index]?.type === 'text') {
                  return this.borrowed(value);
                }
                if (value.passing === 'reborrow') {
                  return value;
                }
                if (value.passing === 'mutable-reference') {
                  return node('RustBorrow', { operand: value, mutable: true });
                }
                // A Vec parameter takes ownership. Keep named vectors
                // available to the caller, including the next iteration.
                return value.kind === 'Name' &&
                  ['array', 'array<real>', 'array<text>'].includes(value.type)
                  ? call('.clone', [value])
                  : value;
              }),
            }
          : expression
      );
    }
  };

// The expression lexer combines &&. In prefix position that is two borrows.
function borrowedOperand(parser) {
  const qualified = parser.is('mut', 1) || parser.is('const', 1);
  const raw = qualified && parser.accept('raw');
  const pinned = qualified && !raw && parser.accept('pin');
  const mutable = parser.accept('mut');
  if ((raw || pinned) && !mutable) {
    parser.expect('const');
  }
  return node('RustBorrow', {
    operand: parser.unary(),
    ...(mutable && { mutable: true }),
    ...(raw && { raw: true }),
    ...(pinned && { pinned: true }),
  });
}

function borrowQualifier({ raw, pinned, mutable }) {
  if (pinned) {
    return mutable ? 'pin mut ' : 'pin const ';
  }
  if (raw) {
    return mutable ? 'raw mut ' : 'raw const ';
  }
  return mutable ? 'mut ' : '';
}

// `&text` and `&mut text` denote the value they borrow.
export const withBorrows = (Base) =>
  class BorrowParser extends Base {
    annotatedParameter() {
      const attributes = outerAttributes(this);
      const param = super.annotatedParameter();
      return attributes ? { ...param, attributes } : param;
    }

    expression() {
      const attributes = outerAttributes(this);
      const value = super.expression();
      return attributes
        ? node('RattleAttributed', { attributes, value })
        : value;
    }

    textLiteral(token) {
      return token.quote === "'"
        ? { ...text(token.value), rustCharacter: true }
        : super.textLiteral(token);
    }

    primary() {
      const literal = nativeToken(this);
      if (literal) {
        return literal;
      }
      if (this.syntax.preserveBorrows && this.accept('(')) {
        this.skipLineEnds();
        if (this.accept(')')) {
          return node('RattleUnitLiteral');
        }
        const first = this.expression();
        this.skipLineEnds();
        if (this.accept(')')) {
          return first;
        }
        this.expect(',');
        return node('RattleTuple', {
          elements: [first, ...this.elementList(')')],
        });
      }
      if (this.syntax.preserveBorrows && this.accept('*')) {
        return node('RattleDeref', { operand: this.postfix() });
      }
      if (
        this.syntax.preserveBorrows &&
        ['<', '::'].some((word) => this.is(word))
      ) {
        if (!directSliceCall(this)) {
          return projectedValue(this);
        }
        this.next();
        this.expect('[');
        const elementType = this.expectName();
        this.expect(']');
        this.expect('>');
        this.expect('::');
        const method = this.expectName();
        this.expect('(');
        return node('RattleSliceCall', {
          elementType,
          method,
          arguments: this.elementList(')'),
        });
      }
      if (this.syntax.preserveBorrows && this.accept('&&')) {
        return node('RustBorrow', { operand: borrowedOperand(this) });
      }
      if (this.accept('&')) {
        if (this.syntax.preserveBorrows) {
          return borrowedOperand(this);
        }
        this.accept('mut');
        return this.primary();
      }
      return super.primary();
    }
  };

const flatParts = (value) =>
  value.kind === 'Interpolation' ? value.parts : [value];

// The parts as one text. Unlike a print, which writes a single value as it
// is, a `format!` of a single value still makes a text of it.
function builtText(parts) {
  const merged = [];
  for (const part of parts.flatMap(flatParts)) {
    if (part.kind === 'Text' && merged.at(-1)?.kind === 'Text') {
      merged[merged.length - 1] = text(merged.at(-1).value + part.value);
    } else if (!(part.kind === 'Text' && part.value === '')) {
      merged.push(part);
    }
  }
  if (merged.length === 0) {
    return text('');
  }
  return merged.length === 1 && merged[0].kind === 'Text'
    ? merged[0]
    : node('Interpolation', { parts: merged });
}

function formattedText(current) {
  const values = current.arguments.filter(
    (value) => value.kind !== 'NamedArgument'
  );
  const named = current.arguments.filter(
    (value) => value.kind === 'NamedArgument'
  );
  const [format, ...rest] = values;
  if (format?.kind !== 'Text') {
    return current;
  }
  const parts = rustPrintParts(format.value, rest, named);
  return parts === undefined ? current : builtText(parts);
}

function ownedText(current) {
  if (current.type === 'source:String') {
    return current;
  }
  const { callee, arguments: values } = current;
  if (callee === 'format!') {
    return formattedText(current);
  }
  if (callee === 'String::new' && values.length === 0) {
    return text('');
  }
  if (callee === 'String::from' && values.length === 1) {
    return values[0];
  }
  if (callee === '.clone' && values.length === 1) {
    return values[0];
  }
  const cloned = /^(.+)\.clone$/u.exec(callee);
  return cloned && values.length === 0 ? name(cloned[1]) : current;
}

// Read the owned spellings of Rust as the texts they hold.
export function recognizeOwnedTexts(program, { from } = {}) {
  // A native formatter's push_str can mutate a receiver of any type.
  if (
    program.nativeRattle ||
    !from ||
    !['rust', 'rattle'].includes(splitVersion(from).id)
  ) {
    return program;
  }
  const callbacks = new Map(
    program.functions.map((item) => [item.name, item.parameters])
  );
  // Mark local clones before removing Rust ownership syntax. Call
  // arguments cloned by the writer must still read back as arguments.
  const marked = rewrite(program, (item) => {
    const call = item.value;
    if (
      item.kind === 'Declaration' &&
      call?.kind === 'Call' &&
      call.callee.endsWith('.clone') &&
      ownedText(call).kind === 'Name'
    ) {
      return { ...item, rustClone: true };
    }
    return item;
  });
  return rewrite(marked, (current) => {
    if (
      current.kind === 'Declaration' &&
      current.type?.startsWith('function<') &&
      current.value
    ) {
      return { ...current, value: callbackValue(current.value, callbacks) };
    }
    if (current.kind === 'Call') {
      const parameters = callbacks.get(current.callee);
      if (parameters?.some(({ type }) => type?.startsWith('function<'))) {
        return {
          ...current,
          arguments: current.arguments.map((value, i) =>
            parameters[i]?.type?.startsWith('function<')
              ? callbackValue(value, callbacks)
              : value
          ),
        };
      }
      return ownedText(current);
    }
    const appending =
      current.kind === 'Evaluate' && current.expression.kind === 'Call'
        ? /^(.+)\.push_str$/u.exec(current.expression.callee)
        : undefined;
    if (!appending || current.expression.arguments.length !== 1) {
      return current;
    }
    return node('Assignment', {
      name: appending[1],
      operator: '=',
      value: builtText([name(appending[1]), current.expression.arguments[0]]),
    });
  });
}

// Only a named function assigned or passed to an Rc<dyn Fn(...) -> ...>
// loses its ownership wrapper. Data retains the allocation.
function callbackValue(value, functions) {
  if (value.kind !== 'Call' || value.callee !== 'std::rc::Rc::new') {
    return value;
  }
  const [target] = value.arguments;
  return value.arguments.length === 1 &&
    target.kind === 'Name' &&
    functions.has(target.name)
    ? target
    : value;
}

// A Vec clone owns separate storage. Wait for the element type so even
// an empty list gets a valid fill without reading its first element.
export function lowerVectorClones(program, { from } = {}) {
  if (!from || !['rust', 'rattle'].includes(splitVersion(from).id)) {
    return program;
  }
  let variable;
  const copyIndex = () => {
    const used = usedNames(
      program,
      program.functions.flatMap((fn) => fn.parameters ?? [])
    );
    let index = 0;
    while (used.has(`copyindex${index}`)) {
      index++;
    }
    return `copyindex${index}`;
  };
  return rewrite(program, (current) => {
    if (
      current.kind !== 'Block' ||
      !current.statements.some((s) => s.rustClone)
    ) {
      return current;
    }
    const statements = [];
    for (const statement of current.statements) {
      statements.push(statement);
      if (!statement.rustClone) {
        continue;
      }
      delete statement.rustClone;
      const array = statement.value;
      const type = array.type;
      if (
        array.kind !== 'Name' ||
        array.name === statement.name ||
        !['array', 'array<text>', 'array<real>'].includes(type)
      ) {
        continue;
      }
      variable ??= copyIndex();
      const element = type === 'array' ? 'integer' : type.slice(6, -1);
      const length = node('Length', { array, type: 'integer' });
      const fill =
        element === 'text'
          ? node('Text', { value: '', type: element })
          : node('Number', { value: 0, type: element });
      statement.value = node('NewArray', { length, fill, type });
      statement.elementsAssigned = true;
      const index = node('Name', { name: variable, type: 'integer' });
      const store = node('IndexAssignment', {
        name: statement.name,
        index,
        value: node('Index', { array, index, type: element }),
        ...(element === 'integer' ? {} : { type: element }),
      });
      statements.push(
        inheritOrigin(
          node('CountingLoop', {
            variable,
            start: node('Number', { value: 0, type: 'integer' }),
            end: length,
            body: block([store]),
          }),
          statement
        )
      );
    }
    return { ...current, statements };
  });
}

function closureBlock(emitter, body) {
  const { lines, depth } = emitter;
  emitter.lines = [];
  emitter.depth++;
  try {
    emitter.body(body);
    return ['{', ...emitter.lines, `${emitter.unit.repeat(depth)}}`].join('\n');
  } finally {
    emitter.lines = lines;
    emitter.depth = depth;
  }
}

function closureValue(emitter, body) {
  if (body.kind === 'Block') {
    return closureBlock(emitter, body);
  }
  if (body.kind === 'RattleUpdate') {
    if (!closureWrites.has(body.operator)) {
      invalid('unknown closure assignment');
    }
    return `${emitter.expression(body.target)} ${body.operator} ${emitter.expression(body.value)}`;
  }
  return emitter.expression(body);
}

function writeClosure(emitter, expression, parent) {
  const text = [
    (expression.async ? 'async ' : '') + closureSignature(expression),
    ...(expression.conditions ?? []).map(clauseText),
    closureValue(emitter, expression.body),
  ].join(' ');
  return parent ? `(${text})` : text;
}
