import { rankedWords } from './sqlite-word-order.js';
// A closed sequence of calls can share one loop body. Each call copies its
// own literal into a fresh vector before the program reads or writes it.
import { integerCallInputs } from './sql-recurrence.js';
import { planIntegerFlow } from './sqlite-flow.js';
import {
  inlineArrayUpdates,
  composeArrays,
  vectorResults,
} from './sqlite-array-updates.js';
import { textExits } from './sqlite-helper.js';
import { wordInputs, wordLookup } from './sqlite-word-inputs.js';
import { arrayArity } from './sqlite-vector.js';
import { textTables, scopeTables } from './sqlite-text-tables.js';
import { block, name, node, number, rewrite, text, walk } from './tree.js';

const scalars = 'utarrayscalars';
const row = 'utarrayrow';
const data = 'utarraydata';
const offsets = 'utarrayoffsets';
const size = 'utarraysize';
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const at = (key, index) => node('Index', { array: name(key), index });
const declare = (key, type, value) =>
  node('Declaration', { name: key, type, value, mutable: false });
const vector = (key, elements) =>
  declare(key, 'array', node('ArrayLiteral', { elements }));
const loop = (variable, end, items) =>
  node('CountingLoop', { variable, start: number(0), end, body: block(items) });

const integer = (v) =>
  v?.kind === 'Number' &&
  v.type === 'integer' &&
  Number.isSafeInteger(v.value) &&
  !Object.is(v.value, -0);

// Boolean calls may be rendered as an explicit numeric choice.
function printedCall(item) {
  if (item.kind === 'Print' && item.newline) {
    return item.value;
  }
  if (item.kind !== 'If' || item.condition.type !== 'boolean') {
    return;
  }
  function prints(branch, n) {
    const statements = branch?.statements ?? [];
    const [s] = statements;
    return (
      statements.length === 1 &&
      s.kind === 'Print' &&
      s.newline &&
      integer(s.value) &&
      s.value.value === n
    );
  }
  if (prints(item.then, 1) && prints(item.otherwise, 0)) {
    return item.condition;
  }
}

function argument(item, fn, index) {
  const call = printedCall(item);
  if (
    (fn.returnType === 'boolean') !== (item.kind === 'If') ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== fn.parameters.length
  ) {
    return;
  }
  const arg = call.arguments[index];
  const args = call.arguments.filter(
    (_, i) => fn.parameters[i].type === 'integer'
  );
  if (!args.every(integer)) {
    return;
  }
  if (arg.kind === 'ArrayLiteral' && arg.type === 'array') {
    return { elements: arg.elements, args };
  }
}

function inputs(main, fn, index) {
  const values = [],
    args = fn.parameters.filter((p) => p.type === 'integer').map(() => []);
  const starts = [number(0)];
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const { elements, args: rowArgs } = argument(item, fn, index) ?? {};
    if (
      !elements ||
      starts.length >= 64 ||
      elements.length > 1024 ||
      values.length + elements.length > 6 * 1024 ||
      !elements.every(integer)
    ) {
      return;
    }
    rowArgs.forEach((arg, i) => args[i].push(arg));
    values.push(...elements);
    starts.push(number(values.length));
  }
  if (
    values.length > 1024 &&
    values.some((v) => v.value < 0 || v.value > 255)
  ) {
    return;
  }
  if (starts.length > 1) {
    return { values, starts, args };
  }
}

function constantLength(v, key) {
  return (
    v.kind === 'Declaration' &&
    !v.mutable &&
    v.value.kind === 'Length' &&
    v.value.array.name === key
  );
}

function inspect(body, key, parameters, maxNodes) {
  const names = new Set(parameters.map((p) => p.name));
  const arrays = new Set(
    parameters.filter((p) => p.type === 'array').map((p) => p.name)
  );
  const lengths = new Set();
  let valid = true;
  let count = 0;
  walk(body, (v) => {
    const id = v.name ?? v.variable;
    if (
      ++count > maxNodes ||
      id?.startsWith('utarray') ||
      v.kind === 'Call' ||
      (v.kind === 'ForEach' &&
        (v.array.kind !== 'Name' || !arrays.has(v.array.name)))
    ) {
      valid = false;
    }
    if (['Declaration', 'CountingLoop', 'ForEach'].includes(v.kind)) {
      valid &&= !names.has(id);
      names.add(id);
    }
    if (
      v.kind === 'Assignment' &&
      (arrays.has(id) || ['NewArray', 'ArrayLiteral'].includes(v.value.kind))
    ) {
      valid = false;
    }
    if (constantLength(v, key)) {
      lengths.add(id);
    }
  });
  return valid ? lengths : undefined;
}

// Truncation agrees with floor for a nonnegative length and positive divisor.
function lengthDivision(v, lengths) {
  return (
    v.kind === 'Binary' &&
    v.operator === 'floorDivide' &&
    v.left.kind === 'Name' &&
    (v.left.name === size || lengths.has(v.left.name)) &&
    integer(v.right) &&
    v.right.value > 0
  );
}

// Reject mutations of parameters and capture of names from the caller.
export function substitute(fn, call) {
  if (!fn || fn.parameters.length !== call.arguments.length) {
    return;
  }
  const bindings = new Map();
  for (const [i, p] of fn.parameters.entries()) {
    const arg = call.arguments[i];
    if (arg.kind !== 'Name' || p.type !== arg.type || bindings.has(p.name)) {
      return;
    }
    bindings.set(p.name, arg);
  }
  let valid = true;
  const locals = new Set();
  walk(fn.body, (v) => {
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      locals.add(v.name ?? v.variable);
    }
    if (
      ['Call', 'IndexAssignment', 'Print'].includes(v.kind) ||
      (v.kind === 'Assignment' && bindings.has(v.name))
    ) {
      valid = false;
    }
  });
  walk(fn.body, (v) => {
    if (
      ['Name', 'Assignment'].includes(v.kind) &&
      !bindings.has(v.name) &&
      !locals.has(v.name)
    ) {
      valid = false;
    }
  });
  if (
    !valid ||
    [...bindings].some(([k, v]) => locals.has(k) || locals.has(v.name))
  ) {
    return;
  }
  return rewrite(fn.body.statements, (v) =>
    v.kind === 'Name' && bindings.has(v.name) ? bindings.get(v.name) : v
  );
}

// Bind the scalar arguments once, before the helper starts. The enclosing
// inspect pass rejects collisions between these names and caller locals.
export function appendHelper(item, helpers, index) {
  const value = item.value;
  if (
    item.operator !== '=' ||
    value.kind !== 'Interpolation' ||
    value.parts.length !== 2
  ) {
    return;
  }
  const [receiver, call] = value.parts;
  const leaf = call.kind === 'Call' && helpers.get(call.callee);
  if (
    receiver.kind !== 'Name' ||
    receiver.name !== item.name ||
    leaf?.returnType !== 'text' ||
    leaf.parameters.length !== call.arguments.length ||
    leaf.parameters.some((p) => p.type !== 'integer')
  ) {
    return;
  }
  const prefix = `utleaf${index}x`;
  const rename = (v) => {
    if (v.kind === 'CountingLoop') {
      return { ...v, variable: prefix + v.variable };
    }
    return v.name ? { ...v, name: prefix + v.name } : v;
  };
  const fn = {
    ...leaf,
    parameters: leaf.parameters.map(rename),
    body: rewrite(leaf.body, rename),
  };
  const args = fn.parameters.map((p) => ({ ...name(p.name), type: 'integer' }));
  const body = substitute(fn, { ...call, arguments: args });
  const last = body?.pop();
  if (last?.kind !== 'Return' || !last.value) {
    return;
  }
  finishOutput(body, last.value, (part) => ({
    ...item,
    value: {
      ...value,
      parts: [
        receiver,
        ...(part.kind === 'Interpolation' ? part.parts : [part]),
      ],
    },
  }));
  return [
    ...fn.parameters.map((p, i) =>
      declare(p.name, 'integer', call.arguments[i])
    ),
    ...body,
  ];
}

function expand(item, helpers, index) {
  if (item.kind === 'Assignment') {
    return appendHelper(item, helpers, index) ?? [item];
  }
  return expandDeclaration(item, helpers);
}

function expandDeclaration(item, helpers) {
  const call = item.value;
  const fn =
    item.kind === 'Declaration' &&
    call?.kind === 'Call' &&
    helpers.get(call.callee);
  const body = substitute(fn, call);
  if (!body) {
    return [item];
  }
  const last = body.pop();
  if (last?.kind !== 'Return' || !last.value) {
    return [item];
  }
  const result = { ...item, value: last.value };
  if (!body.length) {
    return [result];
  }
  const loop = body.pop();
  if (
    !integer(last.value) ||
    loop.kind !== 'CountingLoop' ||
    !body.every((v) => v.kind === 'Declaration') ||
    item.value.arguments.some((a) => a.name === item.name)
  ) {
    return [item];
  }
  // Initialize the constant fallback before the loop. Early returns
  // override that result and immediately exit the loop.
  let valid = true;
  walk(loop.body, (v) => {
    if (['CountingLoop', 'While'].includes(v.kind)) {
      valid = false;
    }
  });
  if (!valid) {
    return [item];
  }
  const updated = rewrite(loop, (v) =>
    v.kind === 'Block'
      ? block(
          v.statements.flatMap((s) =>
            s.kind === 'Return' && s.value
              ? [
                  node('Assignment', {
                    name: item.name,
                    operator: '=',
                    value: s.value,
                  }),
                  node('LoopControl', { action: 'break' }),
                ]
              : [s]
          )
        )
      : v
  );
  return [...body, { ...result, mutable: true }, updated];
}

// Track emptiness only for accumulators whose writes have a known text
// length category. Printing an integer always produces at least one digit.
export function trackText(input, knownWords = []) {
  const { items, nonempty } = textTables(input);
  for (const id of knownWords) {
    nonempty.add(id);
  }
  const keys = new Set();
  walk(items, (v) => {
    if (
      v.kind === 'TextCompare' &&
      v.arguments[0].kind === 'Name' &&
      v.arguments[1].kind === 'Text' &&
      v.arguments[1].value === ''
    ) {
      keys.add(v.arguments[0].name);
    }
  });
  if (keys.size !== 1) {
    return items;
  }
  const [key] = keys;
  const flag = 'utarraynonempty';
  let valid = true;
  function mark(item) {
    if (
      item.name !== key ||
      !['Assignment', 'Declaration'].includes(item.kind)
    ) {
      return [item];
    }
    const { value } = item;
    let n = 1;
    if (value.kind === 'Text') {
      n = Number(value.value.length > 0);
    } else if (
      value.kind !== 'Interpolation' ||
      !value.parts.some(
        (p) =>
          p.type === 'integer' ||
          (p.kind === 'Text' && p.value.length) ||
          (p.kind === 'Index' && nonempty.has(p.array.name))
      )
    ) {
      valid = false;
    }
    const update =
      item.kind === 'Declaration'
        ? { ...declare(flag, 'integer', number(n)), mutable: true }
        : node('Assignment', { name: flag, value: number(n), operator: '=' });
    return [item, update];
  }
  const result = rewrite(block(items), (v) => {
    if (v.kind === 'Block') {
      return block(v.statements.flatMap(mark));
    }
    if (
      v.kind === 'Binary' &&
      ['equal', 'notEqual'].includes(v.operator) &&
      v.left.kind === 'TextCompare' &&
      integer(v.right) &&
      v.right.value === 0 &&
      v.left.arguments[0].kind === 'Name' &&
      v.left.arguments[0].name === key &&
      v.left.arguments[1].kind === 'Text' &&
      v.left.arguments[1].value === ''
    ) {
      return { ...v, left: name(flag) };
    }
    return v;
  });
  return valid ? result.statements : items;
}

// A false return from the outer loop skips both the rest of the loop
// and the final predicate. Nested loops must keep their own break targets.
function predicate(items, condition) {
  const outer = items.pop();
  if (outer?.kind !== 'While') {
    return;
  }
  const flag = 'utarrayactive';
  const fail = [
    node('Assignment', { name: flag, operator: '=', value: number(0) }),
    node('LoopControl', { action: 'break' }),
  ];
  function replace(s) {
    if (s.kind === 'Return' && s.value?.kind === 'Boolean' && !s.value.value) {
      return fail;
    }
    if (s.kind !== 'If') {
      return [s];
    }
    const branch = (b) => block(b.statements.flatMap(replace));
    return [
      {
        ...s,
        then: branch(s.then),
        ...(s.otherwise ? { otherwise: branch(s.otherwise) } : {}),
      },
    ];
  }
  const print = (n) => node('Print', { value: number(n), newline: true });
  const test = node('If', {
    condition,
    then: block([print(1)]),
    otherwise: block([print(0)]),
  });
  items.push(
    { ...declare(flag, 'integer', number(1)), mutable: true },
    { ...outer, body: block(outer.body.statements.flatMap(replace)) },
    node('If', {
      condition: binary('equal', name(flag), number(1)),
      then: block([test]),
      otherwise: block([print(0)]),
    })
  );
  return true;
}

// A taken return must skip all subsequent statements, including reads
// that require the guard to be false. Build the fallthrough arm backwards.
function finishOutput(
  items,
  result,
  print = (value) => node('Print', { value, newline: true })
) {
  items.push(print(result));
  for (let i = items.length - 2; i >= 0; i--) {
    const guard = items[i];
    const arm = guard.then?.statements;
    if (
      guard.kind === 'If' &&
      !guard.otherwise &&
      arm?.length === 1 &&
      arm[0].kind === 'Return' &&
      arm[0].value
    ) {
      items[i] = {
        ...guard,
        then: block([print(arm[0].value)]),
        otherwise: block(items.splice(i + 1)),
      };
    }
  }
}

// Only unmodified parameters retain their input values throughout the body.
// Check every call before pruning a guard or proving a divisor positive.
function scalarColumns(fn, args) {
  const columns = new Map();
  fn.parameters
    .filter((p) => p.type === 'integer')
    .forEach((p, i) => columns.set(p.name, args[i]));
  walk(fn.body, (v) => {
    if (
      ['Assignment', 'Declaration', 'CountingLoop', 'ForEach'].includes(v.kind)
    ) {
      columns.delete(v.name ?? v.variable);
    }
  });
  return columns;
}

function bodyOf(fn, key, helpers, args, knownWords) {
  let count = 0;
  walk([fn.body, ...helpers.values()], () => {
    count++;
  });
  if (count > 512) {
    return;
  }
  const helper = helpers.values().next().value;
  if (helper?.returnType === 'array') {
    const updated = inlineArrayUpdates(fn, helper, key, integer);
    if (!updated) {
      return;
    }
    fn = updated;
  }
  const columns = scalarColumns(fn, args);
  const reachable = fn.body.statements.filter((s) => {
    const c = s.condition;
    if (
      s.kind !== 'If' ||
      s.otherwise ||
      c.operator !== 'equal' ||
      c.left.kind !== 'Name' ||
      !integer(c.right)
    ) {
      return true;
    }
    return !columns.get(c.left.name)?.every((n) => n.value !== c.right.value);
  });
  let site = 0;
  const body = rewrite(block(reachable), (v) =>
    v.kind === 'Block'
      ? block(v.statements.flatMap((s) => expand(s, helpers, site++)))
      : v
  );
  const items = [...body.statements];
  const last = items.pop();
  // A body with no helpers cannot expand. It can use the full input
  // budget while inlined helpers must still fit the smaller output cap.
  const lengths = inspect(body, key, fn.parameters, helpers.size ? 256 : 512);
  if (last?.kind !== 'Return' || !last.value || !lengths) {
    return;
  }
  if (fn.returnType === 'boolean') {
    if (!predicate(items, last.value)) {
      return;
    }
  } else {
    finishOutput(items, last.value);
  }
  let guard = 0;
  const guarded = (s) => {
    if (s.kind !== 'If' || !s.otherwise || s.condition.operator !== 'and') {
      return [s];
    }
    // Branch before the indexed operand, keeping a single copy of each
    // arm even when either one declares locals or contains nested tests.
    const id = `utarrayguard${guard++}`;
    return [
      { ...declare(id, 'integer', number(0)), mutable: true },
      node('If', {
        condition: s.condition.left,
        then: block([
          node('If', {
            condition: s.condition.right,
            then: block([
              node('Assignment', { name: id, operator: '=', value: number(1) }),
            ]),
          }),
        ]),
      }),
      { ...s, condition: binary('equal', name(id), number(1)) },
    ];
  };
  return rewrite(block(trackText(items, knownWords)), (v) => {
    if (v.kind === 'Block') {
      return block(v.statements.flatMap(guarded));
    }
    if (v.kind === 'Length' && v.array.name === key) {
      return name(size);
    }
    if (lengthDivision(v, lengths)) {
      return { ...v, operator: 'divide' };
    }
    return floorDivision(v) ?? shortCircuit(v);
  }).statements;
}

// Bound duplication when expanding a compound dividend or divisor.
function arithmetic(v, depth = 0) {
  return (
    v.kind === 'Name' ||
    integer(v) ||
    (depth < 2 &&
      v.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(v.operator) &&
      arithmetic(v.left, depth + 1) &&
      arithmetic(v.right, depth + 1))
  );
}

// Subtract the divisor-signed remainder before truncating. This works
// for either sign. Flow simulation rejects zero or overflow on any row.
function floorDivision(v) {
  if (
    v.kind === 'Binary' &&
    v.operator === 'floorDivide' &&
    (v.left.kind === 'Index' || arithmetic(v.left)) &&
    arithmetic(v.right) &&
    v.right.value !== 0
  ) {
    const rem = binary('remainder', v.left, v.right);
    const mod = binary('remainder', binary('add', rem, v.right), v.right);
    return binary('divide', binary('subtract', v.left, mod), v.right);
  }
}

// Preserve the source's short circuit when the first comparison protects
// an indexed read. SQLite can evaluate either side of AND or OR first.
function shortCircuit(v) {
  if (v.kind === 'While' && v.condition.operator === 'and') {
    const { left, right } = v.condition;
    const test = node('If', {
      condition: right,
      then: v.body,
      otherwise: block([node('LoopControl', { action: 'break' })]),
    });
    const loop = { ...v, condition: left, body: block([test]) };
    return left.operator === 'and' ? shortCircuit(loop) : loop;
  }
  if (v.kind === 'If' && v.condition.operator === 'or') {
    return shortCircuitOr(v);
  }
  if (v.kind === 'If' && !v.otherwise && v.condition.operator === 'and') {
    const { left, right } = v.condition;
    const inner = node('If', { condition: right, then: v.then });
    return node('If', { condition: left, then: block([inner]) });
  }
  return v;
}

function shortCircuitOr(v) {
  if (
    v.otherwise &&
    v.condition.right.operator === 'and' &&
    [...v.then.statements, ...v.otherwise.statements].every((s) =>
      ['Assignment', 'IndexAssignment'].includes(s.kind)
    )
  ) {
    const { left, right } = v.condition;
    const last = { ...v, condition: right.right };
    const inner = { ...v, condition: right.left, then: block([last]) };
    return { ...v, condition: left, otherwise: block([inner]) };
  }
  if (
    !v.otherwise &&
    v.then.statements.every((s) =>
      ['Assignment', 'IndexAssignment'].includes(s.kind)
    )
  ) {
    const { left, right } = v.condition;
    return {
      ...v,
      condition: left,
      otherwise: block([{ ...v, condition: right }]),
    };
  }
  return v;
}

function signature(fn) {
  const params = fn.parameters;
  const arrays = params.filter((p) => p.type === 'array');
  if (
    // Each vector has separate data and offset columns. The flow planner
    // checks the combined storage, step count and bounds of every read.
    params.length > 6 ||
    arrays.length > 4 ||
    !arrays.length ||
    params.some(
      (p) =>
        !['array', 'integer'].includes(p.type) || p.name.startsWith('utarray')
    ) ||
    new Set(params.map((p) => p.name)).size !== params.length
  ) {
    return;
  }
  return {
    key: arrays[0].name,
    arrays,
    index: params.indexOf(arrays[0]),
  };
}

// Functions with matching signatures share an input vector. Tag each
// row with the function that reads it.
function taggedRows(main, functions) {
  const tags = [];
  const rows = [];
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const call = printedCall(item);
    const tag = functions.findIndex((f) => f.name === call?.callee);
    if (tag < 0 || item.kind !== 'Print' || tags.length >= 63) {
      return;
    }
    tags.push(number(tag));
    rows.push({ ...item, value: { ...call, callee: functions[0].name } });
  }
  return { tags, table: inputs(block(rows), functions[0], 0) };
}

// Dispatch each row to its original helper. Only the input vector and
// its length are shared. Local slots (including counters) stay private.
function dispatch(program) {
  const { functions, main } = program;
  let count = 0;
  walk(functions, () => {
    count++;
  });
  if (
    count > 512 ||
    !functions.every(
      (f) =>
        f.parameters.length === functions[0].parameters.length &&
        signature(f)?.index === 0 &&
        f.parameters.slice(1).every((p) => p.type === 'integer') &&
        ['integer', 'text'].includes(f.returnType)
    )
  ) {
    return;
  }
  const { tags, table } = taggedRows(main, functions) ?? {};
  if (!table) {
    return;
  }
  const key = 'utarrayinput';
  const target = 'utarraytarget';
  const items = [];
  for (const [i, fn] of functions.entries()) {
    const param = fn.parameters[0].name;
    const raw = bodyOf(fn, param, new Map(), table.args);
    const body = raw && finishArrayCalls(raw, fn);
    if (!body) {
      return;
    }
    const local = (id) => {
      if (id === param) {
        return key;
      }
      return id === size ? size : `utarrayfn${i}x${id}`;
    };
    const then = rewrite(block(body), (v) => {
      if (v.name) {
        return { ...v, name: local(v.name) };
      }
      if (v.variable) {
        return { ...v, variable: local(v.variable) };
      }
      return v;
    });
    const bindings = fn.parameters
      .slice(1)
      .map((p, j) =>
        declare(local(p.name), 'integer', at(scalars + j, name(row)))
      );
    items.push(
      node('If', {
        condition: binary('equal', at(target, name(row)), number(i)),
        then: block([...bindings, ...then.statements]),
      })
    );
  }
  const statements = [
    ...chunks(data, table.values),
    ...table.args.map((args, j) => vector(scalars + j, args)),
    vector(target, tags),
    vector(offsets, table.starts),
    loop(row, number(tags.length), [
      ...copyInput(key, table.values.length),
      ...items,
    ]),
  ];
  return { ...program, functions: [], main: { ...main, statements } };
}

function literalVector(arg, type, body) {
  // Straight-line lookups keep the compact shared word dictionary.
  const repeats = body.statements.some((v) =>
    ['While', 'CountingLoop'].includes(v.kind)
  );
  return (
    ['array<text>', 'array'].includes(type) &&
    arg.kind === 'ArrayLiteral' &&
    arg.type === type &&
    arg.elements.length > 0 &&
    arg.elements.length <=
      (type === 'array<text>' && repeats ? arrayArity : 64) &&
    arg.elements.every((v) =>
      type === 'array' ? integer(v) : v.kind === 'Text'
    )
  );
}

function closedCalls(main, fn, output = 'text', maxParams = 5) {
  const calls = main.statements.filter(
    (s) => !['Blank', 'Comment'].includes(s.kind)
  );
  if (
    fn.parameters.length > maxParams ||
    !calls.length ||
    calls.length > 64 ||
    fn.returnType !== output ||
    !calls.every(
      (s) =>
        s.kind === 'Print' &&
        s.newline &&
        s.value?.kind === 'Call' &&
        s.value.callee === fn.name &&
        s.value.arguments.length === fn.parameters.length
    )
  ) {
    return;
  }
  return calls.map((s) => s.value.arguments);
}

// Index Unicode scalars as text, using one immutable table per literal.
// The flow planner still checks the bounds of each individual access.
function scalarLookups(items, bindings) {
  const keys = new Map();
  return rewrite(items, (v) => {
    if (v.kind !== 'TextItem' || v.arguments[0].kind !== 'Text') {
      return v;
    }
    const [literal, index] = v.arguments;
    const chars = Array.from(literal.value);
    if (!chars.length || chars.length > 64) {
      return v;
    }
    if (!keys.has(literal.value)) {
      const key = `utarrayliteral${keys.size}`;
      keys.set(literal.value, key);
      bindings.push(
        declare(
          key,
          'array<text>',
          node('ArrayLiteral', { elements: chars.map(text) })
        )
      );
    }
    return { ...at(keys.get(literal.value), index), type: 'text' };
  });
}

function nonemptyWords(type, first) {
  return (
    type === 'array<text>' && first.elements.every((v) => v.value.length > 0)
  );
}

// Hoist identical, read-only arrays. Varying integer arguments are columns
// of the call table, read afresh at the start of each loop iteration.
function bindArrays(main, fn) {
  const calls = closedCalls(main, fn);
  const nonempty = new Set();
  if (!calls) {
    return;
  }
  const bindings = [];
  const locals = [];
  const columns = [];
  const lengths = new Map();
  const names = new Set();
  for (const [i, p] of fn.parameters.entries()) {
    if (names.has(p.name) || p.name.startsWith('utarray')) {
      return;
    }
    names.add(p.name);
    const args = calls.map((values) => values[i]);
    if (p.type === 'integer' && args.every(integer)) {
      const key = scalars + columns.length;
      bindings.push(vector(key, args));
      locals.push(declare(p.name, p.type, at(key, name(row))));
      columns.push(args);
      continue;
    }
    const first = args[0];
    if (
      !args.every(
        (arg) =>
          literalVector(arg, p.type, fn.body) &&
          arg.elements.length === first.elements.length &&
          arg.elements.every((v, j) => v.value === first.elements[j].value)
      )
    ) {
      return;
    }
    if (nonemptyWords(p.type, first)) {
      nonempty.add(p.name);
    }
    lengths.set(p.name, first.elements.length);
    bindings.push(declare(p.name, p.type, first));
  }
  let changed = false;
  const body = rewrite(fn.body, (v) => {
    if (
      ['Assignment', 'IndexAssignment'].includes(v.kind) &&
      lengths.has(v.name)
    ) {
      changed = true;
    }
    if (v.kind === 'Length' && lengths.has(v.array.name)) {
      return number(lengths.get(v.array.name));
    }
    return v;
  });
  const raw =
    !changed && bodyOf({ ...fn, body }, '', new Map(), columns, nonempty);
  const items = raw && finishArrayCalls(raw, fn);
  if (!items) {
    return;
  }
  return bindRows(locals, items, bindings, calls, columns, items === raw);
}

function bindRows(locals, items, bindings, calls, columns, direct) {
  const statements = [...locals, ...scalarLookups(items, bindings)];
  if (direct && calls.length > 1) {
    scopeTables(bindings, statements);
  }
  return direct && calls.length === 1 && !columns.length
    ? [...bindings, ...statements]
    : [...bindings, loop(row, number(calls.length), statements)];
}

// A scratch table can grow between increasing calls when its capacity is
// unobservable and the argument only controls the number of iterations.
// Reuse the state at each stop, including across gaps in the requested rows.
function prefixTable(table, limit) {
  return (
    table.kind === 'Declaration' &&
    table.value?.kind === 'NewArray' &&
    table.value.length?.kind === 'Name' &&
    table.value.length.name === limit &&
    integer(table.value.fill)
  );
}

function prefixBody(fn, limit) {
  const items = fn.body.statements;
  const [table, state, scan, result] = items;
  const bound = (v) => v?.kind === 'Name' && v.name === limit;
  if (
    items.length !== 4 ||
    !prefixTable(table, limit) ||
    state.kind !== 'Declaration' ||
    !integer(state.value) ||
    scan.kind !== 'CountingLoop' ||
    !integer(scan.start) ||
    ![0, 1].includes(scan.start.value) ||
    !bound(scan.end) ||
    result.kind !== 'Return' ||
    result.value?.kind !== 'Name' ||
    result.value.name !== state.name
  ) {
    return;
  }
  let independent = true;
  walk(scan.body, (v) => {
    if (
      v.name === limit ||
      [
        'Length',
        'NewArray',
        'ArrayLiteral',
        'While',
        'CountingLoop',
        'ForEach',
        'LoopControl',
        'Return',
        'Print',
      ].includes(v.kind)
    ) {
      independent = false;
    }
  });
  walk(fn.body, (v) => {
    if ([v.name, v.variable].some((key) => key === row || key === data)) {
      independent = false;
    }
  });
  if (independent) {
    return {
      table,
      state,
      scan,
      output: node('Print', { value: result.value, newline: true }),
    };
  }
}

function prefixInputs(program) {
  const calls = integerCallInputs(program, () => undefined);
  if (
    calls?.function_.parameters.length !== 1 ||
    calls.rows.length < 2 ||
    calls.rows.length > 32
  ) {
    return;
  }
  const limit = calls.function_.parameters[0].name;
  const parts = prefixBody(calls.function_, limit);
  const stops = calls.rows.map((call) => call?.arguments[0]);
  if (
    !parts ||
    !stops.every((end, i) => end > (stops[i - 1] ?? 0) && end <= 1024)
  ) {
    return;
  }
  const { table, state, scan, output } = parts;
  const closed = (statements) => ({
    ...program,
    functions: [],
    main: { ...program.main, statements },
  });
  // A larger allocation could conceal an invalid earlier subscript. Prove
  // each original call with its own length before sharing the workspace.
  for (const stop of stops) {
    if (
      !planIntegerFlow(
        closed([
          declare(limit, 'integer', number(stop)),
          table,
          state,
          scan,
          output,
        ])
      )
    ) {
      return;
    }
  }
  const key = scan.variable;
  const advance = node('Assignment', {
    name: key,
    operator: '=',
    value: binary('add', name(key), number(1)),
  });
  const result = closed([
    vector(data, stops.map(number)),
    { ...table, value: { ...table.value, length: number(stops.at(-1)) } },
    state,
    { ...declare(key, 'integer', scan.start), mutable: true },
    loop(row, number(stops.length), [
      declare(limit, 'integer', at(data, name(row))),
      node('While', {
        condition: binary('less', name(key), name(limit)),
        body: block([...scan.body.statements, advance]),
      }),
      output,
    ]),
  ]);
  return planIntegerFlow(result) ? result : undefined;
}

function forwardedCall(item, functions) {
  const call = printedCall(item);
  const wrapper = functions.get(call?.callee);
  if (
    item.kind !== 'Print' ||
    call?.kind !== 'Call' ||
    !wrapper ||
    wrapper.parameters.length !== call.arguments.length ||
    wrapper.body.statements.length !== 1
  ) {
    return;
  }
  const [exit] = wrapper.body.statements;
  const inner = exit.value;
  if (exit.kind !== 'Return' || inner?.kind !== 'Call') {
    return;
  }
  return { wrapper, call, inner };
}

function forwardedArguments(call, wrapper, inner, target) {
  const args = [];
  let next = 0;
  for (const value of inner.arguments) {
    const { type } = target.parameters[args.length];
    if (integer(value) && type === 'integer') {
      args.push(value);
      continue;
    }
    const param = wrapper.parameters[next];
    if (
      value.kind !== 'Name' ||
      !param ||
      value.name !== param.name ||
      type !== param.type
    ) {
      return;
    }
    args.push(call.arguments[next++]);
  }
  if (next !== call.arguments.length) {
    return;
  }
  return args;
}

// Fold wrappers such as rank(scores, names) -> sort(scores, names, 2).
// Every parameter must be forwarded once, in order. The ordinary single
// function path then validates literal inputs and proves the array bounds.
function forwardedRows(program, functions) {
  if (functions.size < 2) {
    return;
  }
  const used = new Set();
  const statements = [];
  let target;
  for (const item of program.main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      statements.push(item);
      continue;
    }
    const row = forwardedCall(item, functions);
    if (!row) {
      return;
    }
    const { wrapper, call, inner } = row;
    target ??= functions.get(inner.callee);
    if (
      !target ||
      target.name !== inner.callee ||
      target.returnType !== wrapper.returnType ||
      target.parameters.length !== inner.arguments.length
    ) {
      return;
    }
    const args = forwardedArguments(call, wrapper, inner, target);
    if (!args) {
      return;
    }
    used.add(wrapper.name);
    statements.push({ ...item, value: { ...inner, arguments: args } });
  }
  if (target && !used.has(target.name) && used.size + 1 === functions.size) {
    return {
      ...program,
      functions: [target],
      main: { ...program.main, statements },
    };
  }
}

function multipleCallees(main, id) {
  return main.statements.some((s) => {
    const call = printedCall(s);
    return call?.kind === 'Call' && call.callee !== id;
  });
}

function validHelpers(program, fields, helpers, fn) {
  return (
    fn &&
    helpers.size === program.functions.length &&
    !program.mainParameters?.length &&
    program.functions.every(
      (f) =>
        f.kind === 'Function' &&
        !f.comments?.length &&
        Object.keys(f).every((k) => fields.has(k)) &&
        (['integer', 'text', 'boolean'].includes(f.returnType) ||
          (f !== fn && helpers.size <= 3 && f.returnType === 'array'))
    )
  );
}

// A shared delimiter needs no per-call column.
// Only substitute short literal arguments in closed, read-only bindings.
function sharedDelimiters(main, fn) {
  const calls = closedCalls(main, fn, 'text', 16);
  if (
    !calls ||
    new Set(fn.parameters.map((p) => p.name)).size !== fn.parameters.length
  ) {
    return;
  }
  const constants = new Map();
  const keep = [];
  for (const [i, p] of fn.parameters.entries()) {
    if (p.type !== 'text') {
      keep.push(i);
      continue;
    }
    const first = calls[0][i];
    if (
      first.kind !== 'Text' ||
      [...first.value].length !== 1 ||
      !calls.every(
        (args) => args[i].kind === 'Text' && args[i].value === first.value
      )
    ) {
      return;
    }
    constants.set(p.name, first);
  }
  let valid = true;
  walk(fn.body, (v) => {
    if (
      v.kind !== 'Name' &&
      (constants.has(v.name) || constants.has(v.variable))
    ) {
      valid = false;
    }
  });
  if (!valid) {
    return;
  }
  const body = rewrite(
    fn.body,
    (v) => (v.kind === 'Name' && constants.get(v.name)) || v
  );
  const statements = main.statements.map((s) =>
    s.kind === 'Print'
      ? {
          ...s,
          value: {
            ...s.value,
            arguments: keep.map((i) => s.value.arguments[i]),
          },
        }
      : s
  );
  return {
    fn: { ...fn, body, parameters: keep.map((i) => fn.parameters[i]) },
    main: { ...main, statements },
  };
}

export function specializeArrayInputs(program, fields) {
  const id = program.main.statements.map(printedCall).find(Boolean)?.callee;
  const helpers = new Map(program.functions.map((f) => [f.name, f]));
  const fn = helpers.get(id);
  if (!validHelpers(program, fields, helpers, fn)) {
    return;
  }
  const ranked = rankedWords(program, printedCall);
  if (ranked) {
    const result = specializeArrayInputs(ranked.program, fields);
    if (result) {
      result.main.statements.unshift(...ranked.prefix);
      return result;
    }
  }
  const folded = forwardedRows(program, helpers);
  if (folded) {
    return specializeArrayInputs(folded, fields);
  }
  if (multipleCallees(program.main, id)) {
    return dispatch(program);
  }
  helpers.delete(id);
  return specializeHelpers(program, fields, fn, helpers);
}

function specializeHelpers(program, fields, fn, helpers) {
  if (
    helpers.size === 2 &&
    [...helpers.values()].some((f) => f.returnType === 'array')
  ) {
    const composed = composeArrays(fn, helpers) ?? vectorResults(fn, helpers);
    return composed && specializeColumns(program, composed, new Map());
  }
  if (
    [...helpers.values()].some(
      (f) => !['integer', 'array', 'text'].includes(f.returnType)
    )
  ) {
    return;
  }
  if (fn.parameters.some((p) => p.type === 'array<text>')) {
    if (!helpers.size && fn.parameters.some((p) => p.type === 'text')) {
      const folded = sharedDelimiters(program.main, fn);
      if (folded) {
        return specializeArrayInputs(
          { ...program, main: folded.main, functions: [folded.fn] },
          fields
        );
      }
    }
    const statements = !helpers.size && bindArrays(program.main, fn);
    if (statements) {
      return {
        ...program,
        functions: [],
        main: { ...program.main, statements },
      };
    }
    const words = closedCalls(program.main, fn) && wordInputs(program.main, fn);
    if (!words) {
      return;
    }
    const result = specializeColumns(
      { ...program, main: words.main },
      words.fn,
      helpers,
      words.nonempty
    );
    if (result) {
      const bindings = [];
      const projected = words.project(result.main.statements);
      const items = scalarLookups(projected, bindings);
      result.main.statements = [...bindings, ...items];
    }
    return result;
  }
  return specializeColumns(program, fn, helpers);
}

function specializeLookup(program, fn, helpers) {
  if (
    !helpers.size &&
    fn.parameters.length === 1 &&
    fn.parameters[0].type === 'text'
  ) {
    const calls = closedCalls(program.main, fn, 'integer');
    const lookup = calls && wordLookup(fn, calls, { data, scalars, row });
    if (lookup) {
      const statements = [
        vector(data, lookup.entries),
        vector(scalars, lookup.keys),
        loop(row, number(calls.length), textExits(lookup.body)),
      ];
      return {
        ...program,
        functions: [],
        main: { ...program.main, statements },
      };
    }
  }
}

function specializeColumns(program, fn, helpers, knownWords) {
  const params = signature(fn);
  if (!params) {
    return specializeLookup(program, fn, helpers) ?? prefixInputs(program);
  }
  const { key, index } = params;
  const table = inputs(program.main, fn, index);
  if (!table) {
    return;
  }
  const raw = bodyOf(fn, key, helpers, table.args, knownWords);
  const items = raw && finishArrayCalls(raw, fn);
  return items && batch(program, fn, params, table, items);
}

function finishArrayCalls(items, fn) {
  let early = false,
    collision = false;
  walk(items, (v) => {
    early ||= v.kind === 'Return';
    collision ||= (v.name ?? v.variable) === 'utreturned';
  });
  if (early) {
    if (collision || fn.parameters.some((p) => p.name === 'utreturned')) {
      return;
    }
    return textExits(items);
  }
  return items;
}

function batch(program, fn, { key, arrays }, table, items) {
  const statements = chunks(data, table.values);
  const inner = copyInput(key, table.values.length);
  for (let i = 1; i < arrays.length; i++) {
    const column = inputs(program.main, fn, fn.parameters.indexOf(arrays[i]));
    if (!column) {
      return;
    }
    const suffix = String(i + 1);
    statements.push(
      ...chunks(data + suffix, column.values),
      vector(offsets + suffix, column.starts)
    );
    inner.push(...copyInput(arrays[i].name, column.values.length, suffix));
  }
  fn.parameters
    .filter((p) => p.type === 'integer')
    .forEach((p, i) => {
      const column = i ? scalars + i : scalars;
      statements.push(vector(column, table.args[i]));
      inner.push(declare(p.name, 'integer', at(column, name(row))));
    });
  inner.push(...scalarLookups(items, statements));
  statements.push(
    vector(offsets, table.starts),
    loop(row, number(table.starts.length - 1), inner)
  );
  return { ...program, functions: [], main: { ...program.main, statements } };
}

// Use the SQLite writer's full JSON array arity to save state columns. A row
// can span the split, so choose its source by absolute element position.
function chunks(key, values) {
  // Six bytes fit exactly in both SQLite and binary64. Keep offsets in bytes
  // so an input can start or end in the middle of a cell.
  if (values.length > 1024) {
    const powers = Array.from({ length: 6 }, (_, i) => 256 ** i);
    const cells = [];
    for (let i = 0; i < values.length; i += 6) {
      const part = values.slice(i, i + 6);
      cells.push(number(part.reduce((n, v, j) => n + v.value * powers[j], 0)));
    }
    return [vector(`${key}powers`, powers.map(number)), ...chunks(key, cells)];
  }
  const arrays = [vector(key, values.slice(0, arrayArity))];
  for (let start = arrayArity; start < values.length; start += arrayArity) {
    arrays.push(
      vector(`${key}tail${start}`, values.slice(start, start + arrayArity))
    );
  }
  return arrays;
}
function copyInput(key, count, suffix = '') {
  // Named lengths support empty fills, so input arrays need no padding.
  const source = `${data}${suffix}`;
  const positions = `${offsets}${suffix}`;
  const start = at(positions, name(row));
  const length = `${size}${suffix}`;
  const cursor = `utarraycursor${suffix}`;
  const end = at(positions, binary('add', name(row), number(1)));
  const index = binary('add', start, name(cursor));
  const packed = count > 1024;
  const pos = packed ? binary('divide', index, number(6)) : index;
  const copy = (cell) => {
    let value = cell;
    if (packed) {
      const power = at(
        `${source}powers`,
        binary('remainder', index, number(6))
      );
      value = binary('remainder', binary('divide', cell, power), number(256));
    }
    return node('IndexAssignment', { name: key, index: name(cursor), value });
  };
  // Split at chunk boundaries so each element needs at most four guards,
  // even in the largest input. Each branch only indexes its own chunk.
  function select(lo, hi) {
    if (hi - lo <= 1) {
      const offset = lo * arrayArity;
      return lo
        ? copy(
            at(
              `${source}tail${offset}`,
              binary('subtract', pos, number(offset))
            )
          )
        : copy(at(source, pos));
    }
    const mid = Math.ceil((lo + hi) / 2);
    return node('If', {
      condition: binary('less', pos, number(mid * arrayArity)),
      then: block([select(lo, mid)]),
      otherwise: block([select(mid, hi)]),
    });
  }
  const step = select(
    0,
    Math.ceil(count / (packed ? 6 * arrayArity : arrayArity))
  );
  return [
    declare(length, 'integer', binary('subtract', end, start)),
    {
      ...declare(
        key,
        'array',
        node('NewArray', { length: name(length), fill: number(0) })
      ),
      elementsAssigned: true,
    },
    loop(cursor, name(length), [step]),
  ];
}
