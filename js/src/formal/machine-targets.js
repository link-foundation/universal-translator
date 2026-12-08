// Descriptions shared by the grammar rules and machine writers.
export const machineTargets = {
  nasm: {
    label: 'x86-64 assembly (NASM)',
    machine: true,
    naming: 'snake',
    lineComment: ';',
    quotes: ['"', "'", '`'],
    terms: { call: 'call instruction', routine: 'procedure' },
  },
  gas: {
    label: 'x86-64 assembly (GNU as, AT&T)',
    machine: true,
    naming: 'snake',
    lineComment: '#',
    blockComment: ['/*', '*/'],
    terms: { call: 'call instruction', routine: 'function' },
  },
  arm64: {
    label: 'ARM64 assembly',
    machine: true,
    naming: 'snake',
    lineComment: '//',
    blockComment: ['/*', '*/'],
    terms: { call: 'branch instruction', routine: 'function' },
  },
  cil: {
    label: 'CIL',
    machine: true,
    naming: { function: 'pascal', variable: 'camel' },
    lineComment: '//',
    blockComment: ['/*', '*/'],
    quotes: ['"', "'"],
    terms: { call: 'method call', routine: 'method' },
  },
  jvm: {
    label: 'JVM bytecode',
    machine: true,
    naming: 'camel',
    lineComment: ';',
    terms: { call: 'method call', routine: 'method' },
  },
  llvm: {
    label: 'LLVM IR',
    machine: true,
    naming: 'snake',
    lineComment: ';',
    terms: { call: 'call instruction', routine: 'function' },
  },
  wat: {
    nestedComments: true,
    label: 'WebAssembly text',
    machine: true,
    naming: 'snake',
    lineComment: ';;',
    blockComment: ['(;', ';)'],
    terms: { call: 'call instruction', routine: 'function' },
  },
};

export const machineTargetIds = Object.keys(machineTargets);

export const supportsMachineArrayParameters = (target) =>
  target === 'cil' || target === 'llvm' || target === 'wat';
