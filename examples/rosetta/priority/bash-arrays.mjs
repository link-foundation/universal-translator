// Bash has no positional array arguments. Pass constant text vectors by
// numeric index and rebuild them locally to preserve empty strings and
// shell metacharacters. Integer vectors keep their packed representation.
import { emptyTextArray, resolveEmptyArrays } from './typed-arrays.mjs';

function vector([kind, data]) {
  return kind === 'array'
    ? data.elements[1].length > 0 &&
        data.elements[1].every(([item]) => item === 'text')
    : kind === 'new-array' && emptyTextArray(data);
}

function calls(node, visit, onName) {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (Array.isArray(node) && node[0] === 'call') {
    visit?.(node[1]);
  }
  if (node[0] === 'name') {
    onName?.(node[1]);
  }
  for (const field of Object.values(node)) {
    calls(field, visit, onName);
  }
}

function isArgumentCall(declaration, output) {
  return !(
    declaration?.[0] !== 0 ||
    declaration[1] !== 'declare' ||
    declaration[2].value[0] !== 'process-arguments' ||
    output[0] !== 0 ||
    !['print', 'print-line'].includes(output[1]) ||
    output[2].value[0] !== 'call'
  );
}

// The common library snapshots the original argv before entering any
// function. A sole entry call can therefore read argv locally without
// packing strings into one shell word or changing any other call site.
export function localArguments(rows) {
  const declaration = rows.at(-2);
  const output = rows.at(-1);
  if (!isArgumentCall(declaration, output)) {
    return rows;
  }
  const {
    callee,
    arguments: [, args],
  } = output[2].value[1];
  const argv = declaration[2].name[1];
  if (args.length !== 1 || args[0][0] !== 'name' || args[0][1] !== argv) {
    return rows;
  }
  const functions = rows.slice(0, -2);
  if (
    functions.some(
      ([depth, kind]) =>
        !depth && kind !== 'function' && kind !== 'function-without-parameters'
    )
  ) {
    return rows;
  }
  const index = functions.findIndex(
    ([, kind, a]) => kind === 'function' && a.name[1] === callee[1]
  );
  const parameters = functions[index]?.[2].parameters[1];
  if (parameters?.length !== 1) {
    return rows;
  }
  let references = 0;
  let sharesArguments = false;
  calls(functions, undefined, (id) => {
    if (id === callee[1]) {
      references++;
    }
    sharesArguments ||= id === argv;
  });
  if (references !== 1 || sharesArguments) {
    return rows;
  }
  functions.splice(
    index,
    1,
    [0, 'function-without-parameters', { name: callee }],
    [1, 'declare', { name: parameters[0], value: declaration[2].value }]
  );
  return [
    ...functions,
    [0, output[1], { value: ['call-without-arguments', { callee }] }],
  ];
}

export function localTextArrays(recipe) {
  const names = new Set();
  let needed = false;
  calls(
    recipe,
    (call) => {
      needed ||= call.arguments[1].some(vector);
    },
    (id) => names.add(id)
  );
  if (!needed) {
    return recipe;
  }

  // Keep each occurrence distinct, even when the caller shares nodes.
  const rows = resolveEmptyArrays(JSON.parse(JSON.stringify(recipe)));
  const parameters = new Map();
  const forwards = new Map();
  rows.forEach(([, kind, a], i) => {
    if (kind !== 'function') {
      return;
    }
    parameters.set(a.name[1], a.parameters[1]);

    // A wrapper consisting of a single forwarding return can pass the
    // selector unchanged. Reconstruct the vector in the receiving function.
    const next = rows[i + 1];
    if (
      next?.[1] === 'return-value' &&
      next[2].value[0] === 'call' &&
      !rows[i + 2]?.[0]
    ) {
      const args = next[2].value[1].arguments[1];
      if (
        args.every(([key]) => ['name', 'number', 'text', 'bool'].includes(key))
      ) {
        forwards.set(args, a.parameters[1]);
      }
    }
  });

  const tags = new Map();
  const choices = new Map();
  const forwarded = new Map();
  const edges = [];
  const dynamic = new Set();
  calls(rows, ({ callee, arguments: [, args] }) => {
    parameters.get(callee[1])?.forEach((id, index) => {
      const arg = args[index];
      if (arg && vector(arg)) {
        const key = JSON.stringify(arg);
        if (!tags.has(key)) {
          tags.set(key, String(tags.size));
        }
        const tag = tags.get(key);
        if (!choices.has(id)) {
          choices.set(id, new Map());
        }
        choices.get(id).set(tag, arg);
        args[index] = ['number', tag];
      } else if (arg?.[0] === 'name' && forwards.has(args)) {
        const from = forwards.get(args).find((p) => p[1] === arg[1]);
        edges.push([from, id, arg]);
      } else {
        dynamic.add(id);
      }
    });
  });

  // Propagate choices through chains of forwarding functions.
  let changed;
  do {
    changed = false;
    for (const [from, to, arg] of edges) {
      if (!choices.has(from)) {
        continue;
      }
      if (!forwarded.has(from)) {
        forwarded.set(from, new Set());
      }
      forwarded.get(from).add(arg);
      if (!choices.has(to)) {
        choices.set(to, new Map());
      }
      const target = choices.get(to);
      for (const [tag, value] of choices.get(from)) {
        if (!target.has(tag)) {
          target.set(tag, value);
          changed = true;
        }
      }
    }
  } while (changed);
  for (const [from, to] of edges) {
    if (!choices.has(from)) {
      dynamic.add(to);
    }
  }
  if ([...dynamic].some((id) => choices.has(id))) {
    throw new Error('Expected constant Bash text vectors at every call');
  }

  const result = [];
  let serial = 0;
  for (const row of rows) {
    result.push(row);
    const [, kind, a] = row;
    if (kind !== 'function') {
      continue;
    }
    a.parameters[1].forEach((param, index) => {
      if (!choices.has(param)) {
        return;
      }
      while (names.has(`pos${serial}`)) {
        serial++;
      }
      const selector = ['name', `pos${serial++}`];
      a.parameters[1][index] = selector;
      if (forwarded.has(param)) {
        for (const arg of forwarded.get(param)) {
          arg[1] = selector[1];
        }
        return;
      }
      // Empty vectors require a declaration, so use one as the default.
      const literals = [...choices.get(param)].sort(
        ([, a], [, b]) =>
          Number(b[0] === 'new-array') - Number(a[0] === 'new-array')
      );
      result.push([1, 'declare', { name: param, value: literals[0][1] }]);
      for (const [tag, value] of literals.slice(1)) {
        const condition = ['equal', { left: selector, right: ['number', tag] }];
        result.push(
          [1, 'if', { condition }],
          [2, 'assign', { name: param, value }]
        );
      }
    });
  }
  return result;
}
