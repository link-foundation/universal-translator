import { ioOperations } from '../meta/io.js';
import { node } from '../meta/tree.js';

export const machineHostIo = [
  'wat',
  'nasm',
  'gas',
  'arm64',
  'llvm',
  'cil',
  'jvm',
];

const operations = new Map(
  [...ioOperations].map(([kind, spec]) => [
    spec.name.replaceAll('-', '_'),
    { kind, parameters: spec.parameters.length },
  ])
);
operations.set('process_arguments', {
  kind: 'ProcessArguments',
  parameters: 1,
});
operations.set('join_text', { kind: 'JoinText', parameters: 2 });
operations.set('show_integer', { kind: 'ShowInteger', parameters: 1 });

export const machineIoName = new Map(
  [...operations].map(([name, { kind }]) => [kind, name])
);
export const machineIoOperations = new Set(operations.keys());
export const machineIoParameters = (name) => operations.get(name).parameters;

export function liftMachineIo(name, args) {
  const { kind } = operations.get(name);
  if (kind === 'ProcessArguments') {
    const [flag] = args;
    if (flag.kind !== 'Number' || ![0, 1].includes(flag.value)) {
      throw new Error('The machine arguments operation needs a constant flag');
    }
    return node(kind, { includeProgram: flag.value === 1 });
  }
  if (kind === 'JoinText') {
    const parts = args.flatMap((part) =>
      part.kind === 'Interpolation' ? part.parts : [part]
    );
    return node('Interpolation', { parts });
  }
  if (kind === 'ShowInteger') {
    return node('Interpolation', { parts: args });
  }
  return node(kind, { arguments: args });
}
