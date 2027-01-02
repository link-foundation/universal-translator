// AArch64 stack operands occupy aligned sixteen-byte slots across calls.
// The machine recipe walker supplies typed bindings and control flow.
import printing from '../../../data/runtime/native-real-printing.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { id, machineProgram, realBits } from './recipe-machine.mjs';
import { StackProcedure, marker } from './recipe-stack.mjs';
const runtime = readFileSync(
  new URL('./runtime.arm64', import.meta.url),
  'utf8'
);
const push = 'str x0, [sp, #-16]!';
const pop = (i) => `ldr x${i}, [sp], #16`;
class Procedure extends StackProcedure {
  slot(key) {
    return `[x29, #${this.name}.${key}]`;
  }
  target(key) {
    return `.L${this.name}_${key}`;
  }
  comparison(condition, yes, no) {
    this.emit(pop(1), pop(0), 'cmp x0, x1', { condition, yes, no });
  }
  jumpTo(target, code) {
    return `${code ? `b.${code}` : 'b'} ${this.target(target)}`;
  }
  epilogue(frame) {
    return [
      'mov sp, x29',
      `add sp, sp, #${frame}`,
      'ldp x29, x30, [sp], #16',
      'ret',
    ];
  }
  invoke(callee, arity, result = true) {
    if (arity > 8) {
      throw new Error('AArch64 register limit');
    }
    for (let i = arity - 1; i >= 0; i--) {
      this.emit(pop(i));
    }
    this.emit(`bl ${callee}`);
    if (result) {
      this.emit(push);
    }
  }
  literal(value) {
    this.emit(`ldr x0, =${value}`, push);
  }
  realLiteral(value) {
    this.literal(realBits(value));
  }
  realOperands() {
    return [pop(1), pop(0), 'fmov d0, x0', 'fmov d1, x1'];
  }
  realArithmetic(op) {
    this.emit(...this.realOperands(), `f${op} d0, d0, d1`, 'fmov x0, d0', push);
  }
  realNegate() {
    this.emit('ldr d0, [sp]', 'fneg d0, d0', 'str d0, [sp]');
  }
  realBranch(target, condition, when) {
    const codes = {
      eq: ['eq', 'ne'],
      ne: ['ne', 'eq'],
      lt: ['mi', 'pl'],
      le: ['ls', 'hi'],
      gt: ['gt', 'le'],
      ge: ['ge', 'lt'],
    };
    return [
      ...this.realOperands(),
      'fcmp d0, d1',
      this.jumpTo(target, codes[condition][when ? 0 : 1]),
    ];
  }
  printReal(value) {
    this.literal(realBits(value));
    this.emit('ldr d0, [sp], #16', 'bl ut_print_real');
  }
  stringValue(symbol, length) {
    this.emit(
      `adrp x0, ${symbol}`,
      `add x0, x0, :lo12:${symbol}`,
      `ldr x1, =${length}`,
      'bl ut_host_text_value',
      push
    );
  }
  arithmetic(key, op) {
    this.emit(pop(1), pop(0));
    if (key === 'remainder') {
      this.emit('sdiv x2, x0, x1', 'msub x0, x2, x1, x0');
    } else {
      this.emit(`${op} x0, x0, x1`);
    }
    this.emit(push);
  }
  load(key) {
    this.emit(`ldr x0, ${this.slot(key)}`, push);
  }
  store(key) {
    this.emit(pop(0), `str x0, ${this.slot(key)}`);
  }
  negate() {
    this.emit('ldr x0, [sp]', 'neg x0, x0', 'str x0, [sp]');
  }
  duplicate() {
    this.emit('ldr x0, [sp]', push);
  }
  length() {
    this.emit(pop(0), 'ldr x0, [x0, #-8]', push);
  }
  element() {
    this.emit(pop(1), pop(0), 'ldr x0, [x0, x1, lsl #3]', push);
  }
  storeElement() {
    this.emit(pop(2), pop(1), pop(0), 'str x2, [x0, x1, lsl #3]');
  }
  finish() {
    this.emit(pop(0), { done: true });
  }
  discard() {
    this.emit('add sp, sp, #16');
  }
  source(fn, params) {
    if (params.length > 8) {
      throw new Error('AArch64 register limit');
    }
    if (fn && !this.terminated) {
      throw new Error('Expected AArch64 return');
    }
    if (!fn) {
      this.emit('mov x0, #0', { done: true });
    }
    const frame = Math.ceil(this.slots.size / 2) * 16;
    const types = [fn ? this.type(fn.name) : 'int', ...this.slots.values()].map(
      marker
    );
    return [
      `.type ${this.name}, %function`,
      `${this.name}:`,
      ...Array.from(
        this.slots.keys(),
        (name, i) => `.set ${this.name}.${name}, ${i * 8}`
      ),
      'stp x29, x30, [sp, #-16]!',
      `sub sp, sp, #${frame}`,
      'mov x29, sp',
      ...params.map((term, i) => `str x${i}, ${this.slot(id(term))}`),
      ...(!fn && this.module.argv ? ['bl ut_host_start'] : []),
      ...(types.some((t) => t !== '_') ? [`// @types ${types.join(' ')}`] : []),
      ...this.layout(frame),
      `.size ${this.name}, .-${this.name}`,
    ]
      .map((line) => (line.endsWith(':') ? line : `  ${line}`))
      .join('\n');
  }
}
export function arm64Source(rows) {
  const { module, functions } = machineProgram(rows, Procedure);
  return [
    '.global main',
    '.section .rodata',
    'integer_format: .asciz "%lld"',
    ...Array.from(
      module.texts,
      ([text, label]) =>
        `${label}: .asciz "${[...Buffer.from(text)]
          .map((byte) => `\\${byte.toString(8).padStart(3, '0')}`)
          .join('')}"`
    ),
    '.text',
    ...functions,
    runtime,
    ...(module.realOutput ? [printing.arm64] : []),
  ].join('\n');
}
