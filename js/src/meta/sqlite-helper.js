// Specialize one closed, non-recursive integer helper at eager call
// sites in a closed program. Parameters are copied once per invocation.
// A return skips the rest of the block and exits the enclosing loop.
import { inheritOrigin } from '../translation/source-origins.js';
import { compactColumn, guardedResults } from './sqlite-guarded-results.js';
import { trackText } from './sqlite-array-inputs.js';
import { rangeHelper } from './sqlite-range-helper.js';
import { planSqliteRecurrences } from './sql-recurrence.js';
import { block, name, node, number, rewrite, walk } from './tree.js';

const declare = (key, value) =>
  node('Declaration', { name: key, type: 'integer', mutable: true, value });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const enabled = (key) =>
  node('Binary', { operator: 'equal', left: name(key), right: number(1) });
const when = (condition, items) =>
  node('If', { condition, then: block(items) });
const privateNames = ['utresult', 'utactive', 'utrunning'];
const unsupported = () => {
  throw new RangeError('Unsupported SQLite helper');
};

function returning(value, inside) {
  return [
    set('utresult', value),
    set('utactive', number(0)),
    ...(inside ? [set('utrunning', number(0))] : []),
  ];
}

export function guardedReturn(item) {
  const statements = item.then?.statements;
  return (
    item.kind === 'If' &&
    !item.otherwise &&
    statements.length === 1 &&
    statements[0].kind === 'Return' &&
    statements[0].value
  );
}

export function hasReturn(item) {
  let exits = false;
  walk(item, (part) => {
    exits ||= part.kind === 'Return';
  });
  return exits;
}

// A break targets only the innermost loop. Rewrite the counted body and
// its conditional arms. Returns in deeper loops still fail flow validation.
function countedBody(body) {
  const items = body.kind === 'If' ? [body] : body.statements;
  return block(
    items.flatMap((item) => {
      if (item.kind === 'Return' && item.value) {
        return [
          ...returning(item.value, false),
          node('LoopControl', { action: 'break' }),
        ];
      }
      if (item.kind === 'If') {
        const arm = { ...item, then: countedBody(item.then) };
        if (item.otherwise) {
          arm.otherwise = countedBody(item.otherwise);
        }
        return [arm];
      }
      return [item];
    })
  );
}

function unchanged(item) {
  if (['CountingLoop', 'While'].includes(item.kind)) {
    return !hasReturn(item);
  }
  return ['Declaration', 'Assignment', 'Print', 'Blank', 'Comment'].includes(
    item.kind
  );
}

// An early return guards the entire suffix, keeping its declarations
// visible to subsequent statements. Only one loop can exit early.
function specialize(items, inside = false) {
  const result = [];
  for (const [index, item] of items.entries()) {
    if (unchanged(item)) {
      result.push(item);
      continue;
    }
    if (item.kind === 'Return' && item.value && index === items.length - 1) {
      result.push(...returning(item.value, inside));
      continue;
    }
    const value = guardedReturn(item);
    if (value) {
      result.push(when(item.condition, returning(value, inside)));
    } else if (item.kind === 'If' && !item.otherwise) {
      // Ordinary guarded writes are checked by the flow compiler, which
      // also rejects any unhandled return inside this arm.
      result.push(item);
      continue;
    } else if (!inside && item.kind === 'CountingLoop') {
      result.push({ ...item, body: countedBody(item.body) });
    } else if (!inside && item.kind === 'While') {
      const body = specialize(item.body.statements, true);
      result.push(
        declare('utrunning', number(1)),
        node('While', {
          condition: enabled('utrunning'),
          body: block([
            set('utrunning', number(0)),
            when(item.condition, [set('utrunning', number(1)), ...body]),
          ]),
        })
      );
    } else {
      unsupported();
    }
    const tail = items.slice(index + 1);
    if (tail.length) {
      result.push(when(enabled('utactive'), specialize(tail, inside)));
    }
    break;
  }
  return result;
}

function bindings(fn, main, allowCall = false) {
  const declared = new Set(fn.parameters.map((p) => p.name));
  const locals = new Set(privateNames);
  const constants = new Set();
  let count = 0;
  walk(fn.body, (item) => {
    if (!allowCall && item.kind === 'Call') {
      unsupported();
    }
    if (item.kind === 'Declaration') {
      declared.add(item.name);
      if (!item.mutable) {
        constants.add(item.name);
      }
    } else if (item.kind === 'CountingLoop') {
      declared.add(item.variable);
    }
    count++;
  });
  if (count > 192) {
    unsupported();
  }
  for (const key of declared) {
    if (locals.has(key)) {
      unsupported();
    }
    locals.add(key);
  }
  walk(fn.body, (item) => {
    if (
      (['Name', 'Assignment'].includes(item.kind) &&
        !declared.has(item.name)) ||
      (item.kind === 'Assignment' && constants.has(item.name))
    ) {
      unsupported();
    }
  });
  const caller = new Set();
  walk(main, (item) => {
    for (const key of [item.name, item.variable]) {
      if (key) {
        caller.add(key);
      }
    }
  });
  if (privateNames.some((key) => caller.has(key))) {
    unsupported();
  }
  return isolate(fn, declared, caller);
}

// Rename only the closed helper. Its argument expressions still refer to
// the caller, even when an earlier parameter has the same spelling.
function isolate(fn, declared, caller) {
  const aliases = new Map();
  let next = 0;
  for (const key of [...declared].sort()) {
    if (caller.has(key)) {
      let fresh;
      do {
        fresh = `utbinding${next++}`;
      } while (caller.has(fresh) || declared.has(fresh));
      aliases.set(key, fresh);
    }
  }
  if (!aliases.size) {
    return fn;
  }
  const rename = (item) => {
    const field = item.kind === 'CountingLoop' ? 'variable' : 'name';
    const fresh = aliases.get(item[field]);
    return fresh ? { ...item, [field]: fresh } : item;
  };
  return {
    ...fn,
    parameters: fn.parameters.map(rename),
    body: rewrite(fn.body, rename),
  };
}

function inline(item, fn, scoped) {
  const field = item.kind === 'If' ? 'condition' : 'value';
  if (
    !['Declaration', 'Assignment', 'Print', 'If'].includes(item.kind) ||
    !item[field]
  ) {
    return undefined;
  }
  let call;
  const value = rewrite(item[field], (part) => {
    if (call && ['and', 'or'].includes(part.operator)) {
      // Moving the right operand before a short-circuit test could
      // execute a call skipped by the source. The left stays eager.
      walk(part.right, (operand) => {
        if (operand.kind === 'Name' && operand.name === 'utresult') {
          unsupported();
        }
      });
    }
    if (part.kind !== 'Call') {
      return part;
    }
    if (
      call ||
      part.callee !== fn.name ||
      part.arguments.length !== fn.parameters.length
    ) {
      unsupported();
    }
    call = part;
    return name('utresult');
  });
  if (!call) {
    return undefined;
  }
  if (
    fn.returnType === 'boolean' &&
    (item.kind !== 'If' || item.condition.kind !== 'Call')
  ) {
    unsupported();
  }
  // The right side of a simple binding runs before the write. Hoisting
  // a print out of a larger expression may reorder observable effects.
  const direct =
    item.kind === 'Declaration' ||
    (item.kind === 'Assignment' && item.operator === '=');
  if (!direct || item.value.kind !== 'Call') {
    walk(fn.body, (part) => {
      if (part.kind === 'Print') {
        unsupported();
      }
    });
  }
  const frame = [
    ...fn.parameters.map((p, i) => declare(p.name, call.arguments[i])),
    ...(scoped ? [] : [declare('utresult', number(0))]),
    declare('utactive', number(1)),
    ...specialize(fn.body.statements),
  ];
  // Sibling scopes reuse columns without exposing the previous call's
  // locals. Only the result of the guaranteed final return escapes.
  return [
    ...(scoped ? [when(node('Boolean', { value: true }), frame)] : frame),
    {
      ...item,
      [field]: fn.returnType === 'boolean' ? enabled('utresult') : value,
    },
  ];
}

function expand(program, helper, scoped = false) {
  const fn = bindings(helper, program.main);
  let used = false;
  // Insert parameter copies at the actual call site. A surrounding branch
  // can protect the call from an invalid argument such as a zero divisor.
  function visit(body, depth) {
    if (depth > 16) {
      unsupported();
    }
    return block(
      body.statements.flatMap((item) => {
        if (['While', 'CountingLoop'].includes(item.kind)) {
          return [{ ...item, body: visit(item.body, depth + 1) }];
        }
        const current =
          item.kind === 'If'
            ? { ...item, then: visit(item.then, depth + 1) }
            : item;
        const result = inline(current, fn, scoped);
        if (!result) {
          return [current];
        }
        if (used && !scoped) {
          unsupported();
        }
        used = true;
        return result;
      })
    );
  }
  // Preserve the compact query for closed calls it can already represent.
  if (planSqliteRecurrences(program)) {
    return undefined;
  }
  const { statements } = visit(program.main, 0);
  if (scoped) {
    statements.unshift(declare('utresult', number(0)));
  }
  return used
    ? { ...program, functions: [], main: { ...program.main, statements } }
    : undefined;
}

function integerFunction(fn, fields, single) {
  return (
    fn.kind === 'Function' &&
    Object.keys(fn).every((key) => fields.has(key)) &&
    (fn.returnType === 'integer' ||
      (single && ['boolean', 'text'].includes(fn.returnType))) &&
    fn.parameters?.every((p) => p.type === 'integer') &&
    fn.body?.statements?.at(-1)?.kind === 'Return'
  );
}

function applyUpdates(local, updates) {
  let value = local.value;
  for (const update of updates) {
    const term = update.value;
    if (
      update.kind !== 'Assignment' ||
      update.name !== local.name ||
      update.operator !== '=' ||
      term.kind !== 'Binary' ||
      term.left.kind !== 'Name' ||
      term.left.name !== local.name
    ) {
      unsupported();
    }
    value = inheritOrigin({ ...term, left: value }, term);
  }
  return value;
}

// Fold a private accumulator into a single expression. Each update must
// consume the previous value once, before evaluating its other operand.
function leafValue(fn, params) {
  const items = fn.body.statements;
  const last = items.at(-1);
  if (last?.kind !== 'Return' || !last.value) {
    unsupported();
  }
  if (items.length === 1) {
    return last.value;
  }
  const [local] = items;
  if (
    items.length > 32 ||
    local.kind !== 'Declaration' ||
    local.type !== 'integer' ||
    !local.mutable ||
    params.has(local.name) ||
    last.value.kind !== 'Name' ||
    last.value.name !== local.name
  ) {
    unsupported();
  }
  return applyUpdates(local, items.slice(1, -1));
}

// A leaf reads only its own scalar parameters. Every argument must be used
// so specializing a call cannot hide a failing expression.
function leafExpression(fn) {
  const params = new Set(fn.parameters.map((p) => p.name));
  if (!params.size || params.size !== fn.parameters.length) {
    unsupported();
  }
  const value = leafValue(fn, params);
  let size = 0;
  const used = new Set();
  walk(value, (part) => {
    if (++size > 32) {
      unsupported();
    }
    if (part.kind === 'Name' && params.has(part.name)) {
      used.add(part.name);
    } else if (!['Binary', 'Unary', 'Number'].includes(part.kind)) {
      unsupported();
    }
  });
  if (used.size !== params.size) {
    unsupported();
  }
  return value;
}

function scalarLeaf(fn) {
  if (fn.parameters.length !== 1) {
    unsupported();
  }
  return leafExpression(fn);
}

function inertArgument(value) {
  return (
    ['Name', 'Number', 'Call'].includes(value.kind) ||
    (value.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(value.operator) &&
      inertArgument(value.left) &&
      inertArgument(value.right))
  );
}

// Check every call before rewriting, including calls used as arguments.
// Rewriting visits children first. Count substituted nodes before copying
// the arguments to retain the original 32 nodes times 3 per operand limit.
// The ordinary flow planner still checks scope, arithmetic and termination.
function directHelpers(program) {
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  if (functions.size !== program.functions.length) {
    unsupported();
  }
  const used = new Set();
  let calls = 0;
  walk(program.main, (part) => {
    if (part.kind !== 'Call') {
      return;
    }
    const fn = functions.get(part.callee);
    if (
      ++calls > 64 ||
      !fn ||
      fn.parameters.length !== part.arguments.length ||
      !part.arguments.every(inertArgument)
    ) {
      unsupported();
    }
    used.add(fn.name);
  });
  if (used.size !== functions.size) {
    unsupported();
  }
  const main = rewrite(program.main, (part) => {
    if (part.kind !== 'Call') {
      return part;
    }
    const fn = functions.get(part.callee);
    const args = new Map(
      fn.parameters.map((p, i) => [p.name, part.arguments[i]])
    );
    const expression = leafExpression(fn);
    let size = 0;
    walk(expression, (term) => {
      if (term.kind === 'Name') {
        walk(args.get(term.name), () => size++);
      } else {
        size++;
      }
    });
    if (size > 96) {
      unsupported();
    }
    // A substituted operand belongs to its call site, not the parameter
    // token in the shared body. Copy only the validated arithmetic tree.
    function substitute(term) {
      if (term.kind === 'Name') {
        const arg = args.get(term.name);
        return inheritOrigin({ ...arg }, arg);
      }
      if (term.kind === 'Binary') {
        return {
          ...term,
          left: substitute(term.left),
          right: substitute(term.right),
        };
      }
      return term.kind === 'Unary'
        ? { ...term, operand: substitute(term.operand) }
        : inheritOrigin({ ...term }, term);
    }
    return substitute(expression);
  });
  return { ...program, functions: [], main };
}

// Consecutive closed calls share one loop per callee. Inline a single
// eager call to a leaf at its original position within a caller, so a
// conditional invocation still evaluates only its selected arguments.
function integerBatches(program, functions) {
  const batches = [];
  const seen = new Set();
  for (const item of program.main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const key = item.value?.callee;
    if (!key) {
      unsupported();
    }
    if (batches.at(-1)?.fn.name !== key) {
      if (!functions.has(key) || seen.has(key)) {
        unsupported();
      }
      seen.add(key);
      batches.push({ fn: functions.get(key), calls: [] });
    }
    batches.at(-1).calls.push(item);
  }
  if (seen.size !== functions.size) {
    unsupported();
  }
  const statements = batches.flatMap(({ fn, calls }, i) => {
    bindings(fn, block([]), true);
    let helper;
    walk(fn.body, (term) => {
      if (term.kind === 'Call') {
        if (helper || term.callee === fn.name || !functions.has(term.callee)) {
          unsupported();
        }
        helper = functions.get(term.callee);
      }
    });
    if (helper) {
      const main = { ...fn.body, parameters: fn.parameters };
      const expanded = expand({ ...program, main }, helper);
      if (!expanded) {
        unsupported();
      }
      fn = { ...fn, body: block(expanded.main.statements) };
    }
    const group = literalCalls({ ...program, main: block(calls) }, fn);
    return rewrite(group.main, (item) => {
      const field = item.kind === 'CountingLoop' ? 'variable' : 'name';
      return item[field]
        ? { ...item, [field]: `utbatch${i}x${item[field]}` }
        : item;
    }).statements;
  });
  return { ...program, functions: [], main: { ...program.main, statements } };
}

function compose(program) {
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  const roots = new Set();
  walk(program.main, (item) => {
    if (item.kind === 'Call') {
      roots.add(item.callee);
    }
  });
  if (roots.size > 1 && !planSqliteRecurrences(program)) {
    try {
      return directHelpers(program);
    } catch (error) {
      if (
        !(error instanceof RangeError) ||
        functions.size !== program.functions.length
      ) {
        throw error;
      }
      return integerBatches(program, functions);
    }
  }
  const [key] = roots;
  const root = functions.get(key);
  if (
    !root ||
    roots.size !== 1 ||
    functions.size !== program.functions.length
  ) {
    unsupported();
  }
  functions.delete(key);
  const leaves = new Map(
    [...functions].map(([id, fn]) => [id, scalarLeaf(fn)])
  );
  const body = rewrite(root.body, (part) => {
    if (part.kind !== 'Call') {
      return part;
    }
    const expr = leaves.get(part.callee);
    const [arg] = part.arguments;
    if (!expr || part.arguments.length !== 1 || arg.kind !== 'Name') {
      unsupported();
    }
    functions.delete(part.callee);
    return rewrite(expr, (term) => (term.kind === 'Name' ? arg : term));
  });
  if (functions.size) {
    unsupported();
  }
  return expand(program, { ...root, body });
}

function inertOperand(term) {
  return (
    ['Number', 'Name'].includes(term.kind) ||
    (term.kind === 'Index' &&
      term.array.kind === 'Name' &&
      inertOperand(term.index)) ||
    (term.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(term.operator) &&
      inertOperand(term.left) &&
      inertOperand(term.right))
  );
}

// Flow guards validate both operands. Keep a guarded lookup in a separate
// branch so the bounds check executes before the subscript.
function textTerm(term) {
  const test = term.condition;
  if (
    term.kind === 'If' &&
    !term.otherwise &&
    test.kind === 'Binary' &&
    test.operator === 'and'
  ) {
    let indexed = false;
    walk(test.right, (v) => {
      indexed ||= v.kind === 'Index';
    });
    if (indexed) {
      return when(test.left, [{ ...term, condition: test.right }]);
    }
  }
  return floorTerm(term);
}

// SQLite truncates integer division. Subtract the divisor-signed remainder
// first, so the quotient is exact even for negative operands. The flow
// validator checks every intermediate for overflow and zero divisors.
export function floorTerm(term) {
  if (term.kind !== 'Binary' || term.operator !== 'floorDivide') {
    return term;
  }
  const { left, right } = term;
  if (term.type !== 'integer' || !inertOperand(left) || !inertOperand(right)) {
    unsupported();
  }
  const rem = { ...term, operator: 'remainder' };
  const sum = { ...term, operator: 'add', left: rem };
  const diff = { ...term, operator: 'subtract', right: { ...rem, left: sum } };
  return { ...term, operator: 'divide', left: diff };
}

function argumentsOf(item, fn) {
  const call = item.value;
  if (
    item.kind !== 'Print' ||
    !item.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== fn.parameters.length ||
    !call.arguments.every((v) => v.kind === 'Number' && v.type === 'integer')
  ) {
    unsupported();
  }
  return call.arguments;
}

// A wrapper selecting two integer literals can evaluate its condition once
// per row. Keep the call in an If so expand preserves predicate early exits.
function branchBody(fn) {
  const [branch, fallback] = fn.body.statements;
  const yes = guardedReturn(branch);
  const test = branch.condition;
  if (
    fn.body.statements.length !== 2 ||
    yes?.kind !== 'Number' ||
    fallback.value?.kind !== 'Number' ||
    test?.kind !== 'Call' ||
    !fn.parameters.every(
      (p, i) =>
        !/^(?:utcall|utoutput|utarg[0-9]+)$/u.test(p.name) &&
        test.arguments[i]?.kind === 'Name' &&
        test.arguments[i].name === p.name
    ) ||
    test.arguments.length !== fn.parameters.length
  ) {
    unsupported();
  }
  return [
    declare('utoutput', fallback.value),
    when(test, [set('utoutput', yes)]),
    node('Print', { newline: true, value: name('utoutput') }),
  ];
}

function textBody(fn) {
  const flag = 'utreturned';
  let collision = false;
  let returns = 0;
  walk(fn, (v) => {
    if (v.kind === 'Return') {
      returns++;
    }
    const key = v.name ?? v.variable;
    collision ||= key === flag;
    if (
      // Indexed integer recurrences need the array planner's prefix proof.
      (fn.returnType === 'integer' && v.kind === 'Index') ||
      ['LoopControl', 'Call', 'Print'].includes(v.kind) ||
      /^(?:utcall|utarraynonempty|utarg[0-9]+)$/u.test(key)
    ) {
      unsupported();
    }
  });
  const items = trackText(rewrite(fn.body.statements, textTerm));
  const last = items.pop();
  if (!last.value) {
    unsupported();
  }
  const print = (value) => node('Print', { newline: true, value });
  // Keep the entire suffix in the else arm so a taken return skips
  // all later computations, including local array lookups.
  items.push(print(last.value));
  for (let i = items.length - 2; i >= 0; i--) {
    const value = guardedReturn(items[i]);
    if (value) {
      items[i] = {
        ...when(items[i].condition, [print(value)]),
        otherwise: block(items.splice(i + 1)),
      };
      returns--;
    }
  }
  if (returns === 1) {
    return items;
  }
  // A return emits its result once, then exits the innermost loop. After
  // each loop that can return, propagate the exit to the enclosing loop
  // or advance the call counter at the top level.
  if (collision) {
    unsupported();
  }
  return textExits(items);
}

export function textExits(items) {
  return loopExits(items, 'utreturned', (value) =>
    node('Print', { newline: true, value })
  );
}

// A text batch continues at the next input. An integer call owns a
// single-iteration loop, so a return must never jump to the caller's loop.
export function integerExits(items, key) {
  const flag = `${key}done`;
  const body = loopExits(items, flag, (value) => set(key, value), 1);
  return [
    node('While', {
      condition: node('Boolean', { value: true }),
      body: block([...body, node('LoopControl', { action: 'break' })]),
    }),
  ];
}

function loopExits(items, flag, emit, initialDepth = 0) {
  const jump = (depth) =>
    node('LoopControl', { action: depth ? 'break' : 'continue' });
  let exits = 0;
  function lower(rows, depth) {
    const result = [];
    for (const item of rows) {
      if (item.kind === 'Return') {
        if (!item.value) {
          unsupported();
        }
        result.push(emit(item.value), set(flag, number(1)), jump(depth));
        exits++;
      } else if (item.kind === 'If') {
        const arm = item.otherwise;
        result.push({
          ...item,
          then: block(lower(item.then.statements, depth)),
          ...(arm && {
            otherwise: block(
              lower(arm.kind === 'If' ? [arm] : arm.statements, depth)
            ),
          }),
        });
      } else if (['While', 'CountingLoop'].includes(item.kind)) {
        const before = exits;
        result.push({
          ...item,
          body: block(lower(item.body.statements, depth + 1)),
        });
        if (exits !== before) {
          result.push(when(enabled(flag), [jump(depth)]));
        }
      } else {
        result.push(item);
      }
    }
    return result;
  }
  return [declare(flag, number(0)), ...lower(items, initialDepth)];
}

// Transpose closed literal calls into argument vectors. Each iteration
// initializes fresh parameters and executes the original body exactly once.
// Small batches with long counted loops can dispatch once per row and
// avoid carrying JSON vectors through thousands of scalar transitions.
function scalarRows(fn, rows, cursor) {
  if (rows.length > 4 || rows.length * fn.parameters.length > 16) {
    return;
  }
  const longLoop = fn.body.statements.some((v) => {
    if (v.kind !== 'CountingLoop' || v.end.kind !== 'Name') {
      return false;
    }
    const i = fn.parameters.findIndex((p) => p.name === v.end.name);
    return i >= 0 && rows.some((row) => row[i].value >= 1024);
  });
  if (!longLoop) {
    return;
  }
  const bind = (row, write) =>
    fn.parameters.map((p, i) => write(p.name, row[i]));
  const body = bind(rows[0], declare);
  for (let i = 1; i < rows.length; i++) {
    const test = node('Binary', {
      operator: 'equal',
      left: name(cursor),
      right: number(i),
    });
    body.push(when(test, bind(rows[i], set)));
  }
  return body;
}

function literalCalls(program, fn, predicate) {
  const calls = program.main.statements.filter(
    (s) => !['Blank', 'Comment'].includes(s.kind)
  );
  if (
    !calls.length ||
    calls.length > 1024 ||
    !fn.parameters.length ||
    fn.parameters.length > 16
  ) {
    unsupported();
  }
  const rows = calls.map((s) => argumentsOf(s, fn));
  const cursor = 'utcall';
  const vectors = [];
  const body =
    scalarRows(fn, rows, cursor) ??
    fn.parameters.map((p, i) => {
      const { elements, value, index } = compactColumn(
        rows.map((row) => row[i]),
        name(cursor)
      );
      if (value) {
        return declare(p.name, value);
      }
      const key = `utarg${i}`;
      vectors.push(
        node('Declaration', {
          name: key,
          type: 'array',
          mutable: false,
          value: node('ArrayLiteral', { elements }),
        })
      );
      return declare(p.name, node('Index', { array: name(key), index }));
    });
  body.push(...(predicate ? branchBody(fn) : textBody(fn)));
  const loop = node('CountingLoop', {
    variable: cursor,
    start: number(0),
    end: number(rows.length),
    body: block(body),
  });
  const rowsProgram = {
    ...program,
    functions: [],
    main: { ...program.main, statements: [...vectors, loop] },
  };
  return predicate
    ? expand(rowsProgram, rangeHelper(predicate, rowsProgram.main))
    : rowsProgram;
}

function pairedCalls(program, helper, fields) {
  const numeric = program.functions.find((fn) => fn.returnType === 'integer');
  if (
    !numeric ||
    numeric.name === helper.name ||
    !integerFunction(numeric, fields, false) ||
    !integerFunction(helper, fields, true)
  ) {
    return undefined;
  }
  if (helper.returnType !== 'text') {
    return literalCalls(program, numeric, helper);
  }
  // A pure arithmetic leaf can also occur inside the loop producing text.
  // Substitute in place so guarded calls stay under their original guards.
  let wrapper;
  try {
    wrapper = guardedResults(helper, numeric);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    const body = directHelpers({
      functions: [numeric],
      main: helper.body,
    }).main;
    wrapper = { ...helper, body };
  }
  return literalCalls(program, wrapper);
}

function repeatedCalls(program, fn, calls) {
  if (calls <= 16 && fn.body.statements.some((s) => s.kind === 'If')) {
    return expand(program, fn, true);
  }
  if (planSqliteRecurrences(program)) {
    return undefined;
  }
  try {
    return directHelpers(program);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    // A loop or an early return cannot be substituted as an expression.
    // Share one body across closed print calls, as for text results.
    return literalCalls(program, fn);
  }
}

export function inlineIntegerHelper(program, functionFields) {
  const functions = program.functions;
  if (
    !functions.length ||
    functions.length > 16 ||
    program.mainParameters?.length
  ) {
    return undefined;
  }
  try {
    const helper =
      functions.length === 2 &&
      functions.find((fn) => ['text', 'boolean'].includes(fn.returnType));
    if (helper) {
      return pairedCalls(program, helper, functionFields);
    }
    if (
      !functions.every((fn) =>
        integerFunction(fn, functionFields, functions.length === 1)
      )
    ) {
      return undefined;
    }
    if (functions.length > 1) {
      return compose(program);
    }
    const [fn] = functions;
    if (fn.returnType === 'text') {
      return literalCalls(program, fn);
    }
    let calls = 0;
    walk(program.main, (part) => {
      if (part.kind === 'Call' && part.callee === fn.name) {
        calls++;
      }
    });
    if (calls > 1 && fn.returnType === 'integer') {
      return repeatedCalls(program, fn, calls);
    }
    return expand(program, rangeHelper(fn, program.main));
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return undefined;
  }
}
