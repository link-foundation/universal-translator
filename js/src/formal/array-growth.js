import { name, node, rewrite, walk } from '../meta/tree.js';
import { splitVersion } from './versions.js';
import { isArrayValue } from './arrays.js';

const methods = {
  javascript: 'push',
  typescript: 'push',
  python: 'append',
  rust: 'push',
  ruby: 'push',
  cpp: 'push_back',
  swift: 'append',
  nim: 'add',
};

export const supportsArrayGrowth = (target) =>
  Object.hasOwn(methods, splitVersion(target).id);

const emptyRustVec = (value) =>
  value?.kind === 'Call' &&
  value.callee === 'Vec::new' &&
  value.arguments.length === 0;

export function recognizeArrayGrowth(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  const method = methods[language];
  if (!method) {
    return program;
  }
  const nonArrays = new Set();
  walk(program, ({ kind, name: binding, value, type }) => {
    if (
      (kind === 'Declaration' &&
        (language === 'rust'
          ? value?.growable !== true && !emptyRustVec(value)
          : !isArrayValue(value) && type !== 'array')) ||
      (kind === 'Parameter' && type && type !== 'array')
    ) {
      nonArrays.add(binding);
    }
  });
  return rewrite(program, (current) => {
    if (language === 'rust' && emptyRustVec(current)) {
      return node('ArrayLiteral', { elements: [] });
    }
    if (current.growable === true) {
      const value = { ...current };
      delete value.growable;
      return value;
    }
    const call =
      current.kind === 'Evaluate'
        ? current.expression
        : current.kind === 'Return' && current.implicit
          ? current.value
          : undefined;
    if (
      call?.kind !== 'Call' ||
      call.arguments.length !== 1 ||
      !call.callee.endsWith(`.${method}`)
    ) {
      return current;
    }
    const receiver = call.callee.slice(0, -method.length - 1);
    if (
      !/^[\p{L}_][\p{L}\p{N}_]*$/u.test(receiver) ||
      nonArrays.has(receiver)
    ) {
      return current;
    }
    return node('ArrayAppend', {
      array: name(receiver),
      value: call.arguments[0],
    });
  });
}

export function writeArrayAppend(emitter, { array, value }) {
  const receiver = emitter.expression(array);
  return `${receiver}.${methods[emitter.id]}(${emitter.expression(value)})${emitter.terminator()}`;
}
