// Preserve case-sensitive class and member names in quoted slots. Parameters
// and method bodies use the same local vocabulary as ordinary functions.
import { node } from '../meta/tree.js';
import { attachComments } from '../translation/source-origins.js';

export function memberName({ property }) {
  if (
    property?.kind !== 'Text' ||
    typeof property.value !== 'string' ||
    !/^[A-Za-z_][A-Za-z0-9_]*$/u.test(property.value) ||
    property.value.startsWith('__') ||
    property.value === 'constructor'
  ) {
    throw new Error('Expected a portable class or member name');
  }
  return property.value;
}

export function objectExpression(key, slots) {
  if (key === 'object-self') {
    return node('ObjectSelf');
  }
  const property = memberName(slots);
  if (key === 'object-get') {
    return node('ObjectFieldRead', { object: slots.object, property });
  }
  const args = slots.arguments ?? [];
  return key.startsWith('object-new')
    ? node('ObjectConstruction', { className: property, arguments: args })
    : node('MethodCall', { object: slots.object, property, arguments: args });
}

export function readClass({ key, slots }, body) {
  const parameters = slots.parameters ?? [];
  const fields = [];
  const methods = [];
  const names = new Set();
  let notes = [];
  const constructorNotes = [];
  for (const item of body.statements) {
    if (item.kind === 'Comment') {
      notes.push(item);
    } else if (item.kind === 'RecordField' && !methods.length) {
      constructorNotes.push(...notes);
      notes = [];
      fields.push(item);
    } else if (item.kind === 'InstanceMethod' && !names.has(item.name)) {
      methods.push(attachComments(item, 'comments', notes));
      names.add(item.name);
      notes = [];
    } else {
      throw new Error('Expected fields followed by distinct instance methods');
    }
  }
  const name = memberName(slots);
  const inputs = new Set(parameters);
  const labels = new Set(fields.map((field) => field.name));
  if (
    inputs.size !== parameters.length ||
    fields.length !== parameters.length ||
    labels.size !== fields.length ||
    fields.some((field) => !inputs.delete(field.parameter))
  ) {
    throw new Error(
      'A class constructor requires one field per distinct parameter'
    );
  }
  const instance = node('ClassDefinition', {
    name,
    parameters,
    fields,
    methods,
  });
  if (key !== 'object-class') {
    instance.hasConstructor = true;
    attachComments(instance, 'constructorComments', [
      ...constructorNotes,
      ...notes,
    ]);
  }
  return instance;
}
