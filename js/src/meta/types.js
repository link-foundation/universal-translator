import { runtimeOperation, runtimeOperations } from './runtime-operations.js';
import { librarySource, resolveLibraryExpression } from './library-members.js';
import { splitVersion } from './language-id.js';
// Type inference for the meta language. Statically typed targets need a
// type for every variable, parameter and result; untyped sources do not
// write them down, so the types are derived from literals, operators,
// declarations and call sites. Meta types: integer, real, text, boolean,
// nothing, and fixed-length arrays of integers or reals. A variable that
// is given a real after an integer start is a real variable.

import { functionSignature, inferCallables } from './callables.js';
import { updateBeforeContinue } from './loop-control.js';
import { ioOperations, systemRustTypes } from './io.js';
import { name, node, numberType, offset, rewrite, walk } from './tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import {
  bindType,
  collectionResult,
  learnCollectionElement,
} from './collections.js';

const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
  'and',
  'or',
]);

// Kinds whose type does not depend on their parts.
const fixedTypes = new Map([
  ...[...ioOperations].map(([kind, { result }]) => [kind, result]),
  ['Text', 'text'],
  ['RegexLiteral', 'object'],
  ['RegexTest', 'boolean'],
  ['Interpolation', 'text'],
  ['CppCharacterConcat', 'text'],
  ['Boolean', 'boolean'],
  ['Length', 'integer'],
  ['ProcessArguments', 'array<text>'],
  ['SetLiteral', 'set<text>'],
  ['Null', 'object'],
  ['SqlBinary', 'object'],
  ['SqlUnary', 'object'],
  ['SqlBetween', 'object'],
  ['SqlIn', 'object'],
  ['SqlTruth', 'boolean'],
  ['RecordConstruction', 'record-type'],
  ['ObjectConstruction', 'class-instance'],
  ['ObjectSelf', 'class-instance'],
]);

function pythonTextProduct(operator, left, right, language) {
  return (
    language &&
    splitVersion(language).id === 'python' &&
    operator === 'multiply' &&
    ((left === 'text' && ['integer', 'boolean'].includes(right)) ||
      (right === 'text' && ['integer', 'boolean'].includes(left)))
  );
}

function binaryType(expression, scope, signatures) {
  if (expression.operator === 'concatenate') {
    return 'text';
  }
  if (comparisons.has(expression.operator)) {
    return 'boolean';
  }
  const left = expressionType(expression.left, scope, signatures);
  const right = expressionType(expression.right, scope, signatures);
  if (expression.operator === 'add' && (left === 'text' || right === 'text')) {
    return 'text';
  }
  if (
    pythonTextProduct(
      expression.operator,
      left,
      right,
      signatures.memberLanguage
    )
  ) {
    return 'text';
  }
  return expression.operator === 'realDivide' ||
    (expression.operator === 'power' &&
      (expression.right.kind !== 'Number' || expression.right.value < 0)) ||
    left === 'real' ||
    right === 'real'
    ? 'real'
    : 'integer';
}

const dependentTypes = {
  ArrayLiteral(expression, scope, signatures) {
    const { elements, type } = expression;
    if (
      type === 'array<real>' ||
      elements.some(
        (item) => expressionType(item, scope, signatures) === 'real'
      )
    ) {
      return 'array<real>';
    }
    return type === 'array<text>' ||
      (elements.length > 0 &&
        elements.every(
          (item) => expressionType(item, scope, signatures) === 'text'
        ))
      ? 'array<text>'
      : 'array';
  },
  NewArray(expression, scope, signatures) {
    const fill = expressionType(expression.fill, scope, signatures);
    if (expression.type === 'array<real>' || fill === 'real') {
      return 'array<real>';
    }
    return expression.type === 'array<text>' || fill === 'text'
      ? 'array<text>'
      : 'array';
  },
  Invoke: (expression) =>
    functionSignature(expression.target.type)?.result ?? expression.type,
  FunctionReference: (expression) => expression.type,
  Lambda: (expression) => expression.type,
  BlockLambda: (expression) => expression.type,
  RecordFieldRead: (expression) => expression.type,
  ObjectFieldRead: (expression, _scope, signatures) =>
    signatures.get(`.field.${expression.property}`)?.returnType,
  MethodCall: (expression, _scope, signatures) =>
    signatures.get(`.method.${expression.property}`)?.returnType,

  AbsoluteValue: (expression, scope, signatures) =>
    expressionType(expression.arguments[0], scope, signatures),
  AssignmentExpression: (expression, scope, signatures) =>
    expressionType(expression.value, scope, signatures),
  ExpressionSequence: (expression, scope, signatures) =>
    expressionType(expression.value, scope, signatures),
  Index: (expression, scope, signatures) => {
    const owner = expressionType(expression.array, scope, signatures);
    return owner === 'text' && !signatures.nativeByteText
      ? 'text'
      : (/^(?:array|sequence|set)<(.+)>$/u.exec(owner)?.[1] ?? 'integer');
  },
  Update: (expression, scope, signatures) =>
    expressionType(expression.operand, scope, signatures) ?? 'integer',
  SetInsert: (expression, scope, signatures) =>
    expressionType(expression.collection, scope, signatures),
  Query(expression, scope, signatures) {
    const local = queryScope(expression, scope, signatures);
    const element =
      expressionType(expression.projection, local, signatures) ?? 'object';
    return `${expression.eager ? 'array' : 'sequence'}<${element}>`;
  },
};

function expressionType(expression, scope, signatures) {
  if (runtimeOperations[expression.kind]) {
    return runtimeOperations[expression.kind].result;
  }
  if (fixedTypes.has(expression.kind)) {
    return fixedTypes.get(expression.kind);
  }
  if (dependentTypes[expression.kind]) {
    return dependentTypes[expression.kind](expression, scope, signatures);
  }
  switch (expression.kind) {
    case 'Number':
      return numberType(expression);
    case 'Name':
      return scope.get(expression.name);
    case 'Question':
      return ['source', 'documentation'].includes(expression.aspect)
        ? 'text'
        : undefined;
    case 'Unary':
      if (expression.operator === 'not') {
        return 'boolean';
      }
      return expressionType(expression.operand, scope, signatures) === 'real'
        ? 'real'
        : 'integer';
    case 'Binary':
      return binaryType(expression, scope, signatures);
    case 'Call':
      return signatures.get(expression.callee)?.returnType;
    case 'CollectionCall':
      return collectionResult(expression, scope);
    default:
      return undefined;
  }
}

function queryScope(expression, scope, signatures) {
  const source = expressionType(expression.source, scope, signatures);
  const element = /^(?:array|sequence)<(.+)>$/u.exec(source)?.[1];
  return bindType(
    new Map(scope),
    expression.variable,
    element ?? (source === 'array' ? 'integer' : 'object')
  );
}

function resolveArrayParameter(expression, scope, signatures) {
  // MATLAB parameters have no declared type. Once the caller supplies a
  // vector, parentheses on that local binding denote one-based indexing.
  if (
    signatures.memberLanguage === 'matlab' &&
    expression.kind === 'Call' &&
    expression.arguments.length === 1 &&
    scope.get(expression.callee)?.startsWith('array')
  ) {
    return inheritOrigin(
      node('Index', {
        array: name(expression.callee),
        index: offset(expression.arguments[0], -1),
      }),
      expression
    );
  }
  return expression;
}

function refineArrayArguments(current, signatures) {
  if (current.kind === 'Call' && signatures.has(current.callee)) {
    const { parameters } = signatures.get(current.callee);
    current.arguments = current.arguments.map((argument, index) =>
      ['array<real>', 'array<text>'].includes(parameters[index])
        ? stored(argument, parameters[index])
        : argument
    );
  }
}

// A division with a real operand is a true division (C's `7.0 / 2`).
function annotate(expression, scope, signatures) {
  expression = resolveArrayParameter(expression, scope, signatures);
  let local =
    expression.kind === 'Query'
      ? queryScope(expression, scope, signatures)
      : scope;
  if (expression.kind === 'Lambda' || expression.kind === 'BlockLambda') {
    local = new Map(scope);
    local.reals = scope.reals;
    const signature = functionSignature(expression.type);
    expression.parameters.forEach((parameter, index) => {
      bindType(local, parameter, signature?.parameters[index]);
    });
    if (expression.kind === 'BlockLambda') {
      return inheritOrigin(
        {
          ...expression,
          body: typeBlock(expression.body, local, signatures, []),
        },
        expression
      );
    }
  }
  const child = (value, context) =>
    Array.isArray(value)
      ? value.map((item) => child(item, context))
      : value?.kind
        ? annotate(value, context, signatures)
        : value;
  let current = inheritOrigin(
    Object.fromEntries(
      Object.entries(expression).map(([key, value]) => [
        key,
        child(value, key === 'source' ? scope : local),
      ])
    ),
    expression
  );
  current = inheritOrigin(
    resolveLibraryExpression(
      current,
      signatures.memberLanguage,
      (value) => value.type ?? expressionType(value, scope, signatures),
      (word) => scope.has(word) || signatures.has(word),
      signatures.librarySource
    ),
    current
  );
  refineArrayArguments(current, signatures);
  const type = expressionType(current, scope, signatures);
  const slashDivision = current.slashDivision;
  if (slashDivision) {
    current = inheritOrigin({ ...current }, current);
    delete current.slashDivision;
  }
  const operator =
    current.kind === 'Binary' &&
    (current.operator === 'divide' ||
      (current.operator === 'floorDivide' && slashDivision)) &&
    type === 'real'
      ? 'realDivide'
      : current.operator;
  if (!type) {
    return current;
  }
  if (type === 'array<real>' && current.kind === 'ArrayLiteral') {
    current.elements = current.elements.map((item) => stored(item, 'real'));
  }
  return inheritOrigin(
    operator ? { ...current, operator, type } : { ...current, type },
    current
  );
}

// A name or call used as a range bound can acquire a real type only after
// the caller supplies its arguments. Restore the comparison and unit update
// before typing the loop body so that reads see the actual counter type.
function realCounter(loop) {
  const { variable, start, end, inclusive } = loop;
  const counter = () => name(variable);
  const update = () =>
    node('Assignment', {
      name: variable,
      operator: '=',
      value: node('Binary', {
        operator: 'add',
        left: counter(),
        right: node('Number', { value: 1 }),
      }),
    });
  const body = rewrite(loop.body, (item) => item);
  updateBeforeContinue(body, update);
  if (body.statements.at(-1)?.kind !== 'LoopControl') {
    body.statements.push(update());
  }
  const condition = node('Binary', {
    operator: inclusive ? 'lessOrEqual' : 'less',
    left: counter(),
    right: inclusive ? offset(end, -1) : end,
  });
  return [
    inheritOrigin(
      node('Declaration', { name: variable, value: start, mutable: true }),
      loop
    ),
    inheritOrigin(node('While', { condition, body }), loop),
  ];
}

function typeBlock(body, scope, signatures, returns) {
  const local = new Map(scope);
  local.reals = scope.reals;
  const statements = [];
  for (const statement of body.statements) {
    if (
      statement.kind === 'CountingLoop' &&
      !statement.step &&
      [statement.start, statement.end].some(
        (bound) => expressionType(bound, local, signatures) === 'real'
      )
    ) {
      for (const part of realCounter(statement)) {
        statements.push(typeStatement(part, local, signatures, returns));
      }
    } else {
      statements.push(typeStatement(statement, local, signatures, returns));
    }
  }
  const typed = inheritOrigin({ ...body, statements }, body);
  inferAppends(body, typed, scope.reals);
  return typed;
}

// Empty literals carry no element evidence. Feed a consistent append
// sort back into the next inference pass, including writes inside loops.
function inferAppends(body, typed, reals) {
  const candidates = new Map();
  for (const { kind, name, type, value } of body.statements) {
    if (
      kind === 'Declaration' &&
      !type &&
      value?.kind === 'ArrayLiteral' &&
      !value.elements.length &&
      !reals.declared.has(name)
    ) {
      candidates.set(name, new Set());
    }
  }
  if (!candidates.size) {
    return;
  }
  walk(typed, (item) => {
    if (item.kind === 'Assignment') {
      candidates.delete(item.name);
    }
    if (item.kind === 'ArrayAppend' && item.array.kind === 'Name') {
      // Reading the same list cannot provide independent evidence of
      // the element type. The initial inference pass assumes integers.
      if (
        item.value.kind === 'Index' &&
        item.value.array.kind === 'Name' &&
        item.value.array.name === item.array.name
      ) {
        return;
      }
      candidates.get(item.array.name)?.add(item.value.type);
    }
  });
  for (const [name, types] of candidates) {
    if (types.size === 1 && types.has('text')) {
      reals.promoted.set(name, 'array<text>');
    } else if (
      types.has('real') &&
      [...types].every((type) => type === 'integer' || type === 'real')
    ) {
      reals.promoted.set(name, 'array<real>');
    }
  }
}

// An integer literal stored in a real variable is a real literal (0 is 0.0).
function stored(value, type) {
  if (type === 'real' && value?.kind === 'Number' && value.type === 'integer') {
    return inheritOrigin({ ...value, type: 'real' }, value);
  }
  if (
    type === 'array<text>' &&
    value?.kind === 'ArrayLiteral' &&
    !value.elements.length
  ) {
    return inheritOrigin({ ...value, type }, value);
  }
  if (type === 'array<real>' && value?.kind === 'ArrayLiteral') {
    return inheritOrigin(
      {
        ...value,
        type,
        elements: value.elements.map((item) => stored(item, 'real')),
      },
      value
    );
  }
  if (type === 'array<real>' && value?.kind === 'NewArray') {
    return inheritOrigin(
      { ...value, type, fill: stored(value.fill, 'real') },
      value
    );
  }
  return value;
}

function declare(statement, value, type, context) {
  bindType(context.scope, statement.name, type);
  return { ...statement, type, value: stored(value, type) };
}

// A Rust iterator stays lazy outside the for loop. Here the loop visits
// each numeric element by value, just like `for &item in &values`.
function iterationSource(value, { signatures, scope }) {
  if (
    value.kind !== 'Call' ||
    value.callee !== '.copied' ||
    value.arguments.length !== 1 ||
    !signatures.memberLanguage ||
    splitVersion(signatures.memberLanguage).id !== 'rust'
  ) {
    return value;
  }
  const [iter] = value.arguments;
  if (
    iter.kind !== 'Call' ||
    iter.arguments.length ||
    !iter.callee.endsWith('.iter')
  ) {
    return value;
  }
  const receiver = iter.callee.slice(0, -5);
  return ['array', 'array<real>'].includes(scope.get(receiver))
    ? inheritOrigin(name(receiver), value)
    : value;
}

// One small typing rule per statement kind. `context` holds the variable
// scope, the function signatures and the types of the returned values.
const statementTypers = {
  Declaration(statement, context) {
    const value = context.typed(statement.value);
    const type =
      statement.type === 'array' &&
      ['array<real>', 'array<text>'].includes(value?.type)
        ? value.type
        : (known(statement.type) ?? value?.type ?? 'integer');
    const promoted = context.reals.declared.has(statement.name)
      ? undefined
      : context.reals.promoted.get(statement.name);
    return declare(statement, value, promoted ?? type, context);
  },
  Assignment(statement, context) {
    const value = context.typed(statement.value);
    const type = context.scope.get(statement.name);
    if (value?.type === 'real' && type === 'integer') {
      context.reals.promoted.set(statement.name, 'real');
    } else if (value?.type === 'array<real>' && type === 'array') {
      context.reals.promoted.set(statement.name, 'array<real>');
    }
    return { ...statement, value: stored(value, type) };
  },
  IndexAssignment(statement, context) {
    const type = context.scope.get(statement.name);
    const value = context.typed(statement.value);
    const real = type === 'array<real>';
    if (type === 'array' && value.type === 'real') {
      context.reals.promoted.set(statement.name, 'array<real>');
    }
    return {
      ...statement,
      ...(real ? { type: 'real' } : {}),
      ...(type === 'array<text>' ? { type: 'text' } : {}),
      index: context.typed(statement.index),
      value: stored(value, real ? 'real' : undefined),
    };
  },
  RecordFieldWrite: (statement, context) => ({
    ...statement,
    object: context.typed(statement.object),
    value: context.typed(statement.value),
  }),
  ObjectFieldWrite: (statement, context) => ({
    ...statement,
    object: context.typed(statement.object),
    value: context.typed(statement.value),
  }),
  ArrayAppend: (statement, context) => ({
    ...statement,
    array: context.typed(statement.array),
    value: context.typed(statement.value),
  }),
  Print: (statement, context) => ({
    ...statement,
    value: context.typed(statement.value),
  }),
  PrintError: (statement, context) => ({
    ...statement,
    value: context.typed(statement.value),
  }),
  Evaluate(statement, context) {
    const expression = context.typed(statement.expression);
    learnCollectionElement(expression, context.scope);
    return { ...statement, expression };
  },
  Throw: (statement, context) => ({
    ...statement,
    value: context.typed(statement.value),
  }),
  Try(statement, context) {
    return {
      ...statement,
      body: context.block(statement.body),
      handlers: statement.handlers.map((handler) => {
        const inner = new Map(context.scope);
        inner.reals = context.reals;
        if (handler.name) {
          bindType(inner, handler.name, handler.type ?? 'integer');
        }
        return {
          ...handler,
          body: typeBlock(
            handler.body,
            inner,
            context.signatures,
            context.returns
          ),
        };
      }),
      success: statement.success && context.block(statement.success),
      finalizer: statement.finalizer && context.block(statement.finalizer),
    };
  },
  Return(statement, context) {
    const value = context.typed(statement.value);
    // A direct self-call contributes no independent type information.
    if (value?.kind !== 'Call' || value.callee !== context.returns.owner) {
      context.returns.push(value?.type ?? 'nothing');
    }
    return { ...statement, value };
  },
  If(statement, context) {
    const { otherwise } = statement;
    return {
      ...statement,
      condition: context.typed(statement.condition),
      then: context.block(statement.then),
      otherwise:
        otherwise &&
        (otherwise.kind === 'If'
          ? typeStatement(
              otherwise,
              context.scope,
              context.signatures,
              context.returns
            )
          : context.block(otherwise)),
    };
  },
  While: (statement, context) => ({
    ...statement,
    condition: context.typed(statement.condition),
    body: context.block(statement.body),
  }),
  ForEach(statement, context) {
    const inner = new Map(context.scope);
    inner.reals = context.reals;
    const value = context.typed(iterationSource(statement.array, context));
    const array =
      value.type === 'text' && !context.signatures.nativeByteText
        ? runtimeOperation('TextCharacters', [value])
        : value;
    const type =
      /^(?:array|sequence|set)<(.+)>$/u.exec(array.type)?.[1] ?? 'integer';
    bindType(inner, statement.variable, type);
    return {
      ...statement,
      type,
      array,
      body: typeBlock(
        statement.body,
        inner,
        context.signatures,
        context.returns
      ),
    };
  },
  CountingLoop(statement, context) {
    const inner = new Map(context.scope);
    inner.reals = context.reals;
    bindType(inner, statement.variable, 'integer');
    const loop = {
      ...statement,
      start: context.typed(statement.start),
      end: context.typed(statement.end),
      ...(statement.step && { step: context.typed(statement.step) }),
      body: typeBlock(
        statement.body,
        inner,
        context.signatures,
        context.returns
      ),
    };
    delete loop.inclusive;
    return loop;
  },
};

function typeStatement(statement, scope, signatures, returns) {
  const typer = statementTypers[statement.kind];
  if (!typer) {
    return statement;
  }
  return inheritOrigin(
    typer(statement, {
      scope,
      reals: scope.reals,
      signatures,
      returns,
      typed: (expression) =>
        expression && annotate(expression, scope, signatures),
      block: (body) => typeBlock(body, scope, signatures, returns),
    }),
    statement
  );
}

function known(type) {
  return type || undefined;
}

// A wrapper may initially forward provisional integer parameters before
// its own caller supplies a boolean, text or a vector. Empty literals start as arrays.
// Explicit parameter declarations still take precedence over this inference.
const mergeArgumentType = (previous, next) =>
  (previous === 'array' && ['array<real>', 'array<text>'].includes(next)) ||
  (previous === 'integer' &&
    ([
      'real',
      'boolean',
      'text',
      'array',
      'array<real>',
      'array<text>',
    ].includes(next) ||
      systemRustTypes.has(next)))
    ? next
    : (previous ?? next);

function callSiteTypes(program, signatures) {
  const found = new Map();
  // A named callback may have no direct calls. Its signature still carries
  // the argument types inferred where the receiving routine invokes it.
  const record = (callee, args, typeOf) => {
    if (!args || !signatures.has(callee)) {
      return;
    }
    const types = found.get(callee) ?? [];
    args.forEach((argument, index) => {
      types[index] = mergeArgumentType(types[index], typeOf(argument));
    });
    found.set(callee, types);
  };
  rewrite(program, (current) => {
    if (current.kind === 'Call') {
      record(current.callee, current.arguments, (arg) => arg.type);
    } else if (current.kind === 'FunctionReference') {
      record(
        current.name,
        functionSignature(current.type)?.parameters,
        (type) => type
      );
    }
    return current;
  });
  return found;
}

// Explicit and shadowed names cannot be promoted by name across the body.
function declaredNames(body) {
  const names = new Set();
  const seen = new Set();
  walk(body, (current) => {
    if (current.kind === 'Declaration') {
      if (known(current.type) || seen.has(current.name)) {
        names.add(current.name);
      }
      seen.add(current.name);
    }
  });
  return names;
}

// The result type of a function: the declared one, otherwise the type of
// its returned values, a real where one of them is real.
function returnType(signature, returns) {
  if (signature.declared) {
    return signature.declared;
  }
  const values = returns.filter((type) => type && type !== 'nothing');
  if (values.includes('real')) {
    return 'real';
  }
  return values[0] ?? signature.returnType;
}

// Without a declaration or caller, array writes and regex tests still
// constrain a parameter. Check them before falling back to integer.
function inferOperandParameters(functions, signatures) {
  for (const fn of functions) {
    const signature = signatures.get(fn.name);
    const inferred = new Map();
    const subjects = new Set();
    if (
      !signature.parameters.some(
        (type, i) =>
          !signature.declaredParameters[i] && (!type || type === 'integer')
      )
    ) {
      continue;
    }
    // An untyped forwarding call supplies a provisional integer, even if
    // the called function writes through the parameter as an array.
    walk(fn.body, (item) => {
      if (item.kind === 'RegexTest' && item.arguments[1]?.kind === 'Name') {
        subjects.add(item.arguments[1].name);
      } else if (item.kind === 'IndexAssignment') {
        const type = item.value.type;
        inferred.set(
          item.name,
          ['real', 'text'].includes(type) ? `array<${type}>` : 'array'
        );
      } else if (item.kind === 'Call') {
        const types = signatures.get(item.callee)?.parameters;
        item.arguments.forEach((arg, i) => {
          const type = types?.[i];
          if (arg.kind === 'Name' && type?.startsWith('array')) {
            inferred.set(arg.name, type);
          }
        });
      }
    });
    if (!inferred.size && !subjects.size) {
      continue;
    }
    const locals = declaredNames(fn.body);
    fn.parameters.forEach(({ name }, i) => {
      if (signature.declaredParameters[i] || locals.has(name)) {
        return;
      }
      if (inferred.has(name)) {
        signature.parameters[i] = mergeArgumentType(
          signature.parameters[i],
          inferred.get(name)
        );
      } else if (subjects.has(name)) {
        signature.parameters[i] ??= 'text';
      }
    });
  }
}

export function inferTypes({
  nativeByteText,
  memberLanguage,
  nativeRattle,
  ...input
}) {
  // Rattle's function items and pointers carry native, distinct types.
  // Portable callable inference would wrap both as reference-counted closures.
  const program = nativeRattle
    ? input
    : inferCallables(input, memberLanguage === 'ada');
  const signatures = new Map(
    program.functions.map((item) => [
      item.name,
      {
        declaredParameters: item.parameters.map((parameter) =>
          known(parameter.type)
        ),
        parameters: item.parameters.map((parameter) => known(parameter.type)),
        returnType: known(item.returnType),
      },
    ])
  );
  signatures.nativeByteText = nativeByteText;
  signatures.memberLanguage = memberLanguage;
  signatures.librarySource = librarySource(program, memberLanguage);
  // The variables of each function that are given a real.
  const promoted = new Map();
  const reals = (owner, body) => {
    if (!promoted.has(owner)) {
      const found = { promoted: new Map(), declared: declaredNames(body) };
      promoted.set(owner, found);
    }
    return promoted.get(owner);
  };
  for (const item of program.functions) {
    signatures.get(item.name).declared = known(item.returnType);
  }
  let current = program;
  const classes = new Map(
    (program.definitions ?? [])
      .filter(({ kind }) => kind === 'ClassDefinition')
      .map((definition) => [definition.name, definition])
  );
  // Revisit the source until the bodies see the final signatures. Arguments
  // travel down the call chain and results can travel back one edge per pass.
  // Bound recursive types that grow on every pass (e.g. nested sequences).
  const limit = program.functions.reduce(
    (total, item) => total + 2 + 3 * item.parameters.length,
    4 + 2 * classes.size
  );
  let previous;
  let stable = false;
  for (let round = 0; round < limit; round += 1) {
    if (classes.size) {
      current = typeClasses(program, current, classes, signatures, reals);
    }
    const functions = program.functions.map((item) => {
      const signature = signatures.get(item.name);
      const scope = new Map();
      item.parameters.forEach((parameter, index) => {
        bindType(
          scope,
          parameter.name,
          signature.parameters[index] ?? 'integer'
        );
      });
      scope.reals = reals(`function ${item.name}`, item.body);
      const returns = [];
      returns.owner = item.name;
      const body = typeBlock(item.body, scope, signatures, returns);
      signature.returnType = returnType(signature, returns);
      return inheritOrigin({ ...item, body }, item);
    });
    const top = new Map();
    for (const { name, type } of program.mainParameters ?? []) {
      bindType(top, name, type);
    }
    top.reals = reals('main', program.main);
    const main = typeBlock(program.main, top, signatures, []);
    current = { ...current, functions, main };
    const sites = callSiteTypes(current, signatures);
    for (const [callee, types] of sites) {
      const signature = signatures.get(callee);
      signature.parameters = signature.parameters.map(
        (type, index) =>
          signature.declaredParameters[index] ??
          mergeArgumentType(type, types[index])
      );
    }
    inferOperandParameters(functions, signatures);
    // Field inference also reads expressions from the preceding typed body.
    const state = JSON.stringify([
      Array.from(signatures, ([name, info]) => [
        name,
        info.parameters,
        info.returnType,
      ]),
      Array.from(promoted.values(), (owner) => [...owner.promoted]),
    ]);
    if (state === previous && (!classes.size || stable)) {
      break;
    }
    stable = state === previous;
    previous = state;
  }
  return {
    ...current,
    functions: current.functions.map((item) => {
      const signature = signatures.get(item.name);
      return inheritOrigin(
        {
          ...item,
          returnType: signature.returnType ?? 'nothing',
          parameters: item.parameters.map((parameter, index) => ({
            ...parameter,
            type: signature.parameters[index] ?? 'integer',
          })),
        },
        item
      );
    }),
  };
}

// A dynamically dispatched member has a single static sort only when the
// observed implementations agree. Keep the receiver and dispatch intact.
function typeClasses(program, current, classes, signatures, reals) {
  const fields = new Map();
  const methods = new Map();
  const observe = (types, name, type) => {
    if (type) {
      types.set(
        name,
        types.has(name) && types.get(name) !== type ? 'object' : type
      );
    }
  };
  walk(current, (item) => {
    if (item.kind === 'ObjectConstruction') {
      const definition = classes.get(item.className);
      for (const field of definition?.fields ?? []) {
        const index = definition.parameters.indexOf(field.parameter);
        const value = item.arguments[index];
        const type =
          value && (value.type ?? expressionType(value, new Map(), signatures));
        observe(fields, field.name, type);
      }
    }
    if (item.kind === 'ObjectFieldWrite') {
      observe(fields, item.property, item.value.type);
    }
  });
  for (const [name, type] of fields) {
    signatures.set(`.field.${name}`, { returnType: type });
  }
  const definitions = program.definitions.map((definition) => {
    if (definition.kind !== 'ClassDefinition') {
      return definition;
    }
    const typed = definition.methods.map((item) => {
      const scope = new Map(
        item.parameters.map(({ name, type }) => [name, type ?? 'integer'])
      );
      scope.reals = reals(`method ${definition.name}.${item.name}`, item.body);
      const returns = [];
      const body = typeBlock(item.body, scope, signatures, returns);
      for (const type of returns.length ? returns : ['nothing']) {
        observe(methods, item.name, type);
      }
      return inheritOrigin({ ...item, body }, item);
    });
    return inheritOrigin({ ...definition, methods: typed }, definition);
  });
  for (const [name, type] of methods) {
    signatures.set(`.method.${name}`, { returnType: type });
  }
  return { ...current, definitions };
}
