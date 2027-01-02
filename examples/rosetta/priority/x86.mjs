// System V AMD64. Both assemblers use a stack of machine words and the
// same register calling convention. External calls realign the stack.
import printing from '../../../data/runtime/native-real-printing.json' with { type: 'json' };
import { readFileSync } from 'node:fs';
import { id, machineProgram, realBits } from './recipe-machine.mjs';
import { StackProcedure, marker } from './recipe-stack.mjs';
const registers = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];
const jumps = { eq: 'je', ne: 'jne', lt: 'jl', le: 'jle', gt: 'jg', ge: 'jge' };
const gasRuntime = readFileSync(
  new URL('./runtime.gas', import.meta.url),
  'utf8'
);
const nasmRuntime = readFileSync(
  new URL('./runtime.nasm', import.meta.url),
  'utf8'
);

class Procedure extends StackProcedure {
  gas = false;
  target(key) {
    return this.gas ? `.L${this.name}_${key}` : `.${key}`;
  }
  jumpTo(target, code) {
    return `${code ? jumps[code] : 'jmp'} ${this.target(target)}`;
  }
  epilogue() {
    return ['leave', 'ret'];
  }
  pop(reg) {
    this.emit(this.gas ? `popq %${reg}` : `pop ${reg}`);
  }
  push() {
    this.emit(this.gas ? 'pushq %rax' : 'push rax');
  }
  slot(key) {
    return this.gas ? `${this.name}.${key}(%rbp)` : `%$${key}`;
  }
  load(key) {
    this.emit((this.gas ? 'pushq ' : 'push ') + this.slot(key));
  }
  store(key) {
    this.pop('rax');
    this.emit(
      this.gas ? `movq %rax, ${this.slot(key)}` : `mov ${this.slot(key)}, rax`
    );
  }
  literal(value) {
    if (Number(value) >= -2147483648 && Number(value) <= 2147483647) {
      this.emit(this.gas ? `pushq $${value}` : `push ${value}`);
      return;
    }
    this.emit(this.gas ? `movabsq $${value}, %rax` : `mov rax, ${value}`);
    this.push();
  }
  realLiteral(value) {
    const bits = realBits(value);
    this.emit(this.gas ? `movabsq $${bits}, %rax` : `mov rax, ${bits}`);
    this.push();
  }
  realOperands() {
    return this.gas
      ? ['popq %rcx', 'popq %rax', 'movq %rax, %xmm0', 'movq %rcx, %xmm1']
      : ['pop rcx', 'pop rax', 'movq xmm0, rax', 'movq xmm1, rcx'];
  }
  realArithmetic(op) {
    this.emit(
      ...this.realOperands(),
      this.gas ? `${op}sd %xmm1, %xmm0` : `${op}sd xmm0, xmm1`,
      this.gas ? 'movq %xmm0, %rax' : 'movq rax, xmm0'
    );
    this.push();
  }
  realNegate() {
    this.emit(this.gas ? 'btcq $63, (%rsp)' : 'btc qword [rsp], 63');
  }
  realBranch(target, condition, when) {
    // UCOMISD sets ZF, PF and CF on unordered inputs. Equality and
    // below tests must check the parity flag as well.
    const [positive, negative] = {
      eq: ['e', 'ne'],
      ne: ['ne', 'e'],
      lt: ['b', 'ae'],
      le: ['be', 'a'],
      gt: ['a', 'be'],
      ge: ['ae', 'b'],
    }[condition];
    const flag = this.gas ? '%al' : 'al';
    const lines = [
      ...this.realOperands(),
      this.gas ? 'ucomisd %xmm1, %xmm0' : 'ucomisd xmm0, xmm1',
      `set${when ? positive : negative} ${flag}`,
    ];
    if (!['gt', 'ge'].includes(condition)) {
      const ordered = (condition === 'ne') !== when;
      lines.push(
        `set${ordered ? 'np' : 'p'} ${this.gas ? '%cl' : 'cl'}`,
        `${ordered ? 'and' : 'or'} ${this.gas ? '%cl, %al' : 'al, cl'}`
      );
    }
    return [...lines, `test ${flag}, ${flag}`, `jnz ${this.target(target)}`];
  }
  printReal(value) {
    this.literal(realBits(value));
    this.pop('rax');
    this.emit(
      this.gas ? 'movq %rax, %xmm0' : 'movq xmm0, rax',
      'call ut_print_real'
    );
  }
  stringValue(symbol, length) {
    if (this.gas) {
      this.emit(`leaq ${symbol}(%rip), %rdi`, `movq $${length}, %rsi`);
    } else {
      this.emit(`lea rdi, [${symbol}]`, `mov rsi, ${length}`);
    }
    this.invoke('ut_host_text_value', 0);
  }
  bridge(name) {
    this.module.imports.add(name);
    return name.replace(/^ut_host_/u, 'ut_bridge_');
  }
  invoke(callee, arity, result = true) {
    if (arity > registers.length) {
      throw new Error('System V argument limit');
    }
    for (let i = arity - 1; i >= 0; i--) {
      this.pop(registers[i]);
    }
    this.emit(
      `call ${callee.startsWith('ut_host_') ? this.bridge(callee) : callee}`
    );
    if (result) {
      this.push();
    }
  }
  operands() {
    this.pop('rcx');
    this.pop('rax');
  }
  comparison(condition, yes, no) {
    this.operands();
    this.emit(this.gas ? 'cmpq %rcx, %rax' : 'cmp rax, rcx', {
      condition,
      yes,
      no,
    });
  }
  arithmetic(key, op) {
    this.operands();
    if (op === 'srem' || op === 'sdiv') {
      if (this.gas) {
        this.emit('cqto', 'idivq %rcx');
      } else {
        this.emit('cqo', 'idiv rcx');
      }
      if (key === 'remainder') {
        this.emit(this.gas ? 'movq %rdx, %rax' : 'mov rax, rdx');
      }
    } else {
      const binary = op === 'mul' ? 'imul' : op;
      this.emit(this.gas ? `${binary}q %rcx, %rax` : `${binary} rax, rcx`);
    }
    this.push();
  }
  negate() {
    this.emit(this.gas ? 'negq (%rsp)' : 'neg qword [rsp]');
  }
  duplicate() {
    this.emit(this.gas ? 'pushq (%rsp)' : 'push qword [rsp]');
  }
  length() {
    this.pop('rax');
    this.emit(this.gas ? 'pushq -8(%rax)' : 'push qword [rax - 8]');
  }
  element() {
    this.operands();
    this.emit(this.gas ? 'pushq (%rax,%rcx,8)' : 'push qword [rax + rcx * 8]');
  }
  storeElement() {
    this.pop('rdx');
    this.operands();
    this.emit(
      this.gas ? 'movq %rdx, (%rax,%rcx,8)' : 'mov [rax + rcx * 8], rdx'
    );
  }
  finish() {
    this.pop('rax');
    this.emit({ done: true });
  }
  discard() {
    this.emit(this.gas ? 'addq $8, %rsp' : 'add rsp, 8');
  }
  header(frame) {
    const { name } = this;
    if (this.gas) {
      return [
        `.type ${name}, @function`,
        `${name}:`,
        ...Array.from(
          this.slots.keys(),
          (key, i) => `.set ${name}.${key}, -${8 * (i + 1)}`
        ),
        'pushq %rbp',
        'movq %rsp, %rbp',
        `subq $${frame}, %rsp`,
      ];
    }
    return [
      `${name}:`,
      '%push frame',
      ...Array.from(
        this.slots.keys(),
        (key, i) => `%define %$${key} qword [rbp - ${8 * (i + 1)}]`
      ),
      'push rbp',
      'mov rbp, rsp',
      `sub rsp, ${frame}`,
    ];
  }
  source(fn, params) {
    if (params.length > registers.length) {
      throw new Error('System V argument limit');
    }
    if (fn && !this.terminated) {
      throw new Error('Missing x86 return');
    }
    if (!fn) {
      this.emit(this.gas ? 'xorl %eax, %eax' : 'xor eax, eax', { done: true });
    }
    const types = [fn ? this.type(fn.name) : 'int', ...this.slots.values()].map(
      marker
    );
    return [
      ...this.header(Math.ceil(this.slots.size / 2) * 16),
      ...params.map((term, i) =>
        this.gas
          ? `movq %${registers[i]}, ${this.slot(id(term))}`
          : `mov ${this.slot(id(term))}, ${registers[i]}`
      ),
      ...(!fn && this.module.argv
        ? [`call ${this.bridge('ut_host_start')}`]
        : []),
      ...(types.some((t) => t !== '_')
        ? [`${this.gas ? '#' : ';'} @types ${types.join(' ')}`]
        : []),
      ...this.layout(),
      this.gas ? `.size ${this.name}, .-${this.name}` : '%pop',
    ]
      .map((line) => (line.endsWith(':') ? line : `  ${line}`))
      .join('\n');
  }
}
class GasProcedure extends Procedure {
  gas = true;
}
function bridge(symbol, gas) {
  const name = symbol.replace(/^ut_host_/u, 'ut_bridge_');
  return [
    `${name}:`,
    ...(gas
      ? [
          'pushq %rbp',
          'movq %rsp, %rbp',
          'andq $-16, %rsp',
          `call ${symbol}@PLT`,
        ]
      : [
          'push rbp',
          'mov rbp, rsp',
          'and rsp, -16',
          `call ${symbol} wrt ..plt`,
        ]),
    'leave',
    'ret',
  ].join('\n  ');
}
export function gasSource(rows) {
  const { module, functions } = machineProgram(rows, GasProcedure);
  return [
    '.globl main',
    '.section .rodata',
    'integer_format: .asciz "%lld"',
    ...Array.from(
      module.texts,
      ([text, label]) =>
        `${label}: .asciz "${[...Buffer.from(text)].map((byte) => `\\${byte.toString(8).padStart(3, '0')}`).join('')}"`
    ),
    '.text',
    ...functions,
    ...Array.from(module.imports, (s) => bridge(s, true)),
    gasRuntime,
    ...(module.realOutput ? [printing.gas] : []),
  ].join('\n');
}
export function nasmSource(rows) {
  const { module, functions } = machineProgram(rows, Procedure);
  return [
    'default rel',
    'global main',
    'extern printf',
    'extern putchar',
    'extern calloc',
    ...Array.from(module.imports, (s) => `extern ${s}`),
    'section .rodata',
    'integer_format: db "%lld", 0',
    ...Array.from(
      module.texts,
      ([text, label]) =>
        `${label}: db ${[...Buffer.from(text)].join(', ') || '""'}, 0`
    ),
    'section .text',
    ...functions,
    ...Array.from(module.imports, (s) => bridge(s, false)),
    nasmRuntime,
    ...(module.realOutput ? [printing.nasm] : []),
  ].join('\n');
}
