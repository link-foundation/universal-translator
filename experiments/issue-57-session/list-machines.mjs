// Independent list programs using the fixed entry ABI, array allocators
// and output routines shared with existing examples. Only library routines
// are reused. The test bodies here do not invoke either translator.
import { readFileSync } from 'node:fs';
import halves from '../../examples/rosetta/1172.json' with { type: 'json' };
import { cpu, managed } from './integer-machines.mjs';

export function library(ext, start, end) {
  const url = new URL(
    `../../examples/programs/translated/loops-foreach/loops-foreach.${ext}`,
    import.meta.url
  );
  const source = readFileSync(url, 'utf8');
  const from = source.indexOf(start);
  const to = end ? source.indexOf(end, from) : source.length;
  if (from < 0 || to <= from) {
    throw new Error(`Missing ${start} in ${ext}`);
  }
  return source.slice(from, to);
}

export const arrays = {
  arm64: {
    extension: 'arm64',
    allocate: [
      'ldr x1, [sp], #16',
      'ldr x0, [sp], #16',
      'bl new_array',
      'str x0, [sp, #-16]!',
    ],
    copy: ['ldr x0, [sp]', 'str x0, [sp, #-16]!'],
    store: [
      'ldr x2, [sp], #16',
      'ldr x1, [sp], #16',
      'ldr x0, [sp], #16',
      'str x2, [x0, x1, lsl #3]',
    ],
    read: [
      'ldr x1, [sp], #16',
      'ldr x0, [sp], #16',
      'ldr x0, [x0, x1, lsl #3]',
      'str x0, [sp, #-16]!',
    ],
    line: (key) => [
      `adrp x0, ${key}`,
      `add x0, x0, :lo12:${key}`,
      'bl print_text',
      'bl print_newline',
    ],
  },
  nasm: {
    extension: 'asm',
    allocate: ['pop rsi', 'pop rdi', 'call new_array', 'push rax'],
    copy: ['push qword [rsp]'],
    store: ['pop rdx', 'pop rcx', 'pop rax', 'mov [rax + rcx * 8], rdx'],
    read: ['pop rcx', 'pop rax', 'push qword [rax + rcx * 8]'],
    line: (key) => [
      `lea rdi, [${key}]`,
      'call print_text',
      'call print_newline',
    ],
  },
  gas: {
    extension: 's',
    allocate: ['popq %rsi', 'popq %rdi', 'call new_array', 'pushq %rax'],
    copy: ['pushq (%rsp)'],
    store: ['popq %rdx', 'popq %rcx', 'popq %rax', 'movq %rdx, (%rax,%rcx,8)'],
    read: ['popq %rcx', 'popq %rax', 'pushq (%rax,%rcx,8)'],
    line: (key) => [
      `leaq ${key}(%rip), %rdi`,
      'call print_text',
      'call print_newline',
    ],
  },
  cil: {
    allocate: ['call int64[] Program::NewArray(int64, int64)'],
    copy: ['dup'],
    cast: ['conv.ovf.i'],
    store: ['stelem.i8'],
    read: ['conv.ovf.i', 'ldelem.i8'],
    line: (word) => [
      `ldstr "${word}"`,
      'call void [System.Console]System.Console::WriteLine(string)',
    ],
  },
  jvm: {
    allocate: ['invokestatic Program/newArray(JJ)[J'],
    copy: ['dup'],
    cast: ['l2i'],
    store: ['lastore'],
    read: ['l2i', 'laload'],
    line: (word) => [
      'getstatic java/lang/System/out Ljava/io/PrintStream;',
      `ldc "${word}"`,
      'invokevirtual java/io/PrintStream/println(Ljava/lang/String;)V',
    ],
  },
};

const names = ['items', 'pos', 'value'];
export function native(id, words, locals = names) {
  const dialect = cpu(locals, id);
  const nasm = id === 'nasm';
  const define = (name, word) =>
    nasm ? `${name}: db "${word}", 0` : `${name}: .asciz "${word}"`;
  const data = [
    define('text_format', '%s'),
    ...words.map((word, i) => define(`text_${i}`, word)),
  ];
  const header = dialect.header
    .replace('extern printf', 'extern printf\nextern malloc')
    .replace('number_format:', `${data.join('\n')}\nnumber_format:`);
  const { extension, line } = arrays[id];
  const footer = dialect.footer.replace(
    'print_integer:',
    () =>
      `${
        library(extension, 'new_array:', 'print_integer:') +
        library(extension, 'print_text:', 'print_newline:')
      }print_integer:`
  );
  return { ...dialect, header, footer, write: (i) => line(`text_${i}`) };
}

export function vm(id, words, locals = names) {
  const dialect = managed(locals, id);
  const jvm = id === 'jvm';
  const header = dialect.header
    .replaceAll('Search', 'Program')
    .replace('stack 4', 'stack 8')
    .replace('maxstack 2', 'maxstack 4');
  const init = dialect.init.map((s) =>
    s.replace("int64 'items'", "int64[] 'items'").replace('items J', 'items [J')
  );
  const footer = jvm
    ? `${dialect.footer}\n${library('j', '.method private static newArray')}`
    : `${dialect.footer.slice(0, -2)}\n${library(
        'il',
        '    .method private static int64[] NewArray'
      )}`;
  return {
    ...dialect,
    header,
    init,
    footer,
    input: (v) => (jvm && v === 'items' ? ['aload 1'] : dialect.input(v)),
    save: (n) => (jvm && n === 'items' ? ['astore 1'] : dialect.save(n)),
    write: (i) => arrays[id].line(words[i]),
  };
}

// A first matching divisor decides which word to print. The Gregorian
// exception for multiples of 400 must take precedence over the century rule.
function stackProgram(id, values, words, divisors) {
  const dialect = arrays[id].extension ? native(id, words) : vm(id, words);
  const {
    header,
    footer,
    init,
    prefix = '',
    input,
    save,
    operands = [],
    jump,
    branch,
    compare,
    binary,
    print,
    write,
  } = dialect;
  const { allocate, copy, cast = [], store, read } = arrays[id];
  const rows = [];
  const emit = (...lines) =>
    rows.push(...lines.map((s) => (id === 'cil' ? '        ' : '    ') + s));
  const label = (key) => rows.push(`${prefix}${key}:`);
  const skip = (op, dest) =>
    emit(
      ...operands,
      ...(compare ? [compare] : []),
      `${branch(op)} ${prefix}${dest}`
    );
  emit(...init, ...input(values.length), ...input(0), ...allocate);
  for (const [i, n] of values.entries()) {
    emit(...copy, ...input(i), ...cast, ...input(n), ...store);
  }
  emit(...save('items'), ...input(0), ...save('pos'));
  label('test');
  emit(...input('pos'), ...input(values.length));
  skip('ge', 'exit');
  emit(...input('items'), ...input('pos'), ...read, ...save('value'));
  for (const [i, d] of divisors.entries()) {
    emit(
      ...input('value'),
      ...input(d),
      ...operands,
      ...binary('rem'),
      ...input(0)
    );
    skip('ne', `try${d}`);
    emit(...write(i % 2), `${jump} ${prefix}next`);
    label(`try${d}`);
  }
  if (words.length) {
    emit(...write(1));
    label('next');
  } else {
    emit(...input('value'), ...print);
  }
  emit(
    ...input('pos'),
    ...input(1),
    ...operands,
    ...binary('add'),
    ...save('pos'),
    `${jump} ${prefix}test`
  );
  label('exit');
  return `${header}${rows.join('\n')}\n${footer}`;
}

function rocq(values, words, divisors) {
  const rows = [
    halves.sources.rocq.split('  let remaining')[0].trimEnd(),
    `  let samples : list Z := [${values.join('; ')}] in`,
    '  for_range 0 (size samples) (fun pos _ =>',
    '    let sample : Z := item samples pos in',
  ];
  if (words.length) {
    for (const [i, d] of divisors.entries()) {
      rows.push(
        `    ${i ? 'else ' : '('}if Z.rem sample ${d} =? 0 then`,
        `      print_line "${words[i % 2]}" ;;`,
        '      pure tt'
      );
    }
    rows.push(
      '    else',
      `      print_line "${words[1]}" ;;`,
      '      pure tt) ;;'
    );
  } else {
    rows.push('    print_line (show sample) ;;');
  }
  return [
    ...rows,
    '    pure tt) tt ;;',
    '  pure tt).',
    'Eval vm_compute in run main.',
    '',
  ].join('\n');
}

function wat(values) {
  const rows = [
    '(module',
    '  (import "env" "print_integer" (func $integer (param i64)))',
    '  (import "env" "print_newline" (func $line))',
    '  (memory 1)',
    '  (global $heap (mut i32) (i32.const 0))',
    '  (func (export "main")',
    '    (local $items i64)',
    '    (local $pos i64)',
    '    (local $.dup i64)',
    '    (local $.value i64)',
    `    i64.const ${values.length}`,
    '    i64.const 0',
    '    call $new_array',
  ];
  for (const [i, n] of values.entries()) {
    rows.push(
      '    local.tee $.dup',
      '    local.get $.dup',
      `    i64.const ${i}`,
      '    i64.const 3',
      '    i64.shl',
      `    i64.const ${n}`,
      '    local.set $.value',
      '    i64.add',
      '    i32.wrap_i64',
      '    local.get $.value',
      '    i64.store'
    );
  }
  return [
    ...rows,
    '    local.set $items',
    '    i64.const 0',
    '    local.set $pos',
    '    block $finish',
    '      loop $each',
    '        local.get $pos',
    `        i64.const ${values.length}`,
    '        i64.ge_s',
    '        br_if $finish',
    '        local.get $items',
    '        local.get $pos',
    '        i64.const 3',
    '        i64.shl',
    '        i64.add',
    '        i32.wrap_i64',
    '        i64.load',
    '        call $integer',
    '        call $line',
    '        local.get $pos',
    '        i64.const 1',
    '        i64.add',
    '        local.set $pos',
    '        br $each',
    '      end',
    '    end',
    '  )',
    library('wat', '  (func $new_array'),
  ].join('\n');
}

function llvm(values, words, divisors) {
  const rows = [
    ...words.map(
      (word, i) =>
        `@word${i} = private unnamed_addr constant [${word.length + 1} x i8] c"${word}\\00", align 1`
    ),
    'declare i32 @puts(ptr)',
    'declare ptr @malloc(i64)',
    halves.sources.llvm.split('  %remaining.addr')[0].trimEnd(),
    '  %items.addr = alloca ptr',
    '  %pos.addr = alloca i64',
    '  %value.addr = alloca i64',
    `  %allocated = call ptr @new_array(i64 ${values.length}, i64 0)`,
  ];
  for (const [i, n] of values.entries()) {
    rows.push(
      `  %slot${i} = getelementptr i64, ptr %allocated, i64 ${i}`,
      `  store i64 ${n}, ptr %slot${i}`
    );
  }
  rows.push(
    '  store ptr %allocated, ptr %items.addr',
    '  store i64 0, ptr %pos.addr',
    '  br label %test',
    'test:',
    '  %cursor = load i64, ptr %pos.addr',
    `  %finished = icmp sge i64 %cursor, ${values.length}`,
    '  br i1 %finished, label %done, label %take',
    'take:',
    '  %items = load ptr, ptr %items.addr',
    '  %pos = load i64, ptr %pos.addr',
    '  %item = getelementptr i64, ptr %items, i64 %pos',
    '  %value = load i64, ptr %item',
    '  store i64 %value, ptr %value.addr'
  );
  for (const [i, d] of divisors.entries()) {
    rows.push(
      `  %v${i} = load i64, ptr %value.addr`,
      `  %r${i} = srem i64 %v${i}, ${d}`,
      `  %other${i} = icmp ne i64 %r${i}, 0`,
      `  br i1 %other${i}, label %next${i}, label %say${i}`,
      `say${i}:`,
      `  call i32 @puts(ptr @word${i % 2})`,
      '  br label %advance',
      `next${i}:`
    );
  }
  if (words.length) {
    rows.push(
      '  call i32 @puts(ptr @word1)',
      '  br label %advance',
      'advance:'
    );
  } else {
    rows.push(
      '  %n = load i64, ptr %value.addr',
      '  call i32 (ptr, ...) @printf(ptr @number_line, i64 %n)'
    );
  }
  return [
    ...rows,
    '  %old = load i64, ptr %pos.addr',
    '  %next = add i64 %old, 1',
    '  store i64 %next, ptr %pos.addr',
    '  br label %test',
    'done:',
    '  ret i32 0',
    '}',
    library('ll', 'define private ptr @new_array'),
  ].join('\n');
}

export function listMachines(page, values) {
  const [words, divisors] = {
    1173: [[], []],
    5330: [
      ['leap', 'common'],
      [400, 100, 4],
    ],
    8088: [['even', 'odd'], [2]],
  }[page];
  const sources = {
    rocq: rocq(values, words, divisors),
    llvm: llvm(values, words, divisors),
  };
  if (!words.length) {
    sources.wat = wat(values);
  }
  for (const id of Object.keys(arrays)) {
    sources[id] = stackProgram(id, values, words, divisors);
  }
  return sources;
}
