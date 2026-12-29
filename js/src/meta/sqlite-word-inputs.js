// Assign one code per distinct word across all parameters and calls. Only
// equality uses the code itself. Indexing still goes through the existing
// per-call vector so a bad subscript cannot reach a neighbouring call.
import { name, node, number, rewrite, text, walk } from './tree.js';

const words = 'utarraywords';
const lengths = 'utarraylengths';
const at = (key, index) => node('Index', { array: name(key), index });
const table = (id, type, elements) =>
  node('Declaration', {
    name: id,
    type,
    value: node('ArrayLiteral', { elements }),
    mutable: false,
  });
const lookup = (v) => v.kind === 'Index' && v.array.name === words;
function compare(v) {
  if (
    v.kind === 'Binary' &&
    ['equal', 'notEqual'].includes(v.operator) &&
    v.left.kind === 'TextCompare' &&
    v.right.kind === 'Number' &&
    v.right.value === 0 &&
    v.left.arguments.every(lookup)
  ) {
    const [a, b] = v.left.arguments;
    return { ...v, left: a.index, right: b.index };
  }
  return v;
}

function project(statements, names, values) {
  let measured = false;
  const body = rewrite(statements, (v) => {
    if (v.kind === 'Index' && names.has(v.array.name)) {
      return at(words, at(v.array.name, v.index));
    }
    if (v.kind === 'TextLength' && lookup(v.arguments[0])) {
      measured = true;
      return at(lengths, v.arguments[0].index);
    }
    return compare(v);
  });
  const prefix = [table(words, 'array<text>', values.map(text))];
  if (measured) {
    prefix.push(
      table(
        lengths,
        'array',
        values.map((s) => number([...s].length))
      )
    );
  }
  return [...prefix, ...body];
}

// Keep flag writes and their branch tests numeric in the recursive row.
// A flag used as output or in any other expression needs a separate lowering.
function lowerFlags(body) {
  const flags = new Set();
  walk(body, (v) => {
    if (
      v.kind === 'Declaration' &&
      v.type === 'boolean' &&
      v.value.kind === 'Boolean'
    ) {
      flags.add(v.name);
    }
  });
  if (!flags.size) {
    return body;
  }
  let uses = 0;
  let valid = true;
  walk(body, (v) => {
    if (v.kind === 'Name' && flags.has(v.name)) {
      uses++;
    }
    if (
      v.kind === 'Assignment' &&
      flags.has(v.name) &&
      (v.operator !== '=' || v.value.kind !== 'Boolean')
    ) {
      valid = false;
    }
  });
  const lowered = rewrite(body, (v) => {
    if (
      ['Declaration', 'Assignment'].includes(v.kind) &&
      flags.has(v.name) &&
      v.value.kind === 'Boolean'
    ) {
      return {
        ...v,
        ...(v.kind === 'Declaration' && { type: 'integer' }),
        value: number(Number(v.value.value)),
      };
    }
    if (v.kind === 'If' || v.kind === 'While') {
      const c = v.condition;
      const negative = c.kind === 'Unary' && c.operator === 'not';
      const flag = negative ? c.operand : c;
      if (flag.kind === 'Name' && flags.has(flag.name)) {
        uses--;
        return {
          ...v,
          condition: node('Binary', {
            operator: 'equal',
            left: name(flag.name),
            right: number(negative ? 0 : 1),
          }),
        };
      }
    }
    return v;
  });
  return valid && !uses ? lowered : undefined;
}

export function wordInputs(main, fn) {
  const names = new Set(
    fn.parameters.filter((p) => p.type === 'array<text>').map((p) => p.name)
  );
  const codes = new Map();
  let valid = true;
  walk(fn.body, (v) => {
    if (v.kind === 'IndexAssignment' && names.has(v.name)) {
      valid = false;
    }
  });
  function encode(v) {
    if (v.kind !== 'Text') {
      valid = false;
      return v;
    }
    if (!codes.has(v.value)) {
      if (codes.size === 64) {
        valid = false;
        return v;
      }
      codes.set(v.value, codes.size);
    }
    return { ...number(codes.get(v.value)), type: 'integer' };
  }
  const encoded = rewrite(main, (v) => {
    if (v.kind !== 'Call') {
      return v;
    }
    const args = v.arguments.map((arg, i) => {
      if (fn.parameters[i]?.type !== 'array<text>') {
        return arg;
      }
      if (arg.kind !== 'ArrayLiteral' || arg.type !== 'array<text>') {
        valid = false;
        return arg;
      }
      return { ...arg, type: 'array', elements: arg.elements.map(encode) };
    });
    return { ...v, arguments: args };
  });
  const body = lowerFlags(fn.body);
  if (!body || !valid || !codes.size) {
    return;
  }
  const parameters = fn.parameters.map((p) =>
    names.has(p.name) ? { ...p, type: 'array' } : p
  );
  return {
    main: encoded,
    fn: { ...fn, parameters, body },
    nonempty: codes.has('') ? new Set() : names,
    project: (statements) => project(statements, names, [...codes.keys()]),
  };
}
