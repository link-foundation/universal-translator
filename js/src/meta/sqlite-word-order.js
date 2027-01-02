// Rank all words across the closed batch by Unicode scalar order. Keep
// positions in their own arrays and decode only values used as text.
import { name, node, number, rewrite, text, walk } from './tree.js';
import { arrayArity } from './sqlite-vector.js';

const dictionary = 'utwordorder';
const lookup = (v) => v.kind === 'Index' && v.array.name === dictionary;
const decode = (index) => node('Index', { array: name(dictionary), index });
function compare(a, b) {
  const left = [...a],
    right = [...b];
  for (let i = 0; i < Math.min(left.length, right.length); i++) {
    const order = left[i].codePointAt(0) - right[i].codePointAt(0);
    if (order) {
      return order;
    }
  }
  return left.length - right.length;
}

function comparison(v) {
  if (
    v.kind === 'Binary' &&
    v.left.kind === 'TextCompare' &&
    v.right.kind === 'Number' &&
    v.right.value === 0 &&
    [
      'equal',
      'notEqual',
      'less',
      'lessOrEqual',
      'greater',
      'greaterOrEqual',
    ].includes(v.operator) &&
    v.left.arguments.length === 2 &&
    v.left.arguments.every(lookup)
  ) {
    const [left, right] = v.left.arguments;
    return { ...v, left: left.index, right: right.index };
  }
  return v;
}

// The integer representation must never escape through a whole-array
// reference, including an alias or a foreach binding.
function indexedOnly(body, arrays) {
  let references = 0;
  walk(body, (v) => {
    if (v.kind === 'Name' && arrays.has(v.name)) {
      references++;
    }
    if (
      ['Index', 'Length'].includes(v.kind) &&
      v.array.kind === 'Name' &&
      arrays.has(v.array.name)
    ) {
      references--;
    }
  });
  return references === 0;
}

function rankedFunction(fn) {
  // Only text columns use the dictionary. An adjacent integer column may
  // contain an arbitrary permutation, including repeated and zero indices.
  const arrays = new Set(
    fn.parameters.filter((p) => p.type === 'array<text>').map((p) => p.name)
  );
  const selected = new Set();
  let valid =
    !fn.parameters.some((p) => p.name === dictionary) &&
    indexedOnly(fn.body, arrays);
  walk(fn.body, (v) => {
    if (
      (v.kind === 'Assignment' && arrays.has(v.name)) ||
      v.name === dictionary ||
      v.variable === dictionary ||
      v.kind === 'Call' ||
      (v.kind === 'IndexAssignment' && arrays.has(v.name))
    ) {
      valid = false;
    }
    if (
      v.kind === 'Assignment' &&
      v.value.kind === 'Index' &&
      arrays.has(v.value.array.name)
    ) {
      selected.add(v.name);
    }
  });
  const locals = new Set();
  walk(fn.body, (v) => {
    if (
      v.kind === 'Declaration' &&
      v.mutable &&
      v.type === 'text' &&
      v.value.kind === 'Text' &&
      v.value.value === ''
    ) {
      locals.add(v.name);
    }
  });
  if (!valid || [...selected].some((key) => !locals.has(key))) {
    return;
  }
  const predicate = fn.returnType === 'boolean';
  const body = rewrite(fn.body, (v) => {
    if (v.kind === 'Index' && arrays.has(v.array.name)) {
      return decode({ ...v, type: 'integer' });
    }
    if (v.kind === 'Name' && selected.has(v.name)) {
      return decode(name(v.name));
    }
    if (v.kind === 'Declaration' && selected.has(v.name)) {
      return { ...v, type: 'integer', value: number(0) };
    }
    if (v.kind === 'Assignment' && selected.has(v.name)) {
      if (!lookup(v.value) || v.operator !== '=') {
        valid = false;
        return v;
      }
      return { ...v, value: v.value.index };
    }
    if (predicate && v.kind === 'Return') {
      if (v.value?.kind !== 'Boolean') {
        valid = false;
        return v;
      }
      return { ...v, value: number(Number(v.value.value)) };
    }
    return comparison(v);
  });
  if (valid) {
    return {
      ...fn,
      body,
      returnType: predicate ? 'integer' : fn.returnType,
      parameters: fn.parameters.map((p) => ({ ...p, type: 'array' })),
    };
  }
}

function collect(functions, main, printedCall) {
  const words = new Set(['']);
  const rows = [];
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const call = printedCall(item);
    const fn = functions.find((f) => f.name === call?.callee);
    if (
      !fn ||
      call.kind !== 'Call' ||
      (item.kind === 'If') !== (fn.returnType === 'boolean') ||
      call.arguments.length !== fn.parameters.length
    ) {
      return;
    }
    for (const [index, arg] of call.arguments.entries()) {
      if (
        arg.kind !== 'ArrayLiteral' ||
        arg.type !== fn.parameters[index].type
      ) {
        return;
      }
      if (arg.type === 'array') {
        continue;
      }
      for (const entry of arg.elements) {
        if (entry.kind !== 'Text') {
          return;
        }
        words.add(entry.value);
        if (words.size > arrayArity) {
          return;
        }
      }
    }
    rows.push(call);
  }
  return { words, rows };
}

export function rankedWords(program, printedCall) {
  const { functions, main } = program;
  if (
    !functions.every(
      (f) =>
        f.parameters.some((p) => p.type === 'array<text>') &&
        f.parameters.every((p) => ['array<text>', 'array'].includes(p.type))
    )
  ) {
    return;
  }
  let ordered = false;
  walk(functions, (v) => {
    if (
      v.kind === 'Binary' &&
      v.left.kind === 'TextCompare' &&
      ['less', 'lessOrEqual', 'greater', 'greaterOrEqual'].includes(v.operator)
    ) {
      ordered = true;
    }
  });
  if (!ordered) {
    return;
  }
  const batch = collect(functions, main, printedCall);
  if (!batch) {
    return;
  }
  const { words, rows } = batch;
  const values = [...words].sort(compare);
  const lowered = functions.map(rankedFunction);
  if (!lowered.every(Boolean)) {
    return;
  }
  let projected = false;
  walk(lowered, (v) => {
    if (lookup(v)) {
      projected = true;
    }
  });
  if (projected && functions.length > 1) {
    return;
  }
  const statements = rows.map((call) =>
    node('Print', {
      newline: true,
      value: {
        ...call,
        arguments: call.arguments.map((a) =>
          a.type === 'array'
            ? a
            : {
                ...a,
                type: 'array',
                elements: a.elements.map((t) => ({
                  ...number(values.indexOf(t.value)),
                  type: 'integer',
                })),
              }
        ),
      },
    })
  );
  return {
    program: { ...program, functions: lowered, main: { ...main, statements } },
    prefix: projected
      ? [
          node('Declaration', {
            name: dictionary,
            type: 'array<text>',
            mutable: false,
            value: node('ArrayLiteral', { elements: values.map(text) }),
          }),
        ]
      : [],
  };
}
