// Read x86-64 (AT&T syntax) and AArch64 assembly in GNU as back into the
// stack machine code described in lowering.js. The readers match the
// instruction sequences that machine-assembly.js writes.

import {
  registers as gasArguments,
  stackParameters,
} from './machine-stack-arguments.js';
import { pushComment } from '../translation/source-origins.js';
import { linesOrigin } from './machine-source.js';

import { utf8 } from './machine-shared.js';
import {
  decodeBytes,
  exact,
  integer,
  leadingComments,
  program,
  readError,
  readInstructions,
  relationsByJump,
  resolveResults,
  sourceLines,
} from './machine-reader-shared.js';

import {
  nativeCStrings,
  nativeErrorTextRules,
  nativeIoEntry,
  nativeIoRules,
} from './machine-native-io.js';

import {
  armRealCondition,
  floatingArithmetic,
  nativeRealSource,
  parseRealBits,
  readMachineTypes,
  realBranchRules,
  x86RealJump,
} from './machine-reals.js';

const gasRelations = relationsByJump({
  equal: 'je',
  notEqual: 'jne',
  less: 'jl',
  lessOrEqual: 'jle',
  greater: 'jg',
  greaterOrEqual: 'jge',
});
const armRelations = relationsByJump({
  equal: 'eq',
  notEqual: 'ne',
  less: 'lt',
  lessOrEqual: 'le',
  greater: 'gt',
  greaterOrEqual: 'ge',
});
const gasArithmetic = [
  [['addq %rcx, %rax'], 'add'],
  [['subq %rcx, %rax'], 'subtract'],
  [['imulq %rcx, %rax'], 'multiply'],
  [['cqto', 'idivq %rcx', 'movq %rdx, %rax'], 'remainder'],
  [['cqto', 'idivq %rcx'], 'divide'],
];
const armArithmetic = [
  [['add x0, x0, x1'], 'add'],
  [['sub x0, x0, x1'], 'subtract'],
  [['mul x0, x0, x1'], 'multiply'],
  [['sdiv x2, x0, x1', 'msub x0, x2, x1, x0'], 'remainder'],
  [['sdiv x0, x0, x1'], 'divide'],
];
const armPush = exact('str x0, [sp, #-16]!');
const armPop = (register) => exact(`ldr ${register}, [sp], #16`);
const armSaveFrame = 'stp x29, x30, [sp, #-16]!';
const armRestoreFrame = 'ldp x29, x30, [sp], #16';
const armSetFrame = 'mov x29, sp';
const armZeroStatus = /^mov [wx]0, #0$/;
const armEpilogue = [
  exact('mov sp, x29'),
  /^add sp, sp, #\d+$/,
  exact(armRestoreFrame),
  exact('ret'),
];

// The bytes of a ".asciz" string, with its escapes undone.
function asciizBytes(literal) {
  const bytes = [];
  const characters = [...literal];
  for (let index = 0; index < characters.length; index += 1) {
    const character = characters[index];
    if (character !== '\\') {
      bytes.push(...utf8(character));
      continue;
    }
    const octal = characters.slice(index + 1, index + 4).join('');
    const digits = octal.match(/^[0-7]{1,3}/);
    if (digits) {
      bytes.push(parseInt(digits[0], 8));
      index += digits[0].length;
    } else {
      index += 1;
      bytes.push(
        ...utf8({ n: '\n', t: '\t' }[characters[index]] ?? characters[index])
      );
    }
  }
  return bytes;
}

function assemblyTexts(lines) {
  const texts = new Map();
  for (const line of lines) {
    const match = line.match(/^(text_\d+): \.asciz "(.*)"$/);
    if (match) {
      texts.set(match[1], decodeBytes(asciizBytes(match[2])));
    }
  }
  return texts;
}

function printAssemblyText(target, texts, [line, symbol]) {
  const value = texts.get(symbol);
  if (value === undefined) {
    throw readError(target, line, 'print_text requires a defined UTF-8 string');
  }
  return [['print-text', value]];
}

// The functions of a file: ".type name, @function" (or %function), the label
// and the lines up to ".size name".
function assemblyFunctions(lines, prefix, target) {
  const items = [];
  let pending = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const header = line.match(/^\.type (\w+), [@%]function$/);
    if (line.startsWith(prefix)) {
      pushComment(
        pending,
        line.slice(prefix.length).replace(/^ /, ''),
        linesOrigin(lines, index)
      );
    } else if (header) {
      if (lines[index + 1] !== `${header[1]}:`) {
        throw readError(target, line, 'no label for the function');
      }
      const end = lines.findIndex(
        (item, at) => at > index && item.startsWith(`.size ${header[1]},`)
      );
      if (end < 0) {
        throw readError(target, line, 'no .size for the function');
      }
      items.push({
        name: header[1],
        comments: pending,
        body: lines.slice(index + 2, end),
      });
      pending = [];
      index = end;
    } else if (line) {
      pending = [];
    }
  }
  return items;
}

// The stack slots are the ".set name.slot, offset" lines at the top of a
// function, in slot order; a symbol is the function name, a dot and the slot.
function readSlots(name, body, target) {
  const slots = new Map();
  let index = 0;
  while (body[index]?.startsWith('.set ')) {
    const match = body[index].match(/^\.set ([\w.]+), -?\d+$/);
    if (!match || !match[1].startsWith(`${name}.`)) {
      throw readError(target, body[index], 'expected a stack slot');
    }
    slots.set(match[1], slots.size);
    index += 1;
  }
  return { slots, index };
}

function slotLookup(slots) {
  return (symbol) => {
    if (!slots.has(symbol)) {
      throw new Error(`Unknown stack slot "${symbol}"`);
    }
    return slots.get(symbol);
  };
}

function finishFunction(parts) {
  const { name, comments, slots, parameterCount, raw, target, marker, types } =
    parts;
  const code = resolveResults(raw, target, marker);
  return {
    name,
    parameterCount,
    ...types,
    slotNames: [...slots.keys()].map((symbol) => symbol.slice(name.length + 1)),
    returns: code.some(([operation]) => operation === 'return'),
    comments,
    code,
  };
}

// ---------------------------------------------------------------------------
// x86-64 in GNU as, AT&T syntax
// ---------------------------------------------------------------------------

function gasRealRules(label) {
  return [
    [
      [/^movabsq \$(0x[0-9a-f]+), %rax$/i, exact('pushq %rax')],
      ([, bits]) => [['push-real', parseRealBits(bits)]],
    ],
    [
      [
        ...[
          'popq %rax',
          'cvtsi2sdq %rax, %xmm0',
          'movq %xmm0, %rax',
          'pushq %rax',
        ].map(exact),
      ],
      () => [['to-real']],
    ],
    [
      [
        ...[
          'popq %rcx',
          'popq %rax',
          'movq %rax, %xmm0',
          'movq %rcx, %xmm1',
        ].map(exact),
        /^(add|sub|mul|div)sd %xmm1, %xmm0$/,
        exact('movq %xmm0, %rax'),
        exact('pushq %rax'),
      ],
      (...matches) => [['real-arithmetic', floatingArithmetic[matches[4][1]]]],
    ],
    [
      [
        ...[
          'popq %rcx',
          'popq %rax',
          'movq %rax, %xmm0',
          'movq %rcx, %xmm1',
          'movq %rsp, %r11',
          'andq $-16, %rsp',
          'pushq %r11',
          'subq $8, %rsp',
          'call ut_real_remainder',
          'movq 8(%rsp), %rsp',
          'movq %xmm0, %rax',
          'pushq %rax',
        ].map(exact),
      ],
      () => [['real-arithmetic', 'remainder']],
    ],
    [[exact('btcq $63, (%rsp)')], () => [['real-negate']]],
    [
      [...['popq %rax', 'movq %rax, %xmm0', 'call ut_print_real'].map(exact)],
      () => [['print-real']],
    ],
    ...realBranchRules(
      [
        'popq %rcx',
        'popq %rax',
        'movq %rax, %xmm0',
        'movq %rcx, %xmm1',
        'ucomisd %xmm1, %xmm0',
      ],
      (relation, when) => x86RealJump(relation, '', when, true).slice(0, -1),
      new RegExp(`^jnz ${label}$`)
    ),
  ];
}

function readOnlyData(lines, comment) {
  const texts = new Map();
  const label = /^([$.A-Za-z_][$.\w]*):$/;
  const declaration =
    /^(?:([$.A-Za-z_][$.\w]*): )?\.(?:asciz|string) "((?:[^"\\]|\\(?:[0-3][0-7]{2}|[nt"\\]))*)"$/;
  let reading = false;
  let pending;
  for (const line of lines) {
    if (line === '.section .rodata') {
      reading = true;
      pending = undefined;
    } else if (reading && line && !line.startsWith(comment)) {
      const found = line.match(declaration);
      const symbol = found?.[1] ?? pending;
      if (!found || !symbol) {
        pending = line.match(label)?.[1];
        reading = pending !== undefined;
        continue;
      }
      pending = undefined;
      texts.set(symbol, [...asciizBytes(found[2]), 0]);
    }
  }
  return texts;
}

function gasRules(name, { texts, putsTexts, errorRules }, slot) {
  const label = `\\.L${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_(\\w+)`;
  const callRule = (count) => [
    [
      ...gasArguments
        .slice(0, count)
        .reverse()
        .map((register) => exact(`popq %${register}`)),
      /^call (\w+)$/,
    ],
    (...matches) => {
      const callee = matches.at(-1)[1];
      if (['print_integer', 'print_text', 'print_newline'].includes(callee)) {
        return count === 1 && callee === 'print_integer'
          ? [['print-integer']]
          : null;
      }
      return [['call', callee, count]];
    },
  ];
  const memory = /^pushq ([\w.]+)\(%rbp\)$/;
  return [
    ...errorRules,
    ...nativeIoRules('gas', texts),
    ...gasRealRules(label),
    [[/^# ?(.*)$/], ([, text]) => [['comment', text]]],
    [[/^pushq \$(-?\d+)$/], ([, value]) => [['push', integer(value)]]],
    [
      [/^movabsq \$(-?\d+), %rax$/, exact('pushq %rax')],
      ([, value]) => [['push', integer(value)]],
    ],
    [[memory], ([, symbol]) => [['load', slot(symbol)]]],
    [
      [exact('popq %rax'), /^movq %rax, ([\w.]+)\(%rbp\)$/],
      (_, [, symbol]) => [['store', slot(symbol)]],
    ],
    [[exact('popq %rax'), exact('leave'), exact('ret')], () => [['return']]],
    [
      [
        exact('popq %rsi'),
        exact('popq %rdi'),
        exact('call new_array'),
        exact('pushq %rax'),
      ],
      () => [['new-array']],
    ],
    [[exact('pushq (%rsp)')], () => [['dup']]],
    [
      [exact('popq %rcx'), exact('popq %rax'), exact('pushq (%rax,%rcx,8)')],
      () => [['element-index'], ['load-element']],
    ],
    [
      [
        exact('popq %rdx'),
        exact('popq %rcx'),
        exact('popq %rax'),
        exact('movq %rdx, (%rax,%rcx,8)'),
      ],
      () => [['store-element']],
    ],
    [[exact('popq %rax'), exact('pushq -8(%rax)')], () => [['array-length']]],
    [[exact('addq $8, %rsp')], () => [['pop']]],
    ...gasArithmetic.map(([lines, operation]) => [
      [
        exact('popq %rcx'),
        exact('popq %rax'),
        ...lines.map(exact),
        exact('pushq %rax'),
      ],
      () => [['arithmetic', operation]],
    ]),
    [
      [
        exact('popq %rcx'),
        exact('popq %rax'),
        exact('cmpq %rcx, %rax'),
        new RegExp(`^(j\\w+) ${label}$`),
      ],
      (_, __, ___, [, jump, target]) =>
        gasRelations[jump]
          ? [['compare-jump', gasRelations[jump], target]]
          : null,
    ],
    [[exact('negq (%rsp)')], () => [['negate']]],
    [[new RegExp(`^${label}:$`)], ([, target]) => [['label', target]]],
    [[new RegExp(`^jmp ${label}$`)], ([, target]) => [['jump', target]]],
    [
      [/^leaq ([$.A-Za-z_][$.\w]*)\(%rip\), %rdi$/, exact('call print_text')],
      (reference) => printAssemblyText('gas', texts, reference),
    ],
    [
      [/^leaq ([\w.$]+)\(%rip\), %rdi$/, exact('call puts@PLT')],
      ([line, symbol]) => {
        if (!putsTexts.has(symbol)) {
          throw readError(
            'gas',
            line,
            'puts requires a read-only UTF-8 string'
          );
        }
        return [['print-text', putsTexts.get(symbol)], ['print-newline']];
      },
    ],
    [[exact('call print_newline')], () => [['print-newline']]],
    [
      [exact('xorl %eax, %eax'), exact('leave'), exact('ret')],
      () => [['return-nothing']],
    ],
    [[exact('leave'), exact('ret')], () => [['return-nothing']]],
    ...[6, 5, 4, 3, 2, 1, 0].map(callRule),
    [[exact('pushq %rax')], () => [['result']]],
  ];
}

function readGasFunction({ name, comments, body }, constants) {
  const { slots, index: first } = readSlots(name, body, 'gas');
  const slot = slotLookup(slots);
  let index = first;
  for (const line of ['pushq %rbp', 'movq %rsp, %rbp']) {
    if (body[index] !== line) {
      throw readError('gas', body[index] ?? '', `expected ${line}`);
    }
    index += 1;
  }
  if (/^subq \$\d+, %rsp$/.test(body[index])) {
    index += 1;
  }
  let parameterCount = 0;
  while (
    parameterCount < gasArguments.length &&
    body[index]?.match(/^movq %(\w+), [\w.]+\(%rbp\)$/)?.[1] ===
      gasArguments[parameterCount]
  ) {
    parameterCount += 1;
    index += 1;
  }
  const added = stackParameters('gas', body, index, parameterCount, slots);
  parameterCount += added;
  index += 2 * added;
  if (name === 'main' && body[index] === nativeIoEntry('gas')) {
    index += 1;
  }
  const { lines: instructions, types } = readMachineTypes(body.slice(index));
  const raw = readInstructions(
    instructions,
    gasRules(name, constants, slot),
    'gas'
  );
  return finishFunction({
    name,
    comments,
    slots,
    parameterCount,
    raw,
    types,
    target: 'gas',
    marker: 'pushq %rax',
  });
}

export function readGas(source) {
  const lines = sourceLines(nativeRealSource(source, 'gas'));
  const { comments, rest } = leadingComments(lines, '#', /^\.globl main$/);
  const data = readOnlyData(lines, '#');
  const putsTexts = nativeCStrings(data);
  const constants = {
    texts: new Map([...putsTexts, ...assemblyTexts(rest)]),
    putsTexts,
    errorRules: nativeErrorTextRules('gas', data, lines),
  };
  return program(
    comments,
    assemblyFunctions(rest, '#', 'gas').map((item) =>
      readGasFunction(item, constants)
    )
  );
}

// ---------------------------------------------------------------------------
// AArch64 in GNU as
// ---------------------------------------------------------------------------

function armPrintTextRule(texts) {
  return [
    [
      /^adrp x0, ([$.A-Za-z_][$.\w]*)$/,
      /^add x0, x0, :lo12:([$.A-Za-z_][$.\w]*)$/,
      exact('bl print_text'),
    ],
    (page, [line, offset]) => {
      if (page[1] !== offset) {
        throw readError(
          'arm64',
          line,
          'expected the same text symbol in both relocations'
        );
      }
      return printAssemblyText('arm64', texts, page);
    },
  ];
}

function armRules(name, { texts, errorRules }, slot) {
  const label = `\\.L${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}_(\\w+)`;
  const callRule = (count) => [
    [
      ...Array.from({ length: count }, (_, index) =>
        armPop(`x${count - 1 - index}`)
      ),
      /^bl (\w+)$/,
    ],
    (...matches) => {
      const callee = matches.at(-1)[1];
      if (['print_integer', 'print_text', 'print_newline'].includes(callee)) {
        return count === 1 && callee === 'print_integer'
          ? [['print-integer']]
          : null;
      }
      return [['call', callee, count]];
    },
  ];
  const operands = [
    armPop('x1'),
    armPop('x0'),
    exact('fmov d0, x0'),
    exact('fmov d1, x1'),
  ];
  return [
    ...errorRules,
    ...nativeIoRules('arm64', texts),
    [
      [/^ldr x0, =(0x[0-9a-f]+)$/i, armPush],
      ([, bits]) => [['push-real', parseRealBits(bits)]],
    ],
    [
      [armPop('x0'), exact('scvtf d0, x0'), exact('fmov x0, d0'), armPush],
      () => [['to-real']],
    ],
    [
      [
        ...operands,
        /^f(add|sub|mul|div) d0, d0, d1$/,
        exact('fmov x0, d0'),
        armPush,
      ],
      (...matches) => [['real-arithmetic', floatingArithmetic[matches[4][1]]]],
    ],
    [
      [
        ...operands,
        exact('bl ut_real_remainder'),
        exact('fmov x0, d0'),
        armPush,
      ],
      () => [['real-arithmetic', 'remainder']],
    ],
    [
      [...['ldr d0, [sp]', 'fneg d0, d0', 'str d0, [sp]'].map(exact)],
      () => [['real-negate']],
    ],
    [[armPop('d0'), exact('bl ut_print_real')], () => [['print-real']]],
    ...[true, false].flatMap((when) =>
      Object.keys(armRelations).map((condition) => {
        const relation = armRelations[condition];
        return [
          [
            ...operands,
            exact('fcmp d0, d1'),
            new RegExp(`^b\\.${armRealCondition(relation, when)} ${label}$`),
          ],
          (...matches) => [
            ['compare-real-jump', relation, matches.at(-1)[1], when],
          ],
        ];
      })
    ),
    [[/^\/\/ ?(.*)$/], ([, text]) => [['comment', text]]],
    [
      [/^(?:mov x0, #|ldr x0, =)(-?\d+)$/, armPush],
      ([, value]) => [['push', integer(value)]],
    ],
    [
      [/^ldr x0, \[x29, #([\w.]+)\]$/, armPush],
      ([, symbol]) => [['load', slot(symbol)]],
    ],
    [
      [armPop('x0'), /^str x0, \[x29, #([\w.]+)\]$/],
      (_, [, symbol]) => [['store', slot(symbol)]],
    ],
    [[armPop('x0'), ...armEpilogue], () => [['return']]],
    [[exact('mov x0, #0'), ...armEpilogue], () => [['return-nothing']]],
    [armEpilogue, () => [['return-nothing']]],
    [
      [armPop('x1'), armPop('x0'), exact('bl new_array'), armPush],
      () => [['new-array']],
    ],
    [[exact('ldr x0, [sp]'), armPush], () => [['dup']]],
    [
      [armPop('x1'), armPop('x0'), exact('ldr x0, [x0, x1, lsl #3]'), armPush],
      () => [['element-index'], ['load-element']],
    ],
    [
      [
        armPop('x2'),
        armPop('x1'),
        armPop('x0'),
        exact('str x2, [x0, x1, lsl #3]'),
      ],
      () => [['store-element']],
    ],
    [
      [armPop('x0'), exact('ldr x0, [x0, #-8]'), armPush],
      () => [['array-length']],
    ],
    [[exact('add sp, sp, #16')], () => [['pop']]],
    ...armArithmetic.map(([lines, operation]) => [
      [armPop('x1'), armPop('x0'), ...lines.map(exact), armPush],
      () => [['arithmetic', operation]],
    ]),
    [
      [
        armPop('x1'),
        armPop('x0'),
        exact('cmp x0, x1'),
        new RegExp(`^b\\.(\\w+) ${label}$`),
      ],
      (_, __, ___, [, condition, target]) =>
        armRelations[condition]
          ? [['compare-jump', armRelations[condition], target]]
          : null,
    ],
    [
      [exact('ldr x0, [sp]'), exact('neg x0, x0'), exact('str x0, [sp]')],
      () => [['negate']],
    ],
    [[new RegExp(`^${label}:$`)], ([, target]) => [['label', target]]],
    [[new RegExp(`^b ${label}$`)], ([, target]) => [['jump', target]]],
    armPrintTextRule(texts),
    [[exact('bl print_newline')], () => [['print-newline']]],
    ...[8, 7, 6, 5, 4, 3, 2, 1, 0].map(callRule),
    [[armPush], () => [['result']]],
  ];
}

function readArm64Main(body, framed, { putsTexts, errorRules }) {
  const returnPatterns = [armZeroStatus, exact('ret')];
  if (framed) {
    returnPatterns.splice(1, 0, exact(armRestoreFrame));
  }
  const instructions = body.slice(framed ? 2 : 0);
  const code = readInstructions(
    instructions,
    [
      ...(framed ? errorRules : []),
      [[/^\/\/ ?(.*)$/], ([, text]) => [['comment', text]]],
      [returnPatterns, () => [['return-nothing']]],
      [
        [
          /^adrp x0, ([.A-Za-z_$][.\w$]*)$/,
          /^add x0, x0, :lo12:([.A-Za-z_$][.\w$]*)$/,
          exact('bl puts'),
        ],
        ([line, page], [, offset]) => {
          if (!framed || page !== offset || !putsTexts.has(page)) {
            throw readError(
              'arm64',
              line,
              'puts requires a saved frame and matching read-only UTF-8 address'
            );
          }
          return [['print-text', putsTexts.get(page)], ['print-newline']];
        },
      ],
    ],
    'arm64'
  );
  if (code.at(-1)?.[0] !== 'return-nothing') {
    throw readError('arm64', body.at(-1), 'expected a zero-status return');
  }
  if (code.slice(0, -1).some(([operation]) => operation === 'return-nothing')) {
    throw readError(
      'arm64',
      body.at(-1),
      'multiple returns in a straight-line main'
    );
  }
  return code;
}

function readArm64Function({ name, comments, body }, constants) {
  const { slots, index: first } = readSlots(name, body, 'arm64');
  const framed = body[0] === armSaveFrame && body[1] === armSetFrame;
  if (name === 'main' && (framed || armZeroStatus.test(body[0] ?? ''))) {
    return finishFunction({
      name,
      comments,
      slots,
      parameterCount: 0,
      raw: readArm64Main(body, framed, constants),
      target: 'arm64',
    });
  }
  const slot = slotLookup(slots);
  let index = first;
  for (const pattern of [
    exact(armSaveFrame),
    /^sub sp, sp, #\d+$/,
    exact(armSetFrame),
  ]) {
    if (!pattern.test(body[index] ?? '')) {
      throw readError('arm64', body[index] ?? '', `expected ${pattern}`);
    }
    index += 1;
  }
  let parameterCount = 0;
  while (
    body[index]?.match(/^str x(\d+), \[x29, #[\w.]+\]$/)?.[1] ===
    String(parameterCount)
  ) {
    parameterCount += 1;
    index += 1;
  }
  const added = stackParameters('arm64', body, index, parameterCount, slots);
  parameterCount += added;
  index += 2 * added;
  if (name === 'main' && body[index] === nativeIoEntry('arm64')) {
    index += 1;
  }
  const { lines: instructions, types } = readMachineTypes(body.slice(index));
  const raw = readInstructions(
    instructions,
    armRules(name, constants, slot),
    'arm64'
  );
  return finishFunction({
    name,
    comments,
    slots,
    parameterCount,
    raw,
    types,
    target: 'arm64',
    marker: 'str x0, [sp, #-16]!',
  });
}

export function readArm64(source) {
  const lines = sourceLines(nativeRealSource(source, 'arm64'));
  const { comments, rest } = leadingComments(lines, '//', /^\.global main$/);
  const data = readOnlyData(lines, '//');
  const readOnlyTexts = nativeCStrings(data);
  const texts = new Map([...readOnlyTexts, ...assemblyTexts(rest)]);
  const shadowsPuts = lines.some((line) =>
    /^(?:puts\s*[:=]|\.(?:set|equ|equiv|eqv|weakref|comm|lcomm)\s+puts\s*,)/.test(
      line
    )
  );
  const constants = {
    texts,
    putsTexts: shadowsPuts ? new Map() : readOnlyTexts,
    errorRules: nativeErrorTextRules('arm64', data, lines),
  };
  return program(
    comments,
    assemblyFunctions(rest, '//', 'arm64').map((item) =>
      readArm64Function(item, constants)
    )
  );
}
