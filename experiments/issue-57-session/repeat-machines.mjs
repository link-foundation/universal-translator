// Handwritten countdown loops use the existing machine text ABI, with a
// text accumulator and a signed counter in the entry frame. Reuse only
// the declarations of the host routines and their platform bridges.
import { readFileSync } from 'node:fs';
import { cpu, managed } from './integer-machines.mjs';

const names = ['buffer', 'amount'];
const extension = {
  gas: 's',
  nasm: 'asm',
  arm64: 'arm64',
  llvm: 'll',
  rocq: 'v',
};
function sample(id) {
  return readFileSync(
    new URL(
      `../../examples/programs/translated/repeat-a-string/repeat-a-string.${extension[id]}`,
      import.meta.url
    ),
    'utf8'
  );
}
const marker = { arm64: '//', nasm: ';', gas: '#', jvm: ';', cil: '//' };

function machine(id) {
  const d = cpu(names, id);
  const nasm = id === 'nasm';
  const arm = id === 'arm64';
  const runtime = sample(id);
  const prefix = runtime.split(`${marker[id]} Repeat a text`)[0];
  const entry = d.header.slice(d.header.indexOf(nasm ? 'main:' : '.type main'));
  const emit = arm
    ? ['ldr x0, [sp], #16', 'bl ut_host_print_text_value', 'bl print_newline']
    : [
        nasm ? 'pop rdi' : 'popq %rdi',
        'call ut_bridge_print_text_value',
        'call print_newline',
      ];
  const bridge = arm ? 'print_integer:' : 'ut_bridge_join_text:';
  return {
    ...d,
    header: prefix + entry,
    footer:
      d.footer.split('print_integer:')[0] +
      runtime.slice(runtime.indexOf(bridge)),
    literal(i, word) {
      if (arm) {
        return [
          `adrp x0, text_${i}`,
          `add x0, x0, :lo12:text_${i}`,
          `ldr x1, =${word.length}`,
          'bl ut_host_text_value',
          'str x0, [sp, #-16]!',
        ];
      }
      const args = nasm
        ? [`lea rdi, [text_${i}]`, `mov rsi, ${word.length}`]
        : [`leaq text_${i}(%rip), %rdi`, `movq $${word.length}, %rsi`];
      return [
        ...args,
        'call ut_bridge_text_value',
        nasm ? 'push rax' : 'pushq %rax',
      ];
    },
    join: arm
      ? [...d.operands, 'bl ut_host_join_text', 'str x0, [sp, #-16]!']
      : [
          ...(nasm ? ['pop rsi', 'pop rdi'] : ['popq %rsi', 'popq %rdi']),
          'call ut_bridge_join_text',
          nasm ? 'push rax' : 'pushq %rax',
        ],
    emit,
  };
}

function vm(id) {
  const d = managed(names, id);
  if (id === 'jvm') {
    return {
      ...d,
      literal: (_, s) => [
        `ldc "${s}"`,
        'invokestatic MachineHostIO/text_value(Ljava/lang/String;)J',
      ],
      join: ['invokestatic MachineHostIO/join_text(JJ)J'],
      emit: [
        'invokestatic MachineHostIO/print_text_value(J)V',
        'getstatic java/lang/System/out Ljava/io/PrintStream;',
        'invokevirtual java/io/PrintStream/println()V',
      ],
    };
  }
  return {
    ...d,
    header: `.assembly extern MachineHostIO { }\n${d.header}`,
    literal: (_, s) => [
      `ldstr "${s}"`,
      'call int64 [MachineHostIO]MachineHostIO::text_value(string)',
    ],
    join: ['call int64 [MachineHostIO]MachineHostIO::join_text(int64, int64)'],
    emit: [
      'call void [MachineHostIO]MachineHostIO::print_text_value(int64)',
      'call void [System.Console]System.Console::WriteLine()',
    ],
  };
}

function stack(id, inputs) {
  const d = id === 'cil' || id === 'jvm' ? vm(id) : machine(id);
  const output = [];
  const emit = (...rows) =>
    output.push(
      ...rows.map((row) => (id === 'cil' ? '        ' : '    ') + row)
    );
  emit(...d.init, `${marker[id]} @types _ text _`);
  for (const [i, [word, count]] of inputs.entries()) {
    const loop = `${d.prefix ?? ''}next${i}`;
    const stop = `${d.prefix ?? ''}stop${i}`;
    emit(
      ...d.literal(0, ''),
      ...d.save('buffer'),
      ...d.input(count),
      ...d.save('amount')
    );
    output.push(`${loop}:`);
    emit(...d.input('amount'), ...d.input(0), ...(d.operands ?? []));
    if (d.compare) {
      emit(d.compare);
    }
    emit(`${d.branch('le')} ${stop}`);
    emit(
      ...d.literal(i + 1, word),
      ...d.input('buffer'),
      ...d.join,
      ...d.save('buffer')
    );
    emit(
      ...d.input('amount'),
      ...d.input(1),
      ...(d.operands ?? []),
      ...d.binary('sub'),
      ...d.save('amount'),
      `${d.jump} ${loop}`
    );
    output.push(`${stop}:`);
    emit(...d.input('buffer'), ...d.emit);
  }
  return `${d.header + output.join('\n')}\n${d.footer}`;
}

function llvm(inputs) {
  const pre = sample('llvm').split('; Repeat a text')[0];
  const body = inputs.map(
    (
      [word, count],
      i
    ) => `  %blank${i} = call i64 @ut_host_text_value(ptr @text.0, i64 0)
  store i64 %blank${i}, ptr %buffer.addr
  store i64 ${count}, ptr %amount.addr
  br label %test${i}
test${i}:
  %current${i} = load i64, ptr %amount.addr
  %end${i} = icmp sle i64 %current${i}, 0
  br i1 %end${i}, label %stop${i}, label %more${i}
more${i}:
  %word${i} = call i64 @ut_host_text_value(ptr @text.${i + 1}, i64 ${word.length})
  %prior${i} = load i64, ptr %buffer.addr
  %combined${i} = call i64 @ut_host_join_text(i64 %word${i}, i64 %prior${i})
  store i64 %combined${i}, ptr %buffer.addr
  %previous${i} = load i64, ptr %amount.addr
  %less${i} = sub i64 %previous${i}, 1
  store i64 %less${i}, ptr %amount.addr
  br label %test${i}
stop${i}:
  %result${i} = load i64, ptr %buffer.addr
  call void @ut_host_print_text_value(i64 %result${i})
  call i32 (ptr, ...) @printf(ptr @newline_format)`
  );
  return `${pre}define i32 @main() {
entry.0:
  ; @types _ text _
  %buffer.addr = alloca i64
  %amount.addr = alloca i64
${body.join('\n')}
  ret i32 0
}
`;
}

function wat(inputs) {
  const loops = inputs.map(
    ([word, count], i) => `    i32.const 0
    i32.const 0
    call $empty
    local.set $buffer
    i64.const ${count}
    local.set $amount
    block $finish${i}
      loop $more${i}
        local.get $amount
        i64.const 0
        i64.le_s
        br_if $finish${i}
        i32.const ${i === 0 ? 0 : 2}
        i32.const ${word.length}
        call $empty
        local.get $buffer
        call $prepend
        local.set $buffer
        local.get $amount
        i64.const 1
        i64.sub
        local.set $amount
        br $more${i}
      end
    end
    local.get $buffer
    call $display
    call $newline`
  );
  return `(module
  (import "env" "text_value" (func $empty (param i32 i32) (result i64)))
  (import "env" "join_text" (func $prepend (param i64 i64) (result i64)))
  (import "env" "print_text_value" (func $display (param i64)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 0) "ha*")
  (func (export "main")
    ;; @types _ text _
    (local $buffer i64)
    (local $amount i64)
${loops.join('\n')}
  )
)
`;
}

function rocq(inputs) {
  const pre = sample('rocq').split('(* Repeat a text')[0];
  const body = inputs.map(
    ([word, count]) => `  let buffer : string := "" in
  let amount : Z := ${count} in
  '(buffer, amount) <- loop_while (fun '(buffer, amount) => 0 <? amount) (fun '(buffer, amount) =>
    let buffer := show "${word}" ++ show buffer in
    let amount := amount - 1 in
    pure (buffer, amount)
  ) (buffer, amount) ;;
  print_line (show buffer) ;;`
  );
  return `${pre}Definition main : Action unit unit := (
${body.join('\n')}
  pure tt).

Eval vm_compute in run main.
`;
}

export function repetitionMachines(inputs) {
  const result = { wat: wat(inputs), rocq: rocq(inputs), llvm: llvm(inputs) };
  for (const id of Object.keys(marker)) {
    result[id] = stack(id, inputs);
  }
  return result;
}
