import { literal } from './cpp-constants.js';
import { walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

const localKinds = new Set([
  'Assignment',
  'Binary',
  'Blank',
  'Block',
  'Boolean',
  'Catch',
  'Comment',
  'CountingLoop',
  'Declaration',
  'Evaluate',
  'If',
  'Name',
  'Number',
  'Return',
  'Throw',
  'Try',
  'Unary',
  'While',
]);
const scalarTypes = new Set(['integer', 'boolean', 'real']);
const nonMatching = new Set([
  'bool',
  'char',
  'double',
  'float',
  'long',
  'short',
]);

function intHandler(handlers, strict = true) {
  let selected;
  for (const handler of handlers) {
    if (handler.cppType === 'int' || handler.cppType === '...') {
      selected ??= handler;
    } else if (!nonMatching.has(handler.cppType)) {
      if (!strict) {
        return null;
      }
      throw new Error('C exception lowering requires a known C++ catch type');
    }
  }
  return selected;
}

// Resolve only portable, effect-free integer expressions. Handler bindings
// are copies. A bare throw resumes the original transfer, even if the copy
// has since been assigned another value.
function constant(item, scope, depth = 0) {
  if (literal(item)) {
    return item;
  }
  if (item?.kind === 'Name') {
    return scope.locals.get(item.name);
  }
  if (item?.kind !== 'Binary' || item.type !== 'integer' || depth >= 32) {
    return;
  }
  const left = constant(item.left, scope, depth + 1);
  const right = constant(item.right, scope, depth + 1);
  if (left && right) {
    const a = left.value;
    const b = right.value;
    const value = { add: a + b, subtract: a - b, multiply: a * b }[
      item.operator
    ];
    const result = { kind: 'Number', type: 'integer', value };
    if (literal(result)) {
      return inheritOrigin(result, item);
    }
  }
}

function local(item, scope) {
  if (item.kind === 'Assignment') {
    if (item.operator !== '=' || item.name !== scope.caught) {
      return false;
    }
  } else if (item.type !== 'integer' || scope.locals.has(item.name)) {
    return false;
  }
  const value = constant(item.value, scope);
  if (!value) {
    return false;
  }
  scope.locals.set(item.name, value);
  return true;
}

function attempt(item, scope, budget) {
  const handler = intHandler(item.handlers, false);
  if (handler === null || item.success || item.finalizer) {
    return;
  }
  // Enter a new protected region. Only a parameter declared by the
  // current handler may be assigned, never an enclosing binding.
  const target = handler ? { handler, outer: scope } : scope.target;
  return transfer(item.body, { ...scope, target, caught: undefined }, budget);
}

function dispatch(item, scope, budget) {
  const payload = item.value
    ? item.cppType === 'int' && literal(item.value) && item.value
    : scope.active;
  if (!payload || !scope.target) {
    return;
  }
  const { handler, outer } = scope.target;
  const locals = new Map(outer.locals);
  if (handler.name) {
    locals.set(handler.name, payload);
  }
  return transfer(
    handler.body,
    {
      ...outer,
      depth: scope.depth,
      active: payload,
      caught: handler.name,
      locals,
    },
    budget
  );
}

function comparison(test, scope) {
  if (test.kind !== 'Binary') {
    return;
  }
  const operand = (item) =>
    constant(item, scope) ??
    (item.kind === 'Name' && scope.parameters.has(item.name)
      ? item
      : undefined);
  const left = operand(test.left);
  const right = operand(test.right);
  if (!left || !right) {
    return;
  }
  const a = left.value;
  const b = right.value;
  const outcome = {
    equal: a === b,
    notEqual: a !== b,
    less: a < b,
    lessOrEqual: a <= b,
    greater: a > b,
    greaterOrEqual: a >= b,
  }[test.operator];
  if (typeof outcome === 'boolean') {
    return left.kind === 'Name' || right.kind === 'Name'
      ? inheritOrigin({ ...test, left, right }, test)
      : outcome;
  }
}

// Both arms of a retained guard must finish with a transfer. Without
// an else, retain the remaining statements as the false path.
function branch(item, scope, budget, output) {
  const condition = comparison(item.condition, scope);
  if (condition === undefined) {
    return;
  }
  if (typeof condition === 'boolean') {
    const taken = condition ? item.then : item.otherwise;
    return taken ? transfer(taken, scope, budget) : [];
  }
  const then = transfer(item.then, scope, budget);
  if (!then) {
    return;
  }
  const guard = inheritOrigin(
    {
      ...item,
      condition,
      then: inheritOrigin({ ...item.then, statements: then }, item.then),
    },
    item
  );
  if (!item.otherwise) {
    output.push(guard);
    return [];
  }
  const otherwise = transfer(item.otherwise, scope, budget);
  if (otherwise) {
    guard.otherwise = inheritOrigin(
      { ...item.otherwise, statements: otherwise },
      item.otherwise
    );
    return [guard];
  }
}

function jump(item, scope, budget, output) {
  switch (item.kind) {
    case 'Try':
      return attempt(item, scope, budget);
    case 'Throw':
      return dispatch(item, scope, budget);
    case 'Return': {
      const value = constant(item.value, scope);
      return value && [inheritOrigin({ ...item, value }, item)];
    }
    case 'If':
      return branch(item, scope, budget, output);
    case 'Declaration':
    case 'Assignment':
      return local(item, scope) ? [] : undefined;
    case 'Blank':
      return [];
  }
}

// Expansion can duplicate the same handler on several branches. Bound
// total work and nesting and leave unsupported regions to the diagnostic.
function transfer(body, parent, budget) {
  if (parent.depth >= 32 || body.kind !== 'Block') {
    return;
  }
  const scope = {
    ...parent,
    locals: new Map(parent.locals),
    depth: parent.depth + 1,
  };
  const output = [];
  for (const item of body.statements) {
    if (--budget.remaining < 0) {
      return;
    }
    const end = jump(item, scope, budget, output);
    if (!end || end.length) {
      return end && output.concat(end);
    }
  }
}

export function caughtInteger(body, parameters = []) {
  if (
    !body?.statements?.some(
      (item) =>
        item.kind === 'Try' && item.handlers.some((handler) => handler.cppType)
    )
  ) {
    return;
  }
  const names = parameters
    .filter((item) => item.type === 'integer' && !item.cppType)
    .map(({ name }) => name);
  const scope = { parameters: new Set(names), locals: new Map(), depth: 0 };
  const statements = transfer(body, scope, { remaining: 512 });
  if (statements) {
    return inheritOrigin({ ...body, statements }, body);
  }
}

// A branch to the dispatch label leaves only scopes that hold scalar locals.
// C++ calls and objects would need separate exception and cleanup handling.
function validateProtectedBlock(block) {
  walk(block, (item) => {
    if (
      !localKinds.has(item.kind) ||
      (item.kind === 'Declaration' && !scalarTypes.has(item.type))
    ) {
      throw new Error(`C exception lowering cannot unwind ${item.kind}`);
    }
  });
}

export const withCExceptions = (Base) =>
  class extends Base {
    cExceptionStatement(statement) {
      if (statement.kind === 'Try') {
        this.cTryStatement(statement);
        return;
      }
      const target = this.cExceptionTarget;
      if (!target) {
        throw new Error(
          'C exception lowering requires a local matching handler'
        );
      }
      let value = this.cActiveException;
      if (statement.value) {
        if (statement.cppType !== 'int') {
          throw new Error(
            'C exception lowering requires a portable C++ int literal'
          );
        }
        value = this.expression(statement.value);
      }
      if (!value) {
        throw new Error('C rethrow requires an active local exception');
      }
      this.line(`${target.payload} = ${value};`);
      this.line(`${target.raised} = 1;`);
      this.line(`goto ${target.dispatch};`);
    }

    cTryStatement({ body, handlers, success, finalizer }) {
      if (success || finalizer) {
        throw new Error(
          'C exception lowering requires explicit cleanup control flow'
        );
      }
      const handler = intHandler(handlers);
      const outerTarget = this.cExceptionTarget;
      if (!outerTarget) {
        validateProtectedBlock(body);
      }
      this.openBlock('');
      if (!handler) {
        this.body(body);
        this.closeBlock();
        return;
      }
      const payload = this.freshExceptionName('payload');
      const raised = this.freshExceptionName('raised');
      const dispatch = this.freshExceptionName('dispatch');
      this.line(`int ${payload} = 0;`);
      this.line(`int ${raised} = 0;`);
      this.openBlock('');
      this.cExceptionTarget = { payload, raised, dispatch };
      try {
        this.body(body);
      } finally {
        this.cExceptionTarget = outerTarget;
      }
      this.closeBlock();
      this.line(`goto ${dispatch};`);
      this.line(`${dispatch}:`);
      this.openBlock(`if (${raised})`);
      if (handler.name) {
        this.line(`int ${handler.name} = ${payload};`);
      }
      const outerActive = this.cActiveException;
      this.cActiveException = payload;
      try {
        this.body(handler.body);
      } finally {
        this.cActiveException = outerActive;
      }
      this.closeBlock();
      this.closeBlock();
    }
  };
