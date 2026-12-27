import { avoidReserved } from './names.js';
import { writeClass, portableMember } from './objects.js';
import {
  dynamicRecords,
  portableRecordName,
  recordSorts,
  validRecord,
} from './record-model.js';
import { recordLiteralType } from './record-instances.js';

function typescriptParameters(emitter, parameters, fields) {
  const types = new Map();
  for (const field of fields) {
    const type =
      { integer: 'number', real: 'number', text: 'string', boolean: 'boolean' }[
        field.type
      ] ?? 'unknown';
    types.set(field.parameter, type);
    emitter.recordField(field, `declare ${field.name}: ${type};`);
  }
  return parameters.map((name) => `${name}: ${types.get(name)}`);
}

function checkClassName(emitter, definition) {
  if (
    emitter.id === 'csharp' &&
    (['Program', 'System', 'Main'].includes(definition.name) ||
      definition.fields.some((field) => field.name === definition.name))
  ) {
    throw new Error('Conflicting C# record member');
  }
  if (emitter.id === 'python' && definition.name === 'str') {
    throw new Error('A Python record named str would hide text conversion');
  }
}
export function writeRecord(emitter, definition) {
  if (!validRecord(definition)) {
    throw new Error(
      'A record requires one field per distinct constructor parameter'
    );
  }
  checkClassName(emitter, definition);
  if (emitter.id === 'python' || dynamicRecords.includes(emitter.id)) {
    if (
      !validRecord(
        definition,
        (name) =>
          portableMember(name) && avoidReserved(name, emitter.id) === name
      )
    ) {
      throw new Error(`Unsupported ${emitter.syntax.label} record member`);
    }
    return writeClass(emitter, {
      ...definition,
      hasConstructor: true,
      methods: [],
    });
  }
  const { name, parameters, fields } = definition;
  emitter.comments(definition);
  if (['javascript', 'typescript'].includes(emitter.id)) {
    emitter.openBlock(`class ${name}`);
    const args =
      emitter.id === 'typescript'
        ? typescriptParameters(emitter, parameters, fields)
        : parameters;
    emitter.comments(definition, 'constructorComments');
    const prefix = emitter.id === 'typescript' ? 'public ' : '';
    emitter.openBlock(`${prefix}constructor(${args.join(', ')})`);
    for (const field of fields) {
      emitter.recordField(field, `this.${field.name} = ${field.parameter};`);
    }
  } else {
    const declared = new Map(
      fields.map((field) => [field.parameter, recordSorts.get(field.type)])
    );
    const types = new Map(
      parameters
        .filter((parameter) => !declared.get(parameter))
        .map((parameter, index) => {
          const candidate = `Field${index}`;
          return [
            parameter,
            name === candidate ? `${candidate}Type` : candidate,
          ];
        })
    );
    const generic = types.size ? `<${[...types.values()].join(', ')}>` : '';
    emitter.openBlock(`pub struct ${name}${generic}`);
    for (const field of fields) {
      emitter.recordField(
        field,
        `pub ${field.name}: ${declared.get(field.parameter) ?? types.get(field.parameter)},`
      );
    }
    emitter.closeBlock();
    emitter.line();
    emitter.openBlock(`impl${generic} ${name}${generic}`);
    emitter.comments(definition, 'constructorComments');
    const args = parameters
      .map(
        (parameter) =>
          `${parameter}: ${declared.get(parameter) ?? types.get(parameter)}`
      )
      .join(', ');
    emitter.openBlock(`pub fn new(${args}) -> Self`);
    emitter.openBlock('Self');
    for (const field of fields) {
      emitter.recordField(field, `${field.name}: ${field.parameter},`);
    }
    emitter.closeBlock();
  }
  emitter.closeBlock();
  emitter.closeBlock();
}

export function writeRecordField(emitter, { object, property }) {
  if (!portableRecordName(property) || object?.kind !== 'Name') {
    throw new Error('A record field access requires a named object and field');
  }
  return `${emitter.expression(object)}.${property}`;
}

// Keep dynamic integer fields wide across construction and later writes.
export function recordValue(emitter, value) {
  const written = emitter.expression(value);
  return emitter.id === 'csharp' && recordLiteralType(value) === 'integer'
    ? `${written}L`
    : written;
}

export function writeRecordExpression(emitter, expression) {
  if (expression.kind === 'RecordFieldRead') {
    return writeRecordField(emitter, expression);
  }
  if (
    !portableRecordName(expression.record) ||
    !Array.isArray(expression.arguments) ||
    !expression.arguments.every(recordLiteralType)
  ) {
    throw new Error('A record constructor requires scalar literal arguments');
  }
  const rust = emitter.id === 'rust';
  const parameters = expression.arguments.map((value) => {
    const written = recordValue(emitter, value);
    return rust && recordLiteralType(value) === 'integer'
      ? `${written} as i64`
      : written;
  });
  if (emitter.id === 'python') {
    return `${expression.record}(${parameters.join(', ')})`;
  }
  const name = rust ? `${expression.record}::new` : `new ${expression.record}`;
  return `${name}(${parameters.join(', ')})`;
}

// Python and C# spell boolean values with an initial capital. Limit the text
// conversion to printed fields so assignments still store booleans.
export function recordOutput(value, id) {
  if (!['python', 'csharp'].includes(id)) {
    return value;
  }
  if (value.kind === 'Interpolation') {
    return {
      ...value,
      parts: value.parts.map((part) => recordOutput(part, id)),
    };
  }
  if (
    id === 'csharp' &&
    value.kind === 'RecordFieldRead' &&
    ['integer', 'real'].includes(value.type)
  ) {
    return {
      kind: 'Call',
      callee: 'System.Convert.ToString',
      arguments: [
        value,
        {
          kind: 'Name',
          name: 'System.Globalization.CultureInfo.InvariantCulture',
        },
      ],
    };
  }
  if (value.kind !== 'RecordFieldRead' || value.type !== 'boolean') {
    return value;
  }
  return {
    kind: 'Call',
    callee: id === 'python' ? '.lower' : '.ToLowerInvariant',
    type: 'text',
    arguments: [
      {
        kind: 'Call',
        callee: id === 'python' ? 'str' : 'System.Convert.ToString',
        arguments: [value],
      },
    ],
  };
}
