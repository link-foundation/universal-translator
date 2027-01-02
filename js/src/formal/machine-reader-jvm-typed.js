// Decode the packed long, double and array ABI. A discarded string provides
// the erased slot sorts. Only the verified bytecode determines operations.
import abi from '../../../data/runtime/jvm-typed.json' with { type: 'json' };
import { readJvm } from './machine-reader.js';
import { realLiteral } from './machine-reals.js';
import { constant, member, text } from './machine-reader-jvm-pool.js';

export const typedPrefix = 'ut.types/1 ';
const word = /^\w+$/u;
// A and R are single-slot references to long[] and double[] respectively.
const kinds = (s) => s.replaceAll('[J', 'A').replaceAll('[D', 'R');
const width = (types) => types.length + (types.match(/[JD]/gu)?.length ?? 0);
const allocators = new Map([
  ['newArray', ['(JJ)[J', abi.allocator]],
  ['newRealArray', ['(JD)[D', abi.realAllocator]],
]);
const compatible = (kind, hint) =>
  hint === '_' ||
  (kind === 'A' && ['array', 'array<text>'].includes(hint)) ||
  (kind === 'R' && hint === 'array<real>') ||
  (kind === 'D' && hint === 'real') ||
  (kind === 'J' && ['boolean', 'text'].includes(hint));
const nameOf = (r, pool) => text(r, pool, r.u2());

function signature(r, name, descriptor) {
  if (name === 'main') {
    r.expect(descriptor, '([Ljava/lang/String;)V', 'invalid typed main');
    return { inputs: '', result: '' };
  }
  const parts = descriptor.match(/^\(((?:\[?[JD])*)\)(\[?[JD])$/u);
  if (!parts || width(kinds(parts[1])) > 255) {
    throw r.error('invalid typed descriptor');
  }
  return {
    inputs: kinds(parts[1]),
    result: kinds(parts[2]),
  };
}

function string(r, pool, op) {
  if (op !== 18 && op !== 19) {
    throw r.error('expected string constant');
  }
  const id = op === 18 ? r.u1() : r.u2();
  return text(r, pool, constant(r, pool, id, 8)[1]);
}

function locals(r, pool, length) {
  const count = r.u2();
  if (!count) {
    return [];
  }
  if (count !== 1 || nameOf(r, pool) !== 'LocalVariableTable') {
    throw r.error('expected local variable table');
  }
  const table = r.field(r.u4());
  const size = table.u2();
  if (size > 256) {
    throw table.error('too many typed locals');
  }
  const names = new Set();
  const entries = Array.from({ length: size }, () => {
    if (table.u2() !== 0 || table.u2() !== length) {
      throw table.error('partial typed local scope');
    }
    const name = nameOf(table, pool);
    const type = nameOf(table, pool);
    if (!word.test(name) || names.has(name)) {
      throw table.error('invalid or duplicate typed local');
    }
    names.add(name);
    return { index: table.u2(), name, type };
  });
  table.finish();
  return entries.sort((a, b) => a.index - b.index);
}

function typeMarker(code, pool, result) {
  const marker = string(code, pool, code.u1());
  if (!marker.startsWith(typedPrefix) || code.u1() !== 87) {
    throw code.error('expected discarded type marker');
  }
  const metadata = marker.slice(typedPrefix.length);
  if (!compatible(result, metadata.split(' ', 1)[0])) {
    throw code.error('invalid return hint');
  }
  return metadata;
}

function layout(method, pool, entries, maxLocals) {
  const { code, name, descriptor, inputs, result, slots, header } = method;
  const metadata = typeMarker(code, pool, result);
  const hints = metadata.split(' ');
  header.push(`.method public static ${name}${descriptor}`);
  let next = name === 'main' ? 1 : 0;
  for (const [i, { index, name: local, type }] of entries.entries()) {
    const kind = kinds(type);
    if (
      !['[J', 'J', '[D', 'D'].includes(type) ||
      index !== next ||
      (i < inputs.length && inputs[i] !== kind) ||
      !compatible(kind, hints[i + 1])
    ) {
      throw code.error('invalid slot layout or type hint');
    }
    next += width(kind);
    slots.set(index, kind);
    header.push(`.var ${index} is ${local} ${type}`);
  }
  if (
    next !== maxLocals ||
    entries.length < inputs.length ||
    hints.length !== entries.length + 1
  ) {
    throw code.error('incomplete typed slot layout');
  }
  header.push(`; @types ${metadata}`);
}

function readMethod(r, pool) {
  const flags = r.u2();
  const name = nameOf(r, pool);
  const descriptor = nameOf(r, pool);
  const allocator = allocators.get(name);
  if (
    allocator
      ? flags !== 10 || descriptor !== allocator[0]
      : flags !== 9 || !word.test(name)
  ) {
    throw r.error('invalid typed method');
  }
  const types = signature(r, name, descriptor);
  r.expect(r.u2(), 1, 'expected one Code attribute');
  if (nameOf(r, pool) !== 'Code') {
    throw r.error('expected one Code attribute');
  }
  const attr = r.field(r.u4());
  const stackLimit = attr.u2();
  const maxLocals = attr.u2();
  if (!stackLimit || stackLimit > 256 || maxLocals > 256) {
    throw attr.error('invalid typed frame limits');
  }
  const length = attr.u4();
  if (!length || length > 65535) {
    throw attr.error('invalid code length');
  }
  const code = attr.field(length);
  attr.expect(attr.u2(), 0, 'unsupported exception handlers');
  const entries = locals(attr, pool, length);
  attr.finish();
  const method = {
    name,
    descriptor,
    ...types,
    code,
    stackLimit,
    slots: new Map(),
    header: [],
  };
  if (allocator) {
    if (stackLimit !== 5 || maxLocals !== 4 || entries.length) {
      throw code.error('invalid allocator layout');
    }
    method.slots.set(0, 'J').set(2, types.inputs[1]);
  } else {
    layout(method, pool, entries, maxLocals);
  }
  return method;
}

class TypedBody {
  constructor(method, pool, methods) {
    this.method = method;
    this.code = method.code;
    this.pool = pool;
    this.methods = methods;
    this.stack = '';
    this.targets = new Map();
  }

  effect(mnemonic, take, give) {
    if (!this.stack.endsWith(take)) {
      throw this.code.error('typed operand stack mismatch');
    }
    this.stack = this.stack.slice(0, this.stack.length - take.length) + give;
    return mnemonic;
  }

  access([index, kind, write]) {
    if (
      index === 0 &&
      this.method.name === 'main' &&
      kind === 'reference' &&
      !write
    ) {
      return this.effect('aload_0', '', 'P');
    }
    const type = this.method.slots.get(index);
    const expected = { J: 'long', D: 'double', A: 'reference', R: 'reference' };
    if (expected[type] !== kind) {
      throw this.code.error('wrong typed local slot');
    }
    const action = write ? 'store' : 'load';
    return this.effect(
      `${{ long: 'l', double: 'd', reference: 'a' }[kind]}${action} ${index}`,
      write ? type : '',
      write ? '' : type
    );
  }

  invoke(op) {
    const [owner, name, desc] = member(this.code, this.pool, 10);
    if (!word.test(name) || !desc.startsWith('(')) {
      throw this.code.error('invalid typed invocation');
    }
    const target = `${owner}/${name}${desc}`;
    const virtual = owner === 'java/io/PrintStream';
    this.code.expect(op === 182, virtual, 'wrong invocation kind');
    const instruction = (virtual ? 'invokevirtual ' : 'invokestatic ') + target;
    if (owner === 'Program') {
      const callee = this.methods.get(name);
      if (name === 'main' || callee?.descriptor !== desc) {
        throw this.code.error('unresolved typed method');
      }
      return this.effect(instruction, callee.inputs, callee.result);
    }
    if (!Object.hasOwn(abi.calls, target)) {
      throw this.code.error('unsupported typed invocation');
    }
    return this.effect(instruction, ...abi.calls[target]);
  }

  instruction(pc, op, localOperation) {
    const r = this.code;
    const local = localOperation(r, op);
    if (local) {
      return this.access(local);
    }
    if (abi.ops[op]) {
      const real = abi.realOps[op];
      return this.effect(
        ...(real && this.stack.endsWith(real[1]) ? real : abi.ops[op])
      );
    }
    if (abi.branches[op]) {
      const target = pc + r.view.getInt16(r.take(2));
      // A Boolean value joins two paths carrying one long (1 or 0).
      // Every branch into that join must agree with the fallthrough stack.
      const joined =
        op === 167 && target === pc + 6 && this.stack === 'J' ? 'J' : '';
      r.expect(
        this.stack,
        op === 167 ? joined : 'I',
        'typed operand stack mismatch at jump'
      );
      if (this.targets.has(target)) {
        r.expect(
          this.targets.get(target),
          joined,
          'incompatible typed branch stacks'
        );
      }
      this.targets.set(target, joined);
      this.stack = '';
      return `${abi.branches[op]} L${target}`;
    }
    return this.simpleInstruction(op);
  }

  simpleInstruction(op) {
    const r = this.code;
    switch (op) {
      case 0:
        return 'nop';
      case 18:
      case 19:
        return this.effect(
          `ldc ${JSON.stringify(string(r, this.pool, op))}`,
          '',
          'T'
        );
      case 20:
        return this.wideConstant();
      case 178:
        return this.stream();
      case 182:
      case 184:
        return this.invoke(op);
      case 188: {
        const type = r.u1();
        if (type === 7) {
          return this.effect('newarray double', 'I', 'R');
        }
        r.expect(type, 11, 'expected long or double array');
        return this.effect('newarray long', 'I', 'A');
      }
      case 87:
        if (!this.stack || /[JD]$/u.test(this.stack)) {
          throw r.error('invalid pop');
        }
        return this.effect('pop', this.stack.at(-1), '');
      default:
        return this.returnInstruction(op);
    }
  }

  wideConstant() {
    const r = this.code;
    const [tag, value] = constant(r, this.pool, r.u2(), 5, 6);
    if (tag === 6) {
      if (!Number.isFinite(value)) {
        throw r.error('non-finite double constant');
      }
      return this.effect(`ldc2_w ${realLiteral(value)}`, '', 'D');
    }
    if (!Number.isSafeInteger(Number(value))) {
      throw r.error('unsafe long constant');
    }
    return this.effect(`ldc2_w ${value}`, '', 'J');
  }

  stream() {
    const r = this.code;
    const [owner, name, type] = member(r, this.pool, 9);
    if (
      owner !== 'java/lang/System' ||
      name !== 'out' ||
      type !== 'Ljava/io/PrintStream;'
    ) {
      throw r.error('expected System.out');
    }
    return this.effect(`getstatic java/lang/System/out ${type}`, '', 'S');
  }

  returnInstruction(op) {
    const r = this.code;
    const type = this.method.result;
    const mnemonic = {
      173: 'lreturn',
      175: 'dreturn',
      176: 'areturn',
      177: 'return',
    }[op];
    if (!mnemonic) {
      throw r.error(`unsupported typed opcode ${op}`);
    }
    if (
      this.stack !== type ||
      op !== { J: 173, D: 175, A: 176, R: 176, '': 177 }[type]
    ) {
      throw r.error('incorrect typed return');
    }
    return this.effect(mnemonic, type, '');
  }

  validateBooleanJoins(lines) {
    // ldc2_w 1; goto done; otherwise: ldc2_w 0; done:
    // All three instructions occupy three bytes each.
    for (const [target, expected] of this.targets) {
      if (
        expected === 'J' &&
        (lines.get(target - 9)?.line !== 'ldc2_w 1' ||
          this.targets.get(target - 3) !== '' ||
          lines.get(target - 3)?.line !== 'ldc2_w 0')
      ) {
        throw this.code.error('invalid typed Boolean join');
      }
    }
  }

  disassemble(localOperation, charge) {
    const r = this.code;
    const lines = new Map();
    let terminal = false;
    while (r.offset < r.end) {
      if (lines.size >= 16384) {
        throw r.error('too many typed instructions');
      }
      const pc = r.offset;
      const incoming = this.stack;
      const op = r.u1();
      terminal = [167, 173, 175, 176, 177].includes(op);
      const line = this.instruction(pc, op, localOperation);
      if (width(this.stack) > this.method.stackLimit) {
        throw r.error('typed stack limit exceeded');
      }
      charge(line);
      lines.set(pc, { line, incoming });
    }
    if (!terminal) {
      throw r.error('typed code falls off end');
    }
    this.validateBooleanJoins(lines);
    const source = [];
    for (const [pc, { line, incoming }] of lines) {
      const expected = this.targets.get(pc);
      if (this.targets.delete(pc)) {
        r.expect(
          incoming,
          expected,
          expected
            ? 'missing long at typed branch target'
            : 'nonempty operand stack at typed branch target'
        );
        source.push(charge(`L${pc}:`));
      }
      if (line !== 'nop') {
        source.push(line);
      }
    }
    if (this.targets.size) {
      throw r.error('jump outside instruction boundaries');
    }
    return source;
  }
}

export function readTypedClass(reader, pool, localOperation, maxBytes) {
  const count = reader.u2();
  if (count < 1 || count > 256) {
    throw reader.error('invalid typed method count');
  }
  const encoder = new globalThis.TextEncoder();
  let remaining = maxBytes;
  const charge = (line) => {
    remaining -= encoder.encode(line).length + 1;
    if (remaining < 0) {
      throw reader.error('typed source limit exceeded');
    }
    return line;
  };
  const methods = new Map();
  for (let i = 0; i < count; i += 1) {
    const method = readMethod(reader, pool);
    if (methods.has(method.name)) {
      throw reader.error('duplicate typed method');
    }
    method.header.forEach(charge);
    methods.set(method.name, method);
  }
  if (!methods.has('main')) {
    throw reader.error('missing typed main');
  }
  const source = [
    charge('.class public Program'),
    charge('.super java/lang/Object'),
  ];
  for (const method of methods.values()) {
    const body = new TypedBody(method, pool, methods).disassemble(
      localOperation,
      charge
    );
    const allocator = allocators.get(method.name)?.[1];
    if (allocator) {
      if (
        body.length !== allocator.length ||
        body.some((line, i) => line !== allocator[i])
      ) {
        throw reader.error('invalid typed array allocator');
      }
      continue;
    }
    source.push(...method.header, ...body, charge('.end method'));
  }
  return readJvm(`${source.join('\n')}\n`);
}
