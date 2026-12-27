import { avoidReserved } from './names.js';

const strictWords =
  '_ abstract become box do final gen implements interface macro override priv protected public try typeof union unsized virtual yield'.split(
    ' '
  );

export function portableRecordName(name) {
  return (
    typeof name === 'string' &&
    /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) &&
    !['__proto__', 'Self', 'arguments', 'eval', ...strictWords].includes(
      name
    ) &&
    avoidReserved(name, 'javascript') === name &&
    avoidReserved(name, 'rust') === name
  );
}

export const dynamicRecords = ['csharp', 'dart', 'groovy'];

export function supportsRecords(syntax) {
  return (
    dynamicRecords.includes(syntax.id) ||
    ['rust', 'python', 'typescript'].includes(syntax.id) ||
    (syntax.id === 'javascript' && syntax.declarationKeyword !== 'var')
  );
}

export const recordSorts = new Map([
  ['integer', 'i64'],
  ['boolean', 'bool'],
  ['text', "&'static str"],
  ['real', 'f64'],
]);

function validField(field, portableName) {
  return (
    field?.kind === 'RecordField' &&
    portableName(field.name) &&
    (field.type === undefined || recordSorts.has(field.type))
  );
}

export function validRecord(definition, portableName = portableRecordName) {
  const { name, parameters, fields } = definition;
  if (
    definition.kind !== 'RecordDefinition' ||
    !portableName(name) ||
    !Array.isArray(parameters) ||
    !Array.isArray(fields) ||
    parameters.length !== fields.length ||
    !parameters.every(portableName)
  ) {
    return false;
  }
  const inputs = new Set(parameters);
  const names = new Set();
  const bound = new Set();
  for (const field of fields) {
    if (
      !validField(field, portableName) ||
      names.has(field.name) ||
      !inputs.has(field.parameter) ||
      bound.has(field.parameter)
    ) {
      return false;
    }
    names.add(field.name);
    bound.add(field.parameter);
  }
  return inputs.size === parameters.length;
}
