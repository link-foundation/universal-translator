import { name, node } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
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

const arrayType = (type) => type === 'array' || type?.startsWith('array<');

function bindReceiver(nonArrays, binding, nonArray) {
  if (nonArray) {
    nonArrays.add(binding);
  } else {
    nonArrays.delete(binding);
  }
}

export function recognizeArrayGrowth(program, { from } = {}) {
  const language = from && splitVersion(from).id;
  const method = methods[language];
  if (!method) {
    return program;
  }
  const rust = language === 'rust';
  // Follow statement order and isolate lexical bindings. An undeclared
  // receiver can belong to the surrounding program of a statement fragment.
  const visit = (source, nonArrays) => {
    if (Array.isArray(source)) {
      return source.map((item) => visit(item, nonArrays));
    }
    if (!source?.kind) {
      return source;
    }
    const local = ['Block', 'Function', 'BlockLambda'].includes(source.kind)
      ? new Set(nonArrays)
      : nonArrays;
    if (source.kind === 'Function') {
      for (const { name: parameter, type } of source.parameters) {
        bindReceiver(local, parameter, type && !arrayType(type));
      }
    }
    if (source.kind === 'BlockLambda') {
      source.parameters.forEach((parameter) => local.delete(parameter));
    }
    const current = Object.fromEntries(
      Object.entries(source).map(([field, value]) => [
        field,
        visit(value, local),
      ])
    );
    if (source.kind === 'Declaration') {
      const { name: binding, value, type } = source;
      const array = rust
        ? value?.growable === true || emptyRustVec(value)
        : isArrayValue(value) || arrayType(type);
      bindReceiver(nonArrays, binding, !array);
    }
    return inheritOrigin(recognize(current, local), source);
  };

  const recognize = (current, nonArrays) => {
    if (rust && emptyRustVec(current)) {
      return node('ArrayLiteral', { elements: [] });
    }
    delete current.growable;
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
  };

  return visit(program, new Set());
}

export function writeArrayAppend(emitter, { array, value }) {
  const receiver = emitter.expression(array);
  return `${receiver}.${methods[emitter.id]}(${emitter.expression(value)})${emitter.terminator()}`;
}
