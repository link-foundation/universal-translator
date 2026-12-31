// Assign one code per distinct word across all parameters and calls. Only
// equality uses the code itself. Indexing still goes through the existing
// per-call vector so a bad subscript cannot reach a neighbouring call.
import { sqliteWritesUnescaped } from './sql-values.js';
import { arrayArity } from './sqlite-vector.js';
import { block, name, node, number, rewrite, text, walk } from './tree.js';

const words = 'utarraywords';
const lengths = 'utarraylengths';
const at = (key, index) => node('Index', { array: name(key), index });
const table = (id, type, elements) =>
  node('Declaration', {
    name: id,
    type,
    value: node('ArrayLiteral', { elements }),
    mutable: false,
  });
const lookup = (v) => v.kind === 'Index' && v.array.name === words;
function compare(v, codes) {
  if (
    v.kind === 'Binary' &&
    ['equal', 'notEqual'].includes(v.operator) &&
    v.left.kind === 'TextCompare' &&
    v.right.kind === 'Number' &&
    v.right.value === 0 &&
    v.left.arguments.some(lookup) &&
    v.left.arguments.every(
      (arg) => lookup(arg) || (codes && arg.kind === 'Text')
    )
  ) {
    const [a, b] = v.left.arguments;
    const code = (arg) =>
      lookup(arg) ? arg.index : number(codes.get(arg.value) ?? -1);
    return { ...v, left: code(a), right: code(b) };
  }
  return v;
}

function project(statements, names, codes) {
  const values = [...codes.keys()].filter(sqliteWritesUnescaped);
  let measured = false;
  const body = rewrite(statements, (v) => {
    if (v.kind === 'Index' && names.has(v.array.name)) {
      return at(words, at(v.array.name, v.index));
    }
    if (v.kind === 'TextLength' && lookup(v.arguments[0])) {
      measured = true;
      return at(lengths, v.arguments[0].index);
    }
    return compare(v, codes);
  });
  const prefix = [table(words, 'array<text>', values.map(text))];
  if (measured) {
    prefix.push(
      table(
        lengths,
        'array',
        values.map((s) => number([...s].length))
      )
    );
  }
  return [...prefix, ...body];
}

// Keep flag writes and their branch tests numeric in the recursive row.
// A flag used as output or in any other expression needs a separate lowering.
function lowerFlags(body) {
  const flags = new Set();
  walk(body, (v) => {
    if (
      v.kind === 'Declaration' &&
      v.type === 'boolean' &&
      v.value.kind === 'Boolean'
    ) {
      flags.add(v.name);
    }
  });
  if (!flags.size) {
    return body;
  }
  let uses = 0;
  let valid = true;
  walk(body, (v) => {
    if (v.kind === 'Name' && flags.has(v.name)) {
      uses++;
    }
    if (
      v.kind === 'Assignment' &&
      flags.has(v.name) &&
      (v.operator !== '=' || v.value.kind !== 'Boolean')
    ) {
      valid = false;
    }
  });
  const lowered = rewrite(body, (v) => {
    if (
      ['Declaration', 'Assignment'].includes(v.kind) &&
      flags.has(v.name) &&
      v.value.kind === 'Boolean'
    ) {
      return {
        ...v,
        ...(v.kind === 'Declaration' && { type: 'integer' }),
        value: number(Number(v.value.value)),
      };
    }
    if (v.kind === 'If' || v.kind === 'While') {
      const c = v.condition;
      const negative = c.kind === 'Unary' && c.operator === 'not';
      const flag = negative ? c.operand : c;
      if (flag.kind === 'Name' && flags.has(flag.name)) {
        uses--;
        return {
          ...v,
          condition: node('Binary', {
            operator: 'equal',
            left: name(flag.name),
            right: number(negative ? 0 : 1),
          }),
        };
      }
    }
    return v;
  });
  return valid && !uses ? lowered : undefined;
}

function wordEncoder(codes, reject) {
  let printed = 0;
  return function encode(v) {
    if (v.kind !== 'Text') {
      reject();
      return v;
    }
    if (!codes.has(v.value)) {
      if (codes.size === arrayArity) {
        reject();
        return v;
      }
      // A shell-escaped control can be compared by its code. Give it an
      // out-of-range index so any attempted projection fails the existing
      // vector bounds proof on a direct read.
      codes.set(
        v.value,
        !sqliteWritesUnescaped(v.value) ? arrayArity + codes.size : printed++
      );
    }
    return { ...number(codes.get(v.value)), type: 'integer' };
  };
}

export function wordInputs(main, fn) {
  const names = new Set(
    fn.parameters.filter((p) => p.type === 'array<text>').map((p) => p.name)
  );
  const codes = new Map();
  let valid = true;
  walk(fn.body, (v) => {
    if (v.kind === 'IndexAssignment' && names.has(v.name)) {
      valid = false;
    }
  });
  const encode = wordEncoder(codes, () => {
    valid = false;
  });
  const encoded = rewrite(main, (v) => {
    if (v.kind !== 'Call') {
      return v;
    }
    const args = v.arguments.map((arg, i) => {
      if (fn.parameters[i]?.type !== 'array<text>') {
        return arg;
      }
      if (arg.kind !== 'ArrayLiteral' || arg.type !== 'array<text>') {
        valid = false;
        return arg;
      }
      return { ...arg, type: 'array', elements: arg.elements.map(encode) };
    });
    return { ...v, arguments: args };
  });
  const body = lowerFlags(fn.body);
  if (!body || !valid || !codes.size) {
    return;
  }
  const parameters = fn.parameters.map((p) =>
    names.has(p.name) ? { ...p, type: 'array' } : p
  );
  return {
    main: encoded,
    fn: { ...fn, parameters, body },
    nonempty: codes.has('') ? new Set() : names,
    project: (statements) => project(statements, names, codes),
  };
}

// A query and the entries of a constant table can share one dictionary.
// Only equality may consume an encoded string. Reject any remaining lookup,
// including ordering, direct output, aliases and writes to the source names.
export function wordLookup(fn, calls, { data, scalars, row }) {
  const [table, ...items] = fn.body.statements;
  if (
    table?.kind !== 'Declaration' ||
    table.type !== 'array<text>' ||
    table.value.kind !== 'ArrayLiteral' ||
    !table.value.elements.length ||
    table.value.elements.length > 64 ||
    items.at(-1)?.kind !== 'Return'
  ) {
    return;
  }
  const key = fn.parameters[0].name;
  const reserved = new Set([words, data, scalars, row, 'utreturned']);
  let valid = !reserved.has(key) && key !== table.name;
  walk(fn.body, (v) => {
    if (reserved.has(v.name) || reserved.has(v.variable)) {
      valid = false;
    }
  });
  const encode = wordEncoder(new Map(), () => {
    valid = false;
  });
  const entries = table.value.elements.map(encode);
  const keys = calls.map(([arg]) => encode(arg));
  const body = rewrite(items, (v) => {
    if (v.kind === 'Name' && v.name === key) {
      return at(words, at(scalars, name(row)));
    }
    if (v.array?.kind === 'Name' && v.array.name === table.name) {
      if (v.kind === 'Length') {
        return number(entries.length);
      }
      if (v.kind === 'Index') {
        return at(words, at(data, v.index));
      }
    }
    return compare(v);
  });
  const blocked = new Set([words, key, table.name]);
  walk(body, (v) => {
    if (blocked.has(v.name) || blocked.has(v.variable)) {
      valid = false;
    }
  });
  return valid ? { entries, keys, body } : undefined;
}

// In a triangular loop the earlier and current element must have separate
// scalar buffers. Only remove immutable bindings at the start of the
// inner body. The normal scope and mutation checks then treat them as inputs.
function wordBinding(item, variable, matches) {
  return (
    item?.kind === 'Declaration' &&
    !item.mutable &&
    item.value.kind === 'Index' &&
    matches(item.value.array) &&
    item.value.index.kind === 'Name' &&
    item.value.index.name === variable
  );
}

function wordPair(target, matches) {
  for (const loop of target.body.statements) {
    if (
      loop.kind !== 'CountingLoop' ||
      loop.start.kind !== 'Number' ||
      loop.start.value !== 0 ||
      loop.end.kind !== 'Name' ||
      loop.end.name !== target.variable
    ) {
      continue;
    }
    const [a, b] = loop.body.statements;
    if (
      wordBinding(a, target.variable, matches) &&
      wordBinding(b, loop.variable, matches)
    ) {
      return { variable: loop.variable, a, b };
    }
  }
}

function wordReads(target, matches, pair) {
  const names = new Set();
  if (pair) {
    names.add(pair.a.value.array);
    names.add(pair.b.value.array);
  } else {
    walk(target.body, (v) => {
      if (
        v.kind === 'Index' &&
        matches(v.array) &&
        v.index.kind === 'Name' &&
        v.index.name === target.variable
      ) {
        names.add(v.array);
      }
    });
  }
  return names;
}

function unitScan(init, variable, step) {
  return (
    init?.kind === 'Declaration' &&
    init.name === variable &&
    init.value.kind === 'Number' &&
    init.value.value === 0 &&
    step?.kind === 'Assignment' &&
    step.name === variable &&
    step.operator === '=' &&
    step.value.operator === 'add' &&
    step.value.left.kind === 'Name' &&
    step.value.left.name === variable &&
    step.value.right.kind === 'Number' &&
    step.value.right.value === 1
  );
}

function scanCursor(bound, matches) {
  if (
    bound.operator === 'less' &&
    bound.left.kind === 'Name' &&
    bound.right.kind === 'Length' &&
    matches(bound.right.array)
  ) {
    return bound.left.name;
  }
}

// A guarded scan can stop at the first match. Keep the original guard and
// cursor, and load the word only after both parts of the guard succeeded.
function wordScan(body, matches) {
  for (const outer of body.statements) {
    if (outer.kind !== 'While') {
      continue;
    }
    const items = outer.body.statements;
    for (const [index, item] of items.entries()) {
      if (item.kind !== 'While' || item.condition.operator !== 'and') {
        continue;
      }
      const bound = item.condition.left;
      const variable = scanCursor(bound, matches);
      const init = items[index - 1];
      const first = item.body.statements[0];
      const step = item.body.statements.at(-1);
      if (variable && unitScan(init, variable, step) && first) {
        const alias = wordBinding(first, variable, matches);
        const reads = wordReads({ variable, body: item.body }, matches);
        if (reads.size) {
          return { variable, first: alias ? first : undefined, step, reads };
        }
      }
    }
  }
}

// A binding at the start of the body can be replaced directly. For
// unaliased reads insert the load inside the validated search loop.
function loadWord(v, scan) {
  const { variable } = scan;
  if (
    scan.first &&
    v.kind === 'Declaration' &&
    v.name === scan.first.name &&
    v.value.kind === 'Name' &&
    v.value.name === scan.first.name
  ) {
    return node('WordCursor', { variable });
  }
  if (
    !scan.first &&
    v.kind === 'While' &&
    v.condition.operator === 'and' &&
    v.condition.left.left?.name === variable &&
    v.body.statements.at(-1)?.name === variable
  ) {
    return {
      ...v,
      body: block([node('WordCursor', { variable }), ...v.body.statements]),
    };
  }
}

// The same immutable list can be scanned several times under different
// guards. Give each cursor its own buffer, loaded inside the loop that
// owns it. Only count uses of the cursor within that loop's body.
function wordLoops(body, matches) {
  const length = (v) => v?.kind === 'Length' && matches(v.array);
  const counts = new Set(
    body.statements
      .filter((v) => v.kind === 'Declaration' && !v.mutable && length(v.value))
      .map((v) => v.name)
  );
  walk(body, (v) => {
    if (v.kind === 'Assignment') {
      counts.delete(v.name);
    }
  });
  const loops = [];
  walk(body, (item) => {
    if (
      item.kind === 'CountingLoop' &&
      item.start.kind === 'Number' &&
      [0, 1].includes(item.start.value) &&
      (length(item.end) ||
        (item.end.kind === 'Name' && counts.has(item.end.name)))
    ) {
      loops.push(item);
    }
  });
  return loops;
}

function additionalPasses(loops, matches, variables, parameters, names) {
  const buffers = new Map();
  for (const loop of loops) {
    const reads = wordReads(loop, matches);
    if (!reads.size) {
      continue;
    }
    const id = `utwordpass${buffers.size + 1}`;
    buffers.set(loop.variable, id);
    variables.set(parameters.length, loop.variable);
    parameters.push({ name: id, type: 'text' });
    for (const read of reads) {
      names.add(read);
    }
  }
  return buffers;
}

// A counted traversal may use the current word as an ordinary text
// argument. Copy it into a fresh scalar buffer at the start of each
// iteration so reading its end cannot return part of the following word.
export function wordTraversal(fn, rows, check, cursor) {
  const index = fn.parameters.findIndex((p) => p.type === 'array<text>');
  if (index < 0) {
    return;
  }
  const key = fn.parameters[index].name;
  const matches = (v) => v?.kind === 'Name' && v.name === key;
  const loops = wordLoops(fn.body, matches);
  const target = loops.shift();
  const pair = target && wordPair(target, matches);
  const scan = target ? undefined : check(wordScan(fn.body, matches));
  const variable = scan?.variable ?? target.variable;
  const names = scan ? scan.reads : wordReads(target, matches, pair);
  check(names.size);
  const variables = new Map([[index, variable]]);
  const parameters = fn.parameters.slice();
  const buffers = additionalPasses(
    pair ? [] : loops,
    matches,
    variables,
    parameters,
    names
  );
  if (scan?.first) {
    parameters[index] = { name: scan.first.name, type: 'text' };
  }
  if (pair) {
    variables.set(parameters.length, pair.variable);
    parameters[index] = { name: pair.a.name, type: 'text' };
    parameters.push({ name: pair.b.name, type: 'text' });
  }
  walk(fn.body, (v) => {
    if (v.kind === 'Length' && matches(v.array)) {
      names.add(v.array);
    }
    if (v.kind === 'Assignment') {
      check(
        v.name !== key &&
          (v.name !== variable || v === scan?.step) &&
          v.name !== pair?.variable &&
          !buffers.has(v.name)
      );
    }
    check(v.kind !== 'IndexAssignment' || v.name !== key);
  });
  walk(fn.body, (v) => check(!matches(v) || names.has(v)));
  const starts = new Map();
  const values = [];
  const lengths = [];
  const offsets = rows.map((row) => {
    const list = row[index];
    const id = JSON.stringify(list);
    if (!starts.has(id)) {
      starts.set(id, values.length);
      values.push(...list);
    }
    lengths.push(number(list.length));
    return number(starts.get(id));
  });
  check(values.length && values.length <= 63);
  const body = rewrite(fn.body, (v) => {
    const load = scan && loadWord(v, scan);
    if (load) {
      return load;
    }
    if (pair && v.kind === 'CountingLoop' && v.variable === pair.variable) {
      return { ...v, body: block(v.body.statements.slice(2)) };
    }
    if (v.kind === 'Index' && matches(v.array)) {
      return name(buffers.get(v.index.name) ?? scan?.first?.name ?? key);
    }
    if (v.kind === 'Length' && matches(v.array)) {
      return at('utinputcounts', name(cursor));
    }
    return v;
  });
  return {
    body,
    variables,
    parameters,
    index,
    values,
    lengths,
    offsets,
    setup: new Map(),
  };
}

// An empty row has no first element. It may only use a placeholder if
// the function returns a literal before evaluating any subscript.
function skipsEmpty(body, key) {
  const first = body.statements[0];
  const test = first?.condition;
  const arm = first?.then?.statements;
  return (
    first?.kind === 'If' &&
    test.operator === 'equal' &&
    test.left.kind === 'Length' &&
    test.left.array.name === key &&
    test.right.kind === 'Number' &&
    test.right.value === 0 &&
    arm?.length === 1 &&
    arm[0].kind === 'Return' &&
    arm[0].value?.kind === 'Text'
  );
}

// A scan can compare each word with one constant element of its own list.
// Use a separate scalar column for the element selected by each call.
export function selectWord(fn, rows, check) {
  const index = fn.parameters.findIndex((p) => p.type === 'array<text>');
  if (index < 0) {
    return fn;
  }
  const key = fn.parameters[index].name;
  const selected = 'utwordselected';
  let column;
  const immutable = new Set(
    fn.parameters.filter((p) => p.type === 'integer').map((p) => p.name)
  );
  walk(fn.body, (v) => {
    if (v.kind === 'Assignment') {
      immutable.delete(v.name);
    }
  });
  const body = rewrite(fn.body, (v) => {
    if (v.kind !== 'Index' || v.array.name !== key) {
      return v;
    }
    const first = v.index.kind === 'Number' && v.index.value === 0;
    if (!first && !(v.index.kind === 'Name' && immutable.has(v.index.name))) {
      return v;
    }
    const i = first
      ? -1
      : fn.parameters.findIndex((p) => p.name === v.index.name);
    check(column === undefined || column === i);
    column = i;
    return name(selected);
  });
  if (column === undefined) {
    return fn;
  }
  const guarded = skipsEmpty(fn.body, key);
  for (const row of rows) {
    const list = row[index];
    const i = column === -1 ? 0 : row[column].value;
    check((guarded && !list.length) || (i >= 0 && i < list.length));
    row.push(list[i] ?? '');
  }
  return {
    ...fn,
    parameters: [...fn.parameters, { name: selected, type: 'text' }],
    body,
  };
}

// Local dictionaries used only for comparisons can share one scalar table.
// Give each endpoint exactly as many entries as the original array so even
// a negative subscript or one past the end fails the ordinary index check.
export function dictionarySlices(body, vectors) {
  const dict = body.statements.find(
    (v) =>
      v.kind === 'Declaration' &&
      v.type === 'array<text>' &&
      !v.mutable &&
      v.value.kind === 'ArrayLiteral' &&
      v.value.elements.length > 0 &&
      v.value.elements.length <= 64 &&
      v.value.elements.every((word) => word.kind === 'Text')
  );
  if (!dict) {
    return body;
  }
  const words = dict.value.elements.map((word) => word.value);
  const contents = words.join('');
  if (contents.length > 128 || !sqliteWritesUnescaped(contents)) {
    return body;
  }
  const bounds = ['utinputdictlo', 'utinputdicthi'];
  let used = false;
  const candidate = rewrite(
    block(body.statements.filter((v) => v !== dict)),
    (v) => {
      if (v.kind !== 'TextCompare') {
        return v;
      }
      const args = v.arguments.map((term) => {
        if (
          term.kind !== 'Index' ||
          term.array.kind !== 'Name' ||
          term.array.name !== dict.name
        ) {
          return term;
        }
        used = true;
        return node('TextSlice', {
          arguments: [
            text(contents),
            ...bounds.map((id) => at(id, term.index)),
          ],
          type: 'text',
        });
      });
      return { ...v, arguments: args };
    }
  );
  // Keep the original representation for mutations and all other uses.
  walk(candidate, (v) => {
    if (v.name === dict.name) {
      used = false;
    }
  });
  if (!used) {
    return body;
  }
  const positions = [number(0)];
  for (const word of words) {
    positions.push(number(positions.at(-1).value + [...word].length));
  }
  vectors.push(
    table(bounds[0], 'array', positions.slice(0, -1)),
    table(bounds[1], 'array', positions.slice(1))
  );
  return candidate;
}
