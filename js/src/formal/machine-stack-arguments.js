// The lowering stack holds arguments left to right. The ABI puts the first
// spilled word at the lowest address. Keep the original operands until the
// call returns so nested calls cannot overwrite their enclosing expression.
export const registers = ['rdi', 'rsi', 'rdx', 'rcx', 'r8', 'r9'];

function x86Call(gas, name, count) {
  // r11 points just above the operands. Save it across the call and put
  // padding above (never between) the stack arguments for 16-byte alignment.
  const extra = count - registers.length;
  const pad = extra % 2 === 0;
  const saved = (extra + Number(pad)) * 8;
  const lines = gas
    ? [`leaq ${count * 8}(%rsp), %r11`, 'andq $-16, %rsp', 'pushq %r11']
    : [`lea r11, [rsp + ${count * 8}]`, 'and rsp, -16', 'push r11'];
  if (pad) {
    lines.push(gas ? 'subq $8, %rsp' : 'sub rsp, 8');
  }
  for (const [i, reg] of registers.entries()) {
    const offset = 8 * (i + 1);
    lines.push(
      gas ? `movq -${offset}(%r11), %${reg}` : `mov ${reg}, [r11 - ${offset}]`
    );
  }
  for (let i = count; i > registers.length; i--) {
    lines.push(gas ? `pushq -${8 * i}(%r11)` : `push qword [r11 - ${8 * i}]`);
  }
  lines.push(
    `call ${name}`,
    gas ? `movq ${saved}(%rsp), %rsp` : `mov rsp, [rsp + ${saved}]`
  );
  return lines;
}

function armCall(name, count) {
  // Each input cell takes 16 bytes. AAPCS64 packs the outgoing words into
  // eight-byte slots and leaves SP aligned throughout.
  if (count > 255) {
    throw new RangeError('ARM64 call exceeds the immediate stack adjustment');
  }
  const size = Math.ceil((count - 8) / 2) * 16;
  const lines = Array.from(
    { length: 8 },
    (_, i) => `ldr x${i}, [sp, #${16 * (count - i - 1)}]`
  );
  lines.push('mov x10, sp', `sub sp, sp, #${size}`);
  for (let i = 8; i < count; i++) {
    lines.push(
      `ldr x9, [x10, #${16 * (count - i - 1)}]`,
      `str x9, [sp, #${8 * (i - 8)}]`
    );
  }
  lines.push(
    `bl ${name}`,
    `add sp, sp, #${size}`,
    `add sp, sp, #${16 * count}`
  );
  return lines;
}

export function stackCall(target, name, count) {
  return target === 'arm64'
    ? armCall(name, count)
    : x86Call(target === 'gas', name, count);
}

export function stackParameter(target, index, slot, frame) {
  if (target === 'arm64') {
    return [
      `ldr x9, [x29, #${frame + 16 + 8 * (index - 8)}]`,
      `str x9, [x29, #${slot}]`,
    ];
  }
  const offset = 16 + 8 * (index - registers.length);
  return target === 'gas'
    ? [`movq ${offset}(%rbp), %rax`, `movq %rax, ${slot}(%rbp)`]
    : [`mov rax, [rbp + ${offset}]`, `mov %$${slot}, rax`];
}

export function stackParameters(target, lines, index, count, slots) {
  const first = target === 'arm64' ? 8 : registers.length;
  if (count !== first || slots.size <= count) {
    return 0;
  }
  const names = [...slots.keys()];
  const frame = Math.ceil(names.length / 2) * 16;
  let added = 0;
  for (let i = count; i < names.length; i++) {
    const [load, store] = stackParameter(target, i, names[i], frame);
    if (
      lines[index + 2 * added] !== load ||
      lines[index + 2 * added + 1] !== store
    ) {
      break;
    }
    added++;
  }
  return added;
}

const starts = {
  nasm: /^lea r11, \[rsp \+ (\d+)\]$/,
  gas: /^leaq (\d+)\(%rsp\), %r11$/,
  arm64: /^ldr x0, \[sp, #(\d+)\]$/,
};

// Skip the register loads, frame setup and each outgoing stack store.
function callPosition(arm, count) {
  return arm ? 10 + 2 * (count - 8) : 3 + count + Number(count % 2 === 0);
}

// Use the displacement to locate the branch, then verify every operand,
// including stack restoration, before lifting the entire instruction group.
export function readStackCall(lines, index, target) {
  const match = starts[target]?.exec(lines[index]);
  if (!match) {
    return;
  }
  const arm = target === 'arm64';
  const count = arm ? Number(match[1]) / 16 + 1 : Number(match[1]) / 8;
  if (
    !Number.isInteger(count) ||
    count <= (arm ? 8 : 6) ||
    count > lines.length - index ||
    (arm && count > 255)
  ) {
    return;
  }
  const branch = callPosition(arm, count);
  const name = lines[index + branch]?.match(
    arm ? /^bl (\w+)$/ : /^call (\w+)$/
  )?.[1];
  if (!name) {
    return;
  }
  const call = stackCall(target, name, count);
  if (call.every((line, i) => line === lines[index + i])) {
    return { instruction: ['call', name, count], length: call.length };
  }
}
