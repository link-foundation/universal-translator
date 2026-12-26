import { collectionOperations } from '../meta/collections.js';
import { ioOperations } from '../meta/io.js';
import {
  runtimeOperation,
  runtimeOperations,
} from '../meta/runtime-operations.js';
import { node } from '../meta/tree.js';
import { machineTargetIds } from './machine-targets.js';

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
operations.set('random_below', {
  kind: 'RandomBelow',
  parameters: 1,
  machine: false,
});
export const machineTextLengths = new Map([
  ['text_utf16_length', 'TextUtf16Length'],
  ['text_utf8_length', 'TextUtf8Length'],
  ['text_scalar_length', 'TextLength'],
]);
for (const [name, kind] of machineTextLengths) {
  operations.set(name, { kind, parameters: 1 });
}
const scalarOperations = new Map([
  ['text_scalar_characters', 'TextCharacters'],
  ['text_scalar_at', 'TextItem'],
  ['text_scalar_slice', 'TextSlice'],
  ['text_scalar_compare', 'TextCompare'],
]);
for (const [name, kind] of scalarOperations) {
  operations.set(name, { kind, parameters: runtimeOperations[kind].arity });
}

const available = [...operations].filter(([, spec]) => spec.machine !== false);
const commonMachineIoNames = new Map(
  available.map(([name, { kind }]) => [kind, name])
);
const nativeOperations = new Map([
  ['ReadFileBytes', 'read_file_bytes'],
  ['WriteFileBytes', 'write_file_bytes'],
  ['RandomBelow', 'random_below'],
]);
const extraMachineIoNames = new Map(
  machineTargetIds.map((target) => [target, nativeOperations])
);
export const typedWasmIoImports = new Map([
  ['read_file_bytes', 'read_file_bytes_into_array'],
  ['write_file_bytes', 'write_file_bytes_from_array'],
  ['random_below', 'random_below'],
]);
const wasmCollections = new Map();
for (const [operation, { arity }] of collectionOperations) {
  const name = operation.replaceAll('-', '_');
  wasmCollections.set(name, operation);
  typedWasmIoImports.set(name, name);
  operations.set(name, { kind: 'CollectionCall', parameters: arity });
}
for (const name of ['absolute_integer', 'absolute_real']) {
  typedWasmIoImports.set(name, name);
  operations.set(name, { kind: 'AbsoluteValue', parameters: 1 });
}
export function wasmValueName(node) {
  if (node.kind === 'AbsoluteValue') {
    return node.type === 'real' ? 'absolute_real' : 'absolute_integer';
  }
  if (
    node.kind === 'CollectionCall' &&
    node.arguments.length === collectionOperations.get(node.operation)?.arity
  ) {
    return node.operation.replaceAll('-', '_');
  }
  return undefined;
}
export const machineArrayResults = new Set([
  'process_arguments',
  'read_file_lines',
  'read_file_bytes',
  'text_scalar_characters',
  'map_keys',
]);
export const machineIoName = (kind, target) =>
  commonMachineIoNames.get(kind) ?? extraMachineIoNames.get(target)?.get(kind);
export const machineIoOperations = new Set(available.map(([name]) => name));
export const machineIoOperationsFor = (target) => [
  ...machineIoOperations,
  ...(extraMachineIoNames.get(target)?.values() ?? []),
];
export const machineIoParameters = (name) =>
  ({ decode_utf8_slice: 3, decode_binary64_le: 2, encode_binary64_le: 1 })[
    name
  ] ?? operations.get(name).parameters;

export function wasmIoSignature(name) {
  const parameters = ' i64'.repeat(machineIoParameters(name));
  return `${parameters ? `(param${parameters}) ` : ''}(result i64)`;
}

export function liftMachineIo(name, args) {
  if (name === 'random_below') {
    const draw = runtimeOperation('RandomBelow', args);
    if (!draw) {
      throw new Error('The machine random draw needs a positive literal bound');
    }
    return draw;
  }
  const textOperation =
    machineTextLengths.get(name) ?? scalarOperations.get(name);
  if (textOperation) {
    return runtimeOperation(textOperation, args);
  }
  if (name === 'decode_binary64_le') {
    return runtimeOperation('DecodeFloat64LE', args);
  }
  if (name === 'encode_binary64_le') {
    return runtimeOperation('EncodeFloat64LE', args);
  }
  if (name === 'decode_utf8_slice') {
    const [start, length, octets] = args;
    return runtimeOperation('TextDecodeUtf8', [octets, start, length]);
  }
  return liftHostOperation(name, args);
}

function liftHostOperation(name, args) {
  const { kind } = operations.get(name);
  if (kind === 'CollectionCall') {
    return node(kind, {
      operation: wasmCollections.get(name),
      arguments: args,
    });
  }
  if (kind === 'AbsoluteValue') {
    return node(kind, {
      type: name === 'absolute_real' ? 'real' : 'integer',
      arguments: args,
    });
  }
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
