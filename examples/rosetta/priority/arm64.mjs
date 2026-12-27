// AArch64 stack operands occupy aligned sixteen-byte slots across calls.
// The machine recipe walker supplies typed bindings and control flow.
import { readFileSync } from 'node:fs';
import {
  annotation,
  arithmetic,
  hostFunctions,
  id,
  io,
  MachineProcedure,
  machineProgram,
  predicates,
} from './recipe-machine.mjs';
const runtime = readFileSync(
  new URL('./runtime.arm64', import.meta.url),
  'utf8'
);
const push = 'str x0, [sp, #-16]!';
const pop = (i) => `ldr x${i}, [sp], #16`;
const inverse = { eq: 'ne', ne: 'eq', lt: 'ge', le: 'gt', gt: 'le', ge: 'lt' };
function marker(t) {
  if (!['int', 'boolean', 'String', 'int[]', 'String[]'].includes(t)) {
    throw new Error(`Unsupported AArch64 type ${t}`);
  }
  return t === 'int[]' ? 'array' : annotation(t);
}

class Procedure extends MachineProcedure {
  constructor(module, params, name) {
    super(module, params);
    this.name = name;
  }
  emit(...instructions) {
    this.lines.push(...instructions);
  }
  slot(key) {
    return `[x29, #${this.name}.${key}]`;
  }
  target(key) {
    return `.L${this.name}_${key}`;
  }
  jump(label) {
    if (!this.terminated) {
      this.emit({ target: label });
    }
    this.terminated = true;
  }
  label(label) {
    this.emit({ label });
    this.terminated = false;
  }
  compare(term, yes, no) {
    const [key, a] = term;
    if (Object.hasOwn(predicates, key)) {
      this.value(a.left);
      this.value(a.right);
      if (this.type(a.left) === 'String') {
        this.invoke('ut_host_text_scalar_compare', 2);
        this.integer(0);
      }
    } else {
      this.value(term);
      this.integer(0);
    }
    const condition = (predicates[key] ?? 'ne').replace(/^s/u, '');
    this.emit(pop(1), pop(0), 'cmp x0, x1', { condition, yes, no });
  }
  // A basic block falls through to the next block. Suppress its redundant
  // jump and emit a label only when some other edge names that block.
  layout(frame) {
    const targets = new Set();
    const resolved = this.lines.map((op, i) => {
      const next = this.lines[i + 1]?.label;
      if (op.target) {
        if (op.target === next) {
          return [];
        }
        targets.add(op.target);
        return [`b ${this.target(op.target)}`];
      }
      if (op.condition) {
        if (next !== op.yes && next !== op.no) {
          throw new Error('Missing branch successor');
        }
        const target = next === op.yes ? op.no : op.yes;
        const code = next === op.yes ? inverse[op.condition] : op.condition;
        targets.add(target);
        return [`b.${code} ${this.target(target)}`];
      }
      if (op.done) {
        return [
          'mov sp, x29',
          `add sp, sp, #${frame}`,
          'ldp x29, x30, [sp], #16',
          'ret',
        ];
      }
      return [op];
    });
    return resolved
      .flat()
      .flatMap((op) =>
        op.label
          ? targets.has(op.label)
            ? [`${this.target(op.label)}:`]
            : []
          : [op]
      );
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
  integer(value) {
    if (!/^-?\d+$/u.test(String(value))) {
      throw new Error('Expected integer literal');
    }
    this.emit(`ldr x0, =${value}`, push);
  }
  text(text) {
    const { texts } = this.module;
    if (!texts.has(text)) {
      texts.set(text, `text_${texts.size}`);
    }
    const symbol = texts.get(text);
    this.emit(
      `adrp x0, ${symbol}`,
      `add x0, x0, :lo12:${symbol}`,
      `ldr x1, =${Buffer.byteLength(text)}`,
      'bl ut_host_text_value',
      push
    );
  }
  asText(term) {
    this.value(term);
    if (this.type(term) !== 'String') {
      this.invoke('ut_host_show_integer', 1);
    }
  }
  call(a) {
    const args = a.arguments?.[1] ?? [];
    args.forEach((t) => this.value(t));
    const op = Object.hasOwn(hostFunctions, a.callee[1])
      ? hostFunctions[a.callee[1]]
      : null;
    this.invoke(op ? `ut_host_${op}` : id(a.callee), args.length);
  }
  value(term) {
    const [key, a] = term;
    if (Object.hasOwn(arithmetic, key) && this.type(term) === 'int') {
      this.value(a.left);
      this.value(a.right);
      this.emit(pop(1), pop(0));
      if (key === 'remainder') {
        this.emit('sdiv x2, x0, x1', 'msub x0, x2, x1, x0');
      } else {
        this.emit(`${arithmetic[key]} x0, x0, x1`);
      }
      return this.emit(push);
    }
    switch (key) {
      case 'name':
        return this.emit(`ldr x0, ${this.slot(id(term))}`, push);
      case 'bool':
        return this.integer(Number(a));
      case 'number':
        return this.integer(a);
      case 'text':
        return this.text(a);
      case 'format-text':
        return this.asText(a.value);
      case 'call':
      case 'call-without-arguments':
        return this.call(a);
      case 'negate':
        this.value(a.operand);
        return this.emit('ldr x0, [sp]', 'neg x0, x0', 'str x0, [sp]');
      case 'add':
      case 'join':
        if (this.type(term) !== 'String') {
          throw new Error('Expected text join');
        }
        this.asText(a.left);
        this.asText(a.right);
        return this.invoke('ut_host_join_text', 2);
      default:
        return this.collection(term);
    }
  }
  collection(term) {
    const [key, a] = term;
    if (Object.hasOwn(predicates, key) || ['not', 'and', 'or'].includes(key)) {
      return this.flag(term);
    }
    switch (key) {
      case 'array':
        this.integer(a.elements[1].length);
        this.integer(0);
        this.invoke('new_array', 2);
        return a.elements[1].forEach((element, i) => {
          this.emit('ldr x0, [sp]', push);
          this.integer(i);
          this.storeItem(element);
        });
      case 'new-array':
        this.value(a.length);
        this.value(a.fill);
        return this.invoke('new_array', 2);
      case 'length':
        this.value(a.array);
        return this.emit(pop(0), 'ldr x0, [x0, #-8]', push);
      case 'element':
        this.value(a.array);
        this.value(a.index);
        return this.emit(pop(1), pop(0), 'ldr x0, [x0, x1, lsl #3]', push);
      case 'process-arguments':
        this.module.argv = true;
        this.integer(0);
        return this.invoke('ut_host_process_arguments', 1);
      default:
        if (!io.has(key)) {
          throw new Error(`Unsupported AArch64 expression ${key}`);
        }
        Object.values(a).forEach((arg) => this.value(arg));
        return this.invoke(
          `ut_host_${key.replaceAll('-', '_')}`,
          Object.keys(a).length
        );
    }
  }
  flag(term) {
    // Materialize the result as an integer local before passing it to a
    // function. Stack joins can reconstruct a boolean at the call site.
    const flag = this.fresh();
    this.slots.set(flag, 'int');
    const yes = this.fresh();
    const no = this.fresh();
    const done = this.fresh();
    this.branch(term, yes, no);
    this.label(yes);
    this.integer(1);
    this.emit(pop(0), `str x0, ${this.slot(flag)}`);
    this.jump(done);
    this.label(no);
    this.integer(0);
    this.emit(pop(0), `str x0, ${this.slot(flag)}`);
    this.label(done);
    this.emit(`ldr x0, ${this.slot(flag)}`, push);
  }
  storeItem(term) {
    this.value(term);
    this.emit(pop(2), pop(1), pop(0), 'str x2, [x0, x1, lsl #3]');
  }
  returnValue(term) {
    this.value(term);
    this.emit(pop(0), { done: true });
  }
  statement(row) {
    switch (row.kind) {
      case 'assign':
      case 'declare':
        this.slots.set(id(row.name), this.type(row.value));
        this.value(row.value);
        return this.emit(pop(0), `str x0, ${this.slot(id(row.name))}`);
      case 'set-element':
        this.value(row.name);
        this.value(row.index);
        return this.storeItem(row.value);
      case 'print':
      case 'print-line':
        this.value(row.value);
        this.invoke(
          this.type(row.value) === 'String'
            ? 'ut_host_print_text_value'
            : 'print_integer',
          1,
          false
        );
        if (row.kind === 'print-line') {
          this.emit('bl print_newline');
        }
        return;
      case 'evaluate':
        if (!['write-file', 'write-file-bytes'].includes(row.expression[0])) {
          throw new Error('Unsupported AArch64 effect');
        }
        this.value(row.expression);
        return this.emit('add sp, sp, #16');
      default:
        throw new Error(`Unsupported AArch64 statement ${row.kind}`);
    }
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
  ].join('\n');
}
