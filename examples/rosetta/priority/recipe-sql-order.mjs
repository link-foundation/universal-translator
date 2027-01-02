// A comparison of two literal table entries can use their scalar-order
// ranks. Values in the SQL query still come from the original subscripts.
import { vectorSlices } from './recipe-sql-arrays.mjs';
import { compare } from './recipe-sql-literals.mjs';
import { modifiesTable, predicateCalls } from './recipe-sql-guards.mjs';
import { loopResult } from './recipe-sql-returns.mjs';
import { render, unsupported } from './recipe-sql-render.mjs';

const words = ['name', Symbol('wordDictionary')];
const zero = (term) => term?.[0] === 'number' && term[1] === '0';
function entries([kind, value]) {
  if (kind === 'new-array' && zero(value.length) && zero(value.fill)) {
    return [];
  }
  if (
    kind === 'array' &&
    value.elements[1].length <= 100 &&
    value.elements[1].every(([t]) => t === 'text')
  ) {
    return value.elements[1].map(([, s]) => s);
  }
  if (
    kind === 'array' &&
    value.elements[1].length <= 100 &&
    value.elements[1].every(
      ([t, n]) =>
        t === 'number' && /^\d+$/u.test(n) && Number.isSafeInteger(Number(n))
    )
  ) {
    return value.elements[1].map(([, n]) => Number(n));
  }
}

function collectColumns(args, types, dictionary) {
  for (const [index, list] of args.entries()) {
    if (!list.length) {
      continue;
    }
    types[index] ??= typeof list[0];
    if (types[index] !== typeof list[0]) {
      return false;
    }
    if (types[index] === 'string') {
      for (const word of list) {
        dictionary.add(word);
      }
    }
  }
  return true;
}

function inputs(functions, calls) {
  const rows = [];
  const dictionary = new Set(['']);
  const types = [];
  for (const item of calls) {
    if (item.kind !== 'print-line' || item.value[0] !== 'call') {
      return;
    }
    const call = item.value[1];
    const fn = functions.get(call.callee[1]);
    const args = call.arguments[1].map(entries);
    if (
      !fn?.parameters ||
      !args.length ||
      args.length !== fn.parameters[1].length ||
      args.some((v) => !v)
    ) {
      return;
    }
    if (!collectColumns(args, types, dictionary)) {
      return;
    }
    if (dictionary.size > 100) {
      return;
    }
    rows.push({ fn, args });
  }
  return { rows, dictionary: [...dictionary].sort(compare), types };
}

function ordered(term, read) {
  const [kind, arg] = term;
  if (
    ![
      'less',
      'less-or-equal',
      'greater',
      'greater-or-equal',
      'equal',
      'not-equal',
    ].includes(kind)
  ) {
    return;
  }
  if (read(arg.left) && read(arg.right)) {
    return term;
  }
  if (arg.left[1]?.callee?.[1] === 'scalar-compare' && zero(arg.right)) {
    const [left, right] = arg.left[1].arguments[1];
    if (read(left) && read(right)) {
      return [kind, { left, right }];
    }
  }
}

// A scratch column of words is a column of ranks only if every write
// copies another ranked value. The first rank denotes the empty word.
function rankedBody(fn, types) {
  const params = fn.parameters[1].map(([, key]) => key);
  const arrays = new Set(params.filter((_, i) => types[i] !== 'number'));
  if (
    new Set(params).size !== params.length ||
    params.some((key) => modifiesTable(fn.body, key))
  ) {
    unsupported('mutable words');
  }
  const scratch = new Set();
  for (const row of fn.body) {
    const fill = row.value?.[1]?.fill;
    if (
      row.kind === 'declare' &&
      row.value[0] === 'new-array' &&
      fill[0] === 'text' &&
      fill[1] === ''
    ) {
      arrays.add(row.name[1]);
      scratch.add(row.name[1]);
    }
  }
  const read = (v) => v?.[0] === 'element' && arrays.has(v[1].array[1]);
  const text = new Set(
    fn.body
      .filter((row) => row.kind === 'declare' && row.value[0] === 'text')
      .map((row) => row.name[1])
  );
  const isText = (v) =>
    v[0] === 'text' ||
    v[0] === 'join' ||
    (v[0] === 'name' && text.has(v[1])) ||
    (v[0] === 'element' && v[1].array === words);
  function term(v) {
    if (!v || typeof v !== 'object') {
      return v;
    }
    if (!Array.isArray(v)) {
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, term(x)])
      );
    }
    if (read(v)) {
      return ['element', { array: words, index: v }];
    }
    if (v[0] === 'length' && arrays.has(v[1].array[1])) {
      return v;
    }
    if (v[0] === 'name' && arrays.has(v[1])) {
      unsupported('word alias');
    }
    const op = ordered(v, read) ?? v.map(term);
    if (op[0] === 'add' && isText(op[1].left) && isText(op[1].right)) {
      return ['join', op[1]];
    }
    return op;
  }
  function rewrite(row) {
    if (scratch.has(row.name?.[1])) {
      if (row.kind === 'declare') {
        return {
          ...row,
          value: ['new-array', { ...row.value[1], fill: ['number', '0'] }],
        };
      }
      if (row.kind === 'set-element' && read(row.value)) {
        return row;
      }
      unsupported('word write');
    }
    const { body, ...fields } = row;
    return { ...term(fields), ...(body && { body: body.map(rewrite) }) };
  }
  return loopResult(fn.body.map(rewrite));
}

function pack(flow, rows, dictionary, j) {
  const offsets = [],
    lengths = [],
    ranks = [];
  for (const { args } of rows) {
    offsets.push(ranks.length);
    lengths.push(args[j].length);
    ranks.push(
      ...args[j].map((value) =>
        typeof value === 'number' ? value : dictionary.indexOf(value)
      )
    );
  }
  return vectorSlices(flow, ranks, offsets, lengths);
}

// Copy into a row of the exact logical width before reading subscripts.
function copy(flow, input, select) {
  const source = input.read(select);
  const n = source.length;
  const key = flow.bind(
    `printf('[%s]', rtrim(replace(hex(zeroblob(${n})), '00', printf('%d,', 0)), ','))`
  );
  const index = flow.bind('0');
  const start = flow.steps.length;
  const branch = flow.emit({ test: `(${index} < ${n})` });
  flow.emit({
    key,
    value: `json_set(${key}, printf('$[%d]', ${index}), ${flow.element(source, index)})`,
  });
  flow.emit({ key: index, value: `(${index} + 1)`, next: start });
  branch.next = flow.steps.length;
  return key;
}

function scalarCompare(v) {
  return (
    v &&
    typeof v === 'object' &&
    (v.callee?.[1] === 'scalar-compare' || Object.values(v).some(scalarCompare))
  );
}

export function orderedQuery(Flow, functions, tested, body) {
  const predicates = predicateCalls(body);
  const calls = predicates ?? body;
  if (
    !calls.length ||
    calls.length > 32 ||
    ![...functions.values()].some(scalarCompare)
  ) {
    return;
  }
  const batch = inputs(functions, calls);
  if (!batch) {
    return;
  }
  const { rows, dictionary, types } = batch;
  if (!rows.every((row) => row.args.length === rows[0].args.length)) {
    return;
  }
  const flow = new Flow(functions, tested, 64);
  const table = flow.expression(
    ['array', { elements: ['items', dictionary.map((s) => ['text', s])] }],
    new Map()
  );
  const targets = [...new Set(rows.map((r) => r.fn))];
  const tags = flow.column(rows.map((r) => targets.indexOf(r.fn)));
  const tables = rows[0].args.map((_, j) => pack(flow, rows, dictionary, j));
  flow.inputLoop(rows.length, (select) => {
    const slots = tables.map((input) => copy(flow, input, select));
    const tag = select(tags);
    for (const [i, fn] of targets.entries()) {
      const branch = flow.emit({ test: `(${tag} = ${i})` });
      const scope = new Map(
        fn.parameters[1].map(([, key], j) => [key, slots[j]])
      );
      scope.set(words[1], table);
      const result = flow.block(rankedBody(fn, types), scope);
      if (predicates) {
        flow.printPredicate(`(${result} <> 0)`);
      } else {
        flow.emit({ output: result });
      }
      branch.next = flow.steps.length;
    }
  });
  return render(flow.steps, flow.columns, flow.textTables);
}
