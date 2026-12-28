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
// and escapes into helpers, even if all invocations pass the same words.
export function sharedWords(items, name, terms) {
  const [kind, value] = terms[0];
  if (kind !== 'array' || modifiesTable(items, name)) {
    return false;
  }
  const words = value.elements[1];
  if (!words.length || !words.every(([type]) => type === 'text')) {
    return false;
  }
  const literal = JSON.stringify(terms[0]);
  if (!terms.every((term) => JSON.stringify(term) === literal)) {
    return false;
  }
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
