// Python's [] recipe uses zero as a placeholder fill. A nonempty list
// passed in the same argument position determines its element type.
export function emptyTextArray({ length, fill }) {
  return (
    length[0] === 'number' &&
    length[1] === '0' &&
    fill[0] === 'text' &&
    fill[1] === ''
  );
}

// An allocation followed by an explicit fill loop may use the target's
// default contents. Never assume null slots already contain empty strings.
const fillsText = Symbol('fillsText');
export function uninitializedArray(data, text) {
  return [
    'new-array',
    text
      ? { ...data, fill: ['text', ''], [fillsText]: true }
      : { ...data, fill: ['number', '0'] },
  ];
}

export function defaultFill(data) {
  return (
    data[fillsText] ||
    emptyTextArray(data) ||
    (data.fill[0] === 'number' && Number(data.fill[1]) === 0)
  );
}

export function resolveEmptyArrays(rows) {
  const strings = new Set();
  const empty = new Map();
  function inspect(term) {
    if (Array.isArray(term) && term[0] === 'call') {
      const { callee, arguments: args } = term[1];
      args[1].forEach(([kind, data], index) => {
        const slot = `${callee[1]}:${index}`;
        if (kind === 'array' && data.elements[1][0]?.[0] === 'text') {
          strings.add(slot);
        }
        if (
          kind === 'new-array' &&
          data.length[0] === 'number' &&
          data.length[1] === '0' &&
          data.fill[0] === 'number' &&
          data.fill[1] === '0'
        ) {
          empty.set(data, slot);
        }
      });
    }
    Object.values(term).forEach((child) => {
      if (child && typeof child === 'object') {
        inspect(child);
      }
    });
  }
  inspect(rows);
  if (![...empty.values()].some((slot) => strings.has(slot))) {
    return rows;
  }
  function replace(term) {
    if (!term || typeof term !== 'object') {
      return term;
    }
    if (strings.has(empty.get(term))) {
      return { ...term, fill: ['text', ''] };
    }
    if (Array.isArray(term)) {
      return term.map(replace);
    }
    return Object.fromEntries(
      Object.entries(term).map(([k, v]) => [k, replace(v)])
    );
  }
  return replace(rows);
}
