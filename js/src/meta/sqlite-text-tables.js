// Closed, rectangular tables can use integer code points for scalar tests.
// Keep the original text vector for whole-word output and length reads.
import { name, node, number, rewrite, text, walk } from './tree.js';

const at = (key, index) => node('Index', { array: name(key), index });
const vector = (key, elements) =>
  node('Declaration', {
    name: key,
    type: 'array',
    mutable: false,
    value: node('ArrayLiteral', { elements: elements.map(number) }),
  });

function compare(v, key, width, cells, columns) {
  if (
    v.kind !== 'Binary' ||
    !['equal', 'notEqual'].includes(v.operator) ||
    v.left.kind !== 'TextCompare' ||
    v.right.kind !== 'Number' ||
    v.right.value !== 0
  ) {
    return;
  }
  const [item, literal] = v.left.arguments;
  if (
    item.kind !== 'TextItem' ||
    literal.kind !== 'Text' ||
    [...literal.value].length !== 1
  ) {
    return;
  }
  const [row, column] = item.arguments;
  if (row.kind !== 'Index' || row.array.name !== key) {
    return;
  }
  // Validate the column separately so an invalid subscript cannot alias
  // a cell of a neighboring row. The flat read checks the row bound.
  const offset = node('Binary', {
    operator: 'multiply',
    left: row.index,
    right: number(width),
  });
  const index = node('Binary', {
    operator: 'add',
    left: offset,
    right: at(columns, column),
  });
  return {
    ...v,
    left: at(cells, index),
    right: number(literal.value.codePointAt(0)),
  };
}

// A pair of adjacent offsets defines one token. The generated table has
// one fewer element than the offsets, so checking the new subscript also
// checks the original i + 1 access.
function tokenSlice(v, literals) {
  if (v.kind !== 'TextSlice') {
    return;
  }
  const [input, start, end] = v.arguments;
  if (
    input.kind !== 'Name' ||
    start.kind !== 'Index' ||
    end.kind !== 'Index' ||
    start.array.kind !== 'Name' ||
    end.array.kind !== 'Name' ||
    start.array.name !== end.array.name ||
    start.index.kind !== 'Name'
  ) {
    return;
  }
  if (!successor(end.index, start.index)) {
    return;
  }
  const elements = tokens(
    literals.get(input.name),
    literals.get(start.array.name)
  );
  return elements && { elements, index: start.index };
}

function successor(next, index) {
  return (
    next.kind === 'Binary' &&
    next.operator === 'add' &&
    next.left.kind === 'Name' &&
    next.left.name === index.name &&
    next.right.kind === 'Number' &&
    next.right.value === 1
  );
}

function tokens(source, bounds) {
  if (
    source?.kind !== 'Text' ||
    bounds?.kind !== 'ArrayLiteral' ||
    bounds.elements.length < 2 ||
    bounds.elements.length > 100
  ) {
    return;
  }
  const chars = [...source.value];
  const elements = [];
  let previous;
  for (const offset of bounds.elements) {
    if (
      offset.kind !== 'Number' ||
      !Number.isSafeInteger(offset.value) ||
      offset.value < (previous ?? 0) ||
      offset.value > chars.length
    ) {
      return;
    }
    if (previous !== undefined) {
      elements.push(text(chars.slice(previous, offset.value).join('')));
    }
    previous = offset.value;
  }
  return elements;
}

function tokenTables(items, reserved, changed) {
  const literals = new Map();
  const tables = [];
  const body = [];
  for (const item of items) {
    body.push(
      rewrite(item, (v) => {
        const slice = tokenSlice(v, literals);
        if (!slice) {
          return v;
        }
        const key = `uttokens${tables.length}`;
        if (reserved.has(key)) {
          return v;
        }
        tables.push(
          node('Declaration', {
            name: key,
            type: 'array<text>',
            mutable: false,
            value: node('ArrayLiteral', { elements: slice.elements }),
          })
        );
        return at(key, slice.index);
      })
    );
    if (item.kind === 'Declaration' && !changed.has(item.name)) {
      literals.set(item.name, item.value);
    }
  }
  return [...tables, ...body];
}

export function textTables(items) {
  const nonempty = new Set();
  const reserved = new Set();
  const changed = new Set();
  let slices = false;
  walk(items, (v) => {
    slices ||= v.kind === 'TextSlice';
    if (
      ['Assignment', 'IndexAssignment'].includes(v.kind) ||
      (v.kind === 'Declaration' && reserved.has(v.name))
    ) {
      changed.add(v.name);
    }
    reserved.add(v.name ?? v.variable);
  });
  if (slices) {
    items = tokenTables(items, reserved, changed);
  }
  const extra = new Map();
  for (const item of items) {
    const key = item.name;
    if (
      item.kind !== 'Declaration' ||
      changed.has(key) ||
      item.value.kind !== 'ArrayLiteral' ||
      !item.value.elements.length ||
      !item.value.elements.every((v) => v.kind === 'Text' && v.value.length)
    ) {
      continue;
    }
    nonempty.add(key);
    const rows = item.value.elements.map((v) => [...v.value]);
    const width = rows[0].length;
    const cells = `utcells${extra.size}`;
    const columns = `utcolumns${extra.size}`;
    if (
      width * rows.length > 100 ||
      !rows.every((r) => r.length === width) ||
      reserved.has(cells) ||
      reserved.has(columns)
    ) {
      continue;
    }
    let used = false;
    items = rewrite(items, (v) => {
      const result = compare(v, key, width, cells, columns);
      used ||= !!result;
      return result ?? v;
    });
    if (used) {
      extra.set(key, [
        vector(
          cells,
          rows.flat().map((c) => c.codePointAt(0))
        ),
        vector(
          columns,
          rows[0].map((_, i) => i)
        ),
      ]);
    }
  }
  return {
    items: items.flatMap((v) =>
      v.kind === 'Declaration' && extra.has(v.name)
        ? [v, ...extra.get(v.name)]
        : [v]
    ),
    nonempty,
  };
}

// SQLite carries all previous column values into the next recursive row.
// Materialize large read-only tables at first use, and clear their columns
// and the current call's text buffers before the next outer iteration.
export function scopeTables(bindings, statements) {
  const releases = [];
  for (const binding of [...bindings]) {
    if (binding.type !== 'array<text>' || binding.value.elements.length <= 64) {
      continue;
    }
    const index = statements.findIndex((item) => {
      let used = false;
      walk(item, (v) => {
        used ||= v.name === binding.name;
      });
      return used;
    });
    if (index >= 0) {
      bindings.splice(bindings.indexOf(binding), 1);
      statements.splice(index, 0, { ...binding, mutable: true });
      releases.push(
        node('Assignment', {
          name: binding.name,
          operator: '=',
          value: node('ArrayLiteral', { elements: [text('')] }),
        })
      );
    }
  }
  if (releases.length) {
    for (const item of statements) {
      if (item.kind === 'Declaration' && item.type === 'text' && item.mutable) {
        releases.push(
          node('Assignment', {
            name: item.name,
            operator: '=',
            value: text(''),
          })
        );
      }
    }
    statements.push(...releases);
  }
}
