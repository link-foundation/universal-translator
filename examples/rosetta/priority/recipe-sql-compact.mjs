import { orderedQuery } from './recipe-sql-order.mjs';
import { modifiesTable } from './recipe-sql-guards.mjs';
import { scalarTables } from './recipe-sql-operations.mjs';
import { quote, render } from './recipe-sql-render.mjs';
import { batchFunction } from './recipe-sql-terms.mjs';

// Preserve the original plan (including its inline and batch alternatives)
// whenever it fits. Retry exhausted plans with fewer temporary bindings.
const exhausted = (error) =>
  /^Unsupported SQL recipe: (column|transition) count$/u.test(error.message);

export function planQuery(Flow, functions, tested, body) {
  try {
    return new Flow(functions, tested).query(body);
  } catch (error) {
    if (error.message === 'Unsupported SQL recipe: call') {
      const ordered = orderedQuery(Flow, functions, tested, body);
      if (ordered) {
        return ordered;
      }
    }
    if (
      /^Unsupported SQL recipe: (large array|text projection)$/u.test(
        error.message
      )
    ) {
      const packed = dictionaryBatch(functions, body);
      if (packed) {
        return planQuery(Flow, packed.functions, tested, packed.body);
      }
    }
    if (!exhausted(error)) {
      throw error;
    }
    try {
      return retry(Flow, functions, tested, body, error, { dense: false });
    } catch (failure) {
      if (!exhausted(failure)) {
        throw failure;
      }
      try {
        return retry(Flow, functions, tested, body, error, { dense: true });
      } catch (last) {
        if (!exhausted(last)) {
          throw last;
        }
        return retry(Flow, functions, tested, body, error, {
          dense: true,
          share: true,
        });
      }
    }
  }
}

function retry(Flow, functions, tested, body, error, { dense, share = false }) {
  const batch = new Flow(functions, tested, 64);
  batch.dense = dense;
  batch.share = share;
  const fn = batch.batchFunction(body, 1024);
  // A numeric retry would drop scalar views for indexed words.
  const indexed = fn && scalarTables(batch, fn.body).literals;
  if (
    !fn ||
    body.some(({ value }) =>
      value[1].arguments[1].some(
        ([kind, arg]) =>
          kind === 'text' ||
          (indexed &&
            kind === 'array' &&
            arg.elements[1].some(([type]) => type === 'text'))
      )
    )
  ) {
    try {
      return batch.query(body);
    } catch (retry) {
      if (!exhausted(retry)) {
        throw retry;
      }
      const compact = new Flow(functions, tested, 64);
      compact.compact = true;
      compact.dense = dense;
      compact.share = share;
      return compact.query(body);
    }
  }
  batch.compact = true;
  if (!batch.packedCalls(body, true)) {
    throw error;
  }
  return render(batch.steps, batch.columns, batch.textTables);
}

// The batch cursor and its metadata columns stay fixed throughout the
// function body. Read offsets, sizes and immutable numbers where used.
// A writable parameter still needs its own cell for the current call.
export function compactRead(flow, input, index) {
  if (input.expression) {
    return input.expression(index);
  }
  return input.read((key) => flow.element(key, index), index);
}

export function assigns(items = [], key) {
  return items.some(
    (row) =>
      (row.kind === 'assign' && row.name[1] === key) || assigns(row.body, key)
  );
}

// One SQLite column can hold a repeated table across calls only if the
// function reads individual elements or its length. Reject aliases, writes,
// and escapes into helpers, even if all invocations pass the same literal.
export function sharedTable(items, name, terms, type) {
  const [kind, value] = terms[0];
  if (kind !== 'array' || modifiesTable(items, name)) {
    return false;
  }
  const words = value.elements[1];
  if (type === 'number' && words.length * terms.length <= 64) {
    return false;
  }
  if (!words.length || !words.every(([kind]) => kind === type)) {
    return false;
  }
  const literal = JSON.stringify(terms[0]);
  if (!terms.every((term) => JSON.stringify(term) === literal)) {
    return false;
  }
  return onlyWordReads(items, name);
}

function onlyComparisons(term, name) {
  if (!term || typeof term !== 'object') {
    return true;
  }
  const matches = (t) => t?.[0] === 'name' && t[1] === name;
  if (['equal', 'not-equal'].includes(term[0])) {
    return [term[1].left, term[1].right].every(
      (operand) => matches(operand) || onlyComparisons(operand, name)
    );
  }
  return (
    !matches(term) &&
    Object.values(term).every((child) => onlyComparisons(child, name))
  );
}

// Each call sees a slice of the word table. Deduplicate identical lists
// without changing their order or dropping duplicate elements in a list.
export function wordInput(flow, items, name, terms) {
  // Keep a batch of comparison operands distinct from a table of words.
  // A scalar key is addressed by the call cursor, never a user subscript.
  if (
    terms.every(([type]) => type === 'text') &&
    onlyComparisons(items, name)
  ) {
    return { read: (_select, cursor) => ({ keys: terms, cursor }) };
  }
  return packedWords(flow, wordLists(items, name, terms));
}

export function wordLists(items, name, terms) {
  const lists = terms.map(([kind, value]) => {
    if (
      kind === 'new-array' &&
      value.length[0] === 'number' &&
      value.length[1] === '0'
    ) {
      return [];
    }
    if (
      kind === 'array' &&
      value.elements[1].every(([type]) => type === 'text')
    ) {
      return value.elements[1];
    }
  });
  if (
    !lists.every(Boolean) ||
    !lists.some((list) => list.length) ||
    modifiesTable(items, name) ||
    !onlyWordReads(items, name)
  ) {
    return;
  }
  return lists;
}

export function packedWords(flow, lists, scalars = false) {
  if (!lists) {
    return;
  }
  const entries = [];
  const starts = new Map();
  const offsets = lists.map((list) => {
    const key = JSON.stringify(list);
    if (!starts.has(key)) {
      starts.set(key, entries.length);
      entries.push(...list);
    }
    return starts.get(key);
  });
  const table = flow.expression(
    ['array', { elements: ['items', entries] }],
    new Map()
  );
  // Build the character columns before entering the batch. Long inputs
  // need chunk assignments which cannot be nested in a lookup loop.
  if (scalars) {
    flow.packedWords.set(table.array, flow.packedInput(entries, true));
  }
  const lengths = lists.map((list) => list.length);
  const positions = flow.column(offsets);
  const sizes = flow.column(lengths);
  return {
    lengths,
    read: (select) => ({
      ...table,
      offset: select(positions),
      length: select(sizes),
      words: entries,
    }),
  };
}

export function onlyWordReads(items, name) {
  function readsOnly(term) {
    if (!term || typeof term !== 'object') {
      return true;
    }
    if (term[0] === 'name' && term[1] === name) {
      return false;
    }
    if (
      ['element', 'length'].includes(term[0]) &&
      term[1].array?.[0] === 'name' &&
      term[1].array[1] === name
    ) {
      return readsOnly(term[1].index);
    }
    return Object.values(term).every(readsOnly);
  }
  return readsOnly(items);
}

// A long batch may have more words than fit into one SQL literal, but
// very few distinct ones. Pack their indices as ordinary numeric slices.
// Keep the original subscript on each comparison and decode only reads
// which actually need text. No output or branch is evaluated here.
function dictionaryBatch(functions, body) {
  const fn = batchFunction(functions, body, 64);
  if (!fn || functions.size !== 1) {
    return;
  }
  const [array, ...rest] = fn.parameters[1];
  const args = body.map(({ value }) => value[1].arguments[1]);
  const lists = wordLists(
    fn.body,
    array[1],
    args.map(([arg]) => arg)
  );
  if (!lists || lists.reduce((n, list) => n + list.length, 0) <= 100) {
    return;
  }
  const constants = new Map();
  for (const [i, [, name]] of rest.entries()) {
    const first = args[0][i + 1];
    if (
      modifiesTable(fn.body, name) ||
      !args.every((a) => a[i + 1][0] === 'text' && a[i + 1][1] === first[1])
    ) {
      return;
    }
    constants.set(name, first);
  }
  const codes = new Map();
  const words = [];
  const number = (n) => ['number', String(n)];
  const vector = (entries) => ['array', { elements: ['items', entries] }];
  for (const entry of lists.flat()) {
    const word = entry[1];
    if (!codes.has(word)) {
      if (codes.size >= 100) {
        return;
      }
      // The shell escapes controls other than LF and tab. Permit their
      // use in comparisons but make projection fail the bounds check.
      const escaped = Array.from(word).some(
        (c) => c < ' ' && c !== '\n' && c !== '\t'
      );
      codes.set(word, escaped ? 100 + codes.size : words.push(entry) - 1);
    }
  }
  if (!words.length) {
    return;
  }
  const dictionary = ['name', Symbol('words')];
  const read = (v) =>
    v[0] === 'element' &&
    v[1].array[0] === 'name' &&
    v[1].array[1] === array[1];
  const constant = (v) => (v[0] === 'name' ? (constants.get(v[1]) ?? v) : v);
  function rewrite(v) {
    if (!v || typeof v !== 'object') {
      return v;
    }
    if (!Array.isArray(v)) {
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, rewrite(x)])
      );
    }
    if (v[0] === 'name') {
      return constant(v);
    }
    if (read(v)) {
      return [
        'element',
        { array: dictionary, index: ['element', rewrite(v[1])] },
      ];
    }
    if (['equal', 'not-equal'].includes(v[0])) {
      const pair = [constant(v[1].left), constant(v[1].right)];
      if (pair.some(read) && pair.every((t) => read(t) || t[0] === 'text')) {
        const [left, right] = pair.map((t) =>
          read(t) ? ['element', rewrite(t[1])] : number(codes.get(t[1]) ?? -1)
        );
        return [v[0], { left, right }];
      }
    }
    return v.map(rewrite);
  }
  const table = { kind: 'declare', name: dictionary, value: vector(words) };
  const packed = {
    ...fn,
    parameters: ['params', [array]],
    body: [table, ...rewrite(fn.body)],
  };
  return {
    functions: new Map([[fn.name[1], packed]]),
    body: body.map((item, i) => {
      const input = vector(lists[i].map(([, w]) => number(codes.get(w))));
      return {
        ...item,
        value: ['call', { callee: fn.name, arguments: ['items', [input]] }],
      };
    }),
  };
}

// A text argument used only as a suffix can stay in SQLite's text domain.
// Avoid a code point table and a decoder loop for each verbatim append.
export function verbatimInput(flow, items, name, terms) {
  if (!flow.share || !terms.every(([kind]) => kind === 'text')) {
    return;
  }
  const text = new Set();
  let used = false;
  function mentions(value) {
    if (!value || typeof value !== 'object') {
      return false;
    }
    return (
      (value[0] === 'name' && value[1] === name) ||
      Object.values(value).some(mentions)
    );
  }
  for (const item of items) {
    if (item.kind === 'declare' && item.value[0] === 'text') {
      text.add(item.name[1]);
    }
    if (!mentions(item)) {
      continue;
    }
    if (
      item.kind !== 'assign' ||
      item.value[0] !== 'add' ||
      !text.has(item.name[1])
    ) {
      return;
    }
    const { left, right } = item.value[1];
    if (
      left[0] !== 'name' ||
      left[1] !== item.name[1] ||
      right[0] !== 'name' ||
      right[1] !== name
    ) {
      return;
    }
    used = true;
  }
  if (used) {
    const key = flow.column(terms.map(([, value]) => quote(value)));
    return {
      read(select) {
        const value = select(key);
        flow.strings.add(value);
        return value;
      },
    };
  }
}
