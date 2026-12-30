// Treat downloaded programs as data. Interpret a closed subset of the
// existing stack instructions, never the source text or generated JS.
import { lowerProgram } from '../../js/src/formal/lowering.js';
import { lowerForEach } from '../../js/src/meta/for-each.js';
import { lowerIntegerArithmetic } from '../../js/src/meta/integer-arithmetic.js';

const operators = new Map([
  ['add', (a, b) => a + b],
  ['subtract', (a, b) => a - b],
  ['multiply', (a, b) => a * b],
  ['divide', (a, b) => Math.trunc(a / b)],
  ['remainder', (a, b) => a % b],
  ['equal', (a, b) => a === b],
  ['notEqual', (a, b) => a !== b],
  ['less', (a, b) => a < b],
  ['lessOrEqual', (a, b) => a <= b],
  ['greater', (a, b) => a > b],
  ['greaterOrEqual', (a, b) => a >= b],
]);

function requireValue(valid, problem) {
  if (!valid) {
    throw new Error(problem);
  }
}

function integer(n) {
  requireValue(Number.isSafeInteger(n), 'unsafe integer');
  return n;
}

function stackValue(stack) {
  const value = stack.pop();
  requireValue(value !== undefined, 'missing operand');
  return value;
}

function arrayValue(stack) {
  const value = stackValue(stack);
  requireValue(Array.isArray(value), 'missing array');
  return value;
}

function accessElement(stack, store) {
  const value = store ? integer(stackValue(stack)) : undefined;
  const index = integer(stackValue(stack));
  const array = arrayValue(stack);
  requireValue(index >= 0 && index < array.length, 'array bounds');
  if (store) {
    array[index] = value;
  } else {
    stack.push(array[index]);
  }
}

function compileLabels(routine) {
  const labels = new Map();
  for (const [index, [operation, label]] of routine.code.entries()) {
    if (operation === 'label') {
      labels.set(label, index);
    }
  }
  return { ...routine, labels };
}

export function observePortableOutput(program) {
  return observeStreams(program, false).stdout;
}

export function observePortableStreams(program) {
  return observeStreams(program, true);
}

function observeStreams(program, includeError) {
  // Use the machine writer's signed rounding helpers before stack lowering.
  const rounded = lowerIntegerArithmetic(program, { to: 'wat', target: 'wat' });
  const lowered = lowerProgram(
    lowerForEach(rounded, () => false),
    {
      target: 'wat',
    }
  );
  const routines = new Map(
    lowered.functions.map((routine) => [routine.name, compileLabels(routine)])
  );
  let steps = 100000;
  let elements = 32768;
  const output = { stdout: '', stderr: '' };
  function write(text, stream = 'stdout') {
    requireValue(
      typeof text === 'string' &&
        output.stdout.length + output.stderr.length + text.length <= 65536,
      'output limit'
    );
    output[stream] += text;
  }

  function run(routine, args, depth) {
    requireValue(depth < 64, 'call depth');
    requireValue(
      routine && routine.parameterCount === args.length,
      'unresolved call'
    );
    const slots = [...args];
    const stack = [];
    let pc = 0;
    for (;;) {
      requireValue(--steps >= 0, 'instruction limit');
      const [op, a, b] = routine.code[pc++];
      switch (op) {
        case 'arithmetic':
        case 'compare-jump': {
          const right = integer(stackValue(stack));
          const left = integer(stackValue(stack));
          const result = operators.get(a)(left, right);
          if (op === 'arithmetic') {
            stack.push(integer(result));
          } else if (result) {
            pc = routine.labels.get(b);
          }
          break;
        }
        case 'label':
          break;
        case 'jump':
          pc = routine.labels.get(a);
          break;
        case 'call': {
          requireValue(stack.length >= b, 'argument count');
          const result = run(
            routines.get(a),
            stack.splice(stack.length - b, b),
            depth + 1
          );
          if (result !== undefined) {
            stack.push(result);
          }
          break;
        }
        case 'return':
          return stackValue(stack);
        case 'return-nothing':
          return;
        default:
          applyInstruction(op, a, stack, slots);
      }
    }
  }

  function applyInstruction(op, a, stack, slots) {
    switch (op) {
      case 'comment':
      case 'element-index':
        break;
      case 'push':
        stack.push(integer(a));
        break;
      case 'text-value':
        stack.push(a);
        break;
      case 'store':
        slots[a] = stackValue(stack);
        break;
      case 'load':
        requireValue(slots[a] !== undefined, 'uninitialized variable');
        stack.push(slots[a]);
        break;
      case 'negate':
        stack.push(-integer(stackValue(stack)));
        break;
      case 'pop':
        stackValue(stack);
        break;
      case 'dup':
        stack.push(stack.at(-1));
        break;
      case 'new-array': {
        const fill = integer(stackValue(stack));
        const length = integer(stackValue(stack));
        requireValue(length >= 0 && length <= elements, 'array limit');
        elements -= length;
        stack.push(Array(length).fill(fill));
        break;
      }
      case 'array-length':
        stack.push(arrayValue(stack).length);
        break;
      case 'load-element':
      case 'store-element':
        accessElement(stack, op === 'store-element');
        break;
      default:
        printInstruction(op, a, stack);
    }
  }

  function printInstruction(op, a, stack) {
    switch (op) {
      case 'print-error-text':
        requireValue(includeError, 'Unsupported instruction print-error-text');
        write(a, 'stderr');
        break;
      case 'print-text':
        write(a);
        break;
      case 'print-newline':
        write('\n');
        break;
      case 'print-text-value':
        write(stackValue(stack));
        break;
      case 'print-integer':
        write(String(integer(stackValue(stack))));
        break;
      default:
        throw new Error(`Unsupported instruction ${op}`);
    }
  }
  run(compileLabels(lowered.main), [], 0);
  return output;
}
