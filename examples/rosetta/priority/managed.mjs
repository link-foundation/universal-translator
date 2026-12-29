// Independent Jasmin and IL programs for the machine recipe subset. A text
// value is an opaque 64-bit host handle. Vectors contain words or handles.
import printing from '../../../data/runtime/managed-real-printing.json' with { type: 'json' };
import {
  annotation,
  arrayHosts,
  hostFunctions,
  id,
  machineProgram,
} from './recipe-machine.mjs';
import { StackProcedure } from './recipe-stack.mjs';

function vector(type) {
  if (type === 'String[]' || type === 'int[]') {
    return true;
  }
  if (['int', 'String', 'boolean'].includes(type)) {
    return false;
  }
  throw new Error(`Unsupported managed type ${type}`);
}
const pad = (line) => (line.endsWith(':') ? '  ' : '    ') + line;

// Jasmin distinguishes double constants from long constants by the point.
function decimal(value) {
  const [whole, exponent] = (Object.is(value, -0) ? '-0' : String(value)).split(
    'e'
  );
  const base = whole.includes('.') ? whole : `${whole}.0`;
  return exponent ? `${base}e${exponent}` : base;
}

class Managed extends StackProcedure {
  constructor(module, params, name) {
    super(module, params, name);
    this.parameters = params.length;
    // Reject unsupported argument types even when the body never loads them.
    for (const type of this.slots.values()) {
      vector(type);
    }
  }
  target(label) {
    return `L${label.slice(1)}`;
  }
  load(name) {
    this.access(name, true);
  }
  store(name) {
    this.access(name, false);
  }
  duplicate() {
    this.emit('dup');
  }
  storeItem(term) {
    this.emit(this.index);
    this.value(term);
    this.emit(this.write);
  }
  element() {
    this.emit(this.index, this.read);
  }
  call(a) {
    if (Object.hasOwn(hostFunctions, a.callee[1])) {
      return super.call(a);
    }
    const args = a.arguments?.[1] ?? [];
    args.forEach((t) => this.value(t));
    this.method(
      id(a.callee),
      args.map((t) => this.type(t)),
      this.type(a.callee)
    );
  }
  invoke(callee, arity, result = true) {
    if (callee === 'new_array') {
      this.module.array = true;
      return this.method(this.allocator, ['int', 'int'], 'int[]');
    }
    if (callee === 'print_integer' || callee === 'print_newline') {
      return this.print(callee === 'print_newline');
    }
    if (!callee.startsWith('ut_host_')) {
      throw new Error(`Unknown managed operation ${callee}`);
    }
    const op = callee.slice(8);
    const params = Array(arity).fill('int');
    if (op === 'write_file_bytes') {
      params[1] = 'int[]';
    }
    this.method(
      op,
      params,
      result ? (arrayHosts.has(op) ? 'int[]' : 'int') : null,
      true
    );
  }
  metadata(types) {
    return types.some((t) => t !== '_')
      ? [`${this.comment} @types ${types.join(' ')}`]
      : [];
  }
  source(fn, params) {
    if (fn && !this.terminated) {
      throw new Error('Expected managed return');
    }
    const result = fn ? this.type(fn.name) : null;
    const types = [result, ...this.slots.values()].map(annotation);
    const argv = !fn && this.module.argv;
    return this.definition(params, result, argv, [
      ...this.metadata(types),
      ...(argv ? this.start : []),
      ...this.layout(),
      ...(fn ? [] : [this.end]),
    ]);
  }
}

const descriptor = (type) => (type === null ? 'V' : vector(type) ? '[J' : 'J');
const out = 'getstatic java/lang/System/out Ljava/io/PrintStream;';
const stream = 'invokevirtual java/io/PrintStream/';
class Jasmin extends Managed {
  printReal(value) {
    this.emit(`ldc2_w ${decimal(value)}`, 'invokestatic Program/printReal(D)V');
  }
  comment = ';';
  index = 'l2i';
  read = 'laload';
  write = 'lastore';
  allocator = 'newArray';
  start = ['aload_0', 'invokestatic MachineHostIO/start([Ljava/lang/String;)V'];
  end = 'return';
  literal(value) {
    this.emit(`ldc2_w ${value}`);
  }
  text(value) {
    // Jasmin consumes escapes one UTF-16 code unit at a time.
    const quoted = JSON.stringify(value).replace(
      /[^\x20-\x7e]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
    );
    this.emit(
      `ldc ${quoted}`,
      'invokestatic MachineHostIO/text_value(Ljava/lang/String;)J'
    );
  }
  method(name, params, result, host = false) {
    const owner = host ? 'MachineHostIO' : 'Program';
    this.emit(
      `invokestatic ${owner}/${name}(${params
        .map(descriptor)
        .join('')})${descriptor(result)}`
    );
  }
  print(newline) {
    if (newline) {
      this.emit(out, `${stream}println()V`);
    } else {
      this.emit(out, 'dup_x2', 'pop', `${stream}print(J)V`);
    }
  }
  slot(key) {
    let index = this.name === 'main' ? 1 : 0;
    for (const [name, type] of this.slots) {
      if (name === key) {
        return index;
      }
      index += vector(type) ? 1 : 2;
    }
    if (key !== undefined) {
      throw new Error(`Unknown JVM local ${key}`);
    }
    return index;
  }
  access(name, load) {
    const kind = vector(this.slots.get(name)) ? 'a' : 'l';
    this.emit(kind + (load ? 'load ' : 'store ') + this.slot(name));
  }
  finish() {
    this.emit(vector(this.type(['name', this.name])) ? 'areturn' : 'lreturn');
  }
  length() {
    this.emit('arraylength', 'i2l');
  }
  discard() {
    this.emit('pop2');
  }
  arithmetic(_key, op) {
    this.emit(`l${op.replace(/^s(?=div|rem)/u, '')}`);
  }
  negate() {
    this.emit('lneg');
  }
  comparison(condition, yes, no) {
    this.emit('lcmp', { condition, yes, no });
  }
  jumpTo(label, code) {
    return `${code ? `if${code}` : 'goto'} ${this.target(label)}`;
  }
  definition(params, result, _argv, body) {
    const args = result
      ? params.map((t) => descriptor(this.type(t))).join('')
      : '[Ljava/lang/String;';
    const locals = Array.from(
      this.slots,
      ([n, t]) => `.var ${this.slot(n)} is ${n} ${descriptor(t)}`
    );
    return [
      `.method public static ${this.name}(${args})${descriptor(result)}`,
      '    .limit stack 128',
      `    .limit locals ${this.slot()}`,
      ...locals.map(pad),
      ...body.map(pad),
      '.end method',
    ].join('\n');
  }
}

const ilType = (type) =>
  type === null ? 'void' : vector(type) ? 'int64[]' : 'int64';
class Cil extends Managed {
  printReal(value) {
    this.emit(
      `ldc.r8 ${decimal(value)}`,
      'call void Program::PrintReal(float64)'
    );
  }
  comment = '//';
  index = 'conv.ovf.i';
  read = 'ldelem.i8';
  write = 'stelem.i8';
  allocator = 'NewArray';
  start = [
    'ldarg 0',
    'call void [MachineHostIO]MachineHostIO::start(string[])',
  ];
  end = 'ret';
  literal(value) {
    this.emit(`ldc.i8 ${value}`);
  }
  text(value) {
    const bytes = Buffer.from(value, 'utf16le').toString('hex').match(/../gu);
    this.emit(
      `ldstr ${bytes ? `bytearray (${bytes.join(' ')})` : '""'}`,
      'call int64 [MachineHostIO]MachineHostIO::text_value(string)'
    );
  }
  method(name, params, result, host = false) {
    const owner = host ? '[MachineHostIO]MachineHostIO' : 'Program';
    this.emit(
      `call ${ilType(result)} ${owner}::${name}(${params
        .map(ilType)
        .join(', ')})`
    );
  }
  print(newline) {
    this.emit(
      `call void [System.Console]System.Console::${
        newline ? 'WriteLine()' : 'Write(int64)'
      }`
    );
  }
  access(name, load) {
    const slot = [...this.slots.keys()].indexOf(name);
    if (slot < 0) {
      throw new Error(`Unknown IL local ${name}`);
    }
    this.emit(
      (load ? 'ld' : 'st') +
        (slot < this.parameters
          ? `arg ${slot}`
          : `loc ${slot - this.parameters}`)
    );
  }
  finish() {
    this.emit('ret');
  }
  length() {
    this.emit('ldlen', 'conv.i8');
  }
  discard() {
    this.emit('pop');
  }
  arithmetic(_key, op) {
    this.emit(op.replace(/^s(?=div|rem)/u, ''));
  }
  negate() {
    this.emit('neg');
  }
  comparison(condition, yes, no) {
    this.emit({ condition, yes, no });
  }
  jumpTo(label, code) {
    return `${
      code === 'ne' ? 'bne.un' : code ? `b${code}` : 'br'
    } ${this.target(label)}`;
  }
  definition(_params, result, argv, body) {
    const vars = Array.from(this.slots, ([n, t]) => `${ilType(t)} ${n}`);
    const args = argv
      ? 'string[] args'
      : vars.slice(0, this.parameters).join(', ');
    const locals = vars.slice(this.parameters);
    return [
      `.method public static ${ilType(result)} ${result ? this.name : 'Main'}(${
        args
      }) cil managed`,
      '{',
      ...(!result ? ['    .entrypoint'] : []),
      '    .maxstack 128',
      ...(locals.length ? [`    .locals init (${locals.join(', ')})`] : []),
      ...body.map(pad),
      '}',
    ].join('\n');
  }
}

// JVM descriptors erase text handles and booleans to longs. Preserve only
// slot sorts in an inert constant when generating an executable fixture.
class BinaryJasmin extends Jasmin {
  metadata(types) {
    return [`ldc "ut.types/1 ${types.join(' ')}"`, 'pop'];
  }

  layout() {
    // A JVM branch addresses a byte offset. Separate adjacent labels to
    // retain the boundaries of empty alternatives in nested conditionals.
    return super
      .layout()
      .flatMap((line, index, lines) =>
        line.endsWith(':') && lines[index + 1]?.endsWith(':')
          ? [line, 'nop']
          : [line]
      );
  }
}

export function jvmSource(rows, { binary = false } = {}) {
  const { module, functions } = machineProgram(
    rows,
    binary ? BinaryJasmin : Jasmin
  );
  if (module.array) {
    functions.push(
      [
        '.method private static newArray(JJ)[J',
        '    .limit stack 5',
        '    .limit locals 4',
        '    lload 0',
        '    l2i',
        '    newarray long',
        '    dup',
        '    lload 2',
        '    invokestatic java/util/Arrays/fill([JJ)V',
        '    areturn',
        '.end method',
      ].join('\n')
    );
  }
  if (module.realOutput) {
    functions.push(printing.jvm);
  }
  return `.class public Program\n.super java/lang/Object\n\n${functions.join(
    '\n\n'
  )}\n`;
}
export function cilSource(rows) {
  const { module, functions } = machineProgram(rows, Cil);
  if (module.array) {
    functions.push(
      [
        '.method private static int64[] NewArray(int64 length, int64 fill) cil managed',
        '{',
        '    .maxstack 3',
        '    ldarg 0',
        '    conv.ovf.i',
        '    newarr [System.Runtime]System.Int64',
        '    dup',
        '    ldarg 1',
        '    call void [System.Runtime]System.Array::Fill<int64>(!!0[], !!0)',
        '    ret',
        '}',
      ].join('\n')
    );
  }
  return [
    '.assembly extern System.Runtime { }',
    '.assembly extern System.Console { }',
    ...(functions.some((s) => s.includes('[MachineHostIO]'))
      ? ['.assembly extern MachineHostIO { }']
      : []),
    '.assembly Program { }',
    '.class public abstract sealed Program extends [System.Runtime]System.Object',
    '{',
    functions.join('\n\n'),
    ...(module.realOutput ? [printing.cil] : []),
    '}',
    '',
  ].join('\n');
}
