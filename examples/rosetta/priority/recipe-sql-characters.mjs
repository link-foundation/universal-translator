import { quote } from './recipe-sql-render.mjs';

// A mutable scalar may start as a literal or a copy and receive another
// character inside a branch. Infer its alphabet from *all* writes, including
// branches skipped at runtime. Unknown sources and cyclic copies stay opaque.
function definitions(items, writes = new Map()) {
  for (const item of items) {
    if (['declare', 'assign'].includes(item.kind)) {
      const key = item.name[1];
      if (!writes.has(key)) {
        writes.set(key, []);
      }
      writes.get(key).push(item);
    }
    if (item.body) {
      definitions(item.body, writes);
    }
  }
  return writes;
}

function characters(writes, inputs, words) {
  const known = new Map();
  function source([kind, value]) {
    if (kind === 'name') {
      return lookup(value);
    }
    if (kind === 'text' && Array.from(value).length <= 1) {
      return new Set(value);
    }
    if (kind === 'call' && value.callee[1] === 'scalar-at') {
      const [type, key] = value.arguments[1][0];
      if (type === 'text') {
        return new Set(key);
      }
      if (type === 'element' && key.array[0] === 'name') {
        return words.get(key.array[1]);
      }
      if (type === 'name') {
        const table = writes.get(key);
        if (!table) {
          return inputs.get(key);
        }
        // A read from a named, immutable literal has exactly the same
        // alphabet as a direct literal. Include subsequent replacements.
        if (
          table.length === 1 &&
          table[0].kind === 'declare' &&
          table[0].value[0] === 'text'
        ) {
          return new Set(table[0].value[1]);
        }
      }
    }
  }
  function lookup(name) {
    if (known.has(name)) {
      return known.get(name);
    }
    known.set(name, undefined);
    const items = writes.get(name);
    if (!items || items.filter((s) => s.kind === 'declare').length !== 1) {
      return;
    }
    if (items.length === 1 && items[0].value[1]?.callee?.[1] !== 'scalar-at') {
      return;
    }
    const alphabet = new Set();
    for (const item of items) {
      const chars = source(item.value);
      if (!chars) {
        return;
      }
      for (const ch of chars) {
        alphabet.add(ch);
      }
    }
    known.set(name, alphabet);
    return alphabet;
  }
  return lookup;
}

// Only change the representation of temporaries used for scalar tests,
// copies and appends. A direct return, for example, must stay text.
function compatible(items, bindings, names, lookup) {
  function characterComparison(node) {
    return (
      [
        'equal',
        'not-equal',
        'greater',
        'less',
        'greater-or-equal',
        'less-or-equal',
      ].includes(node[0]) &&
      [node[1].left, node[1].right].every(
        ([kind, key]) => kind === 'name' && lookup(key)
      )
    );
  }
  function safe(node) {
    if (!node || typeof node !== 'object') {
      return true;
    }
    if (node[0] === 'name') {
      return !names.has(node[1]);
    }
    if (characterComparison(node)) {
      return true;
    }
    if (['equal', 'not-equal'].includes(node[0])) {
      const { left, right } = node[1];
      if (
        right[0] === 'name' &&
        names.has(right[1]) &&
        left[1]?.callee?.[1] === 'scalar-at'
      ) {
        return safe(left);
      }
      if (
        left[0] === 'name' &&
        names.has(left[1]) &&
        right[0] === 'text' &&
        Array.from(right[1]).length <= 1
      ) {
        return true;
      }
    }
    return Object.values(node).every(safe);
  }
  function check(item) {
    if (bindings.has(item)) {
      return item.value[0] === 'name' || safe(item.value);
    }
    if (item.kind === 'assign' && item.value[0] === 'add') {
      const { left, right } = item.value[1];
      if (
        left[0] === 'name' &&
        left[1] === item.name[1] &&
        right[0] === 'name' &&
        names.has(right[1])
      ) {
        return !names.has(left[1]);
      }
    }
    const { body, ...fields } = item;
    return safe(fields) && (!body || body.every(check));
  }
  return items.every(check);
}

// Keep code points for comparisons. For output, each short interval maps
// to one immutable SQLite text array, indexed only after a bounds check.
export function characterTables(flow, alphabet, quote) {
  const points = Array.from(alphabet, (ch) => ch.codePointAt(0)).sort(
    (a, b) => a - b
  );
  const ranges = [];
  while (points.length) {
    const low = points[0];
    const words = [];
    while (points.length && points[0] - low < 64) {
      const code = points.shift();
      while (words.length < code - low) {
        words.push("''");
      }
      words.push(quote(String.fromCodePoint(code)));
    }
    ranges.push({
      low,
      high: low + words.length - 1,
      array: flow.column(words),
    });
  }
  return ranges;
}

function guardedAppends(flow, writes) {
  // A guarded buffer must update its state whenever a named scalar is
  // appended. Group those scalars into the same bounded output tables.
  const appended = new Set();
  for (const [name, group] of writes) {
    if (flow.tested.names.has(name) || flow.tested.measured.has(name)) {
      for (const {
        value: [kind, args],
      } of group) {
        if (
          kind === 'add' &&
          args.left[1] === name &&
          args.right[0] === 'name'
        ) {
          appended.add(args.right[1]);
        }
      }
    }
  }
  return appended;
}

export function mutableCharacters(flow, items, params, body, lists) {
  const inputs = new Map();
  const words = new Map();
  params.forEach(([, name], i) => {
    const terms = body.map((row) => row.value[1].arguments[1][i]);
    if (lists[i]) {
      words.set(
        name,
        new Set(lists[i].flat().flatMap(([, text]) => Array.from(text)))
      );
    }
    if (terms.every(([kind]) => kind === 'text')) {
      inputs.set(name, new Set(terms.flatMap(([, text]) => Array.from(text))));
    }
  });
  const writes = definitions(items);
  const appended = guardedAppends(flow, writes);
  const lookup = characters(writes, inputs, words);
  const bindings = new Map();
  const names = new Set();
  const all = new Set();
  for (const [name, group] of writes) {
    if (
      (group.length < 2 && !appended.has(name)) ||
      !group.some(({ value: [kind] }) => kind === 'call' || kind === 'name')
    ) {
      continue;
    }
    const chars = lookup(name);
    if (chars) {
      names.add(name);
      for (const item of group) {
        bindings.set(item, chars);
      }
      for (const ch of chars) {
        all.add(ch);
      }
    }
  }
  const valid = bindings.size && compatible(items, bindings, names, lookup);
  if (process.env.UT_SQL_TRACE && words.size && bindings.size) {
    console.error('SQLite word character candidates', [...names], { valid });
  }
  if (valid) {
    return {
      bindings,
      ranges: flow.dense ? undefined : characterTables(flow, all, quote),
      alphabet: all,
      keys: new Set(),
    };
  }
}

export function appendCharacterLookup(
  flow,
  key,
  scalar,
  ranges = flow.characters.ranges ??
    characterTables(flow, flow.characters.alphabet, quote)
) {
  for (const { low, high, array } of ranges) {
    const match = flow.emit({
      test: `((${scalar} >= ${low}) AND (${scalar} <= ${high}))`,
    });
    const letter = flow.element(array, `(${scalar} - ${low})`);
    flow.emit({ key, value: `printf('%s%s', ${key}, ${letter})` });
    appendedState(flow, key, scalar);
    match.next = flow.steps.length;
  }
}

// Empty, other nonempty and exactly the tested scalar have distinct states.
// Once the buffer contains a character, appending cannot yield one scalar.
export function appendedState(flow, key, scalar) {
  // Count a scalar only inside the branch that actually appended it.
  const size = flow.lengths.get(key);
  if (size) {
    flow.emit({ key: size, value: `(${size} + 1)` });
  }
  const flag = flow.flags.get(key);
  if (!flag) {
    return;
  }
  if (!flag.marker) {
    flow.emit({ key: flag.key, value: '1' });
    return;
  }
  const code = flag.marker.codePointAt(0);
  const same = flow.emit({
    test: `((${flag.key} = 0) AND (${scalar} = ${code}))`,
  });
  flow.emit({ key: flag.key, value: '2' });
  const set = flow.emit({});
  same.next = flow.steps.length;
  flow.emit({ key: flag.key, value: '1' });
  set.next = flow.steps.length;
}
