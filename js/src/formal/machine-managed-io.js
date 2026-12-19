import { machineIoOperationsFor, machineIoParameters } from './machine-io.js';
import { exact } from './machine-reader-shared.js';

export const cilErrorStream =
  'call class [System.Runtime]System.IO.TextWriter [System.Console]System.Console::get_Error()';
export const cilWriteError = (method) =>
  `callvirt instance void [System.Runtime]System.IO.TextWriter::${method}(string)`;

export function managedHostCall(target, name) {
  const cil = target === 'cil';
  if (name === 'start') {
    return cil
      ? 'call void [MachineHostIO]MachineHostIO::start(string[])'
      : 'invokestatic MachineHostIO/start([Ljava/lang/String;)V';
  }
  if (name === 'text_value') {
    return cil
      ? 'call int64 [MachineHostIO]MachineHostIO::text_value(string)'
      : 'invokestatic MachineHostIO/text_value(Ljava/lang/String;)J';
  }
  const print = name === 'print_text_value';
  if (name === 'write_file_bytes') {
    return cil
      ? 'call int64 [MachineHostIO]MachineHostIO::write_file_bytes(int64, int64[])'
      : 'invokestatic MachineHostIO/write_file_bytes(J[J)J';
  }
  const array = [
    'process_arguments',
    'read_file_lines',
    'read_file_bytes',
  ].includes(name);
  const arity = print ? 1 : machineIoParameters(name);
  if (cil) {
    const result = print ? 'void' : array ? 'int64[]' : 'int64';
    const args = Array(arity).fill('int64').join(', ');
    return `call ${result} [MachineHostIO]MachineHostIO::${name}(${args})`;
  }
  const descriptor = print ? 'V' : array ? '[J' : 'J';
  return `invokestatic MachineHostIO/${name}(${'J'.repeat(arity)})${descriptor}`;
}

export const managedHostEntry = (target) => [
  target === 'cil' ? 'ldarg 0' : 'aload_0',
  managedHostCall(target, 'start'),
];

export function managedHostRules(target, decodeText) {
  const literal = target === 'cil' ? /^ldstr (.*)$/ : /^ldc (".*")$/;
  return [
    [
      [literal, exact(managedHostCall(target, 'text_value'))],
      ([, text]) => [['text-value', decodeText(text)]],
    ],
    [
      [exact(managedHostCall(target, 'print_text_value'))],
      () => [['print-text-value']],
    ],
    ...machineIoOperationsFor(target).map((name) => [
      [exact(managedHostCall(target, name))],
      () => [['host-io', name]],
    ]),
  ];
}
