import { reserveCounted } from './recipe-counted.mjs';

export class UnsupportedAppend extends Error {}

// In a straight-line block every append has a known destination. Reserve
// those slots in the initializer and expose only the prefix written so far.
// Reject escaping references since an alias could observe the extra slots.
export function reserveAppends(rows) {
  const targets = new Set(
    rows
      .filter(([, kind]) => kind === 'array-append')
      .map(([, , { array }]) => array[1])
  );
  if (!targets.size) {
    return rows;
  }
  if (targets.size === 1) {
    const loop = reserveCounted(rows, [...targets][0]);
    if (loop) {
      return loop;
    }
  }
  const vectors = new Map();
  const reject = () => {
    throw new UnsupportedAppend('Unsupported array-append recipe');
  };
  const number = (n) => ['number', String(n)];
  const reference = (term) => term?.[0] === 'name' && vectors.get(term[1]);
  function checkIndex(vector, index) {
    if (
      index?.[0] !== 'number' ||
      !/^\d+$/u.test(index[1]) ||
      Number(index[1]) >= vector.used
    ) {
      reject();
    }
  }
  function read(term) {
    if (term === null || typeof term !== 'object') {
      return term;
    }
    if (!Array.isArray(term)) {
      return Object.fromEntries(
        Object.entries(term).map(([key, item]) => [key, read(item)])
      );
    }
    const [kind, fields] = term;
    const vector = reference(fields?.array);
    if (vector && kind === 'length') {
      return number(vector.used);
    }
    if (vector && kind === 'element') {
      checkIndex(vector, fields.index);
      return term;
    }
    if (reference(term)) {
      reject();
    }
    return term.map(read);
  }
  const expanded = rows.map(([depth, kind, fields]) => {
    if (
      depth !== 0 ||
      ![
        'declare',
        'assign',
        'print',
        'print-line',
        'set-element',
        'array-append',
      ].includes(kind)
    ) {
      reject();
    }
    if (kind === 'array-append') {
      const vector = reference(fields.array);
      if (!vector || vector.used >= 64) {
        reject();
      }
      const value = read(fields.value);
      const index = number(vector.used++);
      return [depth, 'set-element', { name: fields.array, index, value }];
    }
    const target = reference(fields.name);
    if (target && kind === 'set-element') {
      checkIndex(target, fields.index);
      return [depth, kind, { ...fields, value: read(fields.value) }];
    }
    const item = read(fields);
    if (
      kind === 'declare' &&
      item.value[0] === 'array' &&
      targets.has(item.name[1])
    ) {
      const elements = item.value[1].elements[1];
      vectors.set(item.name[1], {
        elements,
        used: elements.length,
      });
    }
    return [depth, kind, item];
  });
  // Use a filled array followed by writes. Several target grammars
  // only accept literal elements in declaration initializers.
  return expanded.flatMap((row) => {
    const [, kind, { name }] = row;
    if (kind !== 'declare' || !reference(name)) {
      return [row];
    }
    const { elements, used } = reference(name);
    const storage = ['new-array', { length: number(used), fill: number(0) }];
    return [
      [0, 'declare', { name, value: storage }],
      ...elements.map((item, i) => [
        0,
        'set-element',
        { name, index: number(i), value: item },
      ]),
    ];
  });
}
