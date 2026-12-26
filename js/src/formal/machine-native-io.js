import { machineIoOperationsFor, machineIoParameters } from './machine-io.js';
import { exact, readError } from './machine-reader-shared.js';
import { allFunctions, utf8 } from './machine-shared.js';

const errorTextCall = 'print_error_text';

export function nativeHostCalls(program, target) {
  const calls = new Set();
  const nativeErrorText = ['nasm', 'gas', 'arm64', 'llvm'].includes(target);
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
      } else if (operation === 'print-error-text' && nativeErrorText) {
        calls.add(errorTextCall);
      }
    }
  }
  return [...calls].sort();
}

export const machineHostSymbol = (name) => `ut_host_${name}`;
export const machineHostWrapper = (name) => `ut_bridge_${name}`;

const nasmAbi = {
  registers: ['rdi', 'rsi', 'rdx'],
  pop: (register) => `pop ${register}`,
  literal: (label, length) => [`lea rdi, [${label}]`, `mov rsi, ${length}`],
  invoke: (name) => `call ${machineHostWrapper(name)}`,
  push: 'push rax',
  prologue: ['push rbp', 'mov rbp, rsp', 'and rsp, -16'],
  epilogue: ['leave', 'ret'],
  external: (symbol) => `call ${symbol} wrt ..plt`,
};
const gasAbi = {
  registers: ['rdi', 'rsi', 'rdx'],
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
  registers: ['x0', 'x1', 'x2'],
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

function errorTextLiteral(target, label, length) {
  return abis[target].literal(
    target === 'nasm' ? `rel ${label}` : label,
    length
  );
}

function workerArgument(target, name) {
  if (name !== 'thread_start') {
    return [];
  }
  return {
    nasm: ['lea rsi, [rel ut_worker_dispatch]'],
    gas: ['leaq ut_worker_dispatch(%rip), %rsi'],
    arm64: [
      'adrp x1, ut_worker_dispatch',
      'add x1, x1, :lo12:ut_worker_dispatch',
    ],
  }[target];
}
function bridge(abi, name) {
  return [
    `${machineHostWrapper(name)}:`,
    ...abi.prologue,
    abi.external(machineHostSymbol(name)),
    ...abi.epilogue,
  ];
}

export function nativeIoEmitter(target, textLabel) {
  const abi = abis[target];
  const parameters = (arity) =>
    abi.registers.slice(0, arity).reverse().map(abi.pop);
  return {
    entry: abi.invoke('start'),
    operations: {
      'host-io': (name) => [
        ...parameters(machineIoParameters(name)),
        ...workerArgument(target, name),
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
      'print-error-text': (text) => [
        ...errorTextLiteral(target, textLabel(text), utf8(text).length),
        abi.invoke(errorTextCall),
      ],
    },
    complete: (calls) =>
      abi.prologue
        ? calls.flatMap((name) => [
            ...bridge(abi, name).map((line, index) =>
              index ? `    ${line}` : line
            ),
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

const utf8Decoder = new globalThis.TextDecoder('utf-8', {
  fatal: true,
  ignoreBOM: true,
});

export function nativeCStrings(data) {
  const strings = new Map();
  for (const [label, bytes] of data) {
    const end = bytes.indexOf(0);
    if (end < 0) {
      continue;
    }
    try {
      strings.set(
        label,
        utf8Decoder.decode(Uint8Array.from(bytes.slice(0, end)))
      );
    } catch {
      // The text ontology requires valid UTF-8 before the terminator.
    }
  }
  return strings;
}

export function nativeErrorTextRules(target, data, source) {
  const abi = abis[target];
  const symbol = machineHostSymbol(errorTextCall);
  const direct = abi.external
    ? abi.external(symbol)
    : abi.invoke(errorTextCall);
  if (!source.includes(direct)) {
    return [];
  }
  const shadowed = new RegExp(
    `^(?:${symbol}\\s*[:=]|\\.(?:set|equ|equiv|eqv|weakref|comm|lcomm)\\s+${symbol}\\s*,)`
  );
  if (
    source.some((line) => shadowed.test(line)) ||
    (target === 'nasm' && !source.includes(`extern ${symbol}`))
  ) {
    return [];
  }
  const literal = captureLines(
    errorTextLiteral(target, 'TEXT_LABEL', 'TEXT_LENGTH'),
    [
      ['TEXT_LABEL', '([$.A-Za-z_][$.A-Za-z0-9_]*)'],
      ['TEXT_LENGTH', '(\\d+)'],
    ]
  );
  if (target === 'arm64') {
    literal[2] = /^(?:ldr x1, =|mov x1, #)(\d+)$/;
  }
  const bridgeBody = abi.prologue ? bridge(abi, errorTextCall) : [];
  const hasBridge =
    bridgeBody.length &&
    source.some((_, index) =>
      bridgeBody.every((line, offset) => source[index + offset] === line)
    );
  const calls = hasBridge ? [direct, abi.invoke(errorTextCall)] : [direct];
  return calls.map((call) => [
    [...literal, exact(call)],
    (...matches) => {
      const label = matches[0][1];
      const bytes = data.get(label);
      const length = Number(matches.at(-2)[1]);
      if (
        bytes &&
        length <= bytes.length &&
        (target !== 'arm64' || matches[1][1] === label)
      ) {
        try {
          return [
            [
              'print-error-text',
              utf8Decoder.decode(Uint8Array.from(bytes.slice(0, length))),
            ],
          ];
        } catch {
          // Reject partial or invalid UTF-8.
        }
      }
      throw readError(
        target,
        matches[0][0],
        'invalid standard error byte range'
      );
    },
  ]);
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
        ...workerArgument(target, name).map((line) => exact(line)),
        exact(abi.invoke(name)),
        exact(abi.push),
      ],
      () => [['host-io', name]],
    ]),
  ];
}
