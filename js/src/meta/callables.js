// Callable signatures are structural, so parameters and results can themselves
// be functions. The semicolon separates the parameter list from the result.
import { node, numberType, rewrite, walk } from './tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

export function functionType(parameters, result) {
  return `function<${parameters.join(',')};${result}>`;
}

export function functionSignature(type) {
  if (!type?.startsWith('function<') || !type.endsWith('>')) {
    return undefined;
  }
  const parameters = [];
  let depth = 0;
  let start = 'function<'.length;
  for (let index = start; index < type.length - 1; index += 1) {
    const character = type[index];
    if (depth === 0 && character === ';') {
      if (index > start) {
        parameters.push(type.slice(start, index));
      }
      return { parameters, result: type.slice(index + 1, -1) };
    }
    if (depth === 0 && character === ',') {
      parameters.push(type.slice(start, index));
      start = index + 1;
    }
    depth += character === '<' ? 1 : character === '>' ? -1 : 0;
  }
  return undefined;
}

const lambdaKinds = new Set(['Lambda', 'BlockLambda']);

// The old direct-call form of a top-level arrow remains a named function.
// An arrow that closes over a file binding must execute in the main scope,
// at the point where it was declared.
export function lexicalArrows(items) {
  const values = new Set(
    items.filter((item) => item.kind === 'Declaration').map((item) => item.name)
  );
  for (const item of items) {
    if (item.arrow) {
      values.add(item.name);
    }
  }
  // Propagate lexical dependencies between arrows, without moving arrows
  // used solely as ordinary functions.
  const fixed = new Set(
    items.filter((item) => !item.arrow).map((item) => item.name)
  );
  const dependencies = (item) => {
    let usesValue = false;
    const local = new Set(item.parameters.map(({ name }) => name));
    walk(item.body, (part) => {
      const name = part.kind === 'Name' ? part.name : part.callee;
      if (
        values.has(name) &&
        !local.has(name) &&
        (fixed.has(name) || part.kind === 'Name')
      ) {
        usesValue = true;
      }
    });
    return usesValue;
  };
  let changed;
  do {
    changed = false;
    for (const item of items) {
      if (item.arrow && !fixed.has(item.name) && dependencies(item)) {
        fixed.add(item.name);
        changed = true;
      }
    }
  } while (changed);
  return items.map((item) => {
    if (!item.arrow) {
      return item;
    }
    const { arrow, ...plain } = item;
    return inheritOrigin(
      fixed.has(item.name)
        ? localFunction(plain, arrow === 'expression')
        : plain,
      item
    );
  });
}

function localFunction(item, expressionBody = false) {
  const hints = item.parameters.map(({ type }) => type ?? '');
  return node('Declaration', {
    name: item.name,
    value: node(expressionBody ? 'Lambda' : 'BlockLambda', {
      parameters: item.parameters.map(({ name }) => name),
      ...(hints.some(Boolean) ? { parameterTypes: hints } : {}),
      ...(item.returnType ? { returnType: item.returnType } : {}),
      body: expressionBody ? item.body.statements[0].value : item.body,
    }),
  });
}

const scalarTypes = {
  Text: 'text',
  Interpolation: 'text',
  Boolean: 'boolean',
  Length: 'integer',
  ProcessArguments: 'array<text>',
  Null: 'object',
  RecordConstruction: 'record-type',
  SetLiteral: 'set<text>',
};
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

// A slot is a type variable. Calls connect argument slots to parameter slots,
// and return statements connect the callee's result to the returned value.
// Keeping those connections lets information travel in either direction,
// including from a call to a closure returned by another call.
const slot = (shape) => ({ shape });
function root(value) {
  while (value.parent) {
    value = value.parent;
  }
  return value;
}

function fromType(type) {
  const callable = functionSignature(type);
  return slot(
    callable
      ? {
          parameters: callable.parameters.map(fromType),
          result: fromType(callable.result),
        }
      : type
  );
}

function contains(value, sought, seen = new Set()) {
  const current = root(value);
  if (current === sought) {
    return true;
  }
  if (!current.shape?.parameters || seen.has(current)) {
    return false;
  }
  seen.add(current);
  return [...current.shape.parameters, current.shape.result].some((part) =>
    contains(part, sought, seen)
  );
}

function connect(left, right) {
  const a = root(left);
  const b = root(right);
  if (a === b) {
    return;
  }
  const x = a.shape;
  const y = b.shape;
  if (x?.parameters && y?.parameters) {
    if (
      x.parameters.length !== y.parameters.length ||
      contains(a, b) ||
      contains(b, a)
    ) {
      return;
    }
    b.parent = a;
    x.parameters.forEach((value, index) => connect(value, y.parameters[index]));
    connect(x.result, y.result);
  } else if (x === undefined && !contains(b, a)) {
    a.parent = b;
  } else if (y === undefined && !contains(a, b)) {
    b.parent = a;
  }
}

function spelling(value) {
  const shape = root(value).shape;
  return shape?.parameters
    ? functionType(shape.parameters.map(spelling), spelling(shape.result))
    : (shape ?? 'integer');
}

const binding = (type, owner) => ({ type, owner, mutable: false });
const scopeOf = (parent, owner = parent?.owner) => ({
  parent,
  owner,
  names: new Map(),
});

function* children(node) {
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (child?.kind) {
        yield child;
      }
    }
  }
}

class CallableTypes {
  constructor(implicitCalls) {
    this.implicitCalls = implicitCalls;
    this.calls = new WeakSet();
    this.types = new WeakMap();
    this.references = new WeakSet();
    this.invocations = new WeakMap();
    this.owners = new WeakMap();
    this.operations = [];
    this.arrays = [];
    this.indexes = [];
  }

  lookup(scope, name) {
    for (let current = scope; current; current = current.parent) {
      const found = current.names.get(name);
      if (found) {
        for (
          let owner = scope.owner;
          owner && owner !== found.owner;
          owner = owner.parent
        ) {
          if (owner.captures && !found.named) {
            owner.captures.set(name, found);
          }
        }
        return found;
      }
    }
    return undefined;
  }

  valueOf(expression, scope) {
    if (!expression) {
      return slot('nothing');
    }
    const type = this.expression(expression, scope);
    this.types.set(expression, type);
    return type;
  }

  assignment(name, scope, value) {
    const binding = this.lookup(scope, name);
    if (binding) {
      binding.mutable = true;
      if (value) {
        connect(binding.type, value);
      }
    }
  }

  lambda(expression, scope) {
    const owner = { parent: scope.owner, captures: new Map() };
    this.owners.set(expression, owner);
    const signature = functionSignature(expression.type);
    const parameters = expression.parameters.map((_, index) =>
      fromType(
        expression.parameterTypes?.[index] || signature?.parameters[index]
      )
    );
    const result = fromType(expression.returnType ?? signature?.result);
    const local = scopeOf(scope, owner);
    expression.parameters.forEach((name, index) =>
      local.names.set(name, binding(parameters[index], owner))
    );
    if (expression.kind === 'Lambda') {
      connect(result, this.valueOf(expression.body, local));
    } else if (!this.body(expression.body, local, result)) {
      connect(result, slot('nothing'));
    }
    return slot({ parameters, result });
  }

  call(expression, scope) {
    const direct = expression.kind === 'Call';
    const target = direct ? this.lookup(scope, expression.callee) : undefined;
    const parameters = expression.arguments.map((argument) =>
      this.valueOf(argument, scope)
    );
    const result = fromType(expression.type);
    if (!direct || (target && !target.named)) {
      this.invocations.set(expression, target?.type);
    }
    if (!direct || target) {
      connect(
        target?.type ?? this.valueOf(expression.target, scope),
        slot({ parameters, result })
      );
    }
    return result;
  }

  operation(expression, scope) {
    const left = this.valueOf(expression.left ?? expression.operand, scope);
    const right = this.valueOf(expression.right, scope);
    if (comparisons.has(expression.operator) || expression.operator === 'not') {
      return slot('boolean');
    }
    const result = slot();
    this.operations.push([expression.operator, left, right, result]);
    return result;
  }

  query(expression, scope) {
    this.valueOf(expression.source, scope);
    const local = scopeOf(scope);
    local.names.set(expression.variable, binding(slot('object'), scope.owner));
    this.valueOf(expression.condition, local);
    this.valueOf(expression.projection, local);
    return fromType(expression.type);
  }

  name(expression, scope) {
    const found = this.lookup(scope, expression.name);
    if (found?.named) {
      // Ada invokes a parameterless function by its bare name.
      // Resolve the binding first so a local value can hide it.
      const shape = root(found.type).shape;
      if (
        this.implicitCalls &&
        expression.kind === 'Name' &&
        shape?.parameters?.length === 0
      ) {
        this.calls.add(expression);
        return shape.result;
      }
      this.references.add(expression);
    }
    return found?.type ?? fromType(expression.type);
  }

  expression(expression, scope) {
    switch (expression.kind) {
      case 'Name':
      case 'FunctionReference':
        return this.name(expression, scope);
      case 'Lambda':
      case 'BlockLambda':
        return this.lambda(expression, scope);
      case 'Call':
      case 'Invoke':
        return this.call(expression, scope);
      case 'Query':
        return this.query(expression, scope);
      case 'Binary':
      case 'Unary':
        return this.operation(expression, scope);
      default:
        return this.otherExpression(expression, scope);
    }
  }

  otherExpression(expression, scope) {
    switch (expression.kind) {
      case 'Question':
        return expression.aspect === 'documentation' &&
          expression.subject.kind === 'Name'
          ? slot('text')
          : this.valueOfChildren(expression, scope);
      case 'AssignmentExpression': {
        const value = this.valueOf(expression.value, scope);
        this.assignment(expression.name, scope, value);
        return value;
      }
      case 'Update':
        if (expression.operand.kind === 'Name') {
          this.assignment(expression.operand.name, scope);
        }
        return this.valueOf(expression.operand, scope);
      default:
        return this.valueOfChildren(expression, scope);
    }
  }

  valueOfChildren(expression, scope) {
    for (const child of children(expression)) {
      this.valueOf(child, scope);
    }
    if (expression.kind === 'Number') {
      return slot(numberType(expression));
    }
    if (expression.kind === 'Index') {
      const result = slot();
      this.indexes.push([this.types.get(expression.array), result]);
      return result;
    }
    if (['ArrayLiteral', 'NewArray'].includes(expression.kind)) {
      const result = slot(
        expression.type === 'array' ? undefined : expression.type
      );
      const values = expression.elements ?? [expression.fill];
      this.arrays.push([values.map((item) => this.types.get(item)), result]);
      return result;
    }
    return fromType(expression.type ?? scalarTypes[expression.kind]);
  }

  declaration(statement, scope) {
    let local = scope.names.get(statement.name);
    // A lexical nested declaration can refer to itself from its body.
    if (statement.localFunction && !local) {
      local = binding(slot(), scope.owner);
      scope.names.set(statement.name, local);
    }
    const value = this.valueOf(statement.value, scope);
    local ??= binding(fromType(statement.type), scope.owner);
    connect(local.type, value);
    scope.names.set(statement.name, local);
    this.types.set(statement, local.type);
  }

  statement(statement, scope, result) {
    switch (statement.kind) {
      case 'Declaration':
        this.declaration(statement, scope);
        return false;
      case 'Assignment': {
        const value = this.valueOf(statement.value, scope);
        this.assignment(statement.name, scope, value);
        return false;
      }
      case 'IndexAssignment':
        this.assignment(statement.name, scope);
        return this.statementChildren(statement, scope, result);
      case 'Return':
        connect(result, this.valueOf(statement.value, scope));
        return true;
      default:
        return this.statementChildren(statement, scope, result);
    }
  }

  statementChildren(statement, scope, result) {
    const local = scopeOf(scope);
    if (statement.variable) {
      local.names.set(
        statement.variable,
        binding(slot('integer'), scope.owner)
      );
    }
    if (statement.kind === 'Catch' && statement.name) {
      local.names.set(
        statement.name,
        binding(fromType(statement.type), scope.owner)
      );
    }
    let returned = false;
    for (const child of children(statement)) {
      if (child.kind === 'Block') {
        returned = this.body(child, local, result) || returned;
      } else if (child.kind === 'If' || child.kind === 'Catch') {
        returned = this.statement(child, local, result) || returned;
      } else {
        this.valueOf(child, scope);
      }
    }
    return returned;
  }

  body(body, outer, result) {
    const scope = scopeOf(outer);
    let returned = false;
    for (const statement of body.statements) {
      returned = this.statement(statement, scope, result) || returned;
    }
    return returned;
  }

  prepare(program) {
    const global = scopeOf();
    for (const item of program.functions) {
      const parameters = item.parameters.map(({ type }) => fromType(type));
      const result = fromType(item.returnType);
      const named = binding(slot({ parameters, result }));
      named.named = true;
      global.names.set(item.name, named);
    }
    for (const item of program.functions) {
      const { parameters, result } = global.names.get(item.name).type.shape;
      const scope = scopeOf(global, {});
      item.parameters.forEach(({ name }, index) =>
        scope.names.set(name, binding(parameters[index], scope.owner))
      );
      if (!this.body(item.body, scope, result)) {
        connect(result, slot('nothing'));
      }
      this.types.set(item, global.names.get(item.name).type);
    }
    const main = scopeOf(global, {});
    for (const parameter of program.mainParameters ?? []) {
      main.names.set(
        parameter.name,
        binding(fromType(parameter.type), main.owner)
      );
    }
    this.body(program.main, main, slot());
    this.resolveOperations();
    // Let later calls supply real or text elements before falling back to
    // integer arrays, including empty literals passed at an earlier call.
    for (const [, result] of this.arrays) {
      if (root(result).shape === undefined) {
        connect(result, slot('array'));
      }
    }
    this.resolveOperations();
  }

  resolveElements() {
    let changed = false;
    for (const [items, result] of this.arrays) {
      if (root(result).shape !== undefined) {
        continue;
      }
      const types = items.map((item) => root(item).shape);
      if (types.includes('real')) {
        connect(result, slot('array<real>'));
        changed = true;
      } else if (types.length && types.every((type) => type === 'text')) {
        connect(result, slot('array<text>'));
        changed = true;
      }
    }
    for (const [array, result] of this.indexes) {
      const type = root(array).shape;
      if (typeof type === 'string' && root(result).shape === undefined) {
        const element = /^(?:array|sequence)<(.+)>$/u.exec(type);
        connect(result, slot(element ? element[1] : 'integer'));
        changed = true;
      }
    }
    return changed;
  }

  resolveOperations() {
    // Operations with an unresolved operand can still become real or text
    // when a callback parameter is connected at a later call site.
    let changed;
    do {
      changed = this.resolveElements();
      for (const [operator, left, right, result] of this.operations) {
        if (root(result).shape !== undefined) {
          continue;
        }
        const a = root(left).shape;
        const b = root(right).shape;
        let inferred;
        if (operator === 'add' && (a === 'text' || b === 'text')) {
          inferred = 'text';
        } else if (operator === 'realDivide' || a === 'real' || b === 'real') {
          inferred = 'real';
        } else if (a !== undefined && b !== undefined) {
          inferred = 'integer';
        }
        if (inferred !== undefined) {
          connect(result, slot(inferred));
          changed = true;
        }
      }
    } while (changed);
  }

  typed(original, current) {
    delete current.localFunction;
    const value = this.types.get(original);
    const type = value && spelling(value);
    if (this.calls.has(original)) {
      return node('Call', { callee: current.name, arguments: [] });
    }
    if (this.references.has(original)) {
      return { ...current, kind: 'FunctionReference', type };
    }
    if (this.invocations.has(original)) {
      return node('Invoke', {
        target:
          current.target ??
          node('Name', {
            name: current.callee,
            type: spelling(this.invocations.get(original)),
          }),
        arguments: current.arguments,
        type,
      });
    }
    if (lambdaKinds.has(current.kind)) {
      delete current.parameterTypes;
      delete current.returnType;
      const captures = [...this.owners.get(original).captures].sort(
        ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)
      );
      return {
        ...current,
        type,
        ...(captures.length
          ? {
              captures: captures.map(([name]) => name),
              captureTypes: captures.map(([, item]) => spelling(item.type)),
            }
          : {}),
        ...(captures.some(([, item]) => item.mutable)
          ? {
              mutableCaptures: captures
                .filter(([, item]) => item.mutable)
                .map(([name]) => name),
            }
          : {}),
        ...(captures.some(([, item]) => root(item.type).shape?.parameters)
          ? {
              callableCaptures: captures
                .filter(([, item]) => root(item.type).shape?.parameters)
                .map(([name]) => name),
            }
          : {}),
      };
    }
    return this.typedFunction(current, value, type);
  }

  typedFunction(current, value, type) {
    if (current.kind === 'Function' && value) {
      const { parameters, result } = root(value).shape;
      if (
        [...parameters, result].some((part) => root(part).shape?.parameters)
      ) {
        return {
          ...current,
          parameters: current.parameters.map((parameter, index) => ({
            ...parameter,
            type: parameter.type ?? spelling(parameters[index]),
          })),
          returnType: current.returnType ?? spelling(result),
        };
      }
      return current;
    }
    return type?.startsWith('function<') ? { ...current, type } : current;
  }
}

export function inferCallables(program, implicitCalls = false) {
  const names = new Set(program.functions.map((item) => item.name));
  let needed = false;
  walk(program, (item) => {
    needed ||=
      lambdaKinds.has(item.kind) ||
      item.kind === 'Invoke' ||
      item.kind === 'FunctionReference' ||
      functionSignature(item.type) !== undefined ||
      (item.kind === 'Block' &&
        item.statements.some((statement) => statement.kind === 'Function')) ||
      (item.kind === 'Name' && names.has(item.name)) ||
      (item.kind === 'Function' &&
        (functionSignature(item.returnType) !== undefined ||
          item.parameters.some(
            ({ type }) => functionSignature(type) !== undefined
          )));
  });
  if (!needed) {
    return program;
  }
  const prepared = rewrite(program, (item) =>
    item.kind !== 'Block'
      ? item
      : {
          ...item,
          statements: item.statements.map((statement) =>
            statement.kind === 'Function'
              ? inheritOrigin(
                  {
                    ...localFunction(
                      statement,
                      statement.arrow === 'expression'
                    ),
                    localFunction: true,
                  },
                  statement
                )
              : statement
          ),
        }
  );
  const types = new CallableTypes(implicitCalls);
  types.prepare(prepared);
  // Rewrite with the original identity available for the inferred slots.
  const annotate = (value) => {
    if (Array.isArray(value)) {
      return value.map(annotate);
    }
    if (!value?.kind) {
      return value;
    }
    const current = Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, annotate(child)])
    );
    return inheritOrigin(types.typed(value, current), value);
  };
  return annotate(prepared);
}

// An immediately invoked, parameterless choice can stay an expression in
// languages with lazy conditional values. No statements may be lost.
function returnsValue(item) {
  switch (item?.kind) {
    case 'Block':
      return item.statements.length === 1 && returnsValue(item.statements[0]);
    case 'If':
      return (
        Boolean(item.condition) &&
        returnsValue(item.then) &&
        returnsValue(item.otherwise)
      );
    case 'Return':
      return Boolean(item.value) && item.value.kind !== 'Lambda';
    default:
      return false;
  }
}

export function conditionalBody(target) {
  if (target?.kind !== 'BlockLambda' || target.parameters.length) {
    return undefined;
  }
  const [branch] = target.body.statements;
  return branch?.kind === 'If' && returnsValue(target.body)
    ? branch
    : undefined;
}

export function conditionalInvocation(item) {
  return item.kind === 'Invoke' && !item.arguments.length
    ? conditionalBody(item.target)
    : undefined;
}

export function onlyConditionalClosures(program) {
  let remaining = 0;
  walk(program, (item) => {
    if (item.kind === 'BlockLambda') {
      remaining += 1;
    } else if (conditionalInvocation(item)) {
      remaining -= 1;
    }
  });
  return remaining === 0;
}

// C can evaluate a lazy choice in place, but cannot keep a closure as a
// value. Inference also annotates ordinary top-level functions with their
// signature, so inspect their parameters and result separately.
export function onlyConditionalValues(program) {
  let choices = 0;
  let other = false;
  walk(program, (item) => {
    if (item.kind === 'Invoke') {
      choices += 1;
      other ||=
        !conditionalInvocation(item) ||
        !['integer', 'real', 'boolean', 'text'].includes(item.type);
    } else if (item.kind === 'Function') {
      other ||=
        !!functionSignature(item.returnType) ||
        item.parameters.some(({ type }) => functionSignature(type));
    } else if (item.kind !== 'BlockLambda') {
      other ||=
        ['Lambda', 'FunctionReference'].includes(item.kind) ||
        !!functionSignature(item.type) ||
        !!functionSignature(item.castType);
    }
  });
  return choices > 0 && !other && onlyConditionalClosures(program);
}

// C, Ada and Pascal can pass a named scalar callback without allocating a
// closure environment. Count uses as well as definitions so a reference
// stored in a variable or returned to the caller cannot enter this path.
export function onlyFunctionArguments(program, workersOnly) {
  const functions = new Map(program.functions.map((item) => [item.name, item]));
  const scalar = (type) => ['integer', 'real', 'boolean'].includes(type);
  function simple(type) {
    const signature = functionSignature(type);
    return (
      !!signature &&
      (scalar(signature.result) || signature.result === 'nothing') &&
      signature.parameters.every(scalar)
    );
  }
  function callbackCount(item) {
    if (item.kind === 'ThreadStart') {
      return item.arguments[0]?.kind === 'FunctionReference' ? 1 : 0;
    }
    if (workersOnly) {
      return 0;
    }
    const params = functions.get(item.callee)?.parameters;
    return item.arguments.filter(
      (value, i) =>
        value.kind === 'FunctionReference' && value.type === params?.[i]?.type
    ).length;
  }
  let references = 0;
  let argumentsPassed = 0;
  let valid = true;
  walk(program, (item) => {
    if (item.kind === 'Function') {
      valid &&=
        !functionSignature(item.returnType) &&
        item.parameters.every(
          ({ type }) => !functionSignature(type) || simple(type)
        );
    } else if (['ThreadStart', 'Call'].includes(item.kind)) {
      argumentsPassed += callbackCount(item);
    } else if (item.kind === 'FunctionReference') {
      references++;
      valid &&= simple(item.type);
    } else if (item.kind === 'Invoke') {
      valid &&= item.target.kind === 'Name' && simple(item.target.type);
    } else if (
      ['Lambda', 'BlockLambda'].includes(item.kind) ||
      functionSignature(item.castType) ||
      (!['Name', 'Parameter'].includes(item.kind) &&
        functionSignature(item.type))
    ) {
      valid = false;
    }
  });
  return valid && references > 0 && argumentsPassed === references;
}
