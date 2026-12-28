// Schedule mutually recursive integer sequences by dependency. The closed
// inputs let us prove each lookup is in range and initialized before use.
// Emit the arithmetic and nested array reads, never precomputed answers.
const operators = new Map([
  ['add', ['+', (a, b) => a + b]],
  ['subtract', ['-', (a, b) => a - b]],
  ['multiply', ['*', (a, b) => a * b]],
]);

function requireSequence(condition) {
  if (!condition) {
    throw new RangeError('Not a bounded integer sequence');
  }
}
function literal([kind, value]) {
  requireSequence(
    kind === 'number' && /^-?\d+$/u.test(value) && Number.isSafeInteger(+value)
  );
  return Number(value);
}

function sequence(fn) {
  const params = fn.parameters?.[1];
  const [branch, base] = fn.body;
  requireSequence(
    params?.length === 1 &&
      fn.body.length === 2 &&
      branch.kind === 'if' &&
      branch.body.length === 1 &&
      branch.body[0].kind === 'return-value' &&
      base.kind === 'return-value'
  );
  const key = params[0][1];
  const [kind, test] = branch.condition;
  requireSequence(
    kind === 'greater' &&
      test.left[0] === 'name' &&
      test.left[1] === key &&
      literal(test.right) === 0
  );
  return { key, rule: branch.body[0].value, values: [literal(base.value)] };
}

function schedule(functions, body) {
  const tables = new Map();
  const writes = [];
  const active = new Set();
  let budget = 2048;
  function demand(table, index, depth) {
    requireSequence(index >= 0 && index < 64);
    if (table.values[index] !== undefined) {
      return table.values[index];
    }
    const key = `${table.name}/${index}`;
    requireSequence(!active.has(key) && active.size < 64);
    active.add(key);
    const result = expression(table.rule, table, index, depth + 1);
    active.delete(key);
    writes.push({ table, index, result });
    requireSequence(writes.length <= 96);
    table.values[index] = result.value;
    return result.value;
  }
  function expression([kind, arg], current, position, depth = 0) {
    requireSequence(--budget >= 0 && depth < 96);
    const sub = (term) => expression(term, current, position, depth + 1);
    if (kind === 'number' || kind === 'name') {
      requireSequence(kind !== 'name' || current?.key === arg);
      const value = kind === 'number' ? literal([kind, arg]) : position;
      return { value, emit: () => String(value) };
    }
    if (kind === 'call') {
      const [type, name] = arg.callee;
      requireSequence(
        type === 'name' && functions.has(name) && arg.arguments[1].length === 1
      );
      if (!tables.has(name)) {
        tables.set(name, { name, ...sequence(functions.get(name)) });
      }
      const table = tables.get(name);
      const index = sub(arg.arguments[1][0]);
      const value = demand(table, index.value, depth);
      return {
        value,
        emit: (flow) => flow.element(table.column, index.emit(flow)),
      };
    }
    requireSequence(operators.has(kind));
    const [op, evaluate] = operators.get(kind);
    const left = sub(arg.left),
      right = sub(arg.right);
    const value = evaluate(left.value, right.value);
    requireSequence(Number.isSafeInteger(value));
    return {
      value,
      emit: (flow) => `(${left.emit(flow)} ${op} ${right.emit(flow)})`,
    };
  }
  const outputs = body.map(({ kind, value }) => {
    requireSequence(kind === 'print-line' && value[0] === 'call');
    return expression(value);
  });
  requireSequence(
    tables.size > 1 &&
      tables.size <= 16 &&
      writes.length > 0 &&
      tables.size + writes.length + outputs.length <= 128
  );
  return { tables, writes, outputs };
}

export function sequenceCalls(flow, body) {
  if (flow.functions.size < 2 || body.length > 96) {
    return false;
  }
  let plan;
  try {
    plan = schedule(flow.functions, body);
  } catch (error) {
    if (error instanceof RangeError) {
      return false;
    }
    throw error;
  }
  for (const table of plan.tables.values()) {
    const cells = Array(table.values.length).fill(0);
    cells[0] = table.values[0];
    table.column = flow.column(cells);
  }
  for (const { table, index, result } of plan.writes) {
    flow.arrayWrite(table.column, String(index), result.emit(flow));
  }
  for (const result of plan.outputs) {
    flow.emit({ output: result.emit(flow) });
  }
  return true;
}
