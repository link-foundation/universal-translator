// Python evaluates both operands once, in source order. Ordinary functions
// keep that order and express repetition through existing portable meta nodes.
import { node, rewrite, walk } from '../meta/tree.js';
import { splitVersion } from './versions.js';
import { repetitionFunction } from '../meta/text-repetition.js';

export function lowerTextRepetition(program, { from } = {}) {
  if (!from || splitVersion(from).id !== 'python') {
    return program;
  }
  const used = new Set();
  walk(program, (item) => {
    for (const key of ['name', 'variable', 'callee']) {
      if (item[key]) {
        used.add(item[key]);
      }
    }
    for (const parameter of item.parameters ?? []) {
      used.add(parameter.name ?? parameter);
    }
  });
  const fresh = (base) => {
    let name = base;
    for (let suffix = 2; used.has(name); suffix += 1) {
      name = `${base}${suffix}`;
    }
    used.add(name);
    return name;
  };
  const helpers = new Map();
  const lowered = rewrite(program, (item) => {
    if (item.kind !== 'Binary' || item.operator !== 'multiply') {
      return item;
    }
    const reversed = item.right.type === 'text';
    const word = reversed ? item.right : item.left;
    const count = reversed ? item.left : item.right;
    if (word.type !== 'text' || !['integer', 'boolean'].includes(count.type)) {
      return item;
    }
    const key = `${reversed}:${count.type}`;
    if (!helpers.has(key)) {
      const base = `ut-repeat-text${reversed ? '-reversed' : ''}`;
      const name = fresh(
        `${base}${count.type === 'boolean' ? '-boolean' : ''}`
      );
      helpers.set(key, repetitionFunction(name, reversed, count.type, fresh));
    }
    return node('Call', {
      callee: helpers.get(key).name,
      arguments: [item.left, item.right],
      type: 'text',
    });
  });
  return helpers.size
    ? { ...lowered, functions: [...helpers.values(), ...lowered.functions] }
    : lowered;
}
