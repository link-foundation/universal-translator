// Read LLVM IR back into the stack machine code described in lowering.js.
// The IR keeps every stack slot in an alloca and every intermediate value in
// a temporary, so the reader rebuilds expression trees from the temporaries
// and writes them out in the order the stack machine evaluates them: operands
// first, then the operation. A temporary that is used more than once (an
// array literal being filled) stays on the stack, with a dup before each use
// but the last. A value saved in a "%stack.N" alloca around a jump or a label
// is a value that stays on the stack.

import { machineIoOperationsFor, machineIoParameters } from './machine-io.js';
import { utf8 } from './machine-shared.js';
import {
  decodeBytes,
  integer,
  leadingComments,
  program,
  readError,
  relationsByJump,
  sourceLines,
} from './machine-reader-shared.js';
import { linesOrigin } from './machine-source.js';
import {
  combineOrigins,
  pushComment,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';

import {
  floatingArithmetic,
  nativeRealSource,
  parseRealBits,
  readMachineTypes,
} from './machine-reals.js';

const realPredicates = {
  oeq: ['equal', true],
  une: ['notEqual', true],
  olt: ['less', true],
  ole: ['lessOrEqual', true],
  ogt: ['greater', true],
  oge: ['greaterOrEqual', true],
  uge: ['less', false],
  ugt: ['lessOrEqual', false],
  ule: ['greater', false],
  ult: ['greaterOrEqual', false],
};

const llvmRelations = relationsByJump({
  equal: 'eq',
  notEqual: 'ne',
  less: 'slt',
  lessOrEqual: 'sle',
  greater: 'sgt',
  greaterOrEqual: 'sge',
});
const opposite = {
  equal: 'notEqual',
  notEqual: 'equal',
  less: 'greaterOrEqual',
  lessOrEqual: 'greater',
  greater: 'lessOrEqual',
  greaterOrEqual: 'less',
};
const llvmArithmetic = {
  add: 'add',
  sub: 'subtract',
  mul: 'multiply',
  sdiv: 'divide',
  srem: 'remainder',
};
const spillSlot = /^%stack\.(?:(?:ptr|double)\.)?(\d+)$/;
const localName = '%(?:[-A-Za-z$._][-A-Za-z0-9$._]*|\\d+)';
const localReference = new RegExp(localName, 'g');
const localDefinition = new RegExp(`^${localName} = `);
const generatedBlock = /^(entry|next|dead)\.\d+$/;
const blockLabel = /^([-A-Za-z0-9$._]+):(?:\s*;.*)?$/;
const jump = /^br label %([-A-Za-z0-9$._]+)$/;
const conditionalJump =
  /^br i1 (\S+), label %([-A-Za-z0-9$._]+), label %([-A-Za-z0-9$._]+)$/;
const putsDeclaration = 'declare i32 @puts(ptr)';
const printfDeclaration = 'declare i32 @printf(ptr, ...)';
const randomDeclaration = 'declare i64 @ut_host_random_below(i64)';
const byteReader = 'ut_host_read_file_bytes';
const byteWriter = 'ut_host_write_file_bytes';
const byteReadArgs = new RegExp(`^i64 ${localName}$`);
const byteWriteArgs = new RegExp(`^i64 ${localName}, ptr ${localName}$`);
const stderrDeclaration = 'declare void @ut_host_print_error_text(ptr, i64)';
const hostOperations = new Set(machineIoOperationsFor('llvm'));
const globalName = '[-A-Za-z$._][-A-Za-z0-9$._]*';
const constantString = new RegExp(
  `^@(${globalName}) = private (?:unnamed_addr )?constant \\[(\\d+) x i8\\] c"(.*)"(?:, align [1-9]\\d*)?$`
);
const putsCall = new RegExp(`^call i32 @puts\\(ptr @(${globalName})\\)$`);
const drawUse = new RegExp(
  `^(?:store i64 (${localName}), ptr ${localName}\\.addr` +
    `|call i32 \\(ptr, \\.\\.\\.\\) @printf\\(ptr @${globalName}, i64 (${localName})\\))$`
);

const drawMath = new RegExp(
  `^(${localName}) = (?:add|sub|mul) i64 (\\S+), (\\S+)$`
);
const drawComparison = new RegExp(
  `^(${localName}) = icmp (?:eq|ne|slt|sle|sgt|sge) i64 (\\S+), (\\S+)$`
);
const drawAddress = new RegExp(
  `^(${localName}) = getelementptr i64, ptr (${localName}), i64 (\\S+)$`
);
function directDrawUse(line, name) {
  const match = line?.match(drawUse);
  return (match?.[1] ?? match?.[2]) === name;
}

function llvmStringBytes(body) {
  const bytes = [];
  for (let index = 0; index < body.length; index += 1) {
    const character = body.charCodeAt(index);
    if (character === 0x5c && body[index + 1] === '\\') {
      bytes.push(character);
      index += 1;
    } else if (character === 0x5c) {
      const escaped = body.slice(index + 1, index + 3);
      if (!/^[\da-fA-F]{2}$/u.test(escaped)) {
        return undefined;
      }
      bytes.push(Number.parseInt(escaped, 16));
      index += 2;
    } else if (character >= 0x20 && character <= 0x7e && character !== 0x22) {
      bytes.push(character);
    } else {
      return undefined;
    }
  }
  return bytes;
}

// `@text.0 = ... c"<body>"`: the body runs from the last ` c"` to the
// closing quote (found by position, so a long line takes linear time).
function llvmText(line) {
  const header = line.match(/^@(text\.\d+) = /);
  if (!header || !line.endsWith('"')) {
    return undefined;
  }
  const start = line.lastIndexOf(' c"', line.length - 4);
  return start < header[0].length
    ? undefined
    : [header[1], line.slice(start + 3, -1)];
}

function llvmTexts(lines) {
  const texts = new Map();
  for (const line of lines) {
    const text = llvmText(line);
    if (text) {
      const bytes = llvmStringBytes(text[1]);
      if (bytes) {
        texts.set(text[0], decodeBytes(bytes.slice(0, -1)));
      }
    }
  }
  return texts;
}

function llvmByteConstants(lines) {
  const constants = new Map();
  for (const line of lines) {
    const definition = line.match(constantString);
    if (!definition) {
      continue;
    }
    const [, name, size, body] = definition;
    const bytes = llvmStringBytes(body);
    if (bytes && bytes.length === Number(size)) {
      constants.set(name, bytes);
    }
  }
  return constants;
}

function validUtf8(bytes) {
  const text = decodeBytes(bytes);
  const encoded = utf8(text);
  return encoded.length === bytes.length &&
    encoded.every((byte, index) => byte === bytes[index])
    ? text
    : undefined;
}

// How often each temporary is used.
function useCounts(lines) {
  const uses = new Map();
  for (const line of lines) {
    if (line.startsWith(';')) {
      continue;
    }
    const operands = line.replace(localDefinition, '');
    for (const name of operands.match(localReference) ?? []) {
      uses.set(name, (uses.get(name) ?? 0) + 1);
    }
  }
  return uses;
}

const argumentList = (text) => (text ? text.split(', ') : []);
const argumentValue = (text) => text.replace(/^\S+ /, '');

function branchLayout(lines) {
  const branches = new Map();
  const destinations = new Set();
  const fallthroughs = new Set();
  for (const [index, line] of lines.entries()) {
    const branch = line.match(conditionalJump) ?? line.match(jump);
    if (!branch) {
      continue;
    }
    let following = index + 1;
    while (lines[following]?.startsWith(';')) {
      following += 1;
    }
    const next = lines[following]?.match(blockLabel)?.[1];
    if (branch.length === 2) {
      if (branch[1] === next) {
        fallthroughs.add(next);
      } else {
        destinations.add(branch[1]);
        branches.set(index, { target: branch[1] });
      }
      continue;
    }
    const [, , whenTrue, whenFalse] = branch;
    if (whenTrue === whenFalse || (next !== whenTrue && next !== whenFalse)) {
      throw readError(
        'llvm',
        line,
        whenTrue === whenFalse
          ? 'both branch targets are the same'
          : 'neither branch target immediately follows the comparison'
      );
    }
    const inverted = next === whenTrue;
    const target = inverted ? whenFalse : whenTrue;
    branches.set(index, { target, inverted });
    destinations.add(target);
    fallthroughs.add(next);
  }
  return { branches, destinations, fallthroughs };
}

class LlvmBody {
  constructor(lines, constants, slots, parameters, main) {
    this.main = main;
    this.lines = lines;
    this.constants = constants;
    this.slots = slots;
    this.parameters = parameters;
    this.uses = useCounts(lines);
    this.defs = new Map();
    this.emitted = new Set();
    this.remaining = new Map();
    this.initializers = new Map();
    this.spills = [];
    this.code = [];
    this.pendingOrigins = [];
    this.entryLine = lines.findIndex((line) => !line.startsWith(';'));
    this.layout = branchLayout(lines);
    this.index = 0;
  }

  operand(token) {
    if (/^0x[0-9a-f]{16}$/i.test(token)) {
      return { kind: 'push-real', value: parseRealBits(token) };
    }
    if (/^-?\d+$/.test(token)) {
      return { kind: 'push', value: integer(token) };
    }
    if (this.defs.has(token)) {
      return { kind: 'temp', name: token };
    }
    throw readError('llvm', token, 'unknown value');
  }

  slot(address) {
    const name = address.match(/^%(.+)\.addr$/)?.[1];
    if (!this.slots.has(name)) {
      throw readError('llvm', address, 'unknown stack slot');
    }
    return this.slots.get(name);
  }

  // A temporary with a single use is written at that use; a temporary with
  // several uses is written at the first and stays on the stack.
  emitTemporary(name) {
    // Replay the stores at the argument's position. Remove the pending
    // entries first because each element address uses this same temporary.
    const entries = this.initializers.get(name);
    if (entries) {
      this.initializers.delete(name);
      for (const { address, value, origin } of entries) {
        this.storeElement(address, value, origin);
      }
    }
    const node = this.defs.get(name);
    const total = this.uses.get(name) ?? 0;
    if (total <= 1) {
      this.emit(node);
      return;
    }
    if (!this.emitted.has(name)) {
      this.emit(node);
      this.emitted.add(name);
      this.remaining.set(name, total);
    }
    const left = this.remaining.get(name) - 1;
    this.remaining.set(name, left);
    if (left > 0) {
      this.code.push(['dup']);
    }
  }

  element(address) {
    const gep = this.defs.get(address);
    if (gep?.kind !== 'gep') {
      throw readError('llvm', address, 'not an element address');
    }
    this.emit(gep.array);
    this.emit(gep.index);
    this.code.push(withOrigin(['element-index'], sourceOrigin(gep)));
  }

  emit(node) {
    const write = {
      push: () => this.code.push(['push', node.value]),
      'push-real': () => this.code.push(['push-real', node.value]),
      'to-real': () => {
        this.emit(node.value);
        this.code.push(['to-real']);
      },
      temp: () => this.emitTemporary(node.name),
      onstack: () => this.attachLast(sourceOrigin(node)),
      load: () => this.code.push(['load', node.slot]),
      binary: () => {
        this.emit(node.left);
        this.emit(node.right);
        this.code.push([
          node.real ? 'real-arithmetic' : 'arithmetic',
          node.operation,
        ]);
      },
      negate: () => {
        this.emit(node.value);
        this.code.push([node.real ? 'real-negate' : 'negate']);
      },
      call: () => {
        node.args.forEach((argument) => this.emit(argument));
        this.code.push(['call', node.name, node.args.length]);
      },
      'text-value': () => this.code.push(['text-value', node.text]),
      'host-io': () => {
        node.args.forEach((argument) => this.emit(argument));
        this.code.push(['host-io', node.name]);
      },
      'print-text-value': () => {
        this.emit(node.value);
        this.code.push(['print-text-value']);
      },
      'new-array': () => {
        node.args.forEach((argument) => this.emit(argument));
        this.code.push([node.real ? 'new-real-array' : 'new-array']);
      },
      'load-element': () => {
        this.element(node.address);
        this.code.push([node.real ? 'load-real-element' : 'load-element']);
      },
      'array-length': () => {
        this.emit(node.array);
        this.code.push(['array-length']);
      },
    };
    const start = this.code.length;
    write[node.kind]();
    for (const instruction of this.code.slice(start)) {
      if (!sourceOrigin(instruction)) {
        withOrigin(instruction, sourceOrigin(node));
      }
    }
    if (this.code.length > start) {
      this.attachLast(sourceOrigin(node));
    }
  }

  // A value that is never used is dropped where it is made.
  define(name, node) {
    withOrigin(node, linesOrigin(this.lines, this.index));
    this.defs.set(name, node);
    // An unused spill reload creates no stack value. Dropping it would
    // consume the value that survived the preceding branch instead.
    const structural = ['gep', 'length-address', 'compare', 'onstack'];
    if (!structural.includes(node.kind) && !this.uses.get(name)) {
      this.emit(node);
      this.code.push(['pop']);
    }
  }

  checkByteCall(name, type, callee, args) {
    const read = callee === byteReader;
    const valid = read
      ? this.constants.byteRead && type === 'ptr' && byteReadArgs.test(args)
      : this.constants.byteWrite && type === 'i64' && byteWriteArgs.test(args);
    if (!valid) {
      throw readError('llvm', args, 'invalid byte file host signature');
    }
    // Evaluating an SSA value twice or across a branch changes file effects.
    const uses = this.uses.get(name);
    const next = this.lines[this.index + 1] ?? '';
    if (uses && (!read || uses !== 1 || !next.split(/[ ,()]/).includes(name))) {
      throw readError('llvm', name, 'invalid use of byte file host result');
    }
  }

  // For a nonliteral left operand, retrace an uninterrupted sequence
  // of integer offsets/scales down to its local load before the draw.
  drawLeft(value) {
    for (let i = this.index - 1; i >= 0; i -= 1) {
      const line = this.lines[i];
      if (line.startsWith(`${value} = load i64, ptr `)) {
        return this.defs.get(value)?.kind === 'load';
      }
      const parts = line.match(drawMath);
      if (!parts || parts[1] !== value || !/^-?\d+$/u.test(parts[3])) {
        return false;
      }
      value = parts[2];
    }
    return false;
  }

  // Only cross a single pure instruction. Follow the result to a single
  // immediate consumer as well, so a later branch cannot skip or replay it.
  consumesDraw(name) {
    const next = this.lines[this.index + 1];
    if (directDrawUse(next, name)) {
      return true;
    }
    const last = this.lines[this.index + 2];
    const math = next?.match(drawMath);
    if (math) {
      const [, result, left, right] = math;
      const other = left === name ? right : right === name ? left : '';
      return (
        (/^-?\d+$/u.test(other) || (right === name && this.drawLeft(left))) &&
        this.uses.get(result) === 1 &&
        directDrawUse(last, result)
      );
    }
    return (
      this.drawBranch(next, last, name) || this.drawStore(next, last, name)
    );
  }

  drawBranch(next, last, name) {
    const comparison = next?.match(drawComparison);
    if (!comparison) {
      return false;
    }
    const [, result, left, right] = comparison;
    const other = left === name ? right : right === name ? left : '';
    return (
      /^-?\d+$/u.test(other) &&
      this.uses.get(result) === 1 &&
      last?.match(conditionalJump)?.[1] === result
    );
  }

  drawStore(next, last, name) {
    const address = next?.match(drawAddress);
    if (!address) {
      return false;
    }
    const [, pointer, array, index] = address;
    return (
      this.defs.get(array)?.kind === 'load' &&
      (this.defs.get(index)?.kind === 'load' || /^-?\d+$/u.test(index)) &&
      this.uses.get(pointer) === 1 &&
      last === `store i64 ${name}, ptr ${pointer}`
    );
  }

  callValue(name, type, callee, args) {
    if (callee === byteReader || callee === byteWriter) {
      this.checkByteCall(name, type, callee, args);
    }
    if (callee === 'ut_host_print_error_text') {
      throw readError('llvm', args, 'standard error host call returns void');
    }
    if (callee === 'ut_host_random_below') {
      if (
        !this.constants.random ||
        type !== 'i64' ||
        !/^i64 -?\d+$/.test(args)
      ) {
        throw readError('llvm', args, 'invalid native random draw signature');
      }
      // The stack reader otherwise evaluates SSA values at their use, which
      // can move a draw across another effect or into a different branch.
      if (
        this.uses.get(name) &&
        (this.uses.get(name) !== 1 || !this.consumesDraw(name))
      ) {
        throw readError(
          'llvm',
          name,
          'random draw needs an immediate consumer'
        );
      }
    }
    this.define(name, this.callNode(callee, argumentList(args)));
  }

  callVoid(callee, args) {
    if (callee === byteReader || callee === byteWriter) {
      throw readError('llvm', args, 'invalid byte file host signature');
    }
    if (callee === 'ut_host_print_error_text') {
      const call = args.match(new RegExp(`^ptr @(${globalName}), i64 (\\d+)$`));
      const bytes = call && this.constants.bytes.get(call[1]);
      const length = Number(call?.[2]);
      const text =
        this.constants.stderr && bytes && length <= bytes.length
          ? validUtf8(bytes.slice(0, length))
          : undefined;
      if (text === undefined) {
        throw readError(
          'llvm',
          args,
          'invalid standard error byte range or host declaration'
        );
      }
      this.code.push(['print-error-text', text]);
      return;
    }
    if (callee === 'ut_host_random_below') {
      throw readError('llvm', args, 'invalid native random draw signature');
    }
    this.emit(this.callNode(callee, argumentList(args)));
  }

  callNode(name, args) {
    if (
      name === 'ut_host_thread_start' &&
      args.pop() !== 'ptr @ut_worker_dispatch'
    ) {
      throw readError('llvm', name, 'invalid worker dispatcher');
    }
    if (name === 'ut_host_text_value') {
      const label = argumentValue(args[0] ?? '').replace(/^@/, '');
      const text = this.constants.texts.get(label);
      if (
        text === undefined ||
        args.length !== 2 ||
        utf8(text).length !== Number(argumentValue(args[1]))
      ) {
        throw readError('llvm', args.join(', '), 'invalid host text constant');
      }
      return { kind: 'text-value', text };
    }
    const values = args.map((argument) =>
      this.operand(argumentValue(argument))
    );
    if (name === 'ut_host_print_text_value' && values.length === 1) {
      return { kind: 'print-text-value', value: values[0] };
    }
    const operation = name.startsWith('ut_host_') && name.slice(8);
    if (
      hostOperations.has(operation) &&
      values.length === machineIoParameters(operation)
    ) {
      return { kind: 'host-io', name: operation, args: values };
    }
    return ['new_array', 'new_real_array'].includes(name)
      ? { kind: 'new-array', args: values, real: name === 'new_real_array' }
      : { kind: 'call', name, args: values };
  }

  load(name, address) {
    if (spillSlot.test(address)) {
      return this.define(name, { kind: 'onstack' });
    }
    const target = this.defs.get(address);
    if (target?.kind === 'gep') {
      return this.define(name, {
        kind: 'load-element',
        address,
        real: target.real,
      });
    }
    if (target?.kind === 'length-address') {
      return this.define(name, { kind: 'array-length', array: target.array });
    }
    return this.define(name, { kind: 'load', slot: this.slot(address) });
  }

  // Ordinary SSA values are emitted at their use. If a freshly allocated
  // literal is built on the stack earlier, it jumps ahead of scalar
  // arguments. Hold only ascending, single-use element initializers.
  bufferElement(address, value, origin) {
    const { array, index } = this.defs.get(address);
    const allocation = this.defs.get(array.name);
    const entries = this.initializers.get(array.name) ?? [];
    if (
      allocation?.kind !== 'new-array' ||
      allocation.args[0]?.kind !== 'push' ||
      allocation.args[0].value + 1 !== this.uses.get(array.name) ||
      this.uses.get(address) !== 1 ||
      this.emitted.has(array.name) ||
      index.kind !== 'push' ||
      index.value !== entries.length ||
      index.value >= allocation.args[0].value
    ) {
      return false;
    }
    entries.push({ address, value, origin });
    this.initializers.set(array.name, entries);
    return true;
  }

  storeElement(address, value, origin) {
    this.element(address);
    this.emit(value);
    this.code.push(
      withOrigin(
        [this.defs.get(address).real ? 'store-real-element' : 'store-element'],
        origin
      )
    );
  }

  store(value, address) {
    if (this.parameters.has(value)) {
      return;
    }
    const spill = address.match(spillSlot);
    if (spill) {
      this.spills.push({
        index: Number(spill[1]),
        node: withOrigin(
          this.operand(value),
          linesOrigin(this.lines, this.index)
        ),
      });
    } else if (this.defs.get(address)?.kind === 'gep') {
      const operand = this.operand(value);
      const origin = linesOrigin(this.lines, this.index);
      if (!this.bufferElement(address, operand, origin)) {
        this.storeElement(address, operand, origin);
      }
    } else {
      this.emit(this.operand(value));
      this.code.push(['store', this.slot(address)]);
    }
  }

  // The values saved around a jump go on the stack in the order of their
  // positions.
  flushSpills() {
    for (const { node } of this.spills.sort((a, b) => a.index - b.index)) {
      this.emit(node);
    }
    this.spills = [];
  }

  branch() {
    this.flushSpills();
    const branch = this.layout.branches.get(this.index);
    if (branch) {
      this.code.push(['jump', branch.target]);
    } else {
      this.pendingOrigins.push(linesOrigin(this.lines, this.index));
    }
  }

  attachLast(origin) {
    const last = this.code.at(-1);
    if (last) {
      withOrigin(last, combineOrigins([sourceOrigin(last), origin]));
    }
  }

  conditionalBranch(condition) {
    this.flushSpills();
    const comparison = this.defs.get(condition);
    if (comparison?.kind !== 'compare') {
      throw readError('llvm', condition, 'not a comparison');
    }
    const { relation, left, right, when } = comparison;
    const { target, inverted } = this.layout.branches.get(this.index);
    this.emit(left);
    this.emit(right);
    this.code.push(
      withOrigin(
        when === undefined
          ? ['compare-jump', inverted ? opposite[relation] : relation, target]
          : ['compare-real-jump', relation, target, inverted ? !when : when],
        combineOrigins([
          sourceOrigin(this.defs.get(condition)),
          linesOrigin(this.lines, this.index),
        ])
      )
    );
  }

  cString(argument) {
    if (argument?.startsWith('ptr @')) {
      const bytes = this.constants.bytes.get(argument.slice(5));
      const end = bytes?.indexOf(0) ?? -1;
      return end < 0 ? undefined : validUtf8(bytes.slice(0, end));
    }
    return undefined;
  }

  print(line, argumentsText) {
    const [address, ...args] = argumentList(argumentsText);
    const format = this.constants.printf ? this.cString(address) : undefined;
    const unsupported = () =>
      readError('llvm', line, 'unsupported printf format or arguments');
    if (format === undefined) {
      throw unsupported();
    }
    if (args.length === 0 && !format.includes('%')) {
      this.code.push(
        format === '\n' ? ['print-newline'] : ['print-text', format]
      );
      return;
    }
    const trailingNewline = format.endsWith('\n');
    const conversion = trailingNewline ? format.slice(0, -1) : format;
    const [value] = args;
    if (args.length !== 1) {
      throw unsupported();
    }
    if (conversion === '%lld' && value.startsWith('i64 ')) {
      this.emit(this.operand(value.slice(4)));
      this.code.push(['print-integer']);
    } else {
      const text = conversion === '%s' ? this.cString(value) : undefined;
      if (text === undefined) {
        throw unsupported();
      }
      this.code.push(['print-text', text]);
    }
    if (trailingNewline) {
      this.code.push(['print-newline']);
    }
  }

  printPuts(line, name) {
    const text = this.constants.puts ? this.cString(`ptr @${name}`) : undefined;
    if (text === undefined) {
      throw readError(
        'llvm',
        line,
        'puts requires a private UTF-8 constant and the external declaration'
      );
    }
    this.code.push(['print-text', text], ['print-newline']);
  }

  returnRules(named) {
    return [
      [
        named('trunc i64 (\\S+) to i32'),
        ([line, result, operand]) => {
          if (
            !this.main ||
            this.lines[this.index + 1] !== `ret i32 ${result}`
          ) {
            throw readError('llvm', line, 'expected a main status return');
          }
          this.pendingOrigins.push(linesOrigin(this.lines, this.index));
          this.index++;
          this.emit(this.operand(operand));
          this.code.push(['return']);
        },
      ],
      [/^ret (?:void|i32 0)$/, () => this.code.push(['return-nothing'])],
      [
        /^ret (?:i64|double|ptr) (\S+)$/,
        ([, returned]) => {
          this.emit(this.operand(returned));
          this.code.push(['return']);
        },
      ],
    ];
  }

  rules() {
    const value = '(\\S+)';
    const named = (pattern) => new RegExp(`^(${localName}) = ${pattern}$`);
    return [
      [
        named(`freeze (?:i64|double|ptr) ${value}`),
        ([line, name, operand]) => {
          if (this.uses.has(name)) {
            throw readError('llvm', line, 'used freeze result');
          }
          this.emit(this.operand(operand));
          this.code.push(['pop']);
        },
      ],
      [
        named(`sitofp i64 ${value} to double`),
        ([, name, operand]) =>
          this.define(name, { kind: 'to-real', value: this.operand(operand) }),
      ],
      [
        named(`fneg double ${value}`),
        ([, name, operand]) =>
          this.define(name, {
            kind: 'negate',
            value: this.operand(operand),
            real: true,
          }),
      ],
      [
        named(`f(add|sub|mul|div|rem) double ${value}, ${value}`),
        ([, name, operator, left, right]) =>
          this.define(name, {
            kind: 'binary',
            operation: floatingArithmetic[operator],
            left: this.operand(left),
            right: this.operand(right),
            real: true,
          }),
      ],
      [
        named(`fcmp (\\w+) double ${value}, ${value}`),
        ([, name, predicate, left, right]) => {
          const [relation, when] = realPredicates[predicate];
          this.define(name, {
            kind: 'compare',
            relation,
            when,
            left: this.operand(left),
            right: this.operand(right),
          });
        },
      ],
      [
        /^call void @ut_print_real\(double (\S+)\)$/,
        ([, printed]) => {
          this.emit(this.operand(printed));
          this.code.push(['print-real']);
        },
      ],
      [/^; ?(.*)$/, ([, text]) => this.code.push(['comment', text])],
      [
        named(`load (?:i64|double|ptr), ptr ${value}`),
        ([, name, address]) => this.load(name, address),
      ],
      [
        named(`sub nsw i64 0, ${value}`),
        ([, name, operand]) =>
          this.define(name, {
            kind: 'negate',
            value: this.operand(operand),
          }),
      ],
      [
        named(`(add|sub|mul|sdiv|srem) i64 ${value}, ${value}`),
        ([, name, operation, left, right]) =>
          this.define(name, {
            kind: 'binary',
            operation: llvmArithmetic[operation],
            left: this.operand(left),
            right: this.operand(right),
          }),
      ],
      [
        named(`icmp (\\w+) i64 ${value}, ${value}`),
        ([, name, relation, left, right]) =>
          this.define(name, {
            kind: 'compare',
            relation: llvmRelations[relation],
            left: this.operand(left),
            right: this.operand(right),
          }),
      ],
      [
        named(`getelementptr (i64|double), ptr ${value}, i64 ${value}`),
        ([, name, type, array, index]) =>
          this.define(name, {
            kind: 'gep',
            real: type === 'double',
            array: this.operand(array),
            index: this.operand(index),
          }),
      ],
      [
        named(`getelementptr i8, ptr ${value}, i64 -8`),
        ([, name, array]) =>
          this.define(name, {
            kind: 'length-address',
            array: this.operand(array),
          }),
      ],
      [
        named('call (i64|double|ptr) @(\\w+)\\((.*)\\)'),
        ([, name, type, callee, args]) =>
          this.callValue(name, type, callee, args),
      ],
      [
        new RegExp(`^store (?:i64|double|ptr) ${value}, ptr ${value}$`),
        ([, stored, address]) => this.store(stored, address),
      ],
      [
        /^call void @(\w+)\((.*)\)$/,
        ([, callee, args]) => this.callVoid(callee, args),
      ],
      [
        /^call i32 \(ptr, \.\.\.\) @printf\((.*)\)$/,
        ([line, text]) => this.print(line, text),
      ],
      [putsCall, ([line, name]) => this.printPuts(line, name)],
      [jump, () => this.branch()],
      [conditionalJump, ([, condition]) => this.conditionalBranch(condition)],
      ...this.returnRules(named),
      [/^unreachable$/, () => {}],
      [
        blockLabel,
        ([, label]) => {
          if (
            this.index !== this.entryLine &&
            (this.layout.destinations.has(label) ||
              (!this.layout.fallthroughs.has(label) &&
                !generatedBlock.test(label)))
          ) {
            this.code.push(['label', label]);
          } else {
            this.attachLast(linesOrigin(this.lines, this.index));
          }
        },
      ],
    ];
  }

  read() {
    const rules = this.rules();
    for (; this.index < this.lines.length; this.index += 1) {
      const line = this.lines[this.index];
      const rule = rules.find(([pattern]) => pattern.test(line));
      if (!rule) {
        throw readError('llvm', line, 'unknown instruction');
      }
      const start = this.code.length;
      rule[1](line.match(rule[0]));
      for (const instruction of this.code.slice(start)) {
        if (!sourceOrigin(instruction)) {
          withOrigin(instruction, linesOrigin(this.lines, this.index));
        }
      }
      if (this.code.length > start && this.pendingOrigins.length) {
        const instruction = this.code[start];
        withOrigin(
          instruction,
          combineOrigins([sourceOrigin(instruction), ...this.pendingOrigins])
        );
        this.pendingOrigins = [];
      }
    }
    return this.code;
  }
}

function readLlvmFunction(header, comments, lines, constants) {
  const [, result, name, parameterList] = header;
  const hostEntry = name === 'main' && parameterList === 'i32 %argc, ptr %argv';
  const declarations = argumentList(hostEntry ? '' : parameterList);
  const parameters = new Set(declarations.map(argumentValue));
  const arrayParameters = new Set(
    declarations.filter((item) => item.startsWith('ptr ')).map(argumentValue)
  );
  const slots = new Map();
  const slotTypes = [];
  const metadata = readMachineTypes(lines);
  const body = metadata.lines.filter((line) => {
    if (!line) {
      return false;
    }
    const slot = line.match(/^%(.+)\.addr = alloca (\w+)$/);
    if (slot) {
      slots.set(slot[1], slots.size);
      slotTypes.push(
        slot[2] === 'double'
          ? 'real'
          : slot[2] === 'ptr' && arrayParameters.has(`%${slot[1]}`)
            ? 'array'
            : undefined
      );
      return false;
    }
    return (
      !/^%\S+ = alloca \w+$/.test(line) &&
      !(hostEntry && line === 'call void @ut_host_start(i32 %argc, ptr %argv)')
    );
  });
  const code = new LlvmBody(
    body,
    constants,
    slots,
    parameters,
    name === 'main' && result === 'i32'
  ).read();
  return {
    name,
    parameterCount: declarations.length,
    slotNames: [...slots.keys()],
    slotTypes: slotTypes.map(
      (type, slot) => metadata.types.slotTypes?.[slot] ?? type
    ),
    returns: ['i64', 'double', 'ptr'].includes(result),
    returnType:
      metadata.types.returnType ??
      (result === 'double' ? 'real' : result === 'ptr' ? 'array' : 'integer'),
    comments,
    code,
  };
}

export function readLlvm(source) {
  const lines = sourceLines(nativeRealSource(source, 'llvm'));
  const { comments, rest } = leadingComments(
    lines,
    ';',
    /^(?:@|declare |define )/
  );
  const constants = {
    texts: llvmTexts(rest),
    bytes: llvmByteConstants(rest),
    puts: rest.includes(putsDeclaration),
    printf: rest.includes(printfDeclaration),
    random: rest.includes(randomDeclaration),
    byteRead: rest.includes(`declare ptr @${byteReader}(i64)`),
    byteWrite: rest.includes(`declare i64 @${byteWriter}(i64, ptr)`),
    stderr: rest.includes(stderrDeclaration),
  };
  const items = [];
  let pending = [];
  for (let index = 0; index < rest.length; index += 1) {
    const line = rest[index];
    const header = line.match(
      /^define (i32|i64|double|ptr|void) @(\w+)\((.*)\) \{$/
    );
    if (line.startsWith(';')) {
      pushComment(pending, line.replace(/^; ?/, ''), linesOrigin(rest, index));
    } else if (header) {
      const end = rest.indexOf('}', index);
      items.push(
        readLlvmFunction(header, pending, rest.slice(index + 1, end), constants)
      );
      pending = [];
      index = end;
    } else if (line) {
      pending = [];
    }
  }
  return program(comments, items);
}
