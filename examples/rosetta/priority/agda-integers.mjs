// Consume the public Agda library only. The program is assembled from the
// Python fixture's statements without consulting the translation engine.
import runtime from '../../../data/runtime/agda-equations.json' with { type: 'json' };

export function agdaLibrary(lineInput, scalarItem, decimal = false) {
  let library = runtime.library.join('\n');
  if (lineInput || scalarItem || decimal) {
    library = library.replace(runtime.legacyLineInput.join('\n'), () =>
      runtime.lineInput.join('\n')
    );
  }
  if (scalarItem || decimal) {
    for (const [before, after] of Object.entries(runtime.collectionUpdates)) {
      library = library.replaceAll(before, () => after);
    }
    library = library.replace(runtime.legacyScalarItem, runtime.scalarItem);
  }
  if (decimal) {
    library = library.replace(runtime.legacyDecimal, () =>
      runtime.decimal.join('\n')
    );
  }
  return library;
}
const operators = {
  '+': 'addI',
  '-': 'subtractI',
  '*': 'multiplyI',
  '//': 'divideI',
  '%': 'remainderI',
  '==': 'equalI',
  '!=': 'notEqualI',
  '<': 'lessI',
  '<=': 'lessOrEqualI',
  '>': 'greaterI',
};

function operand(token) {
  return /^\d+$/u.test(token)
    ? `(integer (pos ${token}))`
    : `(fetch v-${token})`;
}

function expression({ left, op, right, expression: custom }) {
  if (custom) {
    return custom;
  }
  if (!op) {
    return operand(left);
  }
  if (!Object.hasOwn(operators, op)) {
    throw new Error(`Unknown integer operator ${op}`);
  }
  return `(${operators[op]} ${operand(left)} ${operand(right)})`;
}

// The action reader caps nested applications at 160. Count the containing
// forms for every leaf, including the final done in each continuation.
function withinLimit(code) {
  let depth = 0;
  for (const character of code) {
    if (character === '(' && ++depth >= 160) {
      return false;
    }
    if (character === ')') {
      depth--;
    }
  }
  return depth === 0;
}

// Bind a variable at its first assignment if that statement dominates
// every later use. A value shared by sibling blocks needs outer storage.
function declarations(statements) {
  const first = new Map();
  const path = [];
  for (const item of statements) {
    if (item.end) {
      path.pop();
      continue;
    }
    if (item.name && !first.has(item.name)) {
      first.set(item.name, { item, scope: path.at(-1) });
    }
    for (const key of [item.name, item.left, item.right]) {
      const binding = first.get(key);
      if (binding?.scope && !path.includes(binding.scope)) {
        first.set(key, null);
      }
    }
    if (item.control) {
      path.push(item);
    }
  }
  return first;
}

function output(item, value) {
  const command = item.newline === false ? 'write' : 'line';
  const text =
    item.literal === undefined
      ? `(asInt ${value})`
      : `(asText (string ${JSON.stringify(item.literal)}))`;
  return `(next (${command} ${text}) `;
}

export function agdaInteger({ names, statements, bindings = [] }) {
  const first = declarations(statements);
  const code = ['(execute '];
  const counts = [1];
  for (const key of bindings) {
    code.push(`(local String (readLine) (λ v-${key} → `);
    counts[0] += 2;
  }
  function declare(name, value) {
    code.push(`(local Int ${value} (λ v-${name} → `);
    counts[counts.length - 1] += 2;
  }
  for (const key of names) {
    if (!first.get(key)) {
      declare(key, '(integer (pos 0))');
    }
  }
  for (const item of statements) {
    if (item.end) {
      code.push('done', ')'.repeat(counts.pop()), ' ');
      continue;
    }
    if (item.literal !== undefined) {
      code.push(output(item));
      counts[counts.length - 1]++;
      continue;
    }
    const value = expression(item);
    if (first.get(item.name)?.item === item) {
      declare(item.name, value);
      continue;
    }
    counts[counts.length - 1]++;
    if (item.control) {
      code.push(
        `(next (${item.control === 'if' ? 'whenTrue' : 'while'} ${value} `
      );
      counts.push(1);
    } else if (item.output) {
      code.push(output(item, value));
    } else {
      code.push(`(next (assign v-${item.name} ${value}) `);
    }
  }
  code.push('done', ')'.repeat(counts[0]));
  const body = code.join('');
  const library = agdaLibrary(bindings.length > 0, body.includes('(scalar '));
  return withinLimit(body)
    ? { agda: `${library}\n\nmain : IO ⊤\nmain = ${body}\n` }
    : {};
}
