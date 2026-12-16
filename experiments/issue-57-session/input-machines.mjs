// Separate input algorithms for the stack machines and LLVM. Compare
// scalar handles with the host's Unicode order, never with pointer order.
import { cpu, managed } from './integer-machines.mjs';

const read = 'read_line';
const length = 'text_scalar_length';
const at = 'text_scalar_at';
const compare = 'text_scalar_compare';
const arities = { [read]: 0, [length]: 1, [at]: 2, [compare]: 2 };
const symbols = [...Object.keys(arities), 'text_value', 'print_text_value'];

function scan(m) {
  const { set, branch, print } = m;
  set('line', read);
  set('lastpos', length, 'line');
  set('pos', 'sub', 'lastpos', 1);
  set('center', 0);
  set('score', 0);
  branch(
    'center',
    'ge',
    'pos',
    () => {
      set('front', at, 'line', 'center');
      set('back', at, 'line', 'pos');
      set('order', compare, 'front', 'back');
      branch('order', 'eq', 0, () => set('score', 'add', 'score', 1));
      set('pos', 'sub', 'pos', 1);
      set('center', 'add', 'center', 1);
    },
    true
  );
  branch('score', 'ne', 0, () => print('yes'));
  branch('score', 'eq', 0, () => print('no'));
}

function parseNumber({ set, branch }, result) {
  set('line', read);
  set('size', length, 'line');
  set('offset', 0);
  set(result, 0);
  branch(
    'offset',
    'ge',
    'size',
    () => {
      set('symbol', at, 'line', 'offset');
      set('rank', 0);
      branch(
        'rank',
        'ge',
        10,
        () => {
          set('candidate', at, 'alphabet', 'rank');
          set('order', compare, 'symbol', 'candidate');
          branch('order', 'ne', 0, () => {
            set(result, 'mul', result, 10);
            set(result, 'add', result, 'rank');
          });
          set('rank', 'add', 'rank', 1);
        },
        true
      );
      set('offset', 'add', 'offset', 1);
    },
    true
  );
  set('symbol', at, 'line', 0);
  set('order', compare, 'symbol', 'minus');
  branch('order', 'ne', 0, () => set(result, 'sub', 0, result));
}

function integerComparison(m) {
  m.literal('alphabet', '0123456789');
  m.literal('minus', '-');
  parseNumber(m, 'alpha');
  parseNumber(m, 'beta');
  m.branch('alpha', 'le', 'beta', () => m.print('greater'));
  m.branch('alpha', 'ne', 'beta', () => m.print('equal'));
  m.branch('alpha', 'ge', 'beta', () => m.print('less'));
}

const programs = {
  469: {
    text: ['alphabet', 'minus', 'line', 'symbol', 'candidate'],
    integers: ['size', 'offset', 'rank', 'order', 'alpha', 'beta'],
    generate: integerComparison,
  },
  1541: {
    text: ['line', 'front', 'back'],
    integers: ['lastpos', 'pos', 'center', 'score', 'order'],
    generate: scan,
  },
};

function host(id, operation) {
  const count = arities[operation];
  if (id === 'jvm') {
    return [`invokestatic MachineHostIO/${operation}(${'J'.repeat(count)})J`];
  }
  if (id === 'cil') {
    return [
      `call int64 [MachineHostIO]MachineHostIO::${operation}(${Array(count).fill('int64').join(', ')})`,
    ];
  }
  if (id === 'arm64') {
    return [
      ...['ldr x1, [sp], #16', 'ldr x0, [sp], #16'].slice(2 - count),
      `bl ut_host_${operation}`,
      'str x0, [sp, #-16]!',
    ];
  }
  const nasm = id === 'nasm';
  const pop = nasm ? ['pop rsi', 'pop rdi'] : ['popq %rsi', 'popq %rdi'];
  return [
    ...pop.slice(2 - count),
    `call ut_bridge_${operation}`,
    nasm ? 'push rax' : 'pushq %rax',
  ];
}

function textValue(id, word, index) {
  if (id === 'jvm') {
    return [
      `ldc "${word}"`,
      'invokestatic MachineHostIO/text_value(Ljava/lang/String;)J',
    ];
  }
  if (id === 'cil') {
    return [
      `ldstr "${word}"`,
      'call int64 [MachineHostIO]MachineHostIO::text_value(string)',
    ];
  }
  if (id === 'arm64') {
    return [
      `adrp x0, text_${index}`,
      `add x0, x0, :lo12:text_${index}`,
      `ldr x1, =${word.length}`,
      'bl ut_host_text_value',
      'str x0, [sp, #-16]!',
    ];
  }
  const nasm = id === 'nasm';
  const args = nasm
    ? [`lea rdi, [text_${index}]`, `mov rsi, ${word.length}`]
    : [`leaq text_${index}(%rip), %rdi`, `movq $${word.length}, %rsi`];
  return [
    ...args,
    'call ut_bridge_text_value',
    nasm ? 'push rax' : 'pushq %rax',
  ];
}

const output = {
  arm64: [
    'ldr x0, [sp], #16',
    'bl ut_host_print_text_value',
    'bl print_newline',
  ],
  nasm: ['pop rdi', 'call ut_bridge_print_text_value', 'call print_newline'],
  gas: ['popq %rdi', 'call ut_bridge_print_text_value', 'call print_newline'],
  jvm: [
    'invokestatic MachineHostIO/print_text_value(J)V',
    'getstatic java/lang/System/out Ljava/io/PrintStream;',
    'invokevirtual java/io/PrintStream/println()V',
  ],
  cil: [
    'call void [MachineHostIO]MachineHostIO::print_text_value(int64)',
    'call void [System.Console]System.Console::WriteLine()',
  ],
};

function bridge(name, nasm) {
  const lines = nasm
    ? [
        'push rbp',
        'mov rbp, rsp',
        'and rsp, -16',
        `call ut_host_${name} wrt ..plt`,
      ]
    : [
        'pushq %rbp',
        'movq %rsp, %rbp',
        'andq $-16, %rsp',
        `call ut_host_${name}@PLT`,
      ];
  return `ut_bridge_${name}:\n    ${[...lines, 'leave', 'ret'].join('\n    ')}\n\n`;
}

function assemble(id, d, strings, lines) {
  let { header, footer } = d;
  if (id === 'jvm') {
    header = header.replace('.limit stack 4', '.limit stack 8');
  } else if (id === 'cil') {
    header = `.assembly extern MachineHostIO { }\n${header.replace(
      '.maxstack 2',
      '.maxstack 4'
    )}`;
  } else {
    const nasm = id === 'nasm';
    const data = strings
      .map(
        (word, index) =>
          `text_${index}: ${nasm ? 'db' : '.asciz'} "${word}"${nasm ? ', 0' : ''}`
      )
      .join('\n');
    header = header
      .replace('\n\nsection .text', `\n${data}\n\nsection .text`)
      .replace('\n\n    .text', `\n${data}\n\n    .text`);
    if (nasm) {
      header = header.replace(
        'global main',
        `${symbols
          .map((name) => `extern ut_host_${name}`)
          .join('\n')}\nglobal main`
      );
    }
    if (id !== 'arm64') {
      footer = footer.replace(
        'print_integer:',
        `${symbols.map((name) => bridge(name, nasm)).join('')}print_integer:`
      );
    }
  }
  return `${header}${lines.join('\n')}\n${footer}`;
}

function stack(id, names, types, generate) {
  const d = ['jvm', 'cil'].includes(id) ? managed(names, id) : cpu(names, id);
  const lines = [],
    strings = [];
  const emit = (...rows) => lines.push(...rows.map((row) => `    ${row}`));
  const comment = { arm64: '//', nasm: ';', gas: '#', jvm: ';', cil: '//' }[id];
  emit(...d.init, `${comment} @types _ ${types}`);
  let number = 0;
  const literal = (word) => textValue(id, word, strings.push(word) - 1);
  generate({
    literal: (key, word) => emit(...literal(word), ...d.save(key)),
    print: (word) => emit(...literal(word), ...output[id]),
    set(key, op, ...args) {
      for (const value of args) {
        emit(...d.input(value));
      }
      if (typeof op === 'number') {
        emit(...d.input(op));
      } else if (Object.hasOwn(arities, op)) {
        emit(...host(id, op));
      } else {
        emit(...(d.operands ?? []), ...d.binary(op));
      }
      emit(...d.save(key));
    },
    branch(left, exit, right, body, loop = false) {
      const label = `${d.prefix ?? ''}check${++number}`;
      const done = `${label}done`;
      if (loop) {
        lines.push(`${label}:`);
      }
      emit(
        ...d.input(left),
        ...d.input(right),
        ...(d.operands ?? []),
        ...(d.compare ? [d.compare] : []),
        `${d.branch(exit)} ${done}`
      );
      body();
      if (loop) {
        emit(`${d.jump} ${label}`);
      }
      lines.push(`${done}:`);
    },
  });
  return assemble(id, d, strings, lines);
}

function llvm(names, types, generate) {
  const globals = [],
    lines = [];
  const emit = (row) => lines.push(`  ${row}`);
  let number = 0;
  function result(rhs) {
    const value = `%t.${++number}`;
    emit(`${value} = ${rhs}`);
    return value;
  }
  const load = (key) =>
    typeof key === 'number' ? key : result(`load i64, ptr %${key}.addr`);
  const save = (key, value) => emit(`store i64 ${value}, ptr %${key}.addr`);
  function literal(word) {
    const name = `@text.${globals.length}`;
    globals.push(
      `${name} = private unnamed_addr constant [${word.length + 1} x i8] c"${word}\\00"`
    );
    return result(
      `call i64 @ut_host_text_value(ptr ${name}, i64 ${word.length})`
    );
  }
  emit(`; @types _ ${types}`);
  for (const key of names) {
    emit(`%${key}.addr = alloca i64`);
  }
  generate({
    literal: (key, word) => save(key, literal(word)),
    print(word) {
      emit(`call void @ut_host_print_text_value(i64 ${literal(word)})`);
      emit('call i32 (ptr, ...) @printf(ptr @newline_format)');
    },
    set(key, op, ...args) {
      const values = args.map(load);
      if (typeof op === 'number') {
        save(key, op);
      } else if (Object.hasOwn(arities, op)) {
        save(
          key,
          result(
            `call i64 @ut_host_${op}(${values.map((v) => `i64 ${v}`).join(', ')})`
          )
        );
      } else {
        save(key, result(`${op} i64 ${values.join(', ')}`));
      }
    },
    branch(left, exit, right, body, loop = false) {
      const label = `test.${++number}`;
      if (loop) {
        emit(`br label %${label}`);
        lines.push(`${label}:`);
      }
      const relation = ['eq', 'ne'].includes(exit) ? exit : `s${exit}`;
      const test = result(`icmp ${relation} i64 ${load(left)}, ${load(right)}`);
      emit(`br i1 ${test}, label %${label}.done, label %${label}.body`);
      lines.push(`${label}.body:`);
      body();
      emit(`br label %${label}${loop ? '' : '.done'}`);
      lines.push(`${label}.done:`);
    },
  });
  return `declare i32 @printf(ptr, ...)
declare void @ut_host_print_text_value(i64)
declare i64 @ut_host_text_value(ptr, i64)
${Object.entries(arities)
  .map(
    ([name, size]) =>
      `declare i64 @ut_host_${name}(${Array(size).fill('i64').join(', ')})`
  )
  .join('\n')}

@newline_format = private unnamed_addr constant [2 x i8] c"\\0A\\00"
${globals.join('\n')}

define i32 @main() {
entry.0:
${lines.join('\n')}
  ret i32 0
}
`;
}

export function inputMachines(pageid) {
  const { text, integers, generate } = programs[pageid];
  const names = [...text, ...integers];
  const types = names
    .map((name) => (text.includes(name) ? 'text' : '_'))
    .join(' ');
  const result = { llvm: llvm(names, types, generate) };
  for (const id of ['gas', 'nasm', 'arm64', 'cil', 'jvm']) {
    if (pageid !== 1541 || id !== 'jvm') {
      result[id] = stack(id, names, types, generate);
    }
  }
  return result;
}
