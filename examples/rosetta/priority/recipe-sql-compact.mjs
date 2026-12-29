import { render } from './recipe-sql-render.mjs';

// Preserve the original plan (including its inline and batch alternatives)
// whenever it fits. Retry exhausted plans with fewer temporary bindings.
export function planQuery(Flow, functions, tested, body) {
  try {
    return new Flow(functions, tested).query(body);
  } catch (error) {
    if (
      !/^Unsupported SQL recipe: (column|transition) count$/u.test(
        error.message
      )
    ) {
      throw error;
    }
    const batch = new Flow(functions, tested, 64);
    if (
      !batch.batchFunction(body, 1024) ||
      body.some(({ value }) =>
        value[1].arguments[1].some(([kind]) => kind === 'text')
      )
    ) {
      try {
        return batch.query(body);
      } catch (retry) {
        if (
          !/^Unsupported SQL recipe: (column|transition) count$/u.test(
            retry.message
          )
        ) {
          throw retry;
        }
        const compact = new Flow(functions, tested, 64);
        compact.compact = true;
        return compact.query(body);
      }
    }
    batch.compact = true;
    if (!batch.packedCalls(body, true)) {
      throw error;
    }
    return render(batch.steps, batch.columns, batch.textTables);
  }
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

export function modifiesTable(items = [], key) {
  return items.some(
    (row) => row.name?.[1] === key || modifiesTable(row.body, key)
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
