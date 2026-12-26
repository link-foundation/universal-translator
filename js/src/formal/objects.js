import targets from '../../../data/object-targets.json' with { type: 'json' };
import { SyntaxError } from './lexer.js';
import { avoidReserved, declaredNames } from './names.js';
import { portableRecordName, validRecord } from './record-model.js';
import { splitVersion } from './versions.js';
import { node, rewrite, walk } from '../meta/tree.js';
import {
  attachComments,
  inheritOrigin,
} from '../translation/source-origins.js';

export function supportsObjects(target) {
  const { id, version } = splitVersion(target);
  return (
    Object.hasOwn(targets, id) && (!version || targets[id].exclude !== version)
  );
}

export const objectSyntax = (id) =>
  targets[id] ?? targets[splitVersion(id).id] ?? {};

function error(parser, message) {
  return new SyntaxError(message, parser.peek().line);
}

export function portableMember(name) {
  return (
    (name === 'self' || portableRecordName(name)) &&
    avoidReserved(name, 'python') === name &&
    !name.startsWith('__') &&
    name !== 'constructor'
  );
}

export function readInstanceMethods(parser, comments = []) {
  const items = [...comments];
  parser.skipSeparators();
  while (!parser.is('}')) {
    if (parser.peek().type === 'comment') {
      items.push(parser.item());
    } else {
      const name = parser.expectName();
      const parameters = parser.parameterList();
      items.push(node('Function', { name, parameters, body: parser.block() }));
    }
    parser.skipSeparators();
  }
  parser.expect('}');
  return items;
}

function readFields(parser, constructor, receiver, parameters) {
  return constructor.body.statements
    .filter(
      ({ kind, expression }) =>
        kind !== 'Blank' &&
        !(
          constructor.name === '__init__' &&
          kind === 'Evaluate' &&
          expression.kind === 'Name' &&
          expression.name === 'pass'
        )
    )
    .map((statement) => {
      if (
        statement.kind !== 'PropertyAssignment' ||
        statement.object.kind !== 'Name' ||
        statement.object.name !== receiver ||
        statement.value.kind !== 'Name' ||
        !parameters.includes(statement.value.name) ||
        !portableMember(statement.property)
      ) {
        throw error(
          parser,
          'Expected a constructor assignment from a parameter to an instance field'
        );
      }
      return inheritOrigin(
        node('RecordField', {
          name: statement.property,
          parameter: statement.value.name,
        }),
        statement
      );
    });
}

function readReceiver(body, receiver) {
  const prefix = `${receiver}.`;
  return rewrite(body, (current) => {
    if (current.kind === 'Name' && current.name === receiver) {
      return node('ObjectSelf');
    }
    if (current.kind === 'Name' && current.name.startsWith(prefix)) {
      return node('Method', {
        receiver: node('ObjectSelf'),
        name: current.name.slice(prefix.length),
      });
    }
    if (current.kind === 'Call' && current.callee.startsWith(prefix)) {
      return node('Call', {
        callee: current.callee.slice(receiver.length),
        arguments: [node('ObjectSelf'), ...current.arguments],
      });
    }
    return current;
  });
}

function readInitializer(
  parser,
  definition,
  item,
  receiver,
  parameters,
  comments
) {
  const fields = readFields(parser, item, receiver, parameters);
  const record = node('RecordDefinition', {
    name: definition.name,
    parameters,
    fields,
  });
  if (!validRecord(record, portableMember)) {
    throw error(
      parser,
      'A class constructor requires one field per distinct parameter'
    );
  }
  return attachComments(
    { ...definition, parameters, fields, hasConstructor: true },
    'constructorComments',
    [...comments, ...(item.comments ?? [])]
  );
}

export function classDefinition(parser, name, items, language) {
  const python = language === 'python';
  const initializer = python ? '__init__' : 'constructor';
  const methods = [];
  const methodNames = new Set();
  const comments = [];
  let definition = node('ClassDefinition', {
    name,
    parameters: [],
    fields: [],
    methods,
  });
  for (const item of items) {
    if (item.kind === 'Comment') {
      comments.push(item);
      continue;
    }
    if (item.kind === 'Blank') {
      continue;
    }
    if (item.kind !== 'Function' || methodNames.has(item.name)) {
      throw error(parser, 'Expected distinct instance methods in a class');
    }
    methodNames.add(item.name);
    const parameters = item.parameters.slice(python ? 1 : 0);
    const receiver = python ? item.parameters[0]?.name : 'this';
    if (!receiver || parameters.some(({ name }) => name === receiver)) {
      throw error(parser, 'An instance method requires a distinct receiver');
    }
    if (item.name === initializer) {
      definition = readInitializer(
        parser,
        definition,
        item,
        receiver,
        parameters.map(({ name }) => name),
        comments
      );
    } else {
      if (!portableMember(item.name)) {
        throw error(parser, `Unsupported instance method name ${item.name}`);
      }
      const method = inheritOrigin(
        node('InstanceMethod', {
          name: item.name,
          parameters,
          body: readReceiver(item.body, receiver),
        }),
        item
      );
      methods.push(attachComments(method, 'comments', comments));
    }
    comments.length = 0;
  }
  if (!portableMember(name)) {
    throw error(parser, `Unsupported class name ${name}`);
  }
  return definition;
}

function member(current, declared) {
  if (current.kind === 'Method') {
    return [current.receiver, current.name];
  }
  const spelling = current.kind === 'Call' ? current.callee : current.name;
  const dot = spelling.indexOf('.');
  if (current.kind === 'Call' && dot === 0) {
    return [current.arguments[0], spelling.slice(1)];
  }
  const receiver = spelling.slice(0, dot);
  return dot > 0 && declared.has(receiver)
    ? [node('Name', { name: receiver }), spelling.slice(dot + 1)]
    : [];
}

export function recognizeObjects(program, { from }) {
  const classes = new Set();
  const methods = new Set();
  const fields = new Set();
  for (const definition of program.definitions ?? []) {
    if (definition.kind === 'ClassDefinition') {
      classes.add(definition.name);
      definition.methods.forEach(({ name }) => methods.add(name));
      definition.fields.forEach(({ name }) => fields.add(name));
    }
  }
  if (classes.size === 0) {
    return program;
  }
  const declared = declaredNames(program);
  const usesNew = splitVersion(from).id !== 'python';
  return rewrite(program, (current) => {
    if (current.kind === 'Call') {
      const className = usesNew
        ? current.callee.startsWith('new ') && current.callee.slice(4)
        : current.callee;
      if (classes.has(className)) {
        return node('ObjectConstruction', {
          className,
          arguments: current.arguments,
        });
      }
      const [object, property] = member(current, declared);
      if (object && methods.has(property)) {
        const args = current.callee.startsWith('.')
          ? current.arguments.slice(1)
          : current.arguments;
        return node('MethodCall', { object, property, arguments: args });
      }
    }
    if (current.kind === 'Name' || current.kind === 'Method') {
      const [object, property] = member(current, declared);
      if (object && fields.has(property)) {
        return node('ObjectFieldRead', { object, property });
      }
    }
    if (current.kind === 'PropertyAssignment' && fields.has(current.property)) {
      return { ...current, kind: 'ObjectFieldWrite' };
    }
    return current;
  });
}

function pythonReceiver(occupied) {
  let receiver = 'self';
  while (occupied.has(receiver)) {
    receiver += '_';
  }
  return receiver;
}

function methodPrefix(syntax, body) {
  let prefix = syntax.procedure ?? syntax.method ?? '';
  if (syntax.procedure) {
    walk(body, (item) => {
      if (item.kind === 'Return' && item.value) {
        prefix = syntax.method;
      }
    });
  }
  return prefix;
}

function writeInitializer(emitter, definition, parameter) {
  const { name, parameters, fields } = definition;
  const python = emitter.id === 'python';
  const syntax = objectSyntax(emitter.id);
  const member = syntax.member ?? '.';
  if (syntax.field !== undefined) {
    for (const field of fields) {
      emitter.line(
        `${syntax.field}${emitter.variable(field.name)}${syntax.suffix ?? ''};`
      );
    }
  }
  if (definition.hasConstructor === true) {
    emitter.comments(definition, 'constructorComments');
    const receiver = python ? pythonReceiver(new Set(parameters)) : 'this';
    const names = python
      ? [receiver, ...parameters]
      : parameters.map(parameter);
    const init = python
      ? 'def __init__'
      : syntax.field !== undefined
        ? syntax.constructor.replace('{name}', name)
        : 'constructor';
    emitter.openBlock(`${init}(${names.join(', ')})`);
    for (const field of fields) {
      emitter.recordField(
        field,
        `${emitter.variable(receiver)}${member}${field.name} = ${emitter.variable(field.parameter)}${emitter.terminator()}`
      );
    }
    if (python && fields.length === 0) {
      emitter.line('pass');
    }
    emitter.closeBlock();
  }
}

export function writeClass(emitter, definition) {
  const python = emitter.id === 'python';
  const { name, methods } = definition;
  const syntax = objectSyntax(emitter.id);
  const parameter = (name) =>
    `${syntax.parameter ?? ''}${emitter.variable(name)}${syntax.suffix ?? ''}`;
  emitter.comments(definition);
  emitter.openBlock(`class ${name}`);
  writeInitializer(emitter, definition, parameter);
  for (const method of methods) {
    const names = method.parameters.map(({ name }) => parameter(name));
    const occupied = new Set(names);
    walk(method.body, (current) => {
      if (current.name && current.kind !== 'Method') {
        occupied.add(emitter.variable(current.name));
      }
    });
    const receiver = python ? pythonReceiver(occupied) : 'this';
    emitter.comments(method);
    emitter.openBlock(
      python
        ? `def ${method.name}(${[receiver, ...names].join(', ')})`
        : `${methodPrefix(syntax, method.body)}${method.name}(${names.join(', ')})`
    );
    emitter.body(
      rewrite(method.body, (current) =>
        current.kind === 'ObjectSelf'
          ? node('Name', { name: receiver })
          : current
      )
    );
    emitter.closeBlock();
  }
  if (python && methods.length === 0 && definition.hasConstructor !== true) {
    emitter.line('pass');
  }
  emitter.closeBlock();
}

export function writeObjectExpression(emitter, expression) {
  switch (expression.kind) {
    case 'ObjectConstruction': {
      const prefix = emitter.id === 'python' ? '' : 'new ';
      return `${prefix}${expression.className}(${expression.arguments.map((arg) => emitter.expression(arg)).join(', ')})`;
    }
    case 'ObjectFieldRead':
      return `${emitter.expression(expression.object, 100)}${objectSyntax(emitter.id).member ?? '.'}${expression.property}`;
    case 'MethodCall':
      return `${emitter.expression(expression.object, 100)}${objectSyntax(emitter.id).member ?? '.'}${expression.property}(${expression.arguments.map((arg) => emitter.expression(arg)).join(', ')})`;
    default:
      throw new Error(`Unknown object expression ${expression.kind}`);
  }
}
