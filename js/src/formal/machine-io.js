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
  ['read_byte', 'ReadByte'],
  ['write_byte', 'WriteByte'],
  ['text_scalar_characters', 'TextCharacters'],
  ['text_scalar_at', 'TextItem'],
  ['text_scalar_slice', 'TextSlice'],
  ['text_scalar_compare', 'TextCompare'],
]);
for (const [name, kind] of scalarOperations) {
  operations.set(name, { kind, parameters: runtimeOperations[kind].arity });
}

// The host ABI returns zero after an effect. Emit the effect before using
// or discarding that value, so a following read sees the changed filesystem.
export function machineFileEffect(name) {
  const spec = ioOperations.get(operations.get(name)?.kind);
  return (
    name === 'write_byte' ||
    (spec?.result === 'nothing' && (spec.stream || spec.filesystem))
  );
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
// Assembly and WAT pass binary64 bits in integer registers. The typed
// backends need a distinct signature for the last operand or result.
const typed = (target) => ['jvm', 'cil', 'llvm'].includes(target);
const values = new Map();
function register(name, spec) {
  values.set(name, spec);
  operations.set(name, spec);
  if (!name.endsWith('_f64')) {
    typedWasmIoImports.set(name, name);
  }
}
for (const [operation, { arity, stores, result }] of collectionOperations) {
  const name = operation.replaceAll('-', '_');
  const spec = { kind: 'CollectionCall', parameters: arity, operation };
  register(name, spec);
  if (stores !== undefined || result === 'element') {
    register(`${name}_f64`, {
      ...spec,
      realInput: stores !== undefined,
      realResult: result === 'element',
    });
  }
}
register('show_boolean', { kind: 'ShowBoolean', parameters: 1 });
const power = { kind: 'Binary', parameters: 2 };
for (const name of ['power_integer_real', 'power_real']) {
  register(name, power);
  register(`${name}_f64`, {
    ...power,
    realInput: true,
    realBase: name === 'power_real',
    realResult: true,
  });
}

// Distinct signatures preserve the base sort without inserting a conversion
// that would turn a source integer into a real during lifting.
export function machinePowerName(base, target) {
  const name = base === 'integer' ? 'power_integer_real' : 'power_real';
  return typed(target) ? `${name}_f64` : name;
}

const absolute = { kind: 'AbsoluteValue', parameters: 1 };
register('absolute_integer', absolute);
register('absolute_real', absolute);
register('absolute_real_f64', {
  ...absolute,
  realInput: true,
  realResult: true,
});

// The machine has one untagged word per element. Mixing element types
// could otherwise turn a number into a pointer on native targets.
function validCollection(node, spec, types) {
  const [receiver, key] = node.arguments;
  if (spec.key && key?.type !== 'text') {
    return false;
  }
  if (spec.access && receiver?.type !== node.operation.split('-')[0]) {
    return false;
  }
  if (spec.stores === undefined) {
    return true;
  }
  const type = node.arguments[spec.stores].type;
  if (!['text', 'integer', 'real', 'boolean'].includes(type)) {
    return false;
  }
  if (!receiver.name) {
    return false;
  }
  if (types.has(receiver.name) && types.get(receiver.name) !== type) {
    return false;
  }
  types.set(receiver.name, type);
  return true;
}

export function machineValueName(node, target, types) {
  if (node.kind === 'AbsoluteValue') {
    if (node.type !== 'real') {
      return 'absolute_integer';
    }
    return typed(target) ? 'absolute_real_f64' : 'absolute_real';
  }
  if (node.kind !== 'CollectionCall') {
    return undefined;
  }
  const spec = collectionOperations.get(node.operation);
  if (
    node.arguments.length !== spec?.arity ||
    !validCollection(node, spec, types)
  ) {
    return undefined;
  }
  const real =
    node.arguments[spec.stores]?.type === 'real' ||
    (spec.result === 'element' && node.type === 'real');
  return (
    node.operation.replaceAll('-', '_') + (typed(target) && real ? '_f64' : '')
  );
}

export function hostTypes(name, integer, real, array) {
  const spec = operations.get(name);
  const args = Array(machineIoParameters(name)).fill(integer);
  if (spec.realBase) {
    args[0] = real;
  }
  if (spec.realInput) {
    args[args.length - 1] = real;
  }
  const result = spec.realResult
    ? real
    : machineArrayResults.has(name)
      ? array
      : integer;
  return [result, args];
}
export const machineArrayResults = new Set([
  'process_arguments',
  'read_file_lines',
  'list_directory',
  'read_file_bytes',
  'text_scalar_characters',
  'map_keys',
]);
export const machineIoName = (kind, target) =>
  commonMachineIoNames.get(kind) ?? extraMachineIoNames.get(target)?.get(kind);
export const machineIoOperations = new Set(available.map(([name]) => name));
export const machineIoOperationsFor = (target) => [
  ...machineIoOperations,
  ...[...values.keys()].filter((name) =>
    typed(target) ? !name.endsWith('_real') : !name.endsWith('_f64')
  ),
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
      operation: operations.get(name).operation,
      arguments: args,
    });
  }
  if (kind === 'Binary') {
    const [left, right] = args;
    return node('Binary', { operator: 'power', left, right, type: 'real' });
  }
  if (kind === 'AbsoluteValue') {
    return node(kind, {
      type: name.startsWith('absolute_real') ? 'real' : 'integer',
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
