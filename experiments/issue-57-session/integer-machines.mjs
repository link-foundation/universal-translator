// Independent integer fixtures share the entry points and print helpers
// from Loops/While. Allocate all locals in a fixed frame. Every expression
// is a single binary operation whose inputs are variables or constants.
import { isJasminWord } from '../../js/src/formal/machine.js';
import { fixtureLocals } from './integer-locals.mjs';
import halves from '../../examples/rosetta/1172.json' with { type: 'json' };

const digit = (value) => /^-?\d+$/u.test(value);
const exit = { '<': 'ge', '<=': 'gt', '>': 'le', '==': 'ne', '!=': 'eq' };
const arithmetic = {
  '+': 'add',
  '-': 'sub',
  '*': 'mul',
  '%': 'rem',
  '//': 'div',
};

function x86Arithmetic(op, gas) {
  if (op === 'rem' || op === 'div') {
    const lines = gas ? ['cqto', 'idivq %rcx'] : ['cqo', 'idiv rcx'];
    if (op === 'rem') {
      lines.push(gas ? 'movq %rdx, %rax' : 'mov rax, rdx');
    }
    return lines;
  }
  const instruction = op === 'mul' ? 'imul' : op;
  return [gas ? `${instruction}q %rcx, %rax` : `${instruction} rax, rcx`];
}

function armLoad(value) {
  if (!digit(value)) {
    return `ldr x0, [x29, #main.${value}]`;
  }
  return Number(value) >= -65536 && Number(value) <= 65535
    ? `mov x0, #${value}`
    : `ldr x0, =${value}`;
}

const assembly = {
  arm64: {
    slot: (n, i) => `.set main.${n}, ${i * 8}`,
    frame: (size) => [
      'stp x29, x30, [sp, #-16]!',
      `sub sp, sp, #${size}`,
      'mov x29, sp',
    ],
    input: (v) => [armLoad(v), 'str x0, [sp, #-16]!'],
    operands: ['ldr x1, [sp], #16', 'ldr x0, [sp], #16'],
    compare: 'cmp x0, x1',
    branch: (op) => `b.${op}`,
    jump: 'b',
    binary: (op) => [
      ...(op === 'rem'
        ? ['sdiv x2, x0, x1', 'msub x0, x2, x1, x0']
        : [`${op === 'div' ? 'sdiv' : op} x0, x0, x1`]),
      'str x0, [sp, #-16]!',
    ],
    save: (n) => ['ldr x0, [sp], #16', `str x0, [x29, #main.${n}]`],
    print: ['ldr x0, [sp], #16', 'bl print_integer', 'bl print_newline'],
  },
  gas: {
    slot: (n, i) => `.set main.${n}, -${(i + 1) * 8}`,
    frame: (size) => ['pushq %rbp', 'movq %rsp, %rbp', `subq $${size}, %rsp`],
    input: (v) => [digit(v) ? `pushq $${v}` : `pushq main.${v}(%rbp)`],
    operands: ['popq %rcx', 'popq %rax'],
    compare: 'cmpq %rcx, %rax',
    binary: (op) => [...x86Arithmetic(op, true), 'pushq %rax'],
    save: (n) => ['popq %rax', `movq %rax, main.${n}(%rbp)`],
    print: ['popq %rdi', 'call print_integer', 'call print_newline'],
  },
  nasm: {
    slot: (n, i) => `%define %$${n} qword [rbp - ${(i + 1) * 8}]`,
    frame: (size) => ['push rbp', 'mov rbp, rsp', `sub rsp, ${size}`],
    input: (v) => [digit(v) ? `push ${v}` : `push %$${v}`],
    operands: ['pop rcx', 'pop rax'],
    compare: 'cmp rax, rcx',
    binary: (op) => [...x86Arithmetic(op, false), 'push rax'],
    save: (n) => ['pop rax', `mov %$${n}, rax`],
    print: ['pop rdi', 'call print_integer', 'call print_newline'],
  },
};

export function cpu(names, id) {
  const nasm = id === 'nasm';
  const size = 16 * Math.ceil(names.length / 2);
  const template = halves.sources[id];
  const dialect = assembly[id];
  const header = template.split(nasm ? '    %define' : '    .set')[0];
  const prefix = nasm ? '.' : '.Lmain_';
  const footer = template
    .split(`${prefix}done:\n`)[1]
    .replace('add sp, sp, #16', `add sp, sp, #${size}`);
  return {
    ...dialect,
    header,
    prefix,
    footer,
    init: [...names.map(dialect.slot), ...dialect.frame(size)],
    branch: dialect.branch ?? ((op) => `j${{ gt: 'g', eq: 'e' }[op] ?? op}`),
    jump: dialect.jump ?? 'jmp',
  };
}

export function managed(names, id) {
  if (id === 'jvm') {
    const slot = (n) => names.indexOf(n) * 2 + 1;
    return {
      header: halves.sources.jvm
        .split('    .limit locals')[0]
        .replace('Halves', 'Search'),
      footer: '    return\n.end method\n',
      init: [
        `.limit locals ${names.length * 2 + 1}`,
        ...names.map(
          (n) => `.var ${slot(n)} is ${n}${isJasminWord(n) ? '_' : ''} J`
        ),
      ],
      input: (v) => [digit(v) ? `ldc2_w ${v}` : `lload ${slot(v)}`],
      save: (n) => [`lstore ${slot(n)}`],
      binary: (op) => [`l${op}`],
      branch: (op) => `if${op}`,
      compare: 'lcmp',
      jump: 'goto',
      print: [
        'getstatic java/lang/System/out Ljava/io/PrintStream;',
        'dup_x2',
        'pop',
        'invokevirtual java/io/PrintStream/println(J)V',
      ],
    };
  }
  return {
    header: halves.sources.cil
      .split('        .locals')[0]
      .replaceAll('Halves', 'Search'),
    footer: '        ret\n    }\n}\n',
    init: [`.locals init (${names.map((n) => `int64 '${n}'`).join(', ')})`],
    input: (v) => [digit(v) ? `ldc.i8 ${v}` : `ldloc ${names.indexOf(v)}`],
    save: (n) => [`stloc ${names.indexOf(n)}`],
    binary: (op) => [op],
    branch: (op) => (op === 'ne' ? 'bne.un' : `b${op}`),
    jump: 'br',
    print: ['call void [System.Console]System.Console::WriteLine(int64)'],
  };
}

// A set of independent Python guards can exhaust the input cases, but
// the JVM verifier still considers the path that bypasses all of them.
function conditionalLocals(statements) {
  const scopes = [new Set()];
  const seeds = new Set();
  for (const { control, end, left, right, name } of statements) {
    if (end) {
      scopes.pop();
      continue;
    }
    for (const v of [left, right]) {
      if (v && !digit(v) && !scopes.some((scope) => scope.has(v))) {
        seeds.add(v);
      }
    }
    if (name) {
      scopes.at(-1).add(name);
    }
    if (control) {
      scopes.push(new Set());
    }
  }
  return seeds;
}

function stackProgram({ statements, names }, id) {
  const lang = assembly[id] ? cpu(names, id) : managed(names, id);
  const { header, footer, prefix = '' } = lang;
  const rows = [];
  const emit = (...lines) =>
    rows.push(
      ...lines.map((line) => (id === 'cil' ? '        ' : '    ') + line)
    );
  emit(...lang.init);
  if (id === 'jvm') {
    for (const key of conditionalLocals(statements)) {
      emit(...lang.input('0'), ...lang.save(key));
    }
  }
  for (const {
    control,
    end,
    index,
    left,
    op,
    right,
    name,
    output,
  } of statements) {
    const loop = control === 'while';
    const start = `${prefix}test${index}`;
    const stop = `${prefix}done${index}`;
    if (end) {
      if (loop) {
        emit(`${lang.jump} ${start}`);
      }
      rows.push(`${stop}:`);
      continue;
    }
    if (loop) {
      rows.push(`${start}:`);
    }
    emit(...lang.input(left));
    if (op) {
      emit(...lang.input(right), ...(lang.operands ?? []));
    }
    if (control) {
      if (lang.compare) {
        emit(lang.compare);
      }
      emit(`${lang.branch(exit[op])} ${stop}`);
    } else if (output) {
      emit(...lang.print);
    } else {
      if (op) {
        emit(...lang.binary(arithmetic[op]));
      }
      emit(...lang.save(name));
    }
  }
  return `${header + rows.join('\n')}\n${footer}`;
}

function llvm({ statements, names }) {
  const rows = [halves.sources.llvm.split('  %remaining.addr')[0].trimEnd()];
  const emit = (value) => rows.push(`  ${value}`);
  let next = 0;
  function atom(v) {
    if (digit(v)) {
      return v;
    }
    const r = `%v${next++}`;
    emit(`${r} = load i64, ptr %${v}.addr`);
    return r;
  }
  for (const n of names) {
    emit(`%${n}.addr = alloca i64`);
  }
  for (const {
    control,
    end,
    index,
    left,
    op,
    right,
    name,
    output,
  } of statements) {
    const loop = control === 'while';
    const test = `test${index}`;
    const done = `done${index}`;
    if (end) {
      emit(`br label %${loop ? test : done}`);
      rows.push(`${done}:`);
      continue;
    }
    if (loop) {
      emit(`br label %${test}`);
      rows.push(`${test}:`);
    }
    let value = atom(left);
    if (control) {
      const predicate = {
        '==': 'ne',
        '!=': 'eq',
        '<': 'sge',
        '<=': 'sgt',
        '>': 'sle',
      }[op];
      emit(`%check${index} = icmp ${predicate} i64 ${value}, ${atom(right)}`);
      emit(`br i1 %check${index}, label %${done}, label %next.${index}`);
      rows.push(`next.${index}:`);
    } else if (output) {
      emit(`call i32 (ptr, ...) @printf(ptr @number_line, i64 ${value})`);
    } else {
      if (op) {
        const code = { '%': 'srem', '//': 'sdiv' }[op] ?? arithmetic[op];
        emit(`%result${index} = ${code} i64 ${value}, ${atom(right)}`);
        value = `%result${index}`;
      }
      emit(`store i64 ${value}, ptr %${name}.addr`);
    }
  }
  return [...rows, '  ret i32 0', '}', ''].join('\n');
}

export function machineSources(
  program,
  sqlTemporaries = [],
  narrowRocqState = false
) {
  const sources = {
    llvm: llvm(program),
    rocq: rocq(fixtureLocals(program, 'rocq'), narrowRocqState),
    sql: sqlite(program, sqlTemporaries),
  };
  for (const id of ['arm64', 'gas', 'nasm', 'jvm', 'cil']) {
    sources[id] = stackProgram(program, id);
  }
  return sources;
}

// Pass a single tuple through each loop and conditional, so a name
// initialized inside a branch has the same scope as in the other fixtures.
function rocqValue({ left, op, right }) {
  if (!op) {
    return left;
  }
  if (op === '//') {
    return `Z.quot ${left} ${right}`;
  }
  if (op === '%') {
    return `Z.rem ${left} ${right}`;
  }
  if (op === '!=') {
    return `negb (${left} =? ${right})`;
  }
  const symbol = { '==': '=?', '<': '<?', '<=': '<=?', '>': '>?' }[op] ?? op;
  return `${left} ${symbol} ${right}`;
}

// Deeply nested matches over the full frame can dominate Rocq elaboration.
// Thread only variables assigned in the block, including nested assignments.
function changedNames(statements) {
  const blocks = new Map();
  const active = [];
  for (const { control, end, index, name } of statements) {
    if (end) {
      active.pop();
    } else if (control) {
      const changed = new Set();
      blocks.set(index, changed);
      active.push(changed);
    } else if (name) {
      for (const changed of active) {
        changed.add(name);
      }
    }
  }
  return blocks;
}

function rocqFrame(frame, narrow) {
  const tuple = !narrow || frame.length > 1;
  const state = tuple ? `(${frame.join(', ')})` : (frame[0] ?? 'tt');
  const pattern = tuple ? `'${state}` : (frame[0] ?? '_');
  const binder = frame.length ? `${pattern} <- ` : '';
  return { state, pattern, binder };
}

function rocq({ statements, names }, narrow) {
  const changes = narrow && changedNames(statements);
  const rows = [
    halves.sources.rocq.split('  let remaining')[0].trimEnd(),
    ...names.map((n) => `  let ${n} : Z := 0 in`),
  ];
  for (const stmt of statements) {
    const { depth, control, output, name, end } = stmt;
    const indent = '  '.repeat(depth + 1);
    const value = rocqValue(stmt);
    const frame = control && narrow ? [...changes.get(stmt.index)] : names;
    const { state, pattern, binder } = rocqFrame(frame, narrow);
    if (end) {
      rows.push(`${indent}  pure ${state}`);
      rows.push(
        control === 'if'
          ? `${indent}else pure ${state}) ;;`
          : `${indent}) ${state} ;;`
      );
    } else if (control === 'while') {
      rows.push(
        `${indent}${binder}loop_while (fun ${pattern} => ${value}) (fun ${pattern} =>`
      );
    } else if (control) {
      rows.push(`${indent}${binder}(if ${value} then`);
    } else if (output) {
      rows.push(`${indent}print_line (show ${value}) ;;`);
    } else {
      rows.push(`${indent}let ${name} := ${value} in`);
    }
  }
  return [...rows, '  pure tt).', 'Eval vm_compute in run main.', ''].join(
    '\n'
  );
}

// A recursive SELECT for every Python statement. The program counter
// follows Python indentation. The row number orders the print operations.
// All divisors and dividends of these independent solutions are nonnegative.
// SQL carries a single column per name across the whole run. Give locals
// shared by separate blocks a common declaration before either first use.
function sharedColumns(statements) {
  const active = new Map();
  const expired = new Set();
  const shared = new Set();
  for (const { name, end, depth } of statements) {
    if (end) {
      for (const [key, level] of active) {
        if (level > depth) {
          expired.add(key);
          active.delete(key);
        }
      }
    } else if (name && !active.has(name)) {
      if (expired.has(name)) {
        shared.add(name);
      }
      active.set(name, depth);
    }
  }
  return [...shared].map((name) => ({ name, left: '0' }));
}

// A designated temporary in the independent Python program stands
// for an intermediate expression. SQLite can evaluate it in the same row
// as its only use. Require adjacent assignments and reject stale reads,
// skipped uses and captures across a branch or loop boundary.
function sqliteExpressions(statements, temporaries) {
  const temporary = (key) => temporaries.includes(key);
  const result = [];
  let pending;
  for (const item of statements) {
    const uses = [item.left, item.right].filter(temporary);
    const binds = temporary(item.name);
    if (pending || uses.length) {
      if (
        !pending ||
        !item.name ||
        uses.length !== 1 ||
        uses[0] !== pending.name
      ) {
        throw new Error('Expected one immediate use of a temporary');
      }
    }
    const row = { ...item, temporary: pending };
    pending = binds ? row : undefined;
    if (!binds) {
      result.push(row);
    }
  }
  if (pending) {
    throw new Error('Unused temporary');
  }
  return result;
}

function sqlite(program, temporaries) {
  const statements = temporaries.length
    ? sqliteExpressions(program.statements, temporaries)
    : program.statements;
  const locals = program.names.filter((key) => !temporaries.includes(key));
  const lines = sharedColumns(statements);
  const names = [...new Set([...lines.map(({ name }) => name), ...locals])];
  const variable = (n) => `v_${n}`;
  function expression({ left, op, right, temporary }) {
    const atom = (v) =>
      temporary && v === temporary.name
        ? expression(temporary)
        : digit(v)
          ? v
          : variable(v);
    return op
      ? `(${atom(left)} ${{ '==': '=', '//': '/' }[op] ?? op} ${atom(right)})`
      : atom(left);
  }
  const columns = names.map(variable);
  const rows = [
    `WITH RECURSIVE ut_run(ut_tick, ut_pc, ut_row, ${columns.join(', ')}) AS (`,
    `  VALUES (0, 0, NULL${', 0'.repeat(names.length)})`,
  ];
  const branch = new Map();
  for (const item of statements) {
    if (item.end) {
      const start = branch.get(item.index);
      if (item.control === 'while') {
        lines.push({ back: start });
      }
      lines[start].exit = lines.length;
    } else {
      if (item.control) {
        branch.set(item.index, lines.length);
      }
      lines.push({ ...item });
    }
  }
  for (const [index, row] of lines.entries()) {
    const { name, output, back, exit: stop } = row;
    const expr = expression(row);
    const next =
      stop === undefined
        ? (back ?? index + 1)
        : `CASE WHEN ${expr} THEN ${index + 1} ELSE ${stop} END`;
    const updates = names.map((n) => (n === name ? expr : variable(n)));
    rows.push(
      '  UNION ALL',
      `  SELECT ut_tick + 1, ${next}, ${output ? expr : 'NULL'}, ${updates.join(', ')}`,
      `  FROM ut_run WHERE ut_pc = ${index}`
    );
  }
  return [
    ...rows,
    ')',
    'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick;',
    '',
  ].join('\n');
}
