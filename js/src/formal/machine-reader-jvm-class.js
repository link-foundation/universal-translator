// Java class files, JVMS §4, with a subset of §6 instructions.
import {
  i32AddProcedure,
  i32SubtractProcedure,
  program,
  signedRemainderProcedure,
} from './machine-reader-shared.js';
import { i32MultiplyProcedure, i32Procedure } from './machine-reader-i32.js';
import {
  jvmArrayIndex,
  jvmArrayIndexProcedure,
} from './machine-reader-jvm-arrays.js';
import {
  invokeJvmFileMethod,
  jvmFileLocal,
  newJvmFileArguments,
} from './machine-reader-jvm-files.js';
import {
  isJvmIntegerBranch,
  jvmBranchCondition,
  jvmFlow,
  jvmForwardTarget,
  liftJvmBranch,
  liftJvmLoop,
  readJvmLongComparison,
  readJvmReturn,
  requireEmptyJvmStack,
} from './machine-reader-jvm-flow.js';
import {
  pushJvmLongBounds,
  readJvmIntegerConversion,
  readJvmLongAddition,
} from './machine-reader-jvm-arithmetic.js';
import { invokeJvmHostMethod } from './machine-reader-jvm-host.js';
import {
  invokeJvmStringMethod,
  stringClass,
} from './machine-reader-jvm-text.js';

import {
  argumentsClass,
  StackMaps,
  stackMapTable,
  stringBuilder,
  validateTypes,
  verificationKind,
  verificationSlots,
  verificationWidth,
} from './machine-reader-jvm-verification.js';
import {
  attributes,
  className,
  constant,
  debugAttribute,
  member,
  Reader,
  readPool,
  text,
} from './machine-reader-jvm-pool.js';

export {
  jvmClassEntryPoint,
  jvmClassLaunchInfo,
} from './machine-reader-jvm-pool.js';

const maxBytes = 4 * 1024 * 1024;
const maxInstructions = 512;
const maxBranchDepth = 32;
const returned = Symbol('returned');
const printStream = 'Ljava/io/PrintStream;';
const printTypes = new Map([
  ['(I)V', 'int'],
  ['(J)V', 'long'],
  ['(D)V', 'double'],
  ['(Ljava/lang/String;)V', 'text'],
]);
const padding = Symbol('second category 2 local slot');
const machineType = (type) =>
  type === 'double'
    ? 'real'
    : type === 'text' || type === 'text-handle'
      ? 'text'
      : undefined;
const addHelper = 'jvm_i32_add';
const subtractHelper = 'jvm_i32_subtract';
const multiplyHelper = 'jvm_i32_multiply';
const divideHelper = 'jvm_i32_divide';
const remainderHelper = 'jvm_i32_remainder';

function staticSignature(descriptor) {
  const [signature, parameters, result] =
    /^\(((?:\[[IZD]|[IJD]|Ljava\/lang\/String;)*)\)([IJD]|Ljava\/lang\/String;|V)$/u.exec(
      descriptor
    ) ?? [];
  if (!signature) {
    return undefined;
  }
  const types = {
    I: 'int',
    J: 'long',
    D: 'double',
    'Ljava/lang/String;': 'text',
  };
  return {
    parameters: (
      parameters.match(/\[[IZD]|[IJD]|Ljava\/lang\/String;/gu) ?? []
    ).map((type) => types[type] ?? type),
    result: types[result],
  };
}

function methodLocals(method) {
  return method.main
    ? [argumentsClass]
    : method.constructorBody
      ? ['uninitialized-this']
      : method.parameters.map((type) =>
          arrayParameterTypes.has(type)
            ? `class:${type}`
            : verificationKind({ type })
        );
}

const binaryOperations = new Map([
  [0x60, ['add', (a, b) => a + b]],
  [0x64, ['subtract', (a, b) => a - b]],
  [0x68, ['multiply', (a, b) => a * b]],
  [0x6c, ['divide', (a, b) => a / b]],
  [0x70, ['remainder', (a, b) => a % b]],
]);
const wrappingI32Opcodes = new Set([0x60, 0x64, 0x68]);
const doubleOperators = new Map([
  [0x63, 'add'],
  [0x67, 'subtract'],
  [0x6b, 'multiply'],
]);

function jvmIntegerDivision() {
  return i32Procedure(
    divideHelper,
    ['dividend', 'divisor'],
    [
      ['load', 1],
      ['push', 0],
      ['compare-jump', 'notEqual', 'nonzero'],
      ['trap'],
      ['jump', 'checked'],
      ['label', 'nonzero'],
      ['label', 'checked'],
      // The JVM wraps this quotient to the signed minimum.
      ['load', 1],
      ['push', -1],
      ['compare-jump', 'notEqual', 'ordinary'],
      ['push', 0],
      ['load', 0],
      ['call', subtractHelper, 2],
      ['return'],
      ['jump', 'finished'],
      ['label', 'ordinary'],
      ['label', 'finished'],
      ['load', 0],
      ['load', 1],
      ['arithmetic', 'divide'],
      ['push', 0],
      ['arithmetic', 'add'],
      ['return'],
    ]
  );
}

const integerBranches = [
  'equal',
  'notEqual',
  'less',
  'greaterOrEqual',
  'greater',
  'lessOrEqual',
];

function mergeLocal(first, second) {
  if (first === second) {
    return first;
  }
  if (first?.type !== second?.type) {
    return undefined;
  }
  switch (first?.type) {
    case 'array':
      return first.array === second.array ? first : undefined;
    case 'text':
      return { type: 'text', width: 1 };
    case 'double':
    case 'text-handle':
      return first;
    case 'int':
    case 'long':
      return first.value === second.value && first.bounds === second.bounds
        ? first
        : { ...first, value: undefined, bounds: undefined };
    default:
      return undefined;
  }
}

const localOpcodes = [
  [0x15, 0x1a, 'int', false],
  [0x16, 0x1e, 'long', false],
  [0x18, 0x26, 'double', false],
  [0x19, 0x2a, 'reference', false],
  [0x36, 0x3b, 'int', true],
  [0x37, 0x3f, 'long', true],
  [0x39, 0x47, 'double', true],
  [0x3a, 0x4b, 'reference', true],
];
const arrayElementOpcodes = new Map([
  [0x2e, ['[I', false]],
  [0x31, ['[D', false]],
  [0x33, ['[Z', false]],
  [0x4f, ['[I', true]],
  [0x52, ['[D', true]],
  [0x54, ['[Z', true]],
]);
const arrayTypes = new Map([
  [4, '[Z'],
  [7, '[D'],
  [10, '[I'],
]);
const arrayParameterTypes = new Map([
  ['[Z', 'array'],
  ['[I', 'array'],
  ['[D', 'array<real>'],
]);
const primitiveArray = (descriptor, slot, length) => ({
  descriptor,
  length,
  slot,
  elements: new Map(),
  unknownElements: length === undefined,
});
function localOperation(reader, opcode) {
  for (const [generic, compact, kind, write] of localOpcodes) {
    if (opcode === generic) {
      return [reader.u1(), kind, write];
    }
    if (opcode >= compact && opcode < compact + 4) {
      return [opcode - compact, kind, write];
    }
  }
  return undefined;
}

class MethodBody {
  constructor(reader, pool, stackLimit, slotCount, frames, context) {
    this.reader = reader;
    this.pool = pool;
    this.stackLimit = stackLimit;
    this.stack = [];
    this.depth = 0;
    this.locals = Array(slotCount);
    const { method, owner, methods } = context;
    this.method = method;
    this.owner = owner;
    this.methods = methods;
    const parameterSlots = [];
    let slot = 0;
    for (const type of method.parameters) {
      const width = verificationWidth(type);
      this.locals[slot] = arrayParameterTypes.has(type)
        ? {
            type: 'array',
            width,
            array: primitiveArray(type, parameterSlots.length),
          }
        : { type, width };
      parameterSlots.push(slot);
      if (width === 2) {
        this.locals[slot + 1] = padding;
      }
      slot += width;
    }
    if (method.main) {
      this.locals[0] = { type: 'arguments' };
    }
    const unusedSlots = Array.from(
      { length: slotCount },
      (_, index) => index
    ).filter((index) => !parameterSlots.includes(index));
    this.slots = [];
    [...parameterSlots, ...unusedSlots].forEach((raw, index) => {
      this.slots[raw] = index;
    });
    this.slotNames = Array.from(this.locals, (_, i) => `jvm_local${i}`);
    this.slotTypes = method.parameters.map(
      (type) => arrayParameterTypes.get(type) ?? machineType(type) ?? 'integer'
    );
    this.code = [];
    this.frames = frames;
    this.branchDepth = 0;
    this.textRevision = 0;
    this.branchLocals = new Set();
    this.flow = jvmFlow(reader, maxInstructions, context.major < 50, frames);
  }

  push(value) {
    this.depth += value.width;
    if (this.depth > this.stackLimit) {
      throw this.reader.error('instruction stack exceeds max_stack');
    }
    this.stack.push(value);
  }

  pop(type) {
    const value = this.stack.pop();
    if (value?.type !== type) {
      throw this.reader.error(`expected ${type} on the instruction stack`);
    }
    this.depth -= value.width;
    return value;
  }

  pushInteger(type, value, instruction, materialize = false) {
    const maximum =
      type === 'long' ? BigInt(Number.MAX_SAFE_INTEGER) : 2147483647n;
    const minimum = type === 'long' ? -maximum : -2147483648n;
    if (value < minimum || value > maximum) {
      throw this.reader.error(
        'integer result exceeds the portable signed range'
      );
    }
    this.push({ type, width: type === 'long' ? 2 : 1, value });
    this.code.push(instruction);
    if (materialize) {
      this.materialize();
    }
  }

  materialize(type) {
    const slot = this.slotNames.length;
    this.slotNames.push(`jvm_value${slot}`);
    this.slotTypes[slot] = type;
    this.code.push(['store', slot], ['load', slot]);
  }

  pushDouble(instruction, materialize = false) {
    this.push({ type: 'double', width: 2 });
    this.code.push(instruction);
    if (materialize) {
      this.materialize('real');
    }
  }

  increment(wide) {
    const slot = wide ? this.reader.u2() : this.reader.u1();
    const width = wide ? 16 : 8;
    const bytes = wide ? this.reader.u2() : this.reader.u1();
    const amount = BigInt.asIntN(width, BigInt(bytes));
    const local = this.locals[slot];
    if (local?.type !== 'int') {
      throw this.reader.error('iinc requires an initialized int local');
    }
    this.locals[slot] = {
      ...local,
      value:
        local.value === undefined
          ? undefined
          : BigInt.asIntN(32, local.value + amount),
    };
    this.usesI32Add = true;
    const mapped = this.slots[slot];
    this.code.push(
      ['load', mapped],
      ['push', Number(amount)],
      ['call', addHelper, 2],
      ['store', mapped]
    );
  }

  integerInstruction(opcode) {
    if (opcode === 0x94) {
      readJvmLongComparison(this);
      return;
    }
    if (opcode === 0x85 || opcode === 0x88) {
      readJvmIntegerConversion(this, opcode);
      return;
    }
    const wide = opcode === 0xc4;
    if (wide && this.reader.u1() !== 0x84) {
      throw this.reader.error('unsupported instruction with wide prefix');
    }
    this.increment(wide);
  }

  local([slot, type, write]) {
    const previous = this.locals[slot];
    if (
      type === 'long' &&
      (write ? this.stack.at(-1) : previous)?.type === 'text-handle'
    ) {
      type = 'text-handle';
    }
    if (type === 'reference') {
      type = (write ? this.stack.at(-1) : previous)?.type;
      if (!['array', 'builder', 'file-reference', 'text'].includes(type)) {
        throw this.reader.error('unsupported reference local');
      }
    }
    this.validateLocal(slot, type, previous);
    if (type === 'array') {
      this.arrayLocal(slot, previous, write);
      return;
    }
    if (type === 'file-reference') {
      jvmFileLocal(this, slot, previous, write);
      return;
    }
    if (type === 'builder') {
      if (write) {
        this.locals[slot] = this.pop(type);
      } else {
        this.push(previous);
      }
      return;
    }
    if (write) {
      this.storeLocal(slot, type, this.slots[slot], previous);
    } else {
      this.loadLocal(slot, type, previous);
    }
  }

  loadLocal(slot, type, previous) {
    const mapped = this.slots[slot];
    if (!previous) {
      throw this.reader.error('load before local initialization');
    } else if (machineType(type) === 'text') {
      this.push(
        type === 'text'
          ? { type, width: 1, textLocal: `${slot}:${this.textRevision}` }
          : { type, width: 2 }
      );
      this.code.push(['load', mapped]);
      this.materialize('text');
    } else if (type === 'double') {
      this.pushDouble(['load', mapped], true);
    } else if (previous.bounds) {
      pushJvmLongBounds(this, previous.bounds, ['load', mapped]);
    } else {
      this.pushInteger(type, previous.value, ['load', mapped], true);
    }
  }

  validateLocal(slot, type, previous) {
    const wide = verificationWidth(type) === 2;
    if (
      (slot === 0 && this.method.main) ||
      slot + (wide ? 1 : 0) >= this.locals.length ||
      (previous && previous.type !== type) ||
      (wide && ![undefined, padding].includes(this.locals[slot + 1]))
    ) {
      throw this.reader.error('invalid or retyped local slot');
    }
  }

  storeLocal(slot, type, mapped, previous) {
    if (this.branchDepth && !previous) {
      if (machineType(type) === 'text') {
        throw this.reader.error(
          'text local must be initialized before a branch'
        );
      }
      this.branchLocals.add(mapped);
    }
    this.locals[slot] = this.pop(type);
    if (type === 'text') {
      this.textRevision += 1;
    }
    if (verificationWidth(type) === 2) {
      this.locals[slot + 1] = padding;
    }
    const concreteType = machineType(type);
    if (concreteType) {
      this.slotTypes[mapped] = concreteType;
    }
    this.code.push(['store', mapped]);
  }

  pushArray(array) {
    this.push({ type: 'array', width: 1, array, load: this.code.length });
    this.code.push(['load', array.slot]);
  }

  arrayLocal(slot, previous, write) {
    if (write) {
      const value = this.pop('array');
      // Each allocation has one declared variable. A JVM reference local
      // selects it without copying the target-language array.
      this.locals[slot] = value;
      this.code.splice(value.load, 1);
    } else if (previous) {
      this.pushArray(previous.array);
    } else {
      throw this.reader.error('load before local initialization');
    }
  }

  newArray() {
    const tag = this.reader.u1();
    const descriptor = arrayTypes.get(tag);
    if (!descriptor) {
      throw this.reader.error(`unsupported primitive array type ${tag}`);
    }
    const { value: length } = this.pop('int');
    if (length === undefined || length < 0n) {
      throw this.reader.error(
        'variable or negative array length is outside the supported subset'
      );
    }
    const slot = this.slotNames.length;
    this.slotNames.push(`jvm_array${slot}`);
    const real = descriptor === '[D';
    this.slotTypes[slot] = arrayParameterTypes.get(descriptor);
    this.code.push(
      [real ? 'push-real' : 'push', 0],
      [real ? 'new-real-array' : 'new-array'],
      ['store', slot]
    );
    this.pushArray(primitiveArray(descriptor, slot, length));
  }

  arrayInstruction(opcode) {
    if (opcode === 0xbc) {
      this.newArray();
    } else if (opcode === 0xbe) {
      if (this.stack.at(-1)?.type === 'utf8-bytes') {
        this.pop('utf8-bytes');
        this.pushInteger(
          'int',
          undefined,
          ['host-io', 'text_utf8_length'],
          true
        );
        return;
      }
      const { array } = this.pop('array');
      this.pushInteger('int', array.length, ['array-length'], true);
    } else {
      this.arrayElement(opcode);
    }
  }

  arrayElement(opcode) {
    const [descriptor, write] = arrayElementOpcodes.get(opcode);
    const real = descriptor === '[D';
    const value = write ? this.pop(real ? 'double' : 'int').value : undefined;
    const { value: index } = this.pop('int');
    const { array } = this.pop('array');
    if (array.descriptor !== descriptor) {
      throw this.reader.error(
        'array element opcode does not match the primitive type'
      );
    }
    if (index === undefined || array.length === undefined) {
      this.checkArrayIndex(array, write, real);
    } else if (index < 0n || index >= array.length) {
      throw this.reader.error('array index is outside the supported bounds');
    }
    if (write) {
      if (real) {
        this.code.push(['store-real-element']);
      } else {
        this.storeArrayElement(array, index, descriptor === '[Z', value);
      }
    } else if (real) {
      this.pushDouble(['load-real-element'], true);
    } else {
      this.pushInteger(
        'int',
        this.knownElement(array, index),
        ['load-element'],
        true
      );
    }
  }

  checkArrayIndex(array, write, real) {
    this.usesArrayIndex = true;
    const temporary = this.slotNames.length;
    if (write) {
      this.slotNames.push(`jvm_array_write${temporary}`);
      if (real) {
        this.slotTypes[temporary] = 'real';
      }
      this.code.push(['store', temporary]);
    }
    if (array.length === undefined) {
      this.code.push(['load', array.slot], ['array-length']);
    } else {
      this.code.push(['push', Number(array.length)]);
    }
    this.code.push(['call', jvmArrayIndex, 2]);
    if (write) {
      this.code.push(['load', temporary]);
    }
  }

  storeArrayElement(array, index, boolean, value) {
    if (boolean && value !== 0n && value !== 1n) {
      // bastore keeps the low bit, including for a negative input.
      this.code.push(
        ['push', 2],
        ['arithmetic', 'remainder'],
        ['push', 2],
        ['arithmetic', 'add'],
        ['push', 2],
        ['arithmetic', 'remainder']
      );
    }
    const stored = value === undefined || !boolean ? value : value & 1n;
    if (index === undefined) {
      array.unknownElements = true;
    } else {
      array.elements.set(index, this.branchDepth ? undefined : stored);
    }
    this.code.push(['store-element']);
  }

  knownElement(array, index) {
    if (index === undefined || array.unknownElements) {
      return undefined;
    }
    return array.elements.has(index) ? array.elements.get(index) : 0n;
  }

  literal(opcode) {
    const { reader, pool } = this;
    if (opcode === 0x0e || opcode === 0x0f) {
      this.pushDouble(['push-real', opcode - 0x0e]);
      return;
    }
    if (opcode === 0x12 || opcode === 0x13) {
      const index = opcode === 0x12 ? reader.u1() : reader.u2();
      const [tag, value] = constant(reader, pool, index, 3, 8);
      if (tag === 8) {
        const content = text(reader, pool, value);
        this.push({ type: 'text', width: 1, value: content });
        this.code.push(['text-value', content]);
      } else {
        this.pushInteger('int', value, ['push', Number(value)]);
      }
      return;
    }
    let type = 'int';
    let value;
    if (opcode === 0x14) {
      const [tag, wide] = constant(reader, pool, reader.u2(), 5, 6);
      if (tag === 6) {
        if (!Number.isFinite(wide) || Object.is(wide, -0)) {
          throw reader.error('double literal is outside the portable subset');
        }
        this.pushDouble(['push-real', wide]);
        return;
      }
      type = 'long';
      value = wide;
    } else if (opcode === 0x09 || opcode === 0x0a) {
      type = 'long';
      value = BigInt(opcode - 0x09);
    } else if (opcode === 0x10) {
      value = BigInt.asIntN(8, BigInt(reader.u1()));
    } else if (opcode === 0x11) {
      value = BigInt.asIntN(16, BigInt(reader.u2()));
    } else {
      value = BigInt(opcode - 0x03);
    }
    this.pushInteger(type, value, ['push', Number(value)]);
  }

  arithmetic(opcode) {
    if (opcode === 0x61) {
      readJvmLongAddition(this);
      return;
    }
    if (wrappingI32Opcodes.has(opcode)) {
      this.i32Arithmetic(opcode);
      return;
    }
    if (opcode === 0x6c || opcode === 0x70) {
      this.i32Division(opcode);
      return;
    }
    if (opcode === 0x74) {
      this.i32Negation();
      return;
    }
    const type = opcode % 2 ? 'long' : 'int';
    const right = this.pop(type).value;
    if (right === undefined) {
      throw this.reader.error(
        'arithmetic with variable integers is unsupported'
      );
    }
    if (opcode === 0x75) {
      this.pushInteger(type, -right, ['negate'], true);
      return;
    }
    const left = this.pop(type).value;
    if (left === undefined) {
      throw this.reader.error(
        'arithmetic with variable integers is unsupported'
      );
    }
    const [name, calculate] = binaryOperations.get(opcode & ~1);
    if (right === 0n && (name === 'divide' || name === 'remainder')) {
      throw this.reader.error(
        'division by zero is outside the supported subset'
      );
    }
    this.pushInteger(type, calculate(left, right), ['arithmetic', name], true);
  }

  doubleArithmetic(opcode) {
    this.pop('double');
    if (opcode === 0x77) {
      this.pushDouble(['real-negate'], true);
    } else {
      this.pop('double');
      this.pushDouble(['real-arithmetic', doubleOperators.get(opcode)], true);
    }
  }

  i32Division(opcode) {
    const right = this.pop('int').value;
    const left = this.pop('int').value;
    const divide = opcode === 0x6c;
    if (!divide && right === 0n) {
      throw this.reader.error(
        'division by zero is outside the supported subset'
      );
    }
    const calculate = binaryOperations.get(opcode)[1];
    const value =
      left === undefined || right === undefined || right === 0n
        ? undefined
        : BigInt.asIntN(32, calculate(left, right));
    if (
      right !== undefined &&
      right !== 0n &&
      (right !== -1n || (left !== undefined && left !== -2147483648n))
    ) {
      // A known safe divisor needs no trap or overflow handler.
      this.pushInteger('int', value, [
        'arithmetic',
        divide ? 'divide' : 'remainder',
      ]);
      // ECMAScript can produce negative zero for a negative dividend.
      this.code.push(['push', 0], ['arithmetic', 'add']);
      this.materialize();
      return;
    }
    let helper = remainderHelper;
    if (divide) {
      this.usesI32Add = true;
      this.usesI32Subtract = true;
      this.usesI32Divide = true;
      helper = divideHelper;
    } else {
      this.usesI32Remainder = true;
    }
    this.pushInteger('int', value, ['call', helper, 2], true);
  }

  i32Arithmetic(opcode) {
    const right = this.pop('int').value;
    const left = this.pop('int').value;
    const calculate = binaryOperations.get(opcode)[1];
    const value =
      left === undefined || right === undefined
        ? undefined
        : BigInt.asIntN(32, calculate(left, right));
    let helper = addHelper;
    this.usesI32Add = true;
    if (opcode === 0x64) {
      this.usesI32Subtract = true;
      helper = subtractHelper;
    }
    if (opcode === 0x68) {
      this.usesI32Multiply = true;
      helper = multiplyHelper;
    }
    this.pushInteger('int', value, ['call', helper, 2], true);
  }

  i32Negation() {
    const operand = this.pop('int').value;
    const value =
      operand === undefined ? undefined : BigInt.asIntN(32, -operand);
    const slot = this.slotNames.length;
    this.slotNames.push(`jvm_value${slot}`);
    this.code.push(['store', slot], ['push', 0], ['load', slot]);
    this.usesI32Add = true;
    this.usesI32Subtract = true;
    this.pushInteger('int', value, ['call', subtractHelper, 2], true);
  }

  virtualCall() {
    const [owner, name, descriptor] = member(this.reader, this.pool, 10);
    if (owner === stringBuilder) {
      this.builderCall(name, descriptor);
    } else if (owner === stringClass) {
      invokeJvmStringMethod(this, name, descriptor);
    } else {
      this.output(owner, name, descriptor);
    }
  }

  output(owner, name, descriptor) {
    const type = printTypes.get(descriptor);
    if (
      owner !== 'java/io/PrintStream' ||
      (name !== 'print' && name !== 'println') ||
      (!type && (descriptor !== '()V' || name !== 'println'))
    ) {
      throw this.reader.error(
        `unsupported virtual method ${owner}.${name}${descriptor}`
      );
    }
    const value = type ? this.pop(type) : undefined;
    const stream = this.pop('print-stream');
    const newline = name === 'println';
    if (stream.error) {
      if (type === 'text') {
        this.printText(value.value, { error: true, newline });
      } else if (type === undefined) {
        this.code.push(['print-error-text', '\n']);
      } else {
        throw this.reader.error('System.err requires literal text');
      }
      return;
    }
    if (type === 'text') {
      this.printText(value.value);
    } else if (type === 'double') {
      this.code.push(['print-real']);
    } else if (type) {
      this.code.push(['print-integer']);
    }
    if (newline) {
      this.code.push(['print-newline']);
    }
  }

  newBuilder() {
    const offset = this.reader.offset - 1;
    const owner = className(this.reader, this.pool, this.reader.u2());
    if (owner !== stringBuilder || this.branchDepth) {
      throw this.reader.error(`unsupported object allocation ${owner}`);
    }
    const slot = this.textSlot('jvm_builder');
    const builder = { type: 'builder', width: 1, slot, offset };
    this.pendingBuilder = builder;
    this.push(builder);
  }

  initializeBuilder() {
    const [owner, name, descriptor] = member(this.reader, this.pool, 10);
    const builder = this.pop('builder');
    if (
      owner !== stringBuilder ||
      name !== '<init>' ||
      descriptor !== '()V' ||
      builder !== this.pendingBuilder
    ) {
      throw this.reader.error('unsupported StringBuilder constructor');
    }
    builder.initialized = true;
    this.pendingBuilder = undefined;
    this.code.push(['text-value', ''], ['store', builder.slot]);
  }

  textSlot(prefix) {
    const slot = this.slotNames.length;
    this.slotNames.push(`${prefix}${slot}`);
    this.slotTypes[slot] = 'text';
    return slot;
  }

  builderCall(name, descriptor) {
    if (
      name === 'append' &&
      descriptor === `(Ljava/lang/String;)L${stringBuilder};`
    ) {
      this.pop('text');
      const builder = this.pop('builder');
      // The argument has already been evaluated. The builder may have changed.
      const argument = this.textSlot('jvm_append_argument');
      this.code.push(
        ['store', argument],
        ['load', builder.slot],
        ['load', argument],
        ['host-io', 'join_text'],
        ['store', builder.slot]
      );
      this.push(builder);
    } else if (name === 'toString' && descriptor === '()Ljava/lang/String;') {
      const { slot } = this.pop('builder');
      this.push({ type: 'text', width: 1 });
      this.code.push(['load', slot]);
      this.materialize('text');
    } else {
      throw this.reader.error(
        `unsupported virtual method ${stringBuilder}.${name}${descriptor}`
      );
    }
  }

  printText(value, { error = false, newline = false } = {}) {
    const unsafe = (c) => c < ' ' && !'\t\n\r\x07\x1b'.includes(c);
    if ([...(value ?? '')].some(unsafe)) {
      throw this.reader.error(
        'printed string contains an unsupported control character'
      );
    }
    const last = this.code.at(-1);
    if (
      value !== undefined &&
      last?.[0] === 'text-value' &&
      last[1] === value
    ) {
      this.code.pop();
      this.code.push([
        error ? 'print-error-text' : 'print-text',
        value + (newline ? '\n' : ''),
      ]);
    } else if (error) {
      throw this.reader.error('System.err requires literal text');
    } else {
      this.code.push(['print-text-value']);
    }
  }

  invokeStatic() {
    const [owner, name, descriptor] = member(this.reader, this.pool, 10);
    if (
      invokeJvmFileMethod(this, owner, name, descriptor) ||
      invokeJvmHostMethod(this, owner, name, descriptor)
    ) {
      return;
    }
    const method = this.methods.find(
      (candidate) =>
        !candidate.main &&
        !candidate.constructorBody &&
        candidate.name === name &&
        candidate.descriptor === descriptor
    );
    if (owner !== this.owner || !method) {
      throw this.reader.error(
        `unsupported static method ${owner}.${name}${descriptor}`
      );
    }
    for (const type of method.parameters.toReversed()) {
      if (arrayParameterTypes.has(type)) {
        const { array } = this.pop('array');
        if (array.descriptor !== type) {
          throw this.reader.error(
            'array argument does not match the primitive type'
          );
        }
        array.unknownElements = true;
      } else {
        this.pop(type);
      }
    }
    this.code.push(['call', method.binding, method.parameters.length]);
    if (method.result) {
      const type = method.result;
      this.push({ type, width: verificationWidth(verificationKind({ type })) });
      this.materialize(machineType(type) ?? 'integer');
    }
  }

  loadPrintStream() {
    const [owner, name, descriptor] = member(this.reader, this.pool, 9);
    if (
      owner !== 'java/lang/System' ||
      (name !== 'out' && name !== 'err') ||
      descriptor !== printStream
    ) {
      throw this.reader.error(`unsupported static field ${owner}.${name}`);
    }
    this.push({ type: 'print-stream', width: 1, error: name === 'err' });
  }

  finish() {
    this.frames.finish(this.reader);
    this.reader.finish();
    if (this.stack.length) {
      throw this.reader.error(
        'unexpected values on the instruction stack at return'
      );
    }
    const { binding, parameters, result } = this.method;
    const procedure = {
      name: binding,
      parameterCount: parameters.length,
      slotNames: this.slotNames,
      slotTypes: this.slotTypes,
      returnType: machineType(result),
      returns: Boolean(result),
      comments: [],
      code: [
        ...[...this.branchLocals].flatMap((slot) => [
          [this.slotTypes[slot] === 'real' ? 'push-real' : 'push', 0],
          ['store', slot],
        ]),
        ...this.code,
      ],
    };
    const procedures = [procedure];
    if (this.usesI32Add) {
      procedures.push(i32AddProcedure(addHelper));
    }
    if (this.usesI32Subtract) {
      procedures.push(i32SubtractProcedure(subtractHelper, addHelper));
    }
    if (this.usesI32Multiply) {
      procedures.push(i32MultiplyProcedure(multiplyHelper, addHelper));
    }
    if (this.usesI32Divide) {
      procedures.push(jvmIntegerDivision());
    }
    if (this.usesI32Remainder) {
      procedures.push(signedRemainderProcedure(remainderHelper));
    }
    if (this.usesArrayIndex) {
      procedures.push(jvmArrayIndexProcedure());
    }
    return procedures;
  }

  validateFrame() {
    const frame = this.frames.atInstruction(this.reader);
    if (!frame) {
      return;
    }
    validateTypes(
      this.reader,
      frame.stack,
      this.stack.map(verificationKind),
      'operand stack'
    );
    this.validateLocals(frame);
  }

  validateLocals(frame) {
    let slot = 0;
    for (const type of frame.locals) {
      if (type === 'top') {
        this.locals[slot] = undefined;
      } else if (type !== verificationKind(this.locals[slot])) {
        throw this.reader.error(
          'stack map locals do not match the incoming frame'
        );
      }
      slot += verificationWidth(type);
    }
    this.locals.fill(undefined, slot);
  }

  instruction(opcode) {
    const local = localOperation(this.reader, opcode);
    if (local) {
      this.local(local);
    } else if (
      (opcode >= 0x02 && opcode <= 0x0a) ||
      (opcode >= 0x0e && opcode <= 0x14)
    ) {
      this.literal(opcode);
    } else if (doubleOperators.has(opcode) || opcode === 0x77) {
      this.doubleArithmetic(opcode);
    } else if (
      binaryOperations.has(opcode & ~1) ||
      opcode === 0x74 ||
      opcode === 0x75
    ) {
      this.arithmetic(opcode);
    } else if ([0x84, 0x85, 0x88, 0x94, 0xc4].includes(opcode)) {
      this.integerInstruction(opcode);
    } else if (
      opcode === 0xbc ||
      opcode === 0xbe ||
      arrayElementOpcodes.has(opcode)
    ) {
      this.arrayInstruction(opcode);
    } else {
      this.referenceInstruction(opcode);
    }
  }

  referenceInstruction(opcode) {
    switch (opcode) {
      case 0x57: {
        const type = this.stack.at(-1)?.type;
        this.pop(
          type === 'print-stream' || type === 'file-reference'
            ? type
            : 'builder'
        );
        break;
      }
      case 0x59: {
        const value = this.stack.at(-1);
        if (value?.type === 'array') {
          this.pushArray(value.array);
        } else {
          const builder = this.pop('builder');
          this.push(builder);
          this.push(builder);
        }
        break;
      }
      case 0x5b: {
        // Move the output receiver below a category 2 long without emitting it.
        const receiver = this.pop('print-stream');
        const value = this.pop('long');
        this.push(receiver);
        this.push(value);
        this.push(receiver);
        break;
      }
      case 0xb2:
        this.loadPrintStream();
        break;
      case 0xb6:
        this.virtualCall();
        break;
      case 0xb7:
        this.initializeBuilder();
        break;
      case 0xb8:
        this.invokeStatic();
        break;
      case 0xbb:
        this.newBuilder();
        break;
      case 0xbd:
        newJvmFileArguments(this);
        break;
      default:
        throw this.reader.error(`unsupported opcode 0x${opcode.toString(16)}`);
    }
  }

  nextOpcode() {
    const opcode = this.reader.u1();
    if (this.pendingBuilder && opcode !== 0x59 && opcode !== 0xb7) {
      throw this.reader.error(
        'new StringBuilder requires immediate construction'
      );
    }
    if (this.stack.at(-1)?.type === 'utf8-bytes' && opcode !== 0xbe) {
      throw this.reader.error('String.getBytes requires immediate arraylength');
    }
    return opcode;
  }

  enterRegion() {
    this.branchDepth += 1;
    if (this.branchDepth > maxBranchDepth) {
      throw this.reader.error(
        'conditional nesting exceeds the supported depth'
      );
    }
  }

  branchCondition(opcode) {
    return jvmBranchCondition(this, opcode, integerBranches);
  }

  constantBranch(relation, position, target, limit) {
    const { reader, code } = this;
    const start = reader.offset;
    const join = target + 1;
    const isConstant = (byte) => byte >= 0x02 && byte <= 0x08;
    if (
      target !== start + 4 ||
      join > limit ||
      !isConstant(reader.source[start]) ||
      !isConstant(reader.source[target]) ||
      reader.source[start + 1] !== 0xa7 ||
      reader.view.getInt16(start + 2) !== 4
    ) {
      return false;
    }

    // Both arms only set the result. The incoming operand prefix is shared.
    const slot = this.slotNames.length;
    this.slotNames.push(`jvm_branch_value${slot}`);
    this.branchLocals.add(slot);
    const otherwise = `jvm_else${position}`;
    const done = `jvm_join${position}`;
    const incoming = [...this.locals];
    code.push(['compare-jump', relation, otherwise]);
    this.section(target, limit);
    this.pop('int');
    const then = this.locals;
    this.locals = incoming;
    code.push(['store', slot], ['jump', done], ['label', otherwise]);
    this.section(join);
    this.pop('int');
    this.mergeLocals(then);
    code.push(['store', slot], ['label', done]);
    this.pushInteger('int', undefined, ['load', slot]);
    return true;
  }

  mergeLocals(then) {
    this.locals = this.locals.map((local, slot) =>
      mergeLocal(then[slot], local)
    );
  }

  branch(opcode, position, limit, sharedExit, cycle) {
    this.enterRegion();
    const target = jvmForwardTarget(this, position, limit, undefined, cycle);
    const relation = this.branchCondition(opcode);
    if (this.constantBranch(relation, position, target, limit)) {
      this.branchDepth -= 1;
      return;
    }
    requireEmptyJvmStack(this);
    const otherwise = `jvm_else${position}`;
    const done = `jvm_join${position}`;
    this.code.push(['compare-jump', relation, otherwise]);
    const incoming = [...this.locals];
    const trailingJump = this.flow.forwardJumps.get(target);
    // javac can give both arms of a nested conditional its enclosing join.
    const thenExit =
      trailingJump <= limit && this.frames.frameAt(trailingJump)
        ? trailingJump
        : sharedExit;
    // A nested branch can share the outer branch's threaded backedge
    // only when the arm extends all the way to that same goto.
    const tailLoop = cycle?.backedge === target ? cycle : undefined;
    const join = this.section(target, limit, tailLoop, thenExit);
    requireEmptyJvmStack(this);
    const then = this.locals;
    this.locals = incoming;
    this.code.push(['jump', done], ['label', otherwise]);
    let elseExit;
    if (typeof join === 'number' && join > limit) {
      elseExit = this.section(limit, limit, undefined, sharedExit);
      if (join !== sharedExit || (elseExit !== join && elseExit !== returned)) {
        throw this.reader.error('conditional arms must reach the shared join');
      }
      requireEmptyJvmStack(this);
    } else if (typeof join === 'number') {
      elseExit = this.section(join);
      requireEmptyJvmStack(this);
    }
    // A returning arm cannot supply locals to the surviving path.
    if (elseExit === returned) {
      this.locals = then;
    } else if (join !== returned) {
      this.mergeLocals(then);
    }
    this.code.push(['label', done]);
    this.branchDepth -= 1;
    return typeof join === 'number' && join > limit ? join : undefined;
  }

  section(end, jumpLimit, currentLoop, sharedExit) {
    const { reader } = this;
    while (reader.offset < end) {
      this.validateFrame();
      const position = reader.offset;
      const loop = this.flow.loops.get(position);
      if (loop && position !== currentLoop?.header) {
        liftJvmLoop(this, loop, end);
        continue;
      }
      const opcode = this.nextOpcode();
      if (opcode >= 0xac && opcode <= 0xb1) {
        if (reader.offset !== end) {
          throw reader.error('return must end the current region');
        }
        readJvmReturn(this, opcode);
        return returned;
      }
      if (opcode === 0xa7 && jumpLimit !== undefined && position + 3 === end) {
        return jvmForwardTarget(this, position, jumpLimit, sharedExit);
      }
      if (isJvmIntegerBranch(opcode)) {
        const exit = liftJvmBranch(
          this,
          opcode,
          position,
          end,
          sharedExit,
          currentLoop
        );
        if (exit !== undefined) {
          return exit;
        }
      } else {
        this.instruction(opcode);
      }
    }
    if (reader.offset !== end || !this.branchDepth) {
      throw reader.error('expected an instruction boundary or terminal return');
    }
  }

  read() {
    this.section(this.reader.end);
    return this.finish();
  }
}

function defaultConstructor(reader, pool, stackLimit, frames, name) {
  const validate = (locals, stack) => {
    const frame = frames.atInstruction(reader);
    if (frame) {
      validateTypes(reader, frame.locals, locals, 'locals');
      validateTypes(reader, frame.stack, stack, 'operand stack');
    }
  };
  validate(['uninitialized-this'], []);
  if (stackLimit < 1 || reader.u1() !== 0x2a) {
    throw reader.error('unsupported constructor');
  }
  validate(['uninitialized-this'], ['uninitialized-this']);
  if (reader.u1() !== 0xb7) {
    throw reader.error('unsupported constructor');
  }
  const [owner, method, descriptor] = member(reader, pool, 10);
  if (
    owner !== 'java/lang/Object' ||
    method !== '<init>' ||
    descriptor !== '()V'
  ) {
    throw reader.error('unsupported constructor');
  }
  validate([`class:${name}`], []);
  if (reader.u1() !== 0xb1) {
    throw reader.error('unsupported constructor');
  }
  frames.finish(reader);
  reader.finish();
}

function readMethodCode(body, pool, context) {
  const { method, owner } = context;
  const stackLimit = body.u2();
  const slotCount = body.u2();
  const initial = methodLocals(method);
  if (
    slotCount < verificationSlots(initial) ||
    slotCount > 256 ||
    stackLimit > 256
  ) {
    throw body.error('unsupported max_stack or max_locals');
  }
  const code = body.field(body.u4());
  if (code.end === code.offset || code.end - code.offset > 0xffff) {
    throw code.error('invalid code length');
  }
  body.expect(body.u2(), 0, 'exception handlers are unsupported');
  let frames = [];
  attributes(body, pool, (field, attribute) => {
    if (attribute === 'StackMapTable') {
      frames = stackMapTable(field, pool, code, initial, {
        locals: slotCount,
        stack: stackLimit,
        frames: maxInstructions,
      });
    } else {
      debugAttribute(field, attribute, pool, 'code');
    }
  });
  const stackMaps = new StackMaps(frames);
  if (!method.constructorBody) {
    return new MethodBody(
      code,
      pool,
      stackLimit,
      slotCount,
      stackMaps,
      context
    ).read();
  }
  defaultConstructor(code, pool, stackLimit, stackMaps, owner);
  return [];
}

function readMethod(reader, pool, index, names) {
  const flags = reader.u2();
  const name = text(reader, pool, reader.u2());
  const descriptor = text(reader, pool, reader.u2());
  const main =
    name === 'main' && flags === 9 && descriptor === '([Ljava/lang/String;)V';
  const constructorBody =
    name === '<init>' && [0, 1, 2, 4].includes(flags) && descriptor === '()V';
  const signature =
    flags === 10 &&
    name.length &&
    ![...'.;[/<>()'].some((char) => name.includes(char))
      ? staticSignature(descriptor)
      : undefined;
  const key = name + descriptor;
  if ((!main && !constructorBody && !signature) || names.has(key)) {
    throw reader.error(`unsupported or duplicate method ${name}${descriptor}`);
  }
  names.add(key);
  const { parameters, result } = signature ?? { parameters: [] };
  return {
    name,
    descriptor,
    main,
    constructorBody,
    code: readMethodAttributes(reader, pool),
    binding: main ? 'main' : `jvm_method${index}`,
    parameters,
    result,
  };
}

function readMethodAttributes(reader, pool) {
  let code;
  attributes(reader, pool, (body, attribute) => {
    if (attribute === 'Code') {
      code = body.field(body.end - body.offset);
    } else if (attribute === 'Exceptions') {
      // The Code exception table describes handlers and is validated separately.
      const count = body.u2();
      for (let index = 0; index < count; index += 1) {
        className(body, pool, body.u2());
      }
    } else {
      throw body.error(`unsupported method attribute ${attribute}`);
    }
  });
  reader.expect(Boolean(code), true, 'expected a Code attribute');
  return code;
}

function readMethods(reader, pool, owner, major) {
  const count = reader.u2();
  if (count < 1 || count > 64) {
    throw reader.error('unsupported number of methods');
  }
  const names = new Set();
  const methods = Array.from({ length: count }, (_, index) =>
    readMethod(reader, pool, index, names)
  );
  const procedures = new Map();
  for (const method of methods) {
    for (const procedure of readMethodCode(method.code, pool, {
      method,
      methods,
      owner,
      major,
    })) {
      procedures.set(procedure.name, procedure);
    }
    method.code.finish();
  }
  return [...procedures.values()];
}

export function readJvmClass(source) {
  const reader = new Reader(source);
  if (source.length > maxBytes) {
    throw reader.error('class exceeds the supported size');
  }
  reader.expect(reader.u4(), 0xcafebabe, 'expected JVM class file magic');
  const minor = reader.u2();
  const major = reader.u2();
  if (minor !== 0 || major < 46 || major > 65) {
    throw reader.error(`unsupported class file version ${major}.${minor}`);
  }
  const pool = readPool(reader);
  if (![0x20, 0x21, 0x30, 0x31].includes(reader.u2())) {
    throw reader.error('unsupported class flags');
  }
  const thisClass = className(reader, pool, reader.u2());
  reader.expect(
    className(reader, pool, reader.u2()),
    'java/lang/Object',
    'unsupported superclass'
  );
  reader.expect(reader.u2(), 0, 'interfaces are unsupported');
  reader.expect(reader.u2(), 0, 'fields are unsupported');
  const methods = readMethods(reader, pool, thisClass, major);
  attributes(reader, pool, (body, name) =>
    debugAttribute(body, name, pool, 'class')
  );
  reader.finish();
  return program([], methods);
}
