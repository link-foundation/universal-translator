import { node, rewrite } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
]);

// Every C++ int represents these literals. Negative int values convert to
// unsigned above all the nonnegative values in this interval on every ABI.
// Ranks preserve that order solely inside the comparison. They must never
// escape as values, since the width of unsigned is implementation-defined.
export function literal(item) {
  return (
    item?.kind === 'Number' &&
    item.type === 'integer' &&
    Number.isInteger(item.value) &&
    Math.abs(item.value) <= 32767
  );
}

function rank(item) {
  return item.value < 0 ? 65536 + item.value : item.value;
}

function extremum(call, standard) {
  if (
    call.kind !== 'CppTemplateCall' ||
    !['unsigned', 'unsigned int'].includes(call.typeArguments) ||
    call.arguments.length !== 2 ||
    !call.arguments.every(literal)
  ) {
    return undefined;
  }
  const [a, b] = call.arguments.map(rank);
  if (standard(call, 'min')) {
    return Math.min(a, b);
  }
  if (standard(call, 'max')) {
    return Math.max(a, b);
  }
  return undefined;
}

function compare(item, standard) {
  if (item.kind !== 'Binary' || !comparisons.has(item.operator)) {
    return item;
  }
  const operands = [item.left, item.right];
  const values = operands.map((part) =>
    literal(part) ? rank(part) : extremum(part, standard)
  );
  if (values.includes(undefined) || operands.every(literal)) {
    return item;
  }
  const ordered = (i) =>
    inheritOrigin(
      node('Number', { type: 'integer', value: values[i] }),
      operands[i]
    );
  return { ...item, left: ordered(0), right: ordered(1) };
}

// A tuple of literal integers has no constructor or discarded argument
// effects. Check every argument, including the ones get will not return.
function element(item, standard) {
  if (
    item.kind !== 'CppTemplateCall' ||
    !standard(item, 'get') ||
    !/^(?:0|[1-9][0-9]*)$/u.test(item.typeArguments) ||
    item.arguments.length !== 1
  ) {
    return item;
  }
  const [tuple] = item.arguments;
  if (
    tuple.kind !== 'Call' ||
    !standard(tuple, 'make_tuple') ||
    !tuple.arguments.every(literal)
  ) {
    return item;
  }
  return tuple.arguments[Number(item.typeArguments)] ?? item;
}

export function lowerCppConstants(program, to) {
  if (to === 'cpp' || !program.imports?.length) {
    return program;
  }
  const algorithm = program.imports.includes('#include <algorithm>');
  const tuple = program.imports.includes('#include <tuple>');
  if (!algorithm && !tuple) {
    return program;
  }
  const names = new Set(program.functions?.map((fn) => fn.name));
  const standard = (item, id) =>
    item.callee === `std::${id}` ||
    (item.callee === id &&
      !names.has(id) &&
      (program.imports.includes('using namespace std') ||
        program.imports.includes(`using std::${id}`)));
  return rewrite(program, (item) => {
    if (tuple && item.kind === 'CppTemplateCall') {
      return element(item, standard);
    }
    return algorithm ? compare(item, standard) : item;
  });
}
