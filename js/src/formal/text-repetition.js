// Python evaluates both operands once, in source order. Ordinary functions
// keep that order and express repetition through existing portable meta nodes.
import { block, node, number, rewrite, text, walk } from '../meta/tree.js';
import { splitVersion } from './versions.js';

const typedName = (name, type) => node('Name', { name, type });
const returned = (value) => node('Return', { value });

function definition(name, reversed, countType, fresh) {
  const word = fresh('repeat-value');
  const count = fresh('repeat-count');
  const value = typedName(word, 'text');
  const times = typedName(count, countType);
  let statements;
  if (countType === 'boolean') {
    statements = [
      node('If', { condition: times, then: block([returned(value)]) }),
      returned({ ...text(''), type: 'text' }),
    ];
  } else {
    const result = fresh('repeat-result');
    const index = fresh('repeat-index');
    const built = typedName(result, 'text');
    statements = [
      node('Declaration', {
        name: result,
        type: 'text',
        value: { ...text(''), type: 'text' },
        mutable: true,
      }),
      node('CountingLoop', {
        variable: index,
        start: { ...number(0), type: 'integer' },
        end: times,
        body: block([
          node('Assignment', {
            name: result,
            operator: '=',
            value: node('Interpolation', {
              parts: [built, value],
              type: 'text',
            }),
          }),
        ]),
      }),
      returned(built),
    ];
  }
  const parameters = [
    { name: word, type: 'text' },
    { name: count, type: countType },
  ];
  return node('Function', {
    name,
    parameters: reversed ? parameters.reverse() : parameters,
    returnType: 'text',
    blankAfter: true,
    body: block(statements),
    comments: [],
  });
}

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
      helpers.set(key, definition(name, reversed, count.type, fresh));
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
