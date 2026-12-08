import { isRandomBound, runtimeOperation } from '../meta/runtime-operations.js';
import { rewrite, walk } from '../meta/tree.js';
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

function pythonBound(current) {
  return isCall(current, 'randrange', 1) && isRandomBound(current.arguments[0])
    ? current.arguments[0]
    : undefined;
}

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

// Keep native calls intact when the program can replace a builtin or the
// imported name survives as a value or a different randrange overload.
export function recognizeRandomIntegers(program, { from } = {}) {
  const id = from && splitVersion(from).id;
  if (
    program.kind !== 'SourceProgram' ||
    !['javascript', 'typescript', 'python'].includes(id)
  ) {
    return program;
  }
  const python = id === 'python';
  const boundOf = python ? pythonBound : ecmaBound;
  const unsafe = python
    ? unusedPythonRandomReference
    : ecmaPseudoRandomCanChange;
  let blocked = python
    ? !pythonOwnsRandomImport(program.items)
    : program.items.some(
        ({ kind, text }) => kind === 'Import' && /\bMath\b/u.test(text)
      );
  let found = false;
  const binding = python ? 'randrange' : 'Math';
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
