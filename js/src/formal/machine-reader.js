// Read x86-64 assembly (NASM), CIL (ILAsm) and JVM bytecode (Jasmin) back
// into the stack machine code described in lowering.js; the GNU as, ARM64,
// LLVM IR and WebAssembly text readers live in modules of their own. Each
// reader matches the instruction sequences that its writer produces, so any
// program the translator lowered (or a hand-written program in the same
// style) can be lifted into the meta language again.
//
// A reader returns { comments, functions, main }. Every function has
// { name, parameterCount, slotNames, returns, comments, code }.

import {
  registers as argumentRegisters,
  stackParameters,
} from './machine-stack-arguments.js';
import { linesOrigin } from './machine-source.js';

import {
  cilExit,
  jvmExit,
  jasminVariable,
  jvmParameterLayout,
} from './machine.js';
import { utf8 } from './machine-shared.js';
import { readArm64, readGas } from './machine-reader-assembly.js';
import { readLlvm } from './machine-reader-llvm.js';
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
import { readWat } from './machine-reader-wasm.js';
import { mapOrigins, pushComment } from '../translation/source-origins.js';

import {
  nativeCStrings,
  nativeErrorTextRules,
  nativeIoEntry,
  nativeIoRules,
} from './machine-native-io.js';
import {
  cilErrorStream,
  cilWriteError,
  managedHostEntry,
  managedHostRules,
} from './machine-managed-io.js';

import {
  floatingArithmetic,
  nativeRealSource,
  parseRealBits,
  readMachineTypes,
  realBranchRules,
  x86RealJump,
} from './machine-reals.js';

const cilMetaType = (type) =>
  ({
    float64: 'real',
    'float64[]': 'array<real>',
    'int64[]': 'array',
  })[type] ?? 'integer';
const jvmMetaType = (type) =>
  ({ D: 'real', '[D': 'array<real>', '[J': 'array' })[type] ?? 'integer';

const nasmRelations = relationsByJump({
  equal: 'je',
  notEqual: 'jne',
  less: 'jl',
  lessOrEqual: 'jle',
  greater: 'jg',
  greaterOrEqual: 'jge',
});
const cilRelations = relationsByJump({
  equal: 'beq',
  notEqual: 'bne.un',
  less: 'blt',
  lessOrEqual: 'ble',
  greater: 'bgt',
  greaterOrEqual: 'bge',
});
const jvmRelations = relationsByJump({
  equal: 'ifeq',
  notEqual: 'ifne',
  less: 'iflt',
  lessOrEqual: 'ifle',
  greater: 'ifgt',
  greaterOrEqual: 'ifge',
});
const cilArithmetic = {
  add: 'add',
  sub: 'subtract',
  mul: 'multiply',
  div: 'divide',
  rem: 'remainder',
};
const jvmArithmetic = {
  ladd: 'add',
  lsub: 'subtract',
  lmul: 'multiply',
  ldiv: 'divide',
  lrem: 'remainder',
};
const nasmArithmetic = [
  [['add rax, rcx'], 'add'],
  [['sub rax, rcx'], 'subtract'],
  [['imul rax, rcx'], 'multiply'],
  [['cqo', 'idiv rcx', 'mov rax, rdx'], 'remainder'],
  [['cqo', 'idiv rcx'], 'divide'],
];

// ---------------------------------------------------------------------------
// x86-64 NASM
// ---------------------------------------------------------------------------

function nasmTexts(lines) {
  const texts = new Map();
  for (const line of lines) {
    const match = line.match(/^(text_\d+): db (.*), 0$/);
    if (!match) {
      continue;
    }
    const bytes = [];
    for (const part of match[2].match(/"[^"]*"|\d+/g)) {
      if (part.startsWith('"')) {
        bytes.push(...[...part.slice(1, -1)].map((c) => c.charCodeAt(0)));
      } else {
        bytes.push(Number(part));
      }
    }
    texts.set(match[1], decodeBytes(bytes));
  }
  return texts;
}

// Match only byte fields whose exact bytes are known without assembling or
// evaluating directives. Backslashes are literal within single- and
// double-quoted strings.
function nasmReadOnlyData(lines) {
  const field = /"[^"]*"|'[^']*'|0x[\dA-Fa-f]+|[0-9]+/.source;
  const declaration = new RegExp(
    `^([A-Za-z_][\\w.$]*): db ((?:${field})(?:\\s*,\\s*(?:${field}))*)$`
  );
  const fields = new RegExp(field, 'g');
  const data = new Map();
  let readOnly = false;
  for (const line of lines) {
    if (line.startsWith('section ')) {
      readOnly = line === 'section .rodata';
    }
    const found = readOnly && line.match(declaration);
    if (!found) {
      continue;
    }
    const [, name, fieldsText] = found;
    const bytes = [];
    for (const [part] of fieldsText.matchAll(fields)) {
      if (part.startsWith('"') || part.startsWith("'")) {
        for (const byte of utf8(part.slice(1, -1))) {
          bytes.push(byte);
        }
      } else {
        bytes.push(Number(part));
      }
    }
    if (bytes.every((byte) => byte <= 255)) {
      data.set(name, bytes);
    }
  }
  return data;
}

const nasmMainReturn = [exact('xor eax, eax'), exact('leave'), exact('ret')];

function readPlainNasmMain(comments, body, putsTexts, errorRules) {
  const [push, move, ...instructions] = body.filter(
    (line) => line && !line.startsWith(';')
  );
  if (push !== 'push rbp' || move !== 'mov rbp, rsp') {
    throw readError('nasm', push ?? '', 'expected a System V frame prologue');
  }
  const code = readInstructions(
    instructions,
    [
      ...errorRules,
      [
        [/^lea rdi, \[rel ([\w.$]+)\]$/, exact('call puts wrt ..plt')],
        ([line, symbol]) => {
          if (!putsTexts.has(symbol)) {
            throw readError(
              'nasm',
              line,
              'puts requires a read-only UTF-8 string'
            );
          }
          return [['print-text', putsTexts.get(symbol)], ['print-newline']];
        },
      ],
      [nasmMainReturn, () => [['return-nothing']]],
    ],
    'nasm'
  );
  if (
    !code.length ||
    code.findIndex(([operation]) => operation === 'return-nothing') !==
      code.length - 1
  ) {
    throw readError(
      'nasm',
      'main:',
      'expected a single successful return at the end of main'
    );
  }
  return {
    name: 'main',
    comments,
    code,
    parameterCount: 0,
    slotNames: [],
    returns: false,
  };
}

function nasmRules(texts, slots) {
  const slot = (name) => {
    if (!slots.has(name)) {
      throw new Error(`Unknown stack slot "${name}"`);
    }
    return slots.get(name);
  };
  const callRule = (count) => [
    [
      ...argumentRegisters
        .slice(0, count)
        .reverse()
        .map((register) => new RegExp(`^pop ${register}$`)),
      /^call (\w+)$/,
    ],
    (...matches) => {
      const name = matches.at(-1)[1];
      if (['print_integer', 'print_text', 'print_newline'].includes(name)) {
        return count === 1 && name === 'print_integer'
          ? [['print-integer']]
          : null;
      }
      return [['call', name, count]];
    },
  ];
  const operands = ['pop rcx', 'pop rax', 'movq xmm0, rax', 'movq xmm1, rcx'];
  const result = ['movq rax, xmm0', 'push rax'];
  return [
    ...nativeIoRules('nasm', texts),
    [
      [/^mov rax, (0x[0-9a-f]+)$/i, exact('push rax')],
      ([, bits]) => [['push-real', parseRealBits(bits)]],
    ],
    [
      [...['pop rax', 'cvtsi2sd xmm0, rax', ...result].map(exact)],
      () => [['to-real']],
    ],
    [
      [
        ...operands.map(exact),
        /^(add|sub|mul|div)sd xmm0, xmm1$/,
        ...result.map(exact),
      ],
      (...matches) => [['real-arithmetic', floatingArithmetic[matches[4][1]]]],
    ],
    [
      [
        ...operands
          .concat(
            [
              'mov r11, rsp',
              'and rsp, -16',
              'push r11',
              'sub rsp, 8',
              'call ut_real_remainder',
              'mov rsp, [rsp + 8]',
            ],
            result
          )
          .map(exact),
      ],
      () => [['real-arithmetic', 'remainder']],
    ],
    [[exact('btc qword [rsp], 63')], () => [['real-negate']]],
    [
      [...['pop rax', 'movq xmm0, rax', 'call ut_print_real'].map(exact)],
      () => [['print-real']],
    ],
    ...realBranchRules(
      [...operands, 'ucomisd xmm0, xmm1'],
      (relation, when) => x86RealJump(relation, '', when).slice(0, -1),
      /^jnz \.(\w+)$/
    ),
    [[/^; ?(.*)$/], ([, text]) => [['comment', text]]],
    [[/^push (-?\d+)$/], ([, value]) => [['push', integer(value)]]],
    [
      [/^mov rax, (-?\d+)$/, /^push rax$/],
      ([, value]) => [['push', integer(value)]],
    ],
    [[/^push %\$(\w+)$/], ([, name]) => [['load', slot(name)]]],
    [
      [/^pop rax$/, /^mov %\$(\w+), rax$/],
      (_, [, name]) => [['store', slot(name)]],
    ],
    [[/^pop rax$/, /^leave$/, /^ret$/], () => [['return']]],
    // Arrays: new_array(length, fill) and the elements after the address.
    [
      [/^pop rsi$/, /^pop rdi$/, /^call new_array$/, /^push rax$/],
      () => [['new-array']],
    ],
    [[/^push qword \[rsp\]$/], () => [['dup']]],
    [
      [/^pop rcx$/, /^pop rax$/, /^push qword \[rax \+ rcx \* 8\]$/],
      () => [['element-index'], ['load-element']],
    ],
    [
      [/^pop rdx$/, /^pop rcx$/, /^pop rax$/, /^mov \[rax \+ rcx \* 8\], rdx$/],
      () => [['store-element']],
    ],
    [[/^pop rax$/, /^push qword \[rax - 8\]$/], () => [['array-length']]],
    [[/^add rsp, 8$/], () => [['pop']]],
    ...nasmArithmetic.map(([lines, operation]) => [
      [
        /^pop rcx$/,
        /^pop rax$/,
        ...lines.map((line) => new RegExp(`^${line}$`)),
        /^push rax$/,
      ],
      () => [['arithmetic', operation]],
    ]),
    [
      [/^pop rcx$/, /^pop rax$/, /^cmp rax, rcx$/, /^(j\w+) \.(\w+)$/],
      (_, __, ___, [, jump, label]) =>
        nasmRelations[jump]
          ? [['compare-jump', nasmRelations[jump], label]]
          : null,
    ],
    [[/^neg qword \[rsp\]$/], () => [['negate']]],
    [[/^\.(\w+):$/], ([, label]) => [['label', label]]],
    [[/^jmp \.(\w+)$/], ([, label]) => [['jump', label]]],
    [
      [/^lea rdi, \[([A-Za-z_][\w.$]*)\]$/, /^call print_text$/],
      ([line, label]) => {
        const value = texts.get(label);
        if (value === undefined) {
          throw readError(
            'nasm',
            line,
            'print_text requires a defined UTF-8 string'
          );
        }
        return [['print-text', value]];
      },
    ],
    [[/^call print_newline$/], () => [['print-newline']]],
    [nasmMainReturn, () => [['return-nothing']]],
    [[/^leave$/, /^ret$/], () => [['return-nothing']]],
    ...[6, 5, 4, 3, 2, 1, 0].map(callRule),
    [
      [/^push rax$/],
      () =>
        // "call f" followed by "push rax" keeps the result of f.
        [['result']],
    ],
  ];
}

function readNasmProcedure(name, comments, lines, texts, errorRules) {
  const slots = new Map();
  let index = 0;
  const expect = (pattern) => {
    const match = lines[index]?.match(pattern);
    if (!match) {
      throw readError('nasm', lines[index] ?? '', `expected ${pattern}`);
    }
    index += 1;
    return match;
  };
  expect(/^%push \w+$/);
  while (lines[index]?.startsWith('%define')) {
    const [, slotName] = expect(/^%define %\$(\w+) qword \[rbp - \d+\]$/);
    slots.set(slotName, slots.size);
  }
  expect(/^push rbp$/);
  expect(/^mov rbp, rsp$/);
  if (/^sub rsp, \d+$/.test(lines[index])) {
    index += 1;
  }
  let parameterCount = 0;
  while (
    parameterCount < argumentRegisters.length &&
    lines[index]?.match(/^mov %\$\w+, (\w+)$/)?.[1] ===
      argumentRegisters[parameterCount]
  ) {
    parameterCount += 1;
    index += 1;
  }
  const added = stackParameters('nasm', lines, index, parameterCount, slots);
  parameterCount += added;
  index += 2 * added;
  if (name === 'main' && lines[index] === nativeIoEntry('nasm')) {
    index += 1;
  }
  const end = lines.lastIndexOf('%pop');
  const { lines: instructions, types } = readMachineTypes(
    lines.slice(index, end)
  );
  const raw = readInstructions(
    instructions,
    [...errorRules, ...nasmRules(texts, slots)],
    'nasm'
  );
  const code = resolveResults(raw, 'nasm', 'push rax');
  return {
    name,
    parameterCount,
    slotNames: [...slots.keys()],
    ...types,
    returns: code.some(([operation]) => operation === 'return'),
    comments,
    code,
  };
}

export function readNasm(source) {
  const lines = sourceLines(nativeRealSource(source, 'nasm'));
  const { comments, rest } = leadingComments(
    lines,
    ';',
    /^(?:default rel|global main|extern (?:puts|ut_host_print_error_text)|section \.(?:text|rodata))$/
  );
  const data = nasmReadOnlyData(lines);
  const cStrings = nativeCStrings(data);
  const putsTexts = lines.includes('extern puts') ? cStrings : new Map();
  const texts = new Map([...cStrings, ...nasmTexts(rest)]);
  const errorRules = nativeErrorTextRules('nasm', data, lines);
  const start = rest.indexOf('section .text');
  const text = rest.slice(start + 1);
  const items = [];
  let pending = [];
  let inText = start >= 0;
  const exportedMain = rest.includes('global main');
  for (let index = 0; index < text.length; index += 1) {
    const line = text[index];
    const label = line.match(/^(\w+):$/);
    if (line.startsWith('section ')) {
      inText = line === 'section .text';
    }
    if (line.startsWith(';')) {
      pushComment(pending, line.replace(/^; ?/, ''), linesOrigin(text, index));
    } else if (label && text[index + 1]?.startsWith('%push')) {
      const end = text.indexOf('%pop', index);
      if (end < 0) {
        throw readError('nasm', line, 'no %pop for the function');
      }
      items.push(
        readNasmProcedure(
          label[1],
          pending,
          text.slice(index + 1, end + 1),
          texts,
          errorRules
        )
      );
      pending = [];
      index = end;
    } else if (line === 'main:' && inText && exportedMain) {
      const end = text.findIndex(
        (entry, at) =>
          at > index && /^(?:section |[A-Za-z_][\w.$]*:)/.test(entry)
      );
      items.push(
        readPlainNasmMain(
          pending,
          text.slice(index + 1, end < 0 ? text.length : end),
          putsTexts,
          errorRules
        )
      );
      pending = [];
      index = end < 0 ? text.length : end - 1;
    } else if (line) {
      pending = [];
    }
  }
  return program(comments, items);
}

// ---------------------------------------------------------------------------
// CIL (ILAsm)
// ---------------------------------------------------------------------------

function managedEscape(escaped) {
  return { n: '\n', r: '\r', t: '\t' }[escaped] ?? escaped;
}

function cilString(literal) {
  const bytes = literal.match(/^bytearray \(([0-9a-f ]*)\)$/);
  if (bytes) {
    const values = bytes[1].split(' ').map((byte) => parseInt(byte, 16));
    let result = '';
    for (let index = 0; index < values.length; index += 2) {
      result += String.fromCharCode(values[index] | (values[index + 1] << 8));
    }
    return result;
  }
  return literal
    .slice(1, -1)
    .replace(/\\(["\\nrt])/g, (_, escaped) => managedEscape(escaped));
}

function isCilEntry(returns, name, parameters, body) {
  return (
    !returns &&
    name === 'Main' &&
    parameters.length === 0 &&
    body.includes('.entrypoint')
  );
}

function cilRules(parameterCount, entry) {
  const access = (kind, index) =>
    kind.endsWith('arg') ? Number(index) : parameterCount + Number(index);
  const console = 'call void \\[System\\.Console\\]System\\.Console::';
  const loadText =
    /^ldstr ("(?:[^"\\]|\\["\\nrt])*"|bytearray \((?:[\da-f]{2} [\da-f]{2} )*[\da-f]{2} [\da-f]{2}\))$/;
  return [
    ...managedHostRules('cil', cilString),
    ...(entry ? [[cilExit.map(exact), () => [['return']]]] : []),
    ...['Write', 'WriteLine'].map((method) => [
      [exact(cilErrorStream), loadText, exact(cilWriteError(method))],
      (_stream, [, literal]) => [
        [
          'print-error-text',
          cilString(literal) + (method === 'WriteLine' ? '\n' : ''),
        ],
      ],
    ]),
    [[/^\/\/ ?(.*)$/], ([, text]) => [['comment', text]]],
    [[/^ldc\.i8 (-?\d+)$/], ([, value]) => [['push', integer(value)]]],
    [[/^ldc\.r8 (\S+)$/], ([, value]) => [['push-real', Number(value)]]],
    [[exact('conv.r8')], () => [['to-real']]],
    [[exact('ldelem.r8')], () => [['load-real-element']]],
    [[exact('stelem.r8')], () => [['store-real-element']]],
    [
      [exact('call float64[] Program::NewRealArray(int64, float64)')],
      () => [['new-real-array']],
    ],
    [[exact('call void Program::PrintReal(float64)')], () => [['print-real']]],
    [
      [/^(blt|ble|bgt|bge)\.un (\w+)$/],
      ([, jump, label]) => [
        [
          'compare-real-jump',
          {
            blt: 'greaterOrEqual',
            ble: 'greater',
            bgt: 'lessOrEqual',
            bge: 'less',
          }[jump],
          label,
          false,
        ],
      ],
    ],
    [
      [/^(ldarg|ldloc) (\d+)$/],
      ([, kind, index]) => [['load', access(kind, index)]],
    ],
    [
      [/^(starg|stloc) (\d+)$/],
      ([, kind, index]) => [['store', access(kind, index)]],
    ],
    [[/^pop$/], () => [['pop']]],
    [[/^dup$/], () => [['dup']]],
    [[/^conv\.ovf\.i$/], () => [['element-index']]],
    [[/^ldelem\.i8$/], () => [['load-element']]],
    [[/^stelem\.i8$/], () => [['store-element']]],
    [[/^ldlen$/, /^conv\.i8$/], () => [['array-length']]],
    [
      [/^call int64\[\] Program::NewArray\(int64, int64\)$/],
      () => [['new-array']],
    ],
    [
      [/^(add|sub|mul|div|rem)$/],
      ([, operation]) => [['arithmetic', cilArithmetic[operation]]],
    ],
    [[/^neg$/], () => [['negate']]],
    [[/^(\w+):$/], ([, label]) => [['label', label]]],
    [[/^br (\w+)$/], ([, label]) => [['jump', label]]],
    [
      [/^(beq|bne\.un|blt|ble|bgt|bge) (\w+)$/],
      ([, jump, label]) => [['compare-jump', cilRelations[jump], label]],
    ],
    [[new RegExp(`^${console}Write\\(int64\\)$`)], () => [['print-integer']]],
    [
      [new RegExp(`^${console}WriteLine\\(int64\\)$`)],
      () => [['print-integer'], ['print-newline']],
    ],
    [
      [/^ldstr (.*)$/, new RegExp(`^${console}Write\\(string\\)$`)],
      ([, literal]) => [['print-text', cilString(literal)]],
    ],
    [
      [loadText, new RegExp(`^${console}WriteLine\\(string\\)$`)],
      ([, literal]) => [['print-text', cilString(literal)], ['print-newline']],
    ],
    [[new RegExp(`^${console}WriteLine\\(\\)$`)], () => [['print-newline']]],
    [
      [
        /^call (?:(?:int64|float64)(?:\[\])?|void) Program::(\w+|'\w+')\(([^)]*)\)$/,
      ],
      ([, callee, parameters]) => [
        [
          'call',
          callee.replaceAll("'", ''),
          parameters ? parameters.split(',').length : 0,
        ],
      ],
    ],
    [[/^ret$/], () => [['ret']]],
  ];
}

// The managed writers anchor trailing join labels with a synthetic trap.
function removeJoinTrap(body, load, raise, marker) {
  if (
    body.at(-4)?.endsWith(':') &&
    body.at(-3) === load &&
    body.at(-2) === raise &&
    body.at(-1) === marker
  ) {
    body.splice(-3);
  }
}

export function readCil(source) {
  const lines = sourceLines(source);
  const { comments, rest } = leadingComments(lines, '//', /^\.assembly/);
  const items = [];
  let pending = [];
  for (let index = 0; index < rest.length; index += 1) {
    const line = rest[index];
    const header = line.match(
      /^\.method public static ((?:int64|float64)(?:\[\])?|void) (\w+|'\w+')\(([^)]*)\) cil managed$/
    );
    if (line.startsWith('//')) {
      pushComment(
        pending,
        line.replace(/^\/\/ ?/, ''),
        linesOrigin(rest, index)
      );
      continue;
    }
    if (!header) {
      pending = [];
      continue;
    }
    const [, returnType, spelling, parameterList] = header;
    const methodName = spelling.replaceAll("'", '');
    const hostEntry =
      methodName === 'Main' && parameterList === 'string[] args';
    const parameters =
      parameterList && !hostEntry
        ? parameterList.split(',').map((item) => item.trim().split(' '))
        : [];
    const end = rest.indexOf('}', index);
    const methodBody = rest.slice(index + 2, end);
    const { lines: body, types } = readMachineTypes(
      methodBody.filter((item) => !/^\.(entrypoint|maxstack)/.test(item))
    );
    const locals = [];
    if (body[0]?.startsWith('.locals')) {
      const list = body.shift().match(/^\.locals init \((.*)\)$/)[1];
      locals.push(...list.split(',').map((item) => item.trim().split(' ')));
    }
    if (
      hostEntry &&
      managedHostEntry('cil').every((line, i) => line === body[i])
    ) {
      body.splice(0, 2);
    }
    const returns = returnType !== 'void';
    removeJoinTrap(body, 'ldnull', 'throw', '// @join-trap');
    const entry = isCilEntry(returns, methodName, parameters, methodBody);
    const code = mapOrigins(
      readInstructions(body, cilRules(parameters.length, entry), 'cil'),
      (instruction) =>
        instruction[0] === 'ret'
          ? [returns ? 'return' : 'return-nothing']
          : instruction
    );
    items.push({
      name: methodName === 'Main' ? 'main' : methodName,
      parameterCount: parameters.length,
      slotNames: [...parameters, ...locals].map(([, name]) =>
        name.replace(/^'|'$/g, '')
      ),
      slotTypes: [...parameters, ...locals].map(
        ([type], slot) => types.slotTypes?.[slot] ?? cilMetaType(type)
      ),
      returnType: types.returnType ?? cilMetaType(returnType),
      returns,
      comments: pending,
      code,
    });
    pending = [];
    index = end;
  }
  return program(comments, items);
}

// ---------------------------------------------------------------------------
// JVM bytecode (Jasmin)
// ---------------------------------------------------------------------------

function jvmString(literal) {
  return literal
    .slice(1, -1)
    .replace(/\\u([0-9a-fA-F]{4})|\\(["\\nrt])/g, (_, code, escaped) =>
      code ? String.fromCharCode(parseInt(code, 16)) : managedEscape(escaped)
    );
}

function jvmRules(slotOf, entry) {
  const out = /^getstatic java\/lang\/System\/out Ljava\/io\/PrintStream;$/;
  const stream =
    /^getstatic java\/lang\/System\/(out|err) Ljava\/io\/PrintStream;$/;
  const lineEnd = /^invokevirtual java\/io\/PrintStream\/println\(\)V$/;
  const printLong = /^invokevirtual java\/io\/PrintStream\/print(ln)?\(J\)V$/;
  const integerOutput = (newline) =>
    newline ? [['print-integer'], ['print-newline']] : [['print-integer']];
  return [
    ...managedHostRules('jvm', jvmString),
    ...(entry ? [[jvmExit.map(exact), () => [['return']]]] : []),
    [[/^; ?(.*)$/], ([, text]) => [['comment', text]]],
    [[/^lconst_([01])$/], ([, value]) => [['push', Number(value)]]],
    [[/^ldc2_w (-?\d+)$/], ([, value]) => [['push', integer(value)]]],
    [
      [/^ldc2_w (-?\d+(?:\.\d+)(?:e[+-]?\d+)?)$/i],
      ([, value]) => [['push-real', Number(value)]],
    ],
    [[exact('l2d')], () => [['to-real']]],
    [[exact('daload')], () => [['load-real-element']]],
    [[exact('dastore')], () => [['store-real-element']]],
    [
      [exact('invokestatic Program/newRealArray(JD)[D')],
      () => [['new-real-array']],
    ],
    [[exact('invokestatic Program/printReal(D)V')], () => [['print-real']]],
    [
      [/^d(add|sub|mul|div|rem)$/],
      ([, operation]) => [['real-arithmetic', floatingArithmetic[operation]]],
    ],
    [[exact('dneg')], () => [['real-negate']]],
    [
      [/^(dcmpl|dcmpg)$/, /^(if\w+) (\w+)$/],
      ([, compare], [, jump, label]) => {
        const wasInverted =
          (compare === 'dcmpg' && ['ifgt', 'ifge'].includes(jump)) ||
          (compare === 'dcmpl' && ['iflt', 'ifle'].includes(jump));
        const opposite = {
          ifgt: 'lessOrEqual',
          ifge: 'less',
          iflt: 'greaterOrEqual',
          ifle: 'greater',
        };
        return [
          [
            'compare-real-jump',
            wasInverted ? opposite[jump] : jvmRelations[jump],
            label,
            !wasInverted,
          ],
        ];
      },
    ],
    [[/^[lad]load (\d+)$/], ([, index]) => [['load', slotOf(index)]]],
    [[/^[lad]store (\d+)$/], ([, index]) => [['store', slotOf(index)]]],
    [[/^dup$/], () => [['dup']]],
    [[/^l2i$/], () => [['element-index']]],
    [[/^laload$/], () => [['load-element']]],
    [[/^lastore$/], () => [['store-element']]],
    [[/^arraylength$/, /^i2l$/], () => [['array-length']]],
    [[/^invokestatic Program\/newArray\(JJ\)\[J$/], () => [['new-array']]],
    [[/^pop2$/], () => [['pop']]],
    [[/^pop$/], () => [['pop', true]]],
    [
      [/^(ladd|lsub|lmul|ldiv|lrem)$/],
      ([, operation]) => [['arithmetic', jvmArithmetic[operation]]],
    ],
    [[/^lneg$/], () => [['negate']]],
    [[/^(\w+):$/], ([, label]) => [['label', label]]],
    [[/^goto (\w+)$/], ([, label]) => [['jump', label]]],
    [
      [/^lcmp$/, /^(if\w+) (\w+)$/],
      (_, [, jump, label]) => [['compare-jump', jvmRelations[jump], label]],
    ],
    [
      [/^invokestatic Program\/(\w+)\(((?:\[?[JD])*)\)(?:\[?[JD]|V)$/],
      ([, callee, parameters]) => [
        ['call', callee, (parameters.match(/[JD]/g) ?? []).length],
      ],
    ],
    [[/^[ald]return$/], () => [['return']]],
    [[/^return$/], () => [['return-nothing']]],
    [
      [out, /^dup_x2$/, /^pop$/, printLong],
      (_, _duplicate, _pop, [, newline]) => integerOutput(newline),
    ],
    [
      [out, /^lload (\d+)$/, printLong],
      (_, [, index], [, newline]) => [
        ['load', slotOf(index)],
        ...integerOutput(newline),
      ],
    ],
    [
      [
        stream,
        /^ldc(?:_w)? (".*")$/,
        /^invokevirtual java\/io\/PrintStream\/(print|println)\(Ljava\/lang\/String;\)V$/,
      ],
      ([, channel], [, literal], [, method]) => {
        const text = jvmString(literal);
        const newline = method === 'println';
        if (channel === 'err') {
          return [['print-error-text', text + (newline ? '\n' : '')]];
        }
        const code = [['print-text', text]];
        if (newline) {
          code.push(['print-newline']);
        }
        return code;
      },
    ],
    [
      [stream, lineEnd],
      ([, channel]) =>
        channel === 'err' ? [['print-error-text', '\n']] : [['print-newline']],
    ],
  ];
}

function readJvmLocals(body, parameters, isMain, declaredTypes, header) {
  const { slots, localsBase } = jvmParameterLayout(parameters, isMain ? 1 : 0);
  const variables = [];
  while (body[0]?.startsWith('.var')) {
    const declaration = body.shift();
    const variable = declaration.match(/^\.var (\d+) is (\w+) (\[?[JD])$/);
    if (!variable) {
      throw readError('jvm', declaration, 'unknown variable');
    }
    variables.push(variable);
  }
  if (isMain && managedHostEntry('jvm').every((line, i) => line === body[i])) {
    body.splice(0, 2);
  }
  // Independent methods can pack reference locals or leave gaps.
  const locals = new Set(
    variables
      .map(([, number]) => Number(number))
      .filter((index) => index >= localsBase)
  );
  for (const instruction of body) {
    const access = instruction.match(/^[lad](?:load|store) (\d+)$/);
    if (access && Number(access[1]) >= localsBase) {
      locals.add(Number(access[1]));
    }
  }
  const indices = new Map(
    [...slots, ...[...locals].sort((a, b) => a - b)].map((index, slot) => [
      index,
      slot,
    ])
  );
  const slotOf = (number) => {
    const slot = indices.get(Number(number));
    if (slot === undefined) {
      throw readError('jvm', header, `invalid local slot ${number}`);
    }
    return slot;
  };
  const slotNames = [];
  const slotTypes = parameters.map(jvmMetaType);
  for (const [, number, name, type] of variables) {
    const slot = slotOf(number);
    slotNames[slot] = jasminVariable(name);
    slotTypes[slot] = declaredTypes?.[slot] ?? jvmMetaType(type);
  }
  return { slotNames, slotTypes, slotOf };
}

// A branch can bypass a store even when the matching load is later in
// the source. Follow paths from entry until a store kills the corresponding
// bit. Process 32 locals at a time to keep scratch space linear in code size.
function checkJvmPaths(code, labels, group, mask, header) {
  const seen = new Int32Array(code.length);
  const work = [[0, mask]];
  while (work.length) {
    const [pc, pending] = work.pop();
    let unset = pending & ~seen[pc];
    if (!unset || !code[pc]) {
      continue;
    }
    seen[pc] |= unset;
    const [op, arg, target] = code[pc];
    if ((op === 'store' || op === 'load') && Math.floor(arg / 32) === group) {
      const bit = 1 << (arg % 32);
      if (op === 'load' && unset & bit) {
        throw readError('jvm', header, `uninitialized local ${arg}`);
      }
      unset &= ~bit;
    }
    if (op === 'jump') {
      work.push([labels.get(arg), unset]);
      continue;
    }
    if (op === 'compare-jump' || op === 'compare-real-jump') {
      work.push([labels.get(target), unset]);
    }
    if (!['return', 'return-nothing', 'trap'].includes(op)) {
      work.push([pc + 1, unset]);
    }
  }
}

function requireJvmStores(code, parameters, header) {
  const labels = new Map();
  const groups = new Map();
  for (const [pc, [op, arg]] of code.entries()) {
    if (op === 'label') {
      labels.set(arg, pc);
    } else if (op === 'load' && arg >= parameters) {
      const group = Math.floor(arg / 32);
      groups.set(group, (groups.get(group) ?? 0) | (1 << (arg % 32)));
    }
  }
  for (const [group, mask] of groups) {
    checkJvmPaths(code, labels, group, mask, header);
  }
}

export function readJvm(source) {
  const lines = sourceLines(source);
  const { comments, rest } = leadingComments(lines, ';', /^\.class/);
  const items = [];
  let pending = [];
  for (let index = 0; index < rest.length; index += 1) {
    const line = rest[index];
    const header = line.match(
      /^\.method public static (\w+)\(([^)]*)\)(\[?[JD]|V)$/
    );
    if (line.startsWith(';')) {
      pushComment(pending, line.replace(/^; ?/, ''), linesOrigin(rest, index));
      continue;
    }
    if (!header) {
      pending = [];
      continue;
    }
    const [, methodName, descriptor, result] = header;
    const isMain = methodName === 'main';
    const parameters = isMain ? [] : (descriptor.match(/\[?[JD]/g) ?? []);
    const end = rest.indexOf('.end method', index);
    if (end < 0) {
      throw readError('jvm', line, 'no .end method for the function');
    }
    const { lines: body, types } = readMachineTypes(
      rest.slice(index + 1, end).filter((item) => !/^\.limit/.test(item))
    );
    removeJoinTrap(body, 'aconst_null', 'athrow', '; @join-trap');
    const { slotNames, slotTypes, slotOf } = readJvmLocals(
      body,
      parameters,
      isMain,
      types.slotTypes,
      line
    );
    const code = readInstructions(
      body,
      jvmRules(
        slotOf,
        isMain && descriptor === '[Ljava/lang/String;' && result === 'V'
      ),
      'jvm'
    );
    requireJvmStores(code, parameters.length, line);
    items.push({
      name: methodName,
      parameterCount: parameters.length,
      slotNames,
      slotTypes,
      returnType: types.returnType ?? jvmMetaType(result),
      returns: result !== 'V',
      comments: pending,
      code,
    });
    pending = [];
    index = end;
  }
  return program(comments, items);
}

export const machineReaders = {
  nasm: readNasm,
  gas: readGas,
  arm64: readArm64,
  cil: readCil,
  jvm: readJvm,
  llvm: readLlvm,
  wat: readWat,
};
