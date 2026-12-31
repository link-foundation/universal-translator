// A machine array has a fixed capacity. Give local, unaliased buffers an
// independent used length, and copy only when the next store would overflow.
import { arrayOperation } from '../meta/bound-operations.js';
import { node, rewrite, sameMeaning, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { ownedResult } from './c-array-growth.js';
import { namesOf } from './real-printing.js';

const elementSource = (value) =>
  [
    'Name',
    'Number',
    'Index',
    'Length',
    'Binary',
    'Unary',
    'Text',
    'ReadLine',
    'Call',
  ].includes(value.kind) &&
  (!value.type || ['integer', 'text'].includes(value.type));
function ownedProducers(program) {
  const producers = new Set();
  walk(program, (item) => {
    if (item.kind === 'Function' && ownedResult(item, true)) {
      producers.add(item.name);
    }
  });
  return producers;
}

const initialArray = (item, producers) =>
  item.kind === 'Declaration' &&
  (['ArrayLiteral', 'NewArray'].includes(item.value?.kind) ||
    (item.value?.kind === 'Call' && producers.has(item.value.callee))) &&
  (!item.type || ['array', 'array<text>'].includes(item.type));

function passesBuffer(statement, array) {
  const call =
    statement.kind === 'Evaluate'
      ? statement.expression
      : ['Declaration', 'Print', 'Return'].includes(statement.kind)
        ? statement.value
        : undefined;
  return (
    call?.kind === 'Call' &&
    call.arguments.some((v) => v.kind === 'Name' && v.name === array)
  );
}

// A callee can retain the array. Only transfer the buffer at its last use
// in the block that created it, never in a nested loop or before a resize.
function finalArgument(body, array) {
  const start = body.statements.findIndex(
    (s) => s.kind === 'Declaration' && s.name === array
  );
  if (start === -1) {
    return false;
  }
  for (let i = body.statements.length - 1; i > start; i--) {
    const item = body.statements[i];
    if (passesBuffer(item, array)) {
      return true;
    }
    if (namesOf(item, (key) => key).has(array)) {
      return false;
    }
  }
  return false;
}

// These operations observe the logical length without retaining an alias.
function exposesLength(statement, array) {
  const returned = statement.kind === 'Return' && statement.value;
  const written =
    statement.kind === 'Evaluate' &&
    statement.expression.kind === 'WriteFileBytes' &&
    statement.expression.arguments[1];
  const value = returned || written;
  return value?.kind === 'Name' && value.name === array;
}

function shadows(item, array) {
  return (
    item.variable === array ||
    item.parameters?.some((p) => (p.name ?? p) === array)
  );
}

// A parameter or local in another procedure is a different binding.
// Keep the function header in scope so same-procedure aliases still fail.
function mapScopes(program, transform) {
  return inheritOrigin(
    {
      ...program,
      functions: program.functions.map((fn) => transform(fn)),
      ...(program.main && { main: transform(program.main) }),
    },
    program
  );
}

function local(scope, array, producers) {
  let declarations = 0;
  const body = scope.kind === 'Block' ? scope : scope.body;
  let references = body && finalArgument(body, array) ? -1 : 0;
  let appends = 0;
  let safe = true;
  walk(scope, (item) => {
    if (item.name === array) {
      if (item.kind === 'Name') {
        references++;
      } else if (initialArray(item, producers)) {
        declarations++;
      } else if (item.kind !== 'IndexAssignment') {
        safe = false;
      }
    }
    if (shadows(item, array)) {
      safe = false;
    }
    if (exposesLength(item, array)) {
      references--;
    }
    if (item.array?.kind !== 'Name' || item.array.name !== array) {
      return;
    }
    if (item.kind === 'Length' || item.kind === 'Index') {
      references--;
    } else if (item.kind === 'ArrayAppend') {
      references--;
      appends++;
      safe &&= elementSource(item.value);
    }
  });
  // Any other occurrence can expose the spare capacity or retain the old
  // buffer. Each append site can run an arbitrary number of times.
  return safe && !references && declarations === 1 && appends > 0;
}

function bindings(array, suffix, text = false) {
  return {
    array,
    text,
    used: `utsize${suffix}`,
    next: `utnext${suffix}`,
    index: `utidx${suffix}`,
  };
}

// Text elements are host handles. Even unused slots need a valid handle.
function operation(key, names) {
  const tree = arrayOperation(key, names);
  if (names.text) {
    walk(tree, (item) => {
      if (item.type === 'array') {
        item.type = 'array<text>';
      }
      if (item.kind === 'Index') {
        item.type = 'text';
      }
      if (item.kind === 'NewArray') {
        item.fill = node('Text', { value: '', type: 'text' });
      }
    });
  }
  return tree;
}

function lower(program, names) {
  const { array } = names;
  const op = (key) => operation(key, names);
  return rewrite(program, (item) => {
    if (item.kind === 'Length' && item.array.name === array) {
      return op('used');
    }
    if (item.kind === 'Block') {
      item.statements = item.statements.flatMap((s) => {
        if (s.kind === 'Declaration' && s.name === array) {
          return [{ ...s, mutable: true }, op('start')];
        }
        if (s.kind === 'ArrayAppend' && s.array.name === array) {
          const store = node('IndexAssignment', {
            name: array,
            index: op('used'),
            value: s.value,
          });
          return [op('grow'), store, op('advance')];
        }
        return exposesLength(s, array) || passesBuffer(s, array)
          ? [op('trim'), s]
          : [s];
      });
    }
    return item;
  });
}

export function lowerMachineGrowth(program) {
  const producers = ownedProducers(program);
  const reserved = namesOf(program, (name) => name.toLowerCase());
  let suffix = 0;
  return mapScopes(program, (scope) => {
    const arrays = new Map();
    walk(scope, (item) => {
      if (item.kind === 'ArrayAppend' && item.array.kind === 'Name') {
        arrays.set(item.array.name, item.array.type === 'array<text>');
      }
    });
    for (const [array, text] of arrays) {
      if (local(scope, array, producers)) {
        let names;
        do {
          names = bindings(array, ++suffix, text);
        } while (
          [names.used, names.next, names.index].some((name) =>
            reserved.has(name)
          )
        );
        scope = lower(scope, names);
      }
    }
    return scope;
  });
}

function recover(program, names, producers) {
  const { array, used } = names;
  let restored = false;
  const trim = operation('trim', names);
  const candidate = rewrite(program, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const result = [];
    const { statements } = item;
    for (let i = 0; i < statements.length; i++) {
      const s = statements[i];
      if (
        (s.kind === 'Declaration' && s.name === used) ||
        (s.kind === 'If' && sameMeaning(s, trim))
      ) {
        continue;
      }
      const store = statements[i + 1];
      if (
        s.kind === 'If' &&
        store?.kind === 'IndexAssignment' &&
        store.name === array &&
        store.index.name === used &&
        statements[i + 2]?.kind === 'Assignment'
      ) {
        result.push(
          node('ArrayAppend', {
            array: arrayOperation('array', names),
            value: store.value,
          })
        );
        restored = true;
        i += 2;
      } else {
        result.push(s);
      }
    }
    item.statements = result;
    return item;
  });
  if (!restored) {
    return program;
  }
  const original = rewrite(candidate, (item) =>
    item.kind === 'Name' && item.name === used
      ? arrayOperation('capacity', names)
      : item
  );
  // Validate every instruction, including all uses of the temporary names.
  const remaining = namesOf(original, (name) => name.toLowerCase());
  return ![used, names.next, names.index].some((name) => remaining.has(name)) &&
    local(original, array, producers) &&
    sameMeaning(program, lower(original, names))
    ? original
    : program;
}

function readScope(program, producers) {
  const buffers = [];
  const textBuffers = new Set();
  walk(program, (item) => {
    if (
      item.kind === 'Declaration' &&
      item.value?.kind === 'NewArray' &&
      item.value.fill?.kind === 'Text'
    ) {
      textBuffers.add(item.name);
    }
    if (
      item.kind === 'Declaration' &&
      /^utsize[1-9][0-9]*$/u.test(item.name) &&
      item.value?.kind === 'Length' &&
      item.value.array.kind === 'Name'
    ) {
      buffers.push(bindings(item.value.array.name, item.name.slice(6)));
    }
  });
  for (const names of buffers) {
    names.text = textBuffers.has(names.next);
  }
  return buffers.reduce(
    (scope, names) => recover(scope, names, producers),
    program
  );
}

export function readMachineGrowth(program) {
  const producers = ownedProducers(program);
  const restored = mapScopes(program, (scope) => readScope(scope, producers));
  // Removing growth assignments can reveal a fresh array return that
  // another procedure grows further, regardless of declaration order.
  const recovered = ownedProducers(restored);
  return recovered.size > producers.size
    ? mapScopes(restored, (scope) => readScope(scope, recovered))
    : restored;
}
