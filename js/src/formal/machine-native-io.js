import { machineIoOperationsFor, machineIoParameters } from './machine-io.js';
import { exact } from './machine-reader-shared.js';
import { allFunctions, utf8 } from './machine-shared.js';

export function nativeHostCalls(program) {
  const calls = new Set();
  for (const { code } of allFunctions(program)) {
    for (const [operation, name] of code) {
      if (operation === 'host-io') {
        calls.add(name);
        if (name === 'process_arguments') {
          calls.add('start');
        }
      } else if (operation === 'text-value') {
        calls.add('text_value');
      } else if (operation === 'print-text-value') {
        calls.add('print_text_value');
      }
    }
  }
  return [...calls].sort();
}

export const machineHostSymbol = (name) => `ut_host_${name}`;
export const machineHostWrapper = (name) => `ut_bridge_${name}`;

const nasmAbi = {
  registers: ['rdi', 'rsi'],
  pop: (register) => `pop ${register}`,
  literal: (label, length) => [`lea rdi, [${label}]`, `mov rsi, ${length}`],
  invoke: (name) => `call ${machineHostWrapper(name)}`,
  push: 'push rax',
  prologue: ['push rbp', 'mov rbp, rsp', 'and rsp, -16'],
  epilogue: ['leave', 'ret'],
  external: (symbol) => `call ${symbol} wrt ..plt`,
};
const gasAbi = {
  registers: ['rdi', 'rsi'],
  pop: (register) => `popq %${register}`,
  literal: (label, length) => [
    `leaq ${label}(%rip), %rdi`,
    `movq $${length}, %rsi`,
  ],
  invoke: (name) => `call ${machineHostWrapper(name)}`,
  push: 'pushq %rax',
  prologue: ['pushq %rbp', 'movq %rsp, %rbp', 'andq $-16, %rsp'],
  epilogue: ['leave', 'ret'],
  external: (symbol) => `call ${symbol}@PLT`,
};
const armAbi = {
  registers: ['x0', 'x1'],
  pop: (register) => `ldr ${register}, [sp], #16`,
  literal: (label, length) => [
    `adrp x0, ${label}`,
    `add x0, x0, :lo12:${label}`,
    `ldr x1, =${length}`,
  ],
  invoke: (name) => `bl ${machineHostSymbol(name)}`,
  push: 'str x0, [sp, #-16]!',
};
const abis = { nasm: nasmAbi, gas: gasAbi, arm64: armAbi };

export function nativeIoEmitter(target, textLabel) {
  const abi = abis[target];
  const parameters = (arity) =>
    abi.registers.slice(0, arity).reverse().map(abi.pop);
  return {
    entry: abi.invoke('start'),
    operations: {
      'host-io': (name) => [
        ...parameters(machineIoParameters(name)),
        abi.invoke(name),
        abi.push,
      ],
      'text-value': (text) => [
        ...abi.literal(textLabel(text), utf8(text).length),
        abi.invoke('text_value'),
        abi.push,
      ],
      'print-text-value': () => [
        ...parameters(1),
        abi.invoke('print_text_value'),
      ],
    },
    complete: (calls) =>
      abi.prologue
        ? calls.flatMap((name) => [
            `${machineHostWrapper(name)}:`,
            ...[
              ...abi.prologue,
              abi.external(machineHostSymbol(name)),
              ...abi.epilogue,
            ].map((line) => `    ${line}`),
            '',
          ])
        : [],
  };
}

export const nativeIoEntry = (target) => abis[target].invoke('start');

function captureLines(lines, fields) {
  return lines.map((line) => {
    let source = exact(line).source;
    for (const [field, pattern] of fields) {
      source = source.replace(field, pattern);
    }
    return new RegExp(source);
  });
}

export function nativeIoRules(target, texts) {
  const abi = abis[target];
  const literal = captureLines(abi.literal('TEXT_LABEL', 'TEXT_LENGTH'), [
    ['TEXT_LABEL', '(text_\\d+)'],
    ['TEXT_LENGTH', '(\\d+)'],
  ]);
  const parameters = (arity) =>
    abi.registers
      .slice(0, arity)
      .reverse()
      .map((register) => exact(abi.pop(register)));
  return [
    [
      [...literal, exact(abi.invoke('text_value')), exact(abi.push)],
      (...matches) => {
        const [label, ...fields] = matches.flatMap((match) => match[1] ?? []);
        const length = fields.pop();
        const text = texts.get(label);
        return text !== undefined &&
          fields.every((field) => field === label) &&
          utf8(text).length === Number(length)
          ? [['text-value', text]]
          : null;
      },
    ],
    [
      [...parameters(1), exact(abi.invoke('print_text_value'))],
      () => [['print-text-value']],
    ],
    ...machineIoOperationsFor(target).map((name) => [
      [
        ...parameters(machineIoParameters(name)),
        exact(abi.invoke(name)),
        exact(abi.push),
      ],
      () => [['host-io', name]],
    ]),
  ];
}
