import { isRandomBound, runtimeOperation } from '../meta/runtime-operations.js';
import { number, rewrite, walk } from '../meta/tree.js';
import { splitVersion } from './versions.js';

const isCall = (value, callee, arity) =>
  value?.kind === 'Call' &&
  value.callee === callee &&
  value.arguments.length === arity;

function ecmaBound(current) {
  if (!isCall(current, 'Math.floor', 1)) {
    return undefined;
  }
  const [product] = current.arguments;
  return product.kind === 'Binary' &&
    product.operator === 'multiply' &&
    isCall(product.left, 'Math.random', 0) &&
    isRandomBound(product.right)
    ? product.right
    : undefined;
}

function unaryBound(current, callee) {
  return isCall(current, callee, 1) && isRandomBound(current.arguments[0])
    ? current.arguments[0]
    : undefined;
}

function luaBound(current) {
  if (!isCall(current, 'math.random', 2)) {
    return undefined;
  }
  const [first, last] = current.arguments;
  if (
    first.kind !== 'Number' ||
    first.type === 'real' ||
    first.value !== 0 ||
    last.kind !== 'Number' ||
    last.type === 'real' ||
    last.value < 0
  ) {
    return undefined;
  }
  const bound = number(last.value + 1);
  return isRandomBound(bound) ? bound : undefined;
}

const pythonBound = (current) => unaryBound(current, 'randrange');
const rubyBound = (current) => unaryBound(current, 'rand');

const pythonImport = 'from random import randrange';

function pythonOwnsRandomImport(items) {
  const firstStatement = items.findIndex(
    ({ kind }) => !['Blank', 'Comment', 'Import'].includes(kind)
  );
  const imports = items.filter(({ kind }) => kind === 'Import');
  return (
    imports.filter(({ text }) => text === pythonImport).length === 1 &&
    items.findIndex(
      ({ kind, text }) => kind === 'Import' && text === pythonImport
    ) < firstStatement &&
    !imports.some(
      ({ text }) => text !== pythonImport && /(?:\brandrange\b|\*)/u.test(text)
    )
  );
}

function ecmaPseudoRandomCanChange(current) {
  const reference = current.name ?? current.callee;
  return (
    (current.kind !== 'Call' && /^Math(?:\.|$)/u.test(reference ?? '')) ||
    /^(?:globalThis|global|window)(?:\.|$)/u.test(reference ?? '') ||
    current.callee === 'eval'
  );
}

function unusedPythonRandomReference(current) {
  return (
    (current.kind === 'Call' &&
      /^randrange(?:\.|$)/u.test(current.callee) &&
      !pythonBound(current)) ||
    /^randrange(?:\.|$)/u.test(current.name ?? '')
  );
}

function luaRandomCanChange(current) {
  const reference = current.name ?? current.callee ?? '';
  return (
    (current.kind !== 'Call' && /^math(?:\.|$)/u.test(reference)) ||
    current.callee === 'math.randomseed' ||
    (current.callee === 'math.random' && !luaBound(current)) ||
    /^(?:_G|_ENV|debug|package)(?:\.|$)/u.test(reference) ||
    ['require', 'dofile', 'load', 'loadfile', 'loadstring', 'setfenv'].includes(
      current.callee
    )
  );
}

function rubyRandomCanChange({ name, callee }) {
  return (
    ['rand', 'Kernel'].includes(name) ||
    [
      'load',
      'require',
      'require_relative',
      'srand',
      'eval',
      'class_eval',
      'module_eval',
      'define_method',
      'alias_method',
    ].includes(callee) ||
    callee === 'Kernel.srand' ||
    callee === 'Kernel.rand'
  );
}

const ecma = {
  binding: 'Math',
  boundOf: ecmaBound,
  unsafe: ecmaPseudoRandomCanChange,
};
const randomDialects = {
  javascript: ecma,
  typescript: ecma,
  python: {
    binding: 'randrange',
    boundOf: pythonBound,
    unsafe: unusedPythonRandomReference,
  },
  lua: { binding: 'math', boundOf: luaBound, unsafe: luaRandomCanChange },
  ruby: { binding: 'rand', boundOf: rubyBound, unsafe: rubyRandomCanChange },
};

function importsCanChangeRandom(program, id) {
  if (id === 'python') {
    return !pythonOwnsRandomImport(program.items);
  }
  if (id === 'lua') {
    return false;
  }
  return program.items.some(
    ({ kind, text }) =>
      kind === 'Import' && (id === 'ruby' || /\bMath\b/u.test(text))
  );
}

// Keep native calls intact when a program can replace the builtin or depends
// on a native random API outside the portable operation.
export function recognizeRandomIntegers(program, { from } = {}) {
  const id = from && splitVersion(from).id;
  const dialect = randomDialects[id];
  if (program.kind !== 'SourceProgram' || !dialect) {
    return program;
  }
  const python = id === 'python';
  const { binding, boundOf, unsafe } = dialect;
  let blocked = importsCanChangeRandom(program, id);
  let found = false;
  walk(program.items, (current) => {
    found ||= Boolean(boundOf(current));
    blocked ||=
      unsafe(current) ||
      current.variable === binding ||
      current.parameters?.some(
        (parameter) => (parameter.name ?? parameter) === binding
      );
  });
  if (blocked || !found) {
    return program;
  }
  return rewrite(program, (current) => {
    if (python && current.kind === 'Import' && current.text === pythonImport) {
      return undefined;
    }
    const bound = boundOf(current);
    return bound ? runtimeOperation('RandomBelow', [bound]) : current;
  });
}
