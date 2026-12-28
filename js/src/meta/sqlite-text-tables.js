// Closed, rectangular tables can use integer code points for scalar tests.
// Keep the original text vector for whole-word output and length reads.
import { name, node, number, rewrite, walk } from './tree.js';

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

export function textTables(items) {
  const nonempty = new Set();
  const reserved = new Set();
  const changed = new Set();
  walk(items, (v) => {
    if (
      ['Assignment', 'IndexAssignment'].includes(v.kind) ||
      (v.kind === 'Declaration' && reserved.has(v.name))
    ) {
      changed.add(v.name);
    }
    reserved.add(v.name ?? v.variable);
  });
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
