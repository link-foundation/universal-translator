import { ioOperations } from '../meta/io.js';
import { textOperation } from '../meta/text-operations.js';
import { node } from '../meta/tree.js';

const operations = new Map(
  [...ioOperations].map(([kind, spec]) => [
    spec.name.replaceAll('-', '_'),
    { kind, parameters: spec.parameters.length, machine: spec.machine },
  ])
);
operations.set('process_arguments', {
  kind: 'ProcessArguments',
  parameters: 1,
});
operations.set('join_text', { kind: 'JoinText', parameters: 2 });
operations.set('show_integer', { kind: 'ShowInteger', parameters: 1 });

const available = [...operations].filter(([, spec]) => spec.machine !== false);
export const machineIoName = new Map(
  available.map(([name, { kind }]) => [kind, name])
);
export const machineIoOperations = new Set(available.map(([name]) => name));
export const machineIoParameters = (name) =>
  name === 'decode_utf8_slice' ? 3 : operations.get(name).parameters;

export function liftMachineIo(name, args) {
  if (name === 'decode_utf8_slice') {
    const [start, length, octets] = args;
    return textOperation('TextDecodeUtf8', [octets, start, length]);
  }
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
