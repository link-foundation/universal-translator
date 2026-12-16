// Standalone sums of squares in the three assembly syntaxes. Reuse the
// existing array ABI, frame layout and binary64 formatting library.
// Each test uses a fresh vector, then walks it from the last item to zero.
import { realBits } from '../../js/src/formal/machine-reals.js';
import { arrays, native } from './list-machines.mjs';

const floating = {
  arm64: {
    comment: '//',
    literal: (bits) => [`ldr x0, =${bits}`, 'str x0, [sp, #-16]!'],
    binary: (op) => [
      'fmov d0, x0',
      'fmov d1, x1',
      `f${op} d0, d0, d1`,
      'fmov x0, d0',
      'str x0, [sp, #-16]!',
    ],
    show: ['ldr d0, [sp], #16', 'bl ut_print_real', 'bl print_newline'],
  },
  gas: {
    comment: '#',
    literal: (bits) => [`movabsq $${bits}, %rax`, 'pushq %rax'],
    binary: (op) => [
      'movq %rax, %xmm0',
      'movq %rcx, %xmm1',
      `${op}sd %xmm1, %xmm0`,
      'movq %xmm0, %rax',
      'pushq %rax',
    ],
    show: [
      'popq %rax',
      'movq %rax, %xmm0',
      'call ut_print_real',
      'call print_newline',
    ],
  },
  nasm: {
    comment: ';',
    literal: (bits) => [`mov rax, ${bits}`, 'push rax'],
    binary: (op) => [
      'movq xmm0, rax',
      'movq xmm1, rcx',
      `${op}sd xmm0, xmm1`,
      'movq rax, xmm0',
      'push rax',
    ],
    show: [
      'pop rax',
      'movq xmm0, rax',
      'call ut_print_real',
      'call print_newline',
    ],
  },
};

function build(id, vectors, runtime) {
  const {
    header,
    footer,
    init,
    prefix,
    input,
    save,
    operands,
    jump,
    branch,
    compare,
    binary,
  } = native(id, [], ['points', 'remaining', 'coordinate', 'subtotal']);
  const { allocate, copy, store, read } = arrays[id];
  const fp = floating[id];
  const real = (n) => fp.literal(realBits(Number(n)));
  const lines = [];
  const emit = (...instructions) =>
    lines.push(...instructions.map((s) => `    ${s}`));
  emit(...init);
  lines.push(`${fp.comment} @types _ array<real> _ real real`);
  for (const [index, vector] of vectors.entries()) {
    const values = vector ? vector.split(', ') : [];
    const loop = `${prefix}next${index}`;
    const end = `${prefix}done${index}`;
    emit(...input(values.length), ...real(0), ...allocate);
    for (const [i, x] of values.entries()) {
      emit(...copy, ...input(i), ...real(x), ...store);
    }
    emit(
      ...save('points'),
      ...input(values.length),
      ...save('remaining'),
      ...real(0),
      ...save('subtotal')
    );
    lines.push(`${loop}:`);
    emit(
      ...input('remaining'),
      ...input(0),
      ...operands,
      compare,
      `${branch('le')} ${end}`
    );
    emit(
      ...input('remaining'),
      ...input(1),
      ...operands,
      ...binary('sub'),
      ...save('remaining')
    );
    emit(
      ...input('points'),
      ...input('remaining'),
      ...read,
      ...save('coordinate')
    );
    emit(
      ...input('coordinate'),
      ...input('coordinate'),
      ...operands,
      ...fp.binary('mul')
    );
    emit(
      ...input('subtotal'),
      ...operands,
      ...fp.binary('add'),
      ...save('subtotal'),
      `${jump} ${loop}`
    );
    lines.push(`${end}:`);
    emit(...input('subtotal'), ...fp.show);
  }
  return `${header}${lines.join('\n')}\n${footer}\n${runtime}\n`;
}

export function vectorMachines(vectors, printing) {
  return Object.fromEntries(
    Object.keys(floating).map((id) => [id, build(id, vectors, printing[id])])
  );
}
