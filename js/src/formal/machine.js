// Machine targets: x86-64 assembly (NASM, System V, libc printf), CIL
// (ILAsm for .NET) and JVM bytecode (Jasmin); the GNU as, ARM64, LLVM IR and
// WebAssembly text writers live in modules of their own. Each writer spells
// the stack machine code from lowering.js; the descriptions below are read
// by the context rules (comment adaptation, naming) like any language
// description.

import {
  registers as argumentRegisters,
  stackCall,
  stackParameter,
} from './machine-stack-arguments.js';
import { scalarSelection } from '../meta/scalar-selections.js';
import cilWords from '../../../data/runtime/cil-words.json' with { type: 'json' };
import managedRealPrinting from '../../../data/runtime/managed-real-printing.json' with { type: 'json' };
import {
  floatingOperator,
  machineTypeComment,
  nativeRealRuntime,
  realBits,
  x86RealJump,
} from './machine-reals.js';
import { lowerProgram } from './lowering.js';
import {
  machineHostSymbol,
  nativeHostCalls,
  nativeIoEmitter,
} from './machine-native-io.js';
import {
  cilErrorStream,
  cilWriteError,
  managedHostCall,
  managedHostEntry,
} from './machine-managed-io.js';
import { writeArm64, writeGas } from './machine-assembly.js';
import { writeLlvm } from './machine-llvm.js';
import {
  comments,
  createsArrays,
  mapInstructions,
  mappedText,
  renderMachine,
} from './machine-shared.js';
import { writeWat } from './machine-wasm.js';

// Jasmin reads these words as instructions or keywords, so a variable named
// like one (swap, pop, new) is written with a trailing underscore, which the
// reader removes again.
const jasminWords = new Set(
  `
  aaload aastore abstract aconst_null aload aload_0 aload_1 aload_2 aload_3
  anewarray annotation areturn arraylength astore astore_0 astore_1 astore_2
  astore_3 athrow baload bastore bipush breakpoint caload castore checkcast
  d2f d2i d2l dadd daload dastore dcmpg dcmpl dconst_0 dconst_1 ddiv default
  dload dload_0 dload_1 dload_2 dload_3 dmul dneg drem dreturn dstore
  dstore_0 dstore_1 dstore_2 dstore_3 dsub dup dup2 dup2_x1 dup2_x2 dup_x1
  dup_x2 enum f2d f2i f2l fadd faload fastore fcmpg fcmpl fconst_0 fconst_1
  fconst_2 fdiv final fload fload_0 fload_1 fload_2 fload_3 fmul fneg frem
  freturn from fstore fstore_0 fstore_1 fstore_2 fstore_3 fsub getfield
  getstatic goto goto_w i2b i2c i2d i2f i2l i2s iadd iaload iand iastore
  iconst_0 iconst_1 iconst_2 iconst_3 iconst_4 iconst_5 iconst_m1 idiv
  if_acmpeq if_acmpne if_icmpeq if_icmpge if_icmpgt if_icmple if_icmplt
  if_icmpne ifeq ifge ifgt ifle iflt ifne ifnonnull ifnull iinc iload iload_0
  iload_1 iload_2 iload_3 imul ineg instanceof int2byte int2char int2short
  interface invokedynamic invokeinterface invokenonvirtual invokespecial
  invokestatic invokevirtual ior irem ireturn is ishl ishr istore istore_0
  istore_1 istore_2 istore_3 isub iushr ixor jsr jsr_w l2d l2f l2i ladd
  laload land lastore lcmp lconst_0 lconst_1 ldc ldc2_w ldc_w ldiv lload
  lload_0 lload_1 lload_2 lload_3 lmul lneg lookupswitch lor lrem lreturn
  lshl lshr lstore lstore_0 lstore_1 lstore_2 lstore_3 lsub lushr lxor method
  monitorenter monitorexit multianewarray native new newarray nop pop pop2
  private public putfield putstatic ret ret_w return saload sastore sipush
  static strictfp swap synchronized tableswitch to using volatile wide
  aload_w astore_w bridge class dload_w dstore_w field fload_w fpstrict fstore_w
  iinc_w iload_w inner invisible invisibleparam istore_w lload_w locals lstore_w
  offset outer protected signature stack synthetic transient use varargs visible
  visibleparam
`
    .trim()
    .split(/\s+/)
);

export const isJasminWord = (name) => jasminWords.has(name);

export const jasminName = (name) => (isJasminWord(name) ? `${name}_` : name);

export const jasminVariable = (name) =>
  name.endsWith('_') && isJasminWord(name.slice(0, -1))
    ? name.slice(0, -1)
    : name;

export { machineTargetIds, machineTargets } from './machine-targets.js';

// Printable ASCII runs stay readable; other bytes are written as numbers.
function nasmText(text) {
  const parts = [];
  for (const byte of new globalThis.TextEncoder().encode(text)) {
    const printable = byte >= 0x20 && byte < 0x7f && byte !== 0x22;
    const last = parts.at(-1);
    if (printable && typeof last === 'string') {
      parts[parts.length - 1] = last + String.fromCharCode(byte);
    } else {
      parts.push(printable ? String.fromCharCode(byte) : byte);
    }
  }
  return parts
    .map((part) => (typeof part === 'string' ? `"${part}"` : part))
    .join(', ');
}

// ---------------------------------------------------------------------------
// x86-64 NASM, Linux System V calling convention.
// ---------------------------------------------------------------------------

const nasmJumps = {
  equal: 'je',
  notEqual: 'jne',
  less: 'jl',
  lessOrEqual: 'jle',
  greater: 'jg',
  greaterOrEqual: 'jge',
};
const nasmArithmetic = {
  add: ['add rax, rcx'],
  subtract: ['sub rax, rcx'],
  multiply: ['imul rax, rcx'],
  divide: ['cqo', 'idiv rcx'],
  remainder: ['cqo', 'idiv rcx', 'mov rax, rdx'],
};

// Each procedure names its stack slots with context-local macros, such as
// "%$remainder", so the names cannot clash with labels or procedures.
function nasmProcedure(item, texts) {
  const io = nativeIoEmitter('nasm', texts);
  const offset = (slot) => `%$${item.slotNames[slot]}`;
  const frame = Math.ceil(item.slotCount / 2) * 16;
  const lines = [...comments(';', item.comments), `${item.name}:`];
  const body = [
    `%push ${item.name}`,
    ...item.slotNames.map(
      (slotName, slot) =>
        `%define %$${slotName} qword [rbp - ${8 * (slot + 1)}]`
    ),
    'push rbp',
    'mov rbp, rsp',
  ];
  if (frame) {
    body.push(`sub rsp, ${frame}`);
  }
  for (let index = 0; index < item.parameterCount; index += 1) {
    if (index >= argumentRegisters.length) {
      body.push(...stackParameter('nasm', index, item.slotNames[index], frame));
      continue;
    }
    body.push(`mov ${offset(index)}, ${argumentRegisters[index]}`);
  }
  if (item.name === 'main' && item.host.includes('start')) {
    body.push(io.entry);
  }
  body.push(...machineTypeComment(item, ';'));
  const instructions = {
    ...io.operations,
    comment: (text) => comments(';', [text]),
    push: (value) =>
      Math.abs(value) < 2 ** 31
        ? [`push ${value}`]
        : [`mov rax, ${value}`, 'push rax'],
    'push-real': (value) => [`mov rax, ${realBits(value)}`, 'push rax'],
    'to-real': () => [
      'pop rax',
      'cvtsi2sd xmm0, rax',
      'movq rax, xmm0',
      'push rax',
    ],
    'real-arithmetic': (operation) => [
      'pop rcx',
      'pop rax',
      'movq xmm0, rax',
      'movq xmm1, rcx',
      ...(operation === 'remainder'
        ? [
            'mov r11, rsp',
            'and rsp, -16',
            'push r11',
            'sub rsp, 8',
            'call ut_real_remainder',
            'mov rsp, [rsp + 8]',
          ]
        : [`${floatingOperator[operation]}sd xmm0, xmm1`]),
      'movq rax, xmm0',
      'push rax',
    ],
    'real-negate': () => ['btc qword [rsp], 63'],
    'compare-real-jump': (relation, label, when) => [
      'pop rcx',
      'pop rax',
      'movq xmm0, rax',
      'movq xmm1, rcx',
      'ucomisd xmm0, xmm1',
      ...x86RealJump(relation, `.${label}`, when),
    ],
    'print-real': () => ['pop rax', 'movq xmm0, rax', 'call ut_print_real'],
    load: (slot) => [`push ${offset(slot)}`],
    store: (slot) => ['pop rax', `mov ${offset(slot)}, rax`],
    pop: () => ['add rsp, 8'],
    arithmetic: (operation) => [
      'pop rcx',
      'pop rax',
      ...nasmArithmetic[operation],
      'push rax',
    ],
    negate: () => ['neg qword [rsp]'],
    label: (name) => [`.${name}:`],
    jump: (name) => [`jmp .${name}`],
    'compare-jump': (relation, name) => [
      'pop rcx',
      'pop rax',
      'cmp rax, rcx',
      `${nasmJumps[relation]} .${name}`,
    ],
    call: (name, count) => [
      ...(count > argumentRegisters.length
        ? stackCall('nasm', name, count)
        : [
            ...argumentRegisters
              .slice(0, count)
              .reverse()
              .map((register) => `pop ${register}`),
            `call ${name}`,
          ]),
      ...(item.calls.get(name) ? ['push rax'] : []),
    ],
    return: () => ['pop rax', 'leave', 'ret'],
    trap: () => ['ud2'],
    'return-nothing': () =>
      item.name === 'main'
        ? ['xor eax, eax', 'leave', 'ret']
        : ['leave', 'ret'],
    'print-integer': () => ['pop rdi', 'call print_integer'],
    'print-text': (text) => [`lea rdi, [${texts(text)}]`, 'call print_text'],
    'print-newline': () => ['call print_newline'],
    // An array is a pointer to its first element, with its length stored
    // in the eight bytes before it.
    'new-array': () => ['pop rsi', 'pop rdi', 'call new_array', 'push rax'],
    dup: () => ['push qword [rsp]'],
    'element-index': () => [],
    'load-element': () => ['pop rcx', 'pop rax', 'push qword [rax + rcx * 8]'],
    'store-element': () => [
      'pop rdx',
      'pop rcx',
      'pop rax',
      'mov [rax + rcx * 8], rdx',
    ],
    'array-length': () => ['pop rax', 'push qword [rax - 8]'],
  };
  for (const instruction of item.code) {
    const [operation, ...operands] = instruction;
    body.push(
      ...mapInstructions(instructions[operation](...operands), instruction)
    );
  }
  body.push('%pop');
  return [
    ...lines,
    ...body.map((line) =>
      mappedText(
        line.startsWith('.') || line.startsWith(';')
          ? String(line)
          : `    ${line}`,
        line
      )
    ),
  ];
}

// new_array(length, fill): malloc room for the length and the elements,
// then fill them. The memory lives until the program ends.
const nasmNewArray = [
  'new_array:',
  '    push rbp',
  '    mov rbp, rsp',
  '    and rsp, -16',
  '    push rdi',
  '    push rsi',
  '    lea rdi, [rdi * 8 + 8]',
  '    call malloc wrt ..plt',
  '    pop rsi',
  '    pop rdi',
  '    mov [rax], rdi',
  '    add rax, 8',
  '    xor ecx, ecx',
  '.fill:',
  '    cmp rcx, rdi',
  '    jge .done',
  '    mov [rax + rcx * 8], rsi',
  '    inc rcx',
  '    jmp .fill',
  '.done:',
  '    leave',
  '    ret',
  '',
];

function writeNasm(program) {
  const arrays = createsArrays(program);
  const texts = new Map();
  const textLabel = (text) => {
    if (!texts.has(text)) {
      texts.set(text, `text_${texts.size}`);
    }
    return texts.get(text);
  };
  const returns = new Map(
    program.functions.map((item) => [item.name, item.returns])
  );
  const host = nativeHostCalls(program, 'nasm');
  const procedures = [...program.functions, program.main].map((item) =>
    nasmProcedure({ ...item, calls: returns, host }, textLabel)
  );
  const helper = (name, format, load) => [
    `${name}:`,
    '    push rbp',
    '    mov rbp, rsp',
    '    and rsp, -16',
    ...load.map((line) => `    ${line}`),
    `    lea rdi, [${format}]`,
    '    xor eax, eax',
    '    call printf wrt ..plt',
    '    leave',
    '    ret',
  ];
  return renderMachine(
    [
      ...comments(';', program.comments),
      ...(program.comments.length ? [''] : []),
      'default rel',
      'extern printf',
      ...host.map((name) => `extern ${machineHostSymbol(name)}`),
      ...(arrays ? ['extern malloc'] : []),
      'global main',
      '',
      host.includes('print_error_text') ? 'section .rodata' : 'section .data',
      'integer_format: db "%lld", 0',
      'text_format: db "%s", 0',
      'newline_format: db 10, 0',
      ...[...texts].map(
        ([text, label]) => `${label}: db ${nasmText(text) || '""'}, 0`
      ),
      '',
      'section .text',
      ...procedures.flatMap((lines) => [...lines, '']),
      ...(arrays ? nasmNewArray : []),
      ...nativeIoEmitter('nasm', textLabel).complete(host),
      ...helper('print_integer', 'integer_format', ['mov rsi, rdi']),
      '',
      ...helper('print_text', 'text_format', ['mov rsi, rdi']),
      '',
      ...helper('print_newline', 'newline_format', []),
      '',
      ...nativeRealRuntime(program, 'nasm'),
      'section .note.GNU-stack noalloc noexec nowrite progbits',
      '',
    ],
    'nasm'
  );
}

// ---------------------------------------------------------------------------
// CIL as ILAsm source for .NET.
// ---------------------------------------------------------------------------

const cilReserved = new Set(cilWords);
const cilName = (name) => (cilReserved.has(name) ? `'${name}'` : name);

const cilJumps = {
  equal: 'beq',
  notEqual: 'bne.un',
  less: 'blt',
  lessOrEqual: 'ble',
  greater: 'bgt',
  greaterOrEqual: 'bge',
};
const cilArithmetic = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  divide: 'div',
  remainder: 'rem',
};

function cilText(text) {
  if (/^[\x20-\x7e]*$/.test(text)) {
    return `"${text.replace(/["\\]/g, '\\$&')}"`;
  }
  const bytes = [];
  for (const unit of text) {
    for (let index = 0; index < unit.length; index += 1) {
      const code = unit.charCodeAt(index);
      bytes.push(code & 0xff, code >> 8);
    }
  }
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0'));
  return `bytearray (${hex.join(' ')})`;
}

const cilType = (type) =>
  ({
    real: 'float64',
    array: 'int64[]',
    'array<text>': 'int64[]',
    'array<real>': 'float64[]',
  })[type] ?? 'int64';
const jvmType = (type) =>
  ({ real: 'D', array: '[J', 'array<text>': '[J', 'array<real>': '[D' })[
    type
  ] ?? 'J';
// JVM method arguments use one local slot for a reference and two for J or D.
export function jvmParameterLayout(descriptors, base) {
  let localsBase = base;
  const slots = descriptors.map((type) => {
    const index = localsBase;
    localsBase += type.startsWith('[') ? 1 : 2;
    return index;
  });
  return { slots, localsBase };
}

const realLiteral = (value) => {
  const [mantissa, exponent] = String(value).split('e');
  const decimal = mantissa.includes('.') ? mantissa : `${mantissa}.0`;
  return Object.is(value, -0)
    ? '-0.0'
    : exponent
      ? `${decimal}e${exponent}`
      : decimal;
};
const realBranches = {
  equal: 'notEqual',
  notEqual: 'equal',
  less: 'greaterOrEqual',
  lessOrEqual: 'greater',
  greater: 'lessOrEqual',
  greaterOrEqual: 'less',
};

function cilRealJump(relation, label, when) {
  const opcode = when ? cilJumps[relation] : cilJumps[realBranches[relation]];
  return `${opcode}${!when && ['blt', 'ble', 'bgt', 'bge'].includes(opcode) ? '.un' : ''} ${label}`;
}

function jvmRealJump(relation, label, when) {
  const compare = ['less', 'lessOrEqual'].includes(relation)
    ? 'dcmpg'
    : 'dcmpl';
  return [
    compare,
    `${jvmJumps[when ? relation : realBranches[relation]]} ${label}`,
  ];
}

const needs = (program, op, operand) =>
  [...program.functions, program.main].some((item) =>
    item.code.some(([name, value]) => name === op && value === operand)
  );

export const cilExit = [
  'conv.i4',
  'call void [System.Runtime]System.Environment::Exit(int32)',
  'ret',
];

export const jvmExit = [
  'l2i',
  'invokestatic java/lang/System/exit(I)V',
  'return',
];

function cilMethod(item, signatures, initializeArguments) {
  const isMain = item.name === 'main';
  const name = isMain ? 'Main' : cilName(item.name);
  const hostEntry = isMain && initializeArguments;
  const slots = item.slotNames.map(
    (slotName, slot) => `${cilType(item.slotTypes[slot])} ${cilName(slotName)}`
  );
  const parameters = hostEntry
    ? 'string[] args'
    : slots.slice(0, item.parameterCount).join(', ');
  const locals = slots.slice(item.parameterCount);
  const access = (slot, argument, local) =>
    slot < item.parameterCount
      ? `${argument} ${slot}`
      : `${local} ${slot - item.parameterCount}`;
  const write = {
    comment: (text) => comments('//', [text]),
    push: (value) => [`ldc.i8 ${value}`],
    'push-real': (value) => [`ldc.r8 ${realLiteral(value)}`],
    'to-real': () => ['conv.r8'],
    'real-arithmetic': (operation) => [cilArithmetic[operation]],
    'real-negate': () => ['neg'],
    'compare-real-jump': (relation, label, when) => [
      cilRealJump(relation, label, when),
    ],
    'print-real': () => ['call void Program::PrintReal(float64)'],
    load: (slot) => [access(slot, 'ldarg', 'ldloc')],
    store: (slot) => [access(slot, 'starg', 'stloc')],
    pop: () => ['pop'],
    arithmetic: (operation) => [cilArithmetic[operation]],
    negate: () => ['neg'],
    label: (label) => [`${label}:`],
    jump: (label) => [`br ${label}`],
    'compare-jump': (relation, label) => [`${cilJumps[relation]} ${label}`],
    call: (callee) => [`call ${signatures.get(callee)}`],
    return: () => (isMain && !item.returns ? cilExit : ['ret']),
    trap: () => ['ldnull', 'throw'],
    'return-nothing': () => ['ret'],
    'print-integer': () => [
      'call void [System.Console]System.Console::Write(int64)',
    ],
    'print-text': (text) => [
      `ldstr ${cilText(text)}`,
      'call void [System.Console]System.Console::Write(string)',
    ],
    'print-error-text': (text) => [
      cilErrorStream,
      `ldstr ${cilText(text)}`,
      cilWriteError('Write'),
    ],
    'text-value': (text) => [
      `ldstr ${cilText(text)}`,
      managedHostCall('cil', 'text_value'),
    ],
    'print-text-value': () => [managedHostCall('cil', 'print_text_value')],
    'host-io': (operation) => [managedHostCall('cil', operation)],
    'print-newline': () => [
      'call void [System.Console]System.Console::WriteLine()',
    ],
    'new-array': (real) => [
      real
        ? 'call float64[] Program::NewRealArray(int64, float64)'
        : `call int64[] Program::${cilNewArray}(int64, int64)`,
    ],
    dup: () => ['dup'],
    'element-index': () => ['conv.ovf.i'],
    'load-element': (real) => [real ? 'ldelem.r8' : 'ldelem.i8'],
    'store-element': (real) => [real ? 'stelem.r8' : 'stelem.i8'],
    'array-length': () => ['ldlen', 'conv.i8'],
  };
  const body = [
    ...(isMain ? ['.entrypoint'] : []),
    `.maxstack ${Math.max(item.maxDepth, item.code.some(([op]) => op === 'print-error-text') ? 2 : 1)}`,
    ...(locals.length ? [`.locals init (${locals.join(', ')})`] : []),
    ...machineTypeComment(item, '//', true),
    ...(hostEntry ? managedHostEntry('cil') : []),
  ];
  for (const instruction of item.code) {
    const [operation, ...operands] = instruction;
    body.push(...mapInstructions(write[operation](...operands), instruction));
  }
  // Even unreachable branches must target an instruction inside the method.
  if (item.code.at(-1)?.[0] === 'label') {
    body.push(...write.trap(), '// @join-trap');
  }
  return [
    ...comments('//', item.comments, '    '),
    `    .method public static ${item.returns ? cilType(item.returnType) : 'void'} ${name}(${parameters}) cil managed`,
    '    {',
    ...body.map((line) =>
      mappedText(
        /^\w+:$/.test(line) ? `      ${line}` : `        ${line}`,
        line
      )
    ),
    '    }',
  ];
}

const frameworkKey = '(B0 3F 5F 7F 11 D5 0A 3A)';

// NewArray(length, fill): a new array filled by Array.Fill.
const cilNewArray = 'NewArray';
const cilNewArrayMethod = [
  '',
  `    .method private static int64[] ${cilNewArray}(int64 length, int64 fill) cil managed`,
  '    {',
  '        .maxstack 3',
  '        ldarg 0',
  '        conv.ovf.i',
  '        newarr [System.Runtime]System.Int64',
  '        dup',
  '        ldarg 1',
  '        call void [System.Runtime]System.Array::Fill<int64>(!!0[], !!0)',
  '        ret',
  '    }',
];

function writeCil(program) {
  const host = nativeHostCalls(program);
  const signatures = new Map(
    program.functions.map((item) => [
      item.name,
      `${item.returns ? cilType(item.returnType) : 'void'} Program::${cilName(item.name)}(${item.slotTypes.slice(0, item.parameterCount).map(cilType).join(', ')})`,
    ])
  );
  return renderMachine(
    [
      ...comments('//', program.comments),
      ...(program.comments.length ? [''] : []),
      `.assembly extern System.Runtime { .publickeytoken = ${frameworkKey} .ver 4:0:0:0 }`,
      `.assembly extern System.Console { .publickeytoken = ${frameworkKey} .ver 4:0:0:0 }`,
      ...(host.length ? ['.assembly extern MachineHostIO { }'] : []),
      '.assembly Program { }',
      '',
      '.class public abstract sealed auto ansi Program',
      '  extends [System.Runtime]System.Object',
      '{',
      ...[...program.functions, program.main].flatMap((item, index) => [
        ...(index ? [''] : []),
        ...cilMethod(item, signatures, host.includes('start')),
      ]),
      ...(needs(program, 'new-array') ? cilNewArrayMethod : []),
      ...(needs(program, 'new-array', true)
        ? cilNewArrayMethod.map((line) =>
            line
              .replace(
                'int64[] NewArray(int64 length, int64 fill)',
                'float64[] NewRealArray(int64 length, float64 fill)'
              )
              .replace('System.Int64', 'System.Double')
              .replace('Fill<int64>', 'Fill<float64>')
          )
        : []),
      ...(needs(program, 'print-real')
        ? ['', ...managedRealPrinting.cil.split('\n')]
        : []),
      '}',
      '',
    ],
    'cil'
  );
}

// ---------------------------------------------------------------------------
// JVM bytecode as Jasmin source. Longs take two local slots.
// ---------------------------------------------------------------------------

const jvmJumps = {
  equal: 'ifeq',
  notEqual: 'ifne',
  less: 'iflt',
  lessOrEqual: 'ifle',
  greater: 'ifgt',
  greaterOrEqual: 'ifge',
};
const jvmArithmetic = {
  add: 'ladd',
  subtract: 'lsub',
  multiply: 'lmul',
  divide: 'ldiv',
  remainder: 'lrem',
};
const printStream = 'java/lang/System/out Ljava/io/PrintStream;';

function jvmText(text) {
  return `"${[...text]
    .map((character) => {
      const code = character.codePointAt(0);
      if (character === '"' || character === '\\') {
        return `\\${character}`;
      }
      if (code >= 0x20 && code < 0x7f) {
        return character;
      }
      return character
        .split('')
        .map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`)
        .join('');
    })
    .join('')}"`;
}

function jvmMethod(item, descriptors, initializeArguments) {
  const isMain = item.name === 'main';
  const { slots, localsBase } = jvmParameterLayout(
    item.slotTypes.slice(0, item.parameterCount).map(jvmType),
    isMain ? 1 : 0
  );
  const slot = (index) =>
    slots[index] ?? localsBase + 2 * (index - item.parameterCount);
  // Arrays are references, loaded with aload; integers are longs.
  const prefix = (index) =>
    ({ D: 'd', J: 'l' })[jvmType(item.slotTypes[index])] ?? 'a';
  const write = {
    comment: (text) => comments(';', [text]),
    push: (value) => [`ldc2_w ${value}`],
    'push-real': (value) => [`ldc2_w ${realLiteral(value)}`],
    'to-real': () => ['l2d'],
    'real-arithmetic': (operation) => [`d${floatingOperator[operation]}`],
    'real-negate': () => ['dneg'],
    'compare-real-jump': jvmRealJump,
    'print-real': () => ['invokestatic Program/printReal(D)V'],
    load: (index) => [`${prefix(index)}load ${slot(index)}`],
    store: (index) => [`${prefix(index)}store ${slot(index)}`],
    pop: (array) => [array ? 'pop' : 'pop2'],
    arithmetic: (operation) => [jvmArithmetic[operation]],
    negate: () => ['lneg'],
    label: (label) => [`${label}:`],
    jump: (label) => [`goto ${label}`],
    'compare-jump': (relation, label) => [
      'lcmp',
      `${jvmJumps[relation]} ${label}`,
    ],
    call: (callee) => [`invokestatic Program/${descriptors.get(callee)}`],
    return: () =>
      isMain
        ? jvmExit
        : [
            jvmType(item.returnType).startsWith('[')
              ? 'areturn'
              : item.returnType === 'real'
                ? 'dreturn'
                : 'lreturn',
          ],
    trap: () => ['aconst_null', 'athrow'],
    'return-nothing': () => ['return'],
    'print-integer': () => [
      `getstatic ${printStream}`,
      'dup_x2',
      'pop',
      'invokevirtual java/io/PrintStream/print(J)V',
    ],
    'print-text': (text) => [
      `getstatic ${printStream}`,
      `ldc ${jvmText(text)}`,
      'invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V',
    ],
    'print-error-text': (text) => [
      'getstatic java/lang/System/err Ljava/io/PrintStream;',
      `ldc ${jvmText(text)}`,
      'invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V',
    ],
    'text-value': (text) => [
      `ldc ${jvmText(text)}`,
      managedHostCall('jvm', 'text_value'),
    ],
    'print-text-value': () => [managedHostCall('jvm', 'print_text_value')],
    'host-io': (operation) => [managedHostCall('jvm', operation)],
    'print-newline': () => [
      `getstatic ${printStream}`,
      'invokevirtual java/io/PrintStream/println()V',
    ],
    'new-array': (real) => [
      real
        ? 'invokestatic Program/newRealArray(JD)[D'
        : 'invokestatic Program/newArray(JJ)[J',
    ],
    dup: () => ['dup'],
    'element-index': () => ['l2i'],
    'load-element': (real) => [real ? 'daload' : 'laload'],
    'store-element': (real) => [real ? 'dastore' : 'lastore'],
    'array-length': () => ['arraylength', 'i2l'],
  };
  const body = [
    `.limit stack ${2 * item.maxDepth + 3}`,
    `.limit locals ${slot(item.slotCount)}`,
    ...item.slotNames.map(
      (slotName, index) =>
        `.var ${slot(index)} is ${jasminName(slotName)} ${jvmType(item.slotTypes[index])}`
    ),
    ...machineTypeComment(item, ';', true),
    ...(isMain && initializeArguments ? managedHostEntry('jvm') : []),
  ];
  for (const instruction of item.code) {
    const [operation, ...operands] = instruction;
    body.push(...mapInstructions(write[operation](...operands), instruction));
  }
  // Even unreachable branches must target an instruction inside the method.
  if (item.code.at(-1)?.[0] === 'label') {
    body.push(...write.trap(), '; @join-trap');
  }
  return [
    ...comments(';', item.comments),
    `.method public static ${isMain ? 'main([Ljava/lang/String;)V' : descriptors.get(item.name)}`,
    ...body.map((line) =>
      mappedText(/^\w+:$/.test(line) ? String(line) : `    ${line}`, line)
    ),
    '.end method',
  ];
}

// newArray(length, fill): a new array filled by Arrays.fill.
const jvmNewArrayMethod = [
  '.method private static newArray(JJ)[J',
  '    .limit stack 5',
  '    .limit locals 4',
  '    lload 0',
  '    l2i',
  '    newarray long',
  '    dup',
  '    lload 2',
  '    invokestatic java/util/Arrays/fill([JJ)V',
  '    areturn',
  '.end method',
  '',
];

function writeJvm(program) {
  const initializeArguments = nativeHostCalls(program).includes('start');
  const descriptors = new Map(
    program.functions.map((item) => [
      item.name,
      `${item.name}(${item.slotTypes.slice(0, item.parameterCount).map(jvmType).join('')})${item.returns ? jvmType(item.returnType) : 'V'}`,
    ])
  );
  return renderMachine(
    [
      ...comments(';', program.comments),
      ...(program.comments.length ? [''] : []),
      '.class public Program',
      '.super java/lang/Object',
      '',
      ...[...program.functions, program.main].flatMap((item) => [
        ...jvmMethod(item, descriptors, initializeArguments),
        '',
      ]),
      ...(needs(program, 'new-array') ? jvmNewArrayMethod : []),
      ...(needs(program, 'new-array', true)
        ? jvmNewArrayMethod.map((line) =>
            line
              .replace('newArray(JJ)[J', 'newRealArray(JD)[D')
              .replace('newarray long', 'newarray double')
              .replace('lload 2', 'dload 2')
              .replace('fill([JJ)V', 'fill([DD)V')
          )
        : []),
      ...(needs(program, 'print-real')
        ? [...managedRealPrinting.jvm.split('\n'), '']
        : []),
    ],
    'jvm'
  );
}

const writers = {
  nasm: writeNasm,
  gas: writeGas,
  arm64: writeArm64,
  cil: writeCil,
  jvm: writeJvm,
  llvm: writeLlvm,
  wat: writeWat,
};

// Lower an adapted meta program and write it for a machine target.
export function emitMachine(program, target) {
  return (
    scalarSelection(program, target) ??
    writers[target](lowerProgram(program, { target }))
  );
}
