import { javaClassItems } from './callbacks.js';
import { node } from '../meta/tree.js';
import {
  attachComments,
  inheritOrigin,
} from '../translation/source-origins.js';
import { SyntaxError } from './lexer.js';
import {
  dynamicRecords,
  recordSorts,
  supportsRecords,
  validRecord,
} from './record-model.js';
import {
  classDefinition,
  readInstanceMethods,
  objectSyntax,
} from './objects.js';

function skipLines(parser) {
  while (parser.peek().type === 'newline') {
    parser.next();
  }
}

function recordError(parser, message) {
  return new SyntaxError(message, parser.peek().line);
}

function record(parser, name, parameters, fields, comments) {
  const definition = node('RecordDefinition', { name, parameters, fields });
  if (!validRecord(definition)) {
    throw recordError(
      parser,
      'A record requires one field per distinct constructor parameter'
    );
  }
  return comments.length
    ? attachComments(definition, 'constructorComments', comments)
    : definition;
}

export function isNamespaceOrClass(parser, modifiers) {
  let offset = 0;
  while (modifiers.has(parser.peek(offset).value)) {
    offset += 1;
  }
  const token = parser.peek(offset);
  return (
    token.type === 'name' &&
    ['class', 'namespace', 'object'].includes(token.value) &&
    parser.peek(offset + 1).type === 'name'
  );
}

function asRecord(definition) {
  if (definition.hasConstructor && !definition.methods.length) {
    const candidate = { ...definition, kind: 'RecordDefinition' };
    delete candidate.hasConstructor;
    delete candidate.methods;
    if (!candidate.constructorComments?.length) {
      delete candidate.constructorComments;
    }
    if (validRecord(candidate)) {
      return candidate;
    }
  }
  return definition;
}

export function readClass(parser, modifiers) {
  const start = parser.position;
  while (modifiers.has(parser.peek().value)) {
    parser.next();
  }
  const modified = parser.position !== start;
  const kind = parser.next().value;
  const name = parser.expectName();
  if (parser.syntax.id === 'python' && kind === 'class') {
    const definition = classDefinition(
      parser,
      name,
      parser.block().statements,
      'python'
    );
    return asRecord(definition);
  }
  if (
    parser.syntax.id === 'scala' &&
    parser.is('extends') &&
    parser.is('App', 1)
  ) {
    parser.position += 2;
  }
  skipLines(parser);
  parser.expect('{');
  const instance = readInstance(parser, name, kind, modified);
  if (instance) {
    return instance;
  }
  parser.classDepth = (parser.classDepth ?? 0) + 1;
  try {
    const items = parser.items(() => parser.is('}'));
    parser.expect('}');
    return node('Class', {
      form: kind,
      name,
      items:
        parser.syntax.id === 'java'
          ? javaClassItems(items, name, parser.peek().line)
          : items,
    });
  } finally {
    parser.classDepth -= 1;
  }
}

// Accept the instance-member subset only when a complete field or method
// signature matches. Static classes continue through the ordinary reader.
function readDynamicClass(parser, name) {
  const syntax = objectSyntax(parser.syntax.id);
  const start = parser.position;
  const fields = [];
  const items = [];
  const words = (prefix) => prefix.trim().split(' ').filter(Boolean);
  const matches = (prefix, after = []) =>
    [...words(prefix), ...after].every((word, i) =>
      word === null ? parser.peek(i).type === 'name' : parser.is(word, i)
    );
  const fieldSuffix = words(syntax.suffix ?? '');
  const constructor = syntax.constructor.replace('{name}', name);
  parser.skipSeparators();
  while (!parser.is('}')) {
    if (parser.peek().type === 'comment') {
      items.push(parser.item());
    } else if (matches(syntax.field, [null, ...fieldSuffix, ';'])) {
      parser.position += words(syntax.field).length;
      fields.push(parser.expectName());
      parser.position += fieldSuffix.length + 1;
    } else {
      let method;
      if (matches(constructor, ['('])) {
        parser.position += words(constructor).length;
        method = 'constructor';
      } else {
        const prefix = [syntax.method, syntax.procedure].find(
          (word) => word !== undefined && matches(word, [null, '('])
        );
        if (prefix === undefined) {
          parser.position = start;
          return undefined;
        }
        parser.position += words(prefix).length;
        method = parser.expectName();
      }
      const parameters = commaList(parser, '(', ')', () => {
        for (const word of words(syntax.parameter ?? '')) {
          parser.expect(word);
        }
        const parameter = parser.expectName();
        for (const word of fieldSuffix) {
          parser.expect(word);
        }
        return { name: parameter };
      });
      items.push(
        node('Function', { name: method, parameters, body: parser.block() })
      );
    }
    parser.skipSeparators();
  }
  if (!items.some((item) => item.kind === 'Function')) {
    parser.position = start;
    return undefined;
  }
  parser.expect('}');
  const definition = classDefinition(parser, name, items, parser.syntax.id);
  if (
    fields.length !== definition.fields.length ||
    !definition.fields.every((field) => fields.includes(field.name))
  ) {
    throw recordError(
      parser,
      'Expected a declared field for each constructor assignment'
    );
  }
  return dynamicRecords.includes(parser.syntax.id)
    ? asRecord(definition)
    : definition;
}

function jsInstanceStarts(parser) {
  let offset = 0;
  while (['newline', 'comment'].includes(parser.peek(offset).type)) {
    offset += 1;
  }
  return parser.peek(offset).type === 'name' && parser.is('(', offset + 1);
}

function readType(parser) {
  parser.expect(':');
  const type = parser.expectName();
  if (!['string', 'number', 'boolean', 'unknown'].includes(type)) {
    throw recordError(parser, 'Expected a scalar record type');
  }
  return type;
}

function readTypedRecord(parser, name) {
  const declared = new Map();
  while (parser.accept('declare')) {
    const field = parser.expectName();
    if (declared.has(field)) {
      throw recordError(parser, 'Duplicate record field');
    }
    declared.set(field, readType(parser));
    parser.expect(';');
    parser.skipSeparators();
  }
  return readJsInstance(parser, name, declared);
}

function readJsInstance(parser, name, declared) {
  parser.skipSeparators();
  const comments = [];
  while (parser.peek().type === 'comment') {
    comments.push(parser.item());
    parser.skipSeparators();
  }
  if (declared) {
    parser.accept('public');
  }
  if (declared && !parser.is('constructor')) {
    throw recordError(parser, 'Expected a record constructor');
  }
  if (!parser.accept('constructor')) {
    const methods = readInstanceMethods(parser, comments);
    return classDefinition(parser, name, methods, 'javascript');
  }
  const types = new Map();
  const parameters = commaList(parser, '(', ')', () => {
    const parameter = parser.expectName();
    if (declared) {
      types.set(parameter, readType(parser));
    }
    return parameter;
  });
  const body = parser.block();
  parser.skipSeparators();
  if (declared && !parser.is('}')) {
    throw recordError(parser, 'Unexpected member in a typed record');
  }
  if (!parser.is('}')) {
    const constructor = attachComments(
      node('Function', {
        name: 'constructor',
        parameters: parameters.map((name) => ({ name })),
        body,
      }),
      'comments',
      comments
    );
    return classDefinition(
      parser,
      name,
      [constructor, ...readInstanceMethods(parser)],
      'javascript'
    );
  }
  const { statements } = body;
  const fields = statements
    .filter(({ kind }) => kind !== 'Blank')
    .map((statement) => {
      if (
        statement.kind !== 'PropertyAssignment' ||
        statement.object.kind !== 'Name' ||
        statement.object.name !== 'this' ||
        statement.value.kind !== 'Name'
      ) {
        throw recordError(
          parser,
          'Expected an assignment from a parameter to an instance field'
        );
      }
      const type = { number: 'real', string: 'text', boolean: 'boolean' }[
        declared?.get(statement.property)
      ];
      return inheritOrigin(
        node('RecordField', {
          ...(type && { type }),
          name: statement.property,
          parameter: statement.value.name,
        }),
        statement
      );
    });
  parser.skipSeparators();
  parser.expect('}');
  if (
    declared &&
    (declared.size !== fields.length ||
      fields.some(
        (field) => declared.get(field.name) !== types.get(field.parameter)
      ))
  ) {
    throw recordError(parser, 'Record field and parameter types must agree');
  }
  return record(parser, name, parameters, fields, comments);
}

function commaList(parser, open, close, item) {
  skipLines(parser);
  parser.expect(open);
  const items = [];
  skipLines(parser);
  while (!parser.is(close)) {
    items.push(item());
    skipLines(parser);
    if (!parser.accept(',')) {
      break;
    }
    skipLines(parser);
  }
  parser.expect(close);
  return items;
}

function genericNames(parser) {
  return parser.is('<')
    ? commaList(parser, '<', '>', () => parser.expectName())
    : [];
}

function namedEntries(parser, open, close, { prefix, shorthand } = {}) {
  return commaList(parser, open, close, () => {
    if (prefix) {
      parser.accept(prefix);
    }
    const key = parser.expectName();
    if (parser.accept(':')) {
      if (!shorthand && parser.accept('&')) {
        parser.expect("'static");
        parser.expect('str');
        return [key, "&'static str"];
      }
      return [key, parser.expectName()];
    }
    if (shorthand) {
      return [key, key];
    }
    throw recordError(parser, 'Expected a record field type');
  });
}

export function readRustRecord(parser) {
  parser.accept('pub');
  parser.expect('struct');
  const name = parser.expectName();
  const types = genericNames(parser);
  const declarations = namedEntries(parser, '{', '}', { prefix: 'pub' });
  parser.skipSeparators();
  parser.expect('impl');
  const implementationTypes = genericNames(parser);
  parser.expect(name);
  const argumentsToType = genericNames(parser);
  skipLines(parser);
  parser.expect('{');
  parser.skipSeparators();
  const comments = [];
  while (parser.peek().type === 'comment') {
    comments.push(parser.item());
    parser.skipSeparators();
  }
  parser.accept('pub');
  parser.expect('fn');
  parser.expect('new');
  const parameters = namedEntries(parser, '(', ')');
  parser.expect('->');
  parser.expect('Self');
  skipLines(parser);
  parser.expect('{');
  parser.skipSeparators();
  parser.expect('Self');
  const initializers = namedEntries(parser, '{', '}', { shorthand: true });
  skipLines(parser);
  parser.expect('}');
  parser.skipSeparators();
  parser.expect('}');

  const declaredTypes = new Map(
    types.map((type, index) => [type, argumentsToType[index]])
  );
  const fieldTypes = new Map(declarations);
  const parameterTypes = new Map(parameters);
  const concreteTypes = new Map(
    [...recordSorts].map(([sort, spelling]) => [spelling, sort])
  );
  const usedGenerics = parameters.filter(([, type]) =>
    implementationTypes.includes(type)
  );
  if (
    argumentsToType.length !== types.length ||
    implementationTypes.length !== types.length ||
    new Set(types).size !== types.length ||
    new Set(argumentsToType).size !== types.length ||
    !argumentsToType.every((type) => implementationTypes.includes(type)) ||
    usedGenerics.length !== types.length ||
    new Set(usedGenerics.map(([, type]) => type)).size !== types.length ||
    declarations.length !== initializers.length ||
    declarations.length !== fieldTypes.size ||
    initializers.some(([key, parameter]) => {
      const field = fieldTypes.get(key);
      const actual =
        declaredTypes.get(field) ??
        (concreteTypes.has(field) ? field : undefined);
      return actual === undefined || actual !== parameterTypes.get(parameter);
    })
  ) {
    throw recordError(
      parser,
      'A record constructor requires one generic type per field'
    );
  }
  const fields = initializers.map(([name, parameter]) => {
    const type = concreteTypes.get(fieldTypes.get(name));
    return node('RecordField', { name, parameter, ...(type && { type }) });
  });
  return record(
    parser,
    name,
    parameters.map(([parameter]) => parameter),
    fields,
    comments
  );
}

function typedRecordStarts(parser) {
  if (parser.syntax.id !== 'typescript' || parser.classDepth) {
    return false;
  }
  parser.skipSeparators();
  let i = 0;
  while (['newline', 'comment'].includes(parser.peek(i).type)) {
    i += 1;
  }
  return (
    parser.is('declare') ||
    (parser.is('public', i) && parser.is('constructor', i + 1))
  );
}

function readInstance(parser, name, kind, modified) {
  if (kind === 'class' && !modified && typedRecordStarts(parser)) {
    return readTypedRecord(parser, name);
  }
  if (
    kind === 'class' &&
    !modified &&
    objectSyntax(parser.syntax.id).field !== undefined
  ) {
    const instance = readDynamicClass(parser, name);
    if (instance) {
      return instance;
    }
  }
  if (
    parser.syntax.id === 'javascript' &&
    kind === 'class' &&
    jsInstanceStarts(parser)
  ) {
    if (!supportsRecords(parser.syntax)) {
      throw recordError(parser, 'Class declarations require ECMAScript 2015');
    }
    if (modified || parser.classDepth) {
      throw recordError(
        parser,
        'A record class must be an unmodified top-level declaration'
      );
    }
    return readJsInstance(parser, name);
  }
  return undefined;
}
