// Compile the shared recipe control-flow graph to WebAssembly directly.
// The host array ABI stores a length immediately before element zero.
import { Buffer } from 'node:buffer';
import allocator from '../../../data/runtime/wasm-array.json' with { type: 'json' };
import {
  annotation,
  arrayHosts,
  id,
  machineProgram,
} from './recipe-machine.mjs';
import { StackProcedure, marker } from './recipe-stack.mjs';

const byteArrays = {
  read_file_bytes: 'read_file_bytes_into_array',
  write_file_bytes: 'write_file_bytes_from_array',
};
function imported(name, count, result) {
  const params =
    name === 'text_value' ? 'i32 i32' : Array(count).fill('i64').join(' ');
  const field = byteArrays[name] ?? name;
  return `(import "env" "${field}" (func $${name}${params ? ` (param ${params})` : ''}${result ? ' (result i64)' : ''}))`;
}

// Slot zero denotes the result. The original text-only encoding needs
// no tags. When arrays occur, each slot is followed by its ABI type tag.
function signature(types, arity) {
  const kinds = ['text', 'array', 'array<text>', 'array<real>', 'real'];
  const slots = types.slice(0, arity + 1).flatMap((type, i) => {
    const tag = kinds.indexOf(type) + 1;
    return tag ? [[i, tag]] : [];
  });
  const tagged = slots.some(([, tag]) => tag > 1);
  const values = tagged ? slots.flat() : slots.map(([i]) => i);
  return slots.length
    ? [
        tagged
          ? 'i64.const -9223372036854775807'
          : 'i64.const -9223372036854775808',
        'drop',
        ...[slots.length, ...values].flatMap((n) => [`i32.const ${n}`, 'drop']),
      ]
    : [];
}

// Number the ends of nested blocks in order of execution. A branch to a
// later block exits the intervening blocks. A back edge selects a new
// entry in the table so loop-carried locals keep their current values.
function dispatch(lines, result) {
  const labels = lines.flatMap((line) => (line.label ? [line.label] : []));
  if (!labels.length) {
    return lines;
  }
  const numbers = new Map(labels.map((label, i) => [label, i + 1]));
  let section = 0;
  const out = [
    'loop $dispatch',
    ...[...labels].reverse().map((label) => `block $${label}`),
    'block $start',
    'local.get $.pc',
    `br_table $start ${labels.map((label) => `$${label}`).join(' ')} $start`,
    'end ;; start',
  ];
  for (const line of lines) {
    if (line.label) {
      section++;
      out.push(`end ;; ${line.label}`);
    } else if (line.branch) {
      const target = numbers.get(line.branch);
      if (!target) {
        throw Error('Missing WebAssembly branch target');
      }
      if (line.code) {
        out.push(
          `i64.${line.code}${['eq', 'ne'].includes(line.code) ? '' : '_s'}`
        );
      }
      const conditional = line.code || line.real;
      if (target > section) {
        out.push(`${conditional ? 'br_if' : 'br'} $${line.branch}`);
      } else {
        if (conditional) {
          out.push('if');
        }
        out.push(`i32.const ${target}`, 'local.set $.pc', 'br $dispatch');
        if (conditional) {
          out.push('end');
        }
      }
    } else {
      out.push(line);
    }
  }
  out.push('end ;; dispatch');
  if (result) {
    out.push('unreachable');
  }
  return out;
}

class Wasm extends StackProcedure {
  helpers = new Set();
  labelDefinition(label) {
    return { label };
  }
  // Retain the branch structure until the WebAssembly framing pass.
  jumpTo(branch, code) {
    return { branch, code };
  }
  comparison(condition, yes, no) {
    this.emit({ condition, yes, no });
  }
  load(name) {
    this.emit(`local.get $${name}`);
  }
  store(name) {
    this.emit(`local.set $${name}`);
  }
  literal(value) {
    this.emit(`i64.const ${value}`);
  }
  realLiteral(value) {
    this.emit(
      `f64.const ${Object.is(value, -0) ? '-0' : value}`,
      'i64.reinterpret_f64'
    );
  }
  printReal(value) {
    this.module.imports.add(
      '(import "env" "print_real" (func $print_real (param f64)))'
    );
    this.realLiteral(value);
    this.emit('f64.reinterpret_i64', 'call $print_real');
  }
  // Each stack cell carries 64 bits. Save the right operand while
  // interpreting the left one so subtraction and division keep their order.
  realOperands() {
    this.helpers.add('.real');
    return [
      'local.set $.real',
      'f64.reinterpret_i64',
      'local.get $.real',
      'f64.reinterpret_i64',
    ];
  }
  realArithmetic(op) {
    this.emit(...this.realOperands(), `f64.${op}`, 'i64.reinterpret_f64');
  }
  realNegate() {
    this.emit('f64.reinterpret_i64', 'f64.neg', 'i64.reinterpret_f64');
  }
  realBranch(branch, condition, when) {
    return [
      ...this.realOperands(),
      `f64.${condition}`,
      ...(when ? [] : ['i32.eqz']),
      { branch, real: true },
    ];
  }
  stringValue(symbol, length) {
    this.emit({ symbol }, `i32.const ${length}`);
    this.invoke('ut_host_text_value', 2);
  }
  invoke(callee, count, result = true) {
    if (callee === 'new_array') {
      this.module.arrays = true;
    } else if (callee.startsWith('ut_host_') || callee.startsWith('print_')) {
      callee = callee.replace(/^ut_host_/u, '');
      this.module.imports.add(imported(callee, count, result));
      if (arrayHosts.has(callee)) {
        this.module.hostArrays = true;
      }
    }
    this.emit(`call $${callee}`);
  }
  arithmetic(_, op) {
    this.emit(`i64.${{ sdiv: 'div_s', srem: 'rem_s' }[op] ?? op}`);
  }
  negate() {
    this.emit('i64.const -1', 'i64.xor', 'i64.const 1', 'i64.add');
  }
  finish() {
    this.emit('return');
  }
  discard() {
    this.emit('drop');
  }
  initialElement(term) {
    if (this.type(term) === 'String[]') {
      this.text('');
    } else {
      super.initialElement(term);
    }
  }
  duplicate() {
    this.helpers.add('.dup');
    this.emit('local.tee $.dup', 'local.get $.dup');
  }
  length() {
    this.emit('i64.const 8', 'i64.sub', 'i32.wrap_i64', 'i64.load');
  }
  index() {
    this.emit('i64.const 3', 'i64.shl');
  }
  element(term) {
    this.index();
    this.emit(
      'i64.add',
      'i32.wrap_i64',
      ...(this.type(term) === 'double'
        ? ['f64.load', 'i64.reinterpret_f64']
        : ['i64.load'])
    );
  }
  storeItem(term) {
    this.helpers.add('.value');
    this.index();
    this.value(term);
    this.emit(
      'local.set $.value',
      'i64.add',
      'i32.wrap_i64',
      'local.get $.value',
      ...(this.type(term) === 'double'
        ? ['f64.reinterpret_i64', 'f64.store']
        : ['i64.store'])
    );
  }
  source(fn, params) {
    if (fn && !this.terminated) {
      throw Error('Expected WebAssembly return');
    }
    if (!fn) {
      this.finish();
    }
    const result = fn ? this.type(fn.name) : null;
    const types = [
      fn ? marker(result) : annotation(result),
      ...Array.from(this.slots.values(), marker),
    ];
    const args = params.map((term) => ` (param $${id(term)} i64)`).join('');
    const header = fn
      ? `$${this.name}${args} (result i64)`
      : '$main (export "main")';
    const body = dispatch(this.layout(), !!fn);
    const locals = [...this.slots.keys()]
      .slice(params.length)
      .concat([...this.helpers]);
    if (body[0] === 'loop $dispatch') {
      locals.push('.pc');
    }
    return [
      `(func ${header}`,
      ...(types.some((t) => t !== '_') ? [`;; @types ${types.join(' ')}`] : []),
      ...locals.map(
        (name) => `(local $${name} ${name === '.pc' ? 'i32' : 'i64'})`
      ),
      ...signature(types, params.length),
      ...body,
      ')',
    ];
  }
}

export function renderStackWat(rows) {
  const { module, functions } = machineProgram(rows, Wasm);
  const offsets = new Map();
  const bytes = [];
  for (const [text, symbol] of module.texts) {
    offsets.set(symbol, bytes.length);
    bytes.push(...Buffer.from(text));
  }
  const data = bytes
    .map((n) => `\\${n.toString(16).padStart(2, '0')}`)
    .join('');
  const arrays = module.arrays || module.hostArrays;
  return [
    '(module',
    ...module.imports,
    '(memory (export "memory") 1)',
    ...(bytes.length ? [`(data (i32.const 0) "${data}")`] : []),
    ...(arrays
      ? [
          `(global $heap (mut i32) (i32.const ${8 * Math.ceil(bytes.length / 8)}))`,
        ]
      : []),
    ...(module.hostArrays
      ? [
          '(export "array_heap" (global $heap))',
          '(export "allocate_array" (func $new_array))',
        ]
      : []),
    ...functions
      .flat()
      .map((line) =>
        line.symbol ? `i32.const ${offsets.get(line.symbol)}` : line
      ),
    ...(arrays ? allocator : []),
    ')',
    '',
  ].join('\n');
}
