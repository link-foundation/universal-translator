// Fixed-size dialects can grow small, private fixture arrays by returning
// a fresh array. Only do this for locals whose identity never escapes.
import { scopedLocals } from './recipe-signatures.mjs';
import { reserveAppends, UnsupportedAppend } from './recipe-appends.mjs';
import { files } from './recipe-operations.mjs';

const zero = ['number', '0'];
const one = ['number', '1'];
const op = (kind, left, right) => [kind, { left, right }];

function privateUses(rows, targets) {
  function safe(term, context) {
    if (!term || typeof term !== 'object') {
      return true;
    }
    if (term[0] === 'name' && targets.has(term[1])) {
      return [
        'declare.name',
        'array-append.array',
        'set-element.name',
        'length.array',
        'element.array',
        'return-value.value',
        'write-file-bytes.contents',
      ].includes(context);
    }
    if (Array.isArray(term) && typeof term[0] === 'string') {
      return fields(term[0], term[1]);
    }
    return Object.values(term).every((t) => safe(t));
  }
  function fields(kind, args) {
    return (
      !args ||
      typeof args !== 'object' ||
      Object.entries(args).every(([k, v]) => safe(v, `${kind}.${k}`))
    );
  }
  // A final call after all writes may consume the array too. Only
  // allow this in the top-level suffix, outside any enclosing loop.
  const last = rows.findLastIndex(([, kind]) => kind === 'array-append');
  return rows.every(
    ([depth, kind, a], i) =>
      (!depth && i > last && kind === 'declare' && a.value[0] === 'call') ||
      fields(kind, a)
  );
}

function grow(fresh, fill) {
  const name = fresh(),
    source = fresh(),
    item = fresh(),
    length = fresh(),
    result = fresh(),
    index = fresh();
  const rows = [
    [0, 'function', { name, parameters: ['params', [source, item]] }],
    [1, 'declare', { name: length, value: ['length', { array: source }] }],
    [
      1,
      'declare',
      {
        name: result,
        value: ['new-array', { length: op('add', length, one), fill }],
      },
    ],
    [
      1,
      'for',
      { variable: index, start: zero, last: op('subtract', length, one) },
    ],
    [
      2,
      'set-element',
      { name: result, index, value: ['element', { array: source, index }] },
    ],
    [1, 'set-element', { name: result, index: length, value: item }],
    [1, 'return-value', { value: result }],
  ];
  return { name, rows };
}

// A call that returns an input could leave an alias alive across growth.
// Only accept one explicit result owned by the called procedure.
function ownsResult(rows, callee) {
  const start = rows.findIndex(
    ([, kind, a]) => kind === 'function' && a.name[1] === callee
  );
  if (start < 0) {
    return false;
  }
  let end = start + 1;
  while (rows[end]?.[0] > 0) {
    end++;
  }
  const body = rows.slice(start + 1, end);
  const results = body.filter(([, kind]) => kind === 'return-value');
  const result = results[0]?.[2].value;
  if (results.length !== 1 || result[0] !== 'name') {
    return false;
  }
  const writes = body.filter(
    ([, kind, a]) =>
      ['declare', 'assign'].includes(kind) && a.name[1] === result[1]
  );
  return (
    writes.length === 1 &&
    writes[0][1] === 'declare' &&
    ['array', 'new-array'].includes(writes[0][2].value[0])
  );
}

function checkInitial(rows, key, data) {
  if (key === 'call') {
    return ownsResult(rows, data.callee[1]);
  }
  if (key === 'new-array') {
    return (
      data.length[0] === 'number' &&
      data.length[1] === '0' &&
      data.fill[0] === 'number' &&
      data.fill[1] === '0'
    );
  }
  return key === 'array' || key === 'read-file-lines';
}

function expand(rows, error, language) {
  const targets = new Set(
    rows
      .filter(([, kind]) => kind === 'array-append')
      .map(([, , a]) => a.array[1])
  );
  if (!privateUses(rows, targets)) {
    throw error;
  }
  const used = new Set(JSON.stringify(rows).match(/var\d+/gu));
  let serial = 0;
  function fresh() {
    while (used.has(`var${serial}`)) {
      serial++;
    }
    return ['name', `var${serial++}`];
  }
  const declared = new Set();
  for (const [, kind, a] of rows) {
    if (kind === 'declare' && targets.has(a.name[1])) {
      declared.add(a.name[1]);
      if (!checkInitial(rows, ...a.value)) {
        throw error;
      }
    }
  }
  if (declared.size !== targets.size) {
    throw error;
  }
  if (language === 'c' || language === 'objc') {
    return rows.flatMap((row) => {
      const [depth, kind, a] = row;
      if (
        kind === 'declare' &&
        targets.has(a.name[1]) &&
        a.value[0] === 'read-file-lines'
      ) {
        const input = fresh(),
          cursor = fresh(),
          value = ['element', { array: input, index: cursor }];
        return [
          [depth, 'declare', { name: input, value: a.value }],
          [
            depth,
            'declare',
            {
              name: a.name,
              value: ['new-array', { length: zero, fill: ['text', ''] }],
            },
          ],
          [
            depth,
            'for',
            {
              variable: cursor,
              start: zero,
              last: op('subtract', ['length', { array: input }], one),
            },
          ],
          [depth + 1, 'array-append', { array: a.name, value }],
        ];
      }
      if (kind !== 'array-append') {
        return [row];
      }
      // The C grow macro can move storage. Evaluate the element first.
      const name = fresh();
      return [
        [depth, 'declare', { name, value: a.value }],
        [depth, kind, { array: a.array, value: name }],
      ];
    });
  }
  const helpers = [];
  const calls = new Map();
  const body = rows.flatMap((row) => {
    const [level, kind, a] = row;
    if (kind === 'array-append') {
      const callee = calls.get(a.array[1]);
      if (!callee) {
        throw error;
      }
      // A dispatcher cannot keep an array handle on the operand stack
      // across a host read. The private local cannot alias that read.
      const read = language === 'machine' && files.has(a.value[0]);
      const item = read ? fresh() : a.value;
      const value = ['call', { callee, arguments: ['items', [a.array, item]] }];
      const assign = [level, 'assign', { name: a.array, value }];
      return read
        ? [[level, 'declare', { name: item, value: a.value }], assign]
        : [assign];
    }
    if (kind !== 'declare' || !targets.has(a.name[1])) {
      return [row];
    }
    const [key, data] = a.value;
    const initial = key === 'array' ? data.elements[1] : [];
    const fill =
      initial[0]?.[0] === 'text' || key === 'read-file-lines'
        ? ['text', '']
        : zero;
    const helper = grow(fresh, fill);
    helpers.push(...helper.rows);
    calls.set(a.name[1], helper.name);
    return [row];
  });
  return [...helpers, ...body];
}

export function typedAppends(rows, language) {
  try {
    return reserveAppends(rows);
  } catch (error) {
    if (!(error instanceof UnsupportedAppend)) {
      throw error;
    }
    return expand(scopedLocals(rows, 'encoded'), error, language);
  }
}
