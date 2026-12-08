// C and Objective-C arrays adjust to pointers in parameters. Carry the
// length as an adjacent argument and reconstruct it only for a verified ABI.
import { name, node, number, rewrite, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

const marker = '/* Numeric arrays carry their logical lengths. */';
const countType = 'ut_array_length';
const numeric = (type) => type === 'array' || type === 'array<real>';
const cFamily = (syntax) => (syntax.family ?? syntax.id) === 'c';
const logicalLength = (array) => node('Length', { array, type: 'integer' });
const invalid = (detail) => {
  throw new Error(`Invalid C numeric array length: ${detail}`);
};

function fresh(base, used) {
  let candidate = base;
  for (let suffix = 2; used.has(candidate); suffix += 1) {
    candidate = base + suffix;
  }
  used.add(candidate);
  return candidate;
}

function bindingsOf(body, parameters = []) {
  const local = new Map(parameters.map(({ name, type }) => [name, type]));
  walk(body, (current) => {
    if (current.kind === 'Declaration') {
      local.set(current.name, local.has(current.name) ? null : current.type);
    }
    if (current.kind === 'Assignment') {
      local.set(current.name, null);
    }
    if (current.kind === 'CountingLoop' || current.kind === 'ForEach') {
      local.set(current.variable, null);
    }
  });
  return local;
}

function needsLengths(program) {
  return program.functions.some((fn) => {
    const arrays = new Set(
      fn.parameters.filter(({ type }) => numeric(type)).map(({ name }) => name)
    );
    let needed = false;
    walk(fn.body, (current) => {
      needed ||= current.kind === 'Length' && arrays.has(current.array.name);
    });
    return needed;
  });
}

function sizedArgument(actual, type, local, counts) {
  if (actual.kind === 'Name' && local.get(actual.name) === type) {
    const count = counts.get(actual.name);
    return [actual, count ? name(count) : logicalLength(actual)];
  }
  if (
    actual.kind !== 'ArrayLiteral' ||
    (actual.elements.length && actual.type !== type)
  ) {
    return invalid(
      'the array argument needs a matching numeric type and length'
    );
  }
  const count = number(actual.elements.length);
  const elements = actual.elements.length
    ? actual.elements
    : [{ ...number(0), type: type === 'array<real>' ? 'real' : 'integer' }];
  return [{ ...actual, type, elements }, count];
}

export function carryCArrayLengths(program, syntax) {
  if (!cFamily(syntax) || !needsLengths(program)) {
    return { program, prelude: '' };
  }
  const used = namesOf(program, (spelling) => spelling);
  const alias = fresh(countType, used);
  const signatures = new Map(
    program.functions
      .filter(({ parameters }) => parameters.some(({ type }) => numeric(type)))
      .map(({ name, parameters }) => [
        name,
        parameters.map((param) => ({
          ...param,
          count: numeric(param.type) ? fresh('ut_count', used) : undefined,
        })),
      ])
  );
  function bodyOf(body, parameters = [], scope = '') {
    const local = bindingsOf(body, parameters);
    const counts = new Map(
      (signatures.get(scope) ?? [])
        .filter(({ count }) => count)
        .map(({ name, count }) => [name, count])
    );
    for (const array of counts.keys()) {
      if (!numeric(local.get(array))) {
        invalid('an array parameter is shadowed or reassigned');
      }
    }
    return rewrite(body, (current) => {
      if (current.kind === 'Length' && counts.has(current.array.name)) {
        return { ...name(counts.get(current.array.name)), type: 'integer' };
      }
      if (
        current.kind === 'FunctionReference' &&
        signatures.has(current.name)
      ) {
        return invalid('a counted array function requires a direct call');
      }
      const signature =
        current.kind === 'Call' && signatures.get(current.callee);
      if (!signature) {
        return current;
      }
      if (current.arguments.length !== signature.length) {
        return invalid(
          'incorrect number of arguments for a counted array function'
        );
      }
      const args = current.arguments.flatMap((actual, index) => {
        const { type, count } = signature[index];
        return count ? sizedArgument(actual, type, local, counts) : [actual];
      });
      return { ...current, arguments: args };
    });
  }
  return {
    program: {
      ...program,
      functions: program.functions.map((fn) => ({
        ...fn,
        body: bodyOf(fn.body, fn.parameters, fn.name),
        parameters:
          signatures
            .get(fn.name)
            ?.flatMap(({ count, ...parameter }) =>
              count
                ? [parameter, { name: count, type: `source:${alias}` }]
                : [parameter]
            ) ?? fn.parameters,
      })),
      main: bodyOf(program.main, program.mainParameters),
    },
    prelude: `${marker}\ntypedef int ${alias};\n\n`,
  };
}

export function cArrayLengthSource(source, syntax) {
  const match =
    cFamily(syntax) &&
    /^\/\* Numeric arrays carry their logical lengths\. \*\/\r?\ntypedef int (ut_array_length[0-9]*);/u.exec(
      source
    );
  if (!match) {
    return { source, definitions: [] };
  }
  const end = match[0].length;
  return {
    source: match[0].replace(/[^\r\n]/gu, ' ') + source.slice(end),
    alias: `source:${match[1]}`,
    definitions: [[0, end]],
  };
}

function readSignature(parameters, alias) {
  const logical = [];
  for (const parameter of parameters) {
    if (parameter.type !== alias) {
      logical.push({ ...parameter });
      continue;
    }
    const previous = logical.at(-1);
    if (!previous || !numeric(previous.type) || previous.count) {
      return invalid('a length parameter has no preceding array');
    }
    previous.count = parameter.name;
  }
  return logical;
}

const refersTo = (value, array) =>
  value?.kind === 'Name' && value.name === array;

function readsSizeOf(count, array) {
  if (
    count?.kind !== 'Binary' ||
    count.operator !== 'divide' ||
    count.left.kind !== 'SizeOf' ||
    count.right.kind !== 'SizeOf'
  ) {
    return false;
  }
  const index = count.right.operand;
  return (
    refersTo(count.left.operand, array) &&
    index.kind === 'Index' &&
    refersTo(index.array, array) &&
    index.index.kind === 'Number' &&
    index.index.value === 0
  );
}

function readLiteralArgument(actual, count) {
  const [sentinel] = actual.elements;
  if (count.value === actual.elements.length) {
    return actual;
  }
  if (
    count.value === 0 &&
    actual.elements.length === 1 &&
    sentinel.value === 0
  ) {
    return { ...actual, elements: [] };
  }
  return undefined;
}

function readSizedArgument(actual, count, type, scope) {
  if (actual?.kind === 'Name' && scope.local.get(actual.name) === type) {
    const hidden = scope.counts.get(actual.name);
    if (
      hidden
        ? refersTo(count, hidden)
        : !scope.parameterNames.has(actual.name) &&
          readsSizeOf(count, actual.name)
    ) {
      return actual;
    }
  }
  if (
    actual?.kind === 'ArrayLiteral' &&
    (actual.type ?? 'array') === type &&
    count?.kind === 'Number'
  ) {
    const literal = readLiteralArgument(actual, count);
    if (literal) {
      return literal;
    }
  }
  return invalid('the call does not pass the length of its array argument');
}

function withoutCount(slot) {
  const parameter = { ...slot };
  delete parameter.count;
  return parameter;
}

// Keep the concrete parse of the physical signature. Only the semantic
// tree loses the verified companion parameters and arguments.
export function readCArrayLengths(tree, alias) {
  if (!alias) {
    return tree;
  }
  const signatures = new Map();
  const usedCounts = new Set();
  for (const item of tree.items) {
    if (item.kind === 'Function') {
      const signature = readSignature(item.parameters, alias);
      for (const { count } of signature.filter(({ count }) => count)) {
        if (usedCounts.has(count)) {
          invalid('a length parameter is shared by two arrays');
        }
        usedCounts.add(count);
      }
      if (signature.some(({ count }) => count)) {
        signatures.set(item.name, signature);
      }
    }
  }
  if (!signatures.size) {
    invalid('the length declaration has no counted arrays');
  }
  const read = (body, parameters, signature) => {
    const counts = new Map(
      (signature ?? [])
        .filter(({ count }) => count)
        .map(({ name, count }) => [name, count])
    );
    const arrays = new Map([...counts].map(([array, count]) => [count, array]));
    const local = bindingsOf(body, parameters);
    const parameterNames = new Set(parameters.map(({ name }) => name));
    const scope = { local, counts, parameterNames };
    for (const [array, count] of counts) {
      if (!numeric(local.get(array)) || local.get(count) !== alias) {
        invalid('an array parameter or its length is shadowed or reassigned');
      }
    }
    const calls = rewrite(body, (current) => {
      const callee = current.kind === 'Call' && signatures.get(current.callee);
      if (!callee) {
        return current;
      }
      let slot = 0;
      const args = callee.map(({ type, count }) => {
        const actual = current.arguments[slot++];
        return count
          ? readSizedArgument(actual, current.arguments[slot++], type, scope)
          : actual;
      });
      if (slot !== current.arguments.length || args.some((arg) => !arg)) {
        return invalid(
          'incorrect number of arguments for a counted array function'
        );
      }
      return { ...current, arguments: args };
    });
    return rewrite(calls, (current) => {
      if (current.kind === 'Name' && arrays.has(current.name)) {
        return logicalLength(name(arrays.get(current.name)));
      }
      if (
        current.type === alias ||
        usedCounts.has(current.name) ||
        usedCounts.has(current.variable) ||
        usedCounts.has(current.callee)
      ) {
        return invalid('the length binding is used outside its array');
      }
      return current;
    });
  };
  return {
    ...tree,
    items: tree.items.map((item) => {
      if (item.kind !== 'Function') {
        return read(item, [], undefined);
      }
      const signature = signatures.get(item.name);
      return {
        ...item,
        parameters: signature?.map(withoutCount) ?? item.parameters,
        body: read(item.body, item.parameters, signature),
      };
    }),
  };
}
