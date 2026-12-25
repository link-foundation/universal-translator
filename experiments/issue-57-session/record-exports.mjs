// A closed module may export immutable text bindings and functions that
// allocate fresh records. Use an ordered vector for own fields, including
// heterogeneous nested lists. No imports, getters or prototype operations.
import { readModules, formatModules } from './module-links.mjs';
import { Link } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { reference } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'record-factory-export';
const tableProfile = 'record-key-export';
const valueType = `#[derive(Debug, PartialEq)]
pub enum Value {
    Text(String),
    Integer(i64),
    Boolean(bool),
    List(Vec<Value>),
    Record(Vec<(String, Value)>),
}
`;
const scalar = (kind, value) => new Link(kind, [new Link(String(value))]);
const field = (name, value) => new Link('RecordField', [new Link(name), value]);
const snake = (id) => spellName(id, 'snake');
const camel = (id) => spellName(id, 'camel');
const upper = (id) => snake(id).toUpperCase();

function requireShape(ok) {
  if (!ok) {
    throw new SyntaxError('Expected an exported literal record');
  }
}

function jsValue(node, depth = 0) {
  requireShape(depth < 32 && node);
  switch (node.type) {
    case 'ObjectExpression': {
      const keys = new Set();
      const fields = node.properties.map((prop) => {
        const name = prop.key?.name;
        requireShape(
          prop.type === 'ObjectProperty' &&
            !prop.computed &&
            !prop.shorthand &&
            typeof name === 'string' &&
            /^[a-zA-Z_][a-zA-Z_0-9]*$/u.test(name) &&
            name !== '__proto__' &&
            !keys.has(name)
        );
        keys.add(name);
        return field(name, jsValue(prop.value, depth + 1));
      });
      return new Link('RecordConstruction', fields);
    }
    case 'ArrayExpression':
      return new Link(
        'ArrayLiteral',
        node.elements.map((item) => jsValue(item, depth + 1))
      );
    case 'Identifier':
      return scalar('Name', neutralName(node.name));
    case 'BooleanLiteral':
      return scalar('Boolean', node.value);
    case 'StringLiteral':
      requireShape(node.value.isWellFormed() && !/[\p{Cc}]/u.test(node.value));
      return scalar('Text', node.value);
    case 'UnaryExpression':
      requireShape(
        node.operator === '-' &&
          node.argument.type === 'NumericLiteral' &&
          Number.isSafeInteger(node.argument.value) &&
          node.argument.value !== 0
      );
      return scalar('Integer', -node.argument.value);
    case 'NumericLiteral':
      requireShape(Number.isSafeInteger(node.value));
      return scalar('Integer', node.value);
    default:
      throw new SyntaxError('Unsupported field initializer');
  }
}

function readJs(source) {
  return parseModule(source, 'module.js').program.body.map((item) => {
    requireShape(item.type === 'ExportNamedDeclaration' && item.declaration);
    const decl = item.declaration;
    if (decl.kind === 'const') {
      const [{ id, init }] = decl.declarations;
      requireShape(id.type === 'Identifier' && init?.type === 'StringLiteral');
      return new Link('static-text-export', [
        new Link(neutralName(id.name)),
        jsValue(init),
      ]);
    }
    requireShape(
      decl.type === 'FunctionDeclaration' &&
        !decl.params.length &&
        decl.body.body.length === 1 &&
        decl.body.body[0].type === 'ReturnStatement' &&
        decl.body.body[0].argument?.type === 'ObjectExpression'
    );
    return new Link(profile, [
      new Link(neutralName(decl.id.name)),
      jsValue(decl.body.body[0].argument),
    ]);
  });
}

// Read just the Rust constructors. The final round trip also checks the
// complete type, delimiters, visibility, escaping and source layout.
function rustConstructors(source, start) {
  let pos = start;
  const token =
    /\s*("(?:[^"\\]|\\["\\])*"|[a-zA-Z_][a-zA-Z_0-9]*|-?\d+|::|->|\S)/uy;
  function next() {
    token.lastIndex = pos;
    const match = token.exec(source);
    requireShape(match);
    pos = token.lastIndex;
    return match[1];
  }
  function take(...expected) {
    for (const word of expected) {
      requireShape(next() === word);
    }
  }
  function text() {
    const item = next();
    take('.', 'into', '(', ')');
    return item;
  }
  function value(depth) {
    requireShape(depth < 32);
    take('Value', '::');
    const kind = next();
    take('(');
    let result;
    if (kind === 'Record' || kind === 'List') {
      const record = kind === 'Record';
      take('vec', '!', '[');
      const values = [];
      while (source[pos] !== ']') {
        if (values.length) {
          take(',');
        }
        if (record) {
          take('(');
          const key = JSON.parse(text());
          take(',');
          values.push(field(key, value(depth + 1)));
          take(')');
        } else {
          values.push(value(depth + 1));
        }
      }
      take(']');
      result = new Link(record ? 'RecordConstruction' : 'ArrayLiteral', values);
    } else if (kind === 'Text') {
      const item = text();
      result = item.startsWith('"')
        ? scalar('Text', JSON.parse(item))
        : scalar('Name', neutralName(item));
    } else {
      requireShape(kind === 'Boolean' || kind === 'Integer');
      result = scalar(kind, next());
    }
    take(')');
    return result;
  }
  return { next, take, value, done: () => pos >= source.length - 1 };
}

function readRust(source) {
  const { next, take, value, done } = rustConstructors(
    source,
    valueType.length
  );
  const bindings = [];
  while (!done()) {
    take('pub');
    const kind = next();
    const id = new Link(neutralName(next()));
    if (kind === 'const') {
      take(':', '&', 'str', '=');
      bindings.push(
        new Link('static-text-export', [id, scalar('Text', JSON.parse(next()))])
      );
      take(';');
    } else {
      requireShape(kind === 'fn');
      take('(', ')', '->', 'Value', '{');
      bindings.push(new Link(profile, [id, value(0)]));
      take('}');
    }
  }
  return bindings;
}

function read(source, js) {
  const bindings = js ? readJs(source) : readRust(source);
  const names = new Set();
  const constants = new Set();
  for (const {
    id,
    values: [name],
  } of bindings) {
    requireShape(
      !names.has(name.id) &&
        portableRecordName(camel(name.id)) &&
        portableRecordName(snake(name.id))
    );
    names.add(name.id);
    if (id === 'static-text-export') {
      constants.add(name.id);
    }
  }
  requireShape(bindings.length > constants.size);
  function check(node) {
    if (node.id === 'Name' && node.values.length) {
      requireShape(constants.has(reference(node.values)));
    }
    node.values.forEach(check);
  }
  bindings.forEach(check);
  return formatModules([new Link('module', bindings)]);
}

function jsString(value) {
  return `'${value.replace(/['\\]/gu, (ch) => `\\${ch}`)}'`;
}

function jsValueText({ id, values }, indent) {
  const more = `${indent}  `;
  if (id === 'RecordConstruction') {
    const fields = values.map(
      ({ values: [key, val] }) => `${more}${key.id}: ${jsValueText(val, more)},`
    );
    return fields.length ? ['{', ...fields, `${indent}}`].join('\n') : '{}';
  }
  if (id === 'ArrayLiteral') {
    const nested = values.some((item) =>
      ['ArrayLiteral', 'RecordConstruction'].includes(item.id)
    );
    const items = values.map((item) => jsValueText(item, more));
    return nested
      ? ['[', ...items.map((item) => `${more + item},`), `${indent}]`].join(
          '\n'
        )
      : `[${items.join(', ')}]`;
  }
  const item = reference(values);
  return id === 'Name' ? camel(item) : id === 'Text' ? jsString(item) : item;
}

function rustValueText({ id, values }) {
  if (id === 'RecordConstruction') {
    const fields = values.map(
      ({ values: [key, val] }) => `("${key.id}".into(), ${rustValueText(val)})`
    );
    return `Value::Record(vec![${fields.join(', ')}])`;
  }
  if (id === 'ArrayLiteral') {
    return `Value::List(vec![${values.map(rustValueText).join(', ')}])`;
  }
  const item = reference(values);
  if (id === 'Text' || id === 'Name') {
    return `Value::Text(${id === 'Name' ? upper(item) : JSON.stringify(item)}.into())`;
  }
  return `Value::${id}(${item})`;
}

function emit(meta, js) {
  const items = readModules(meta)[0].values.map(
    ({ id, values: [name, value] }) => {
      if (id === 'static-text-export') {
        const text = reference(value.values);
        return js
          ? `export const ${camel(name.id)} = ${jsString(text)};`
          : `pub const ${upper(name.id)}: &str = ${JSON.stringify(text)};`;
      }
      return js
        ? `export function ${camel(name.id)}() {\n  return ${jsValueText(value, '  ')};\n}`
        : `pub fn ${snake(name.id)}() -> Value {\n    ${rustValueText(value)}\n}`;
    }
  );
  return `${(js ? '' : `${valueType}\n`) + items.join('\n\n')}\n`;
}

export function translateRecordExports(source, language) {
  const js = language === 'javascript';
  const table = translateTable(source, js);
  if (table) {
    return table;
  }
  if (
    !(js
      ? source.startsWith('export ') && source.includes('return {\n')
      : source.startsWith(valueType)) ||
    !reaches(profile, 'module-export')
  ) {
    return undefined;
  }
  try {
    const meta = read(source, js);
    if (emit(meta, js) !== source) {
      return undefined;
    }
    const output = emit(meta, !js);
    return read(output, !js) === meta ? { profile, meta, output } : undefined;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}

// Object.keys takes a snapshot during module initialization. The exported
// keys remain mutable and includes reads them at call time. Both Rust
// initializers build from the same literal, so changing the table before
// the first lookup cannot change the keys' initial contents.
function memberCall(node, method, owner, argument) {
  const callee = node?.callee;
  return (
    node?.type === 'CallExpression' &&
    callee?.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.name === method &&
    callee.object.name === owner &&
    node.arguments.length === 1 &&
    node.arguments[0].name === argument
  );
}

function readTableJs(source) {
  const items = parseModule(source, 'module.js').program.body;
  requireShape(items.length === 3);
  const [table, keys, predicate] = items.map((item) => {
    requireShape(
      item.type === 'ExportNamedDeclaration' &&
        item.declaration?.kind === 'const' &&
        item.declaration.declarations.length === 1
    );
    const [binding] = item.declaration.declarations;
    requireShape(
      binding.id.type === 'Identifier' && binding.id.name !== 'Object'
    );
    return binding;
  });
  const doc = items[0].leadingComments?.[0]?.value;
  const fn = predicate.init;
  const arg = fn?.params?.[0]?.name;
  requireShape(
    table.init?.type === 'ObjectExpression' &&
      memberCall(keys.init, 'keys', 'Object', table.id.name) &&
      fn?.type === 'ArrowFunctionExpression' &&
      fn.params.length === 1 &&
      arg &&
      arg !== keys.id.name &&
      memberCall(fn.body, 'includes', keys.id.name, arg)
  );
  return tableGraph(
    [table.id.name, keys.id.name, predicate.id.name, arg],
    jsValue(table.init),
    doc
  );
}

function tableGraph(bindings, value, doc) {
  const [table, keys, fn, arg] = bindings.map(neutralName);
  requireShape(
    new Set([table, keys, fn]).size === 3 && fn !== 'initial-record'
  );
  for (const id of [table, keys, fn, arg]) {
    requireShape(
      id && portableRecordName(snake(id)) && portableRecordName(camel(id))
    );
  }
  function literal(node) {
    requireShape(node.id !== 'Name' || !node.values.length);
    node.values.forEach(literal);
  }
  requireShape(value.id === 'RecordConstruction');
  literal(value);
  return formatModules([
    new Link('module', [
      new Link(tableProfile, [
        new Link(table),
        value,
        ...(doc ? [scalar('Text', doc)] : []),
      ]),
      new Link('RecordKeys', [new Link(keys), new Link(table)]),
      new Link('KeyMembership', [new Link(fn), new Link(arg), new Link(keys)]),
    ]),
  ]);
}

function tableValueText(value, indent = '') {
  if (value.id === 'Text' && reference(value.values) === "'") {
    return JSON.stringify("'");
  }
  if (value.id === 'ArrayLiteral') {
    return `[${value.values.map((item) => tableValueText(item, indent)).join(', ')}]`;
  }
  if (value.id !== 'RecordConstruction') {
    return jsValueText(value, indent);
  }
  const lines = value.values.map(
    ({ values: [key, item] }) =>
      `${key.id}: ${tableValueText(item, `${indent}  `)}`
  );
  if (
    indent &&
    lines.every((line) => !line.includes('\n')) &&
    lines.join(', ').length <= 56
  ) {
    return `{ ${lines.join(', ')} }`;
  }
  return [
    '{',
    ...lines.map((line) => `${indent}  ${line},`),
    `${indent}}`,
  ].join('\n');
}

function emitTable(meta, js) {
  const [record, snapshot, membership] = readModules(meta)[0].values;
  const [table, value, doc] = record.values;
  const [keys, owner] = snapshot.values;
  const [fn, arg, receiver] = membership.values;
  const comment = doc ? `//${reference(doc.values)}\n` : '';
  if (js) {
    return `${comment}export const ${camel(table.id)} = ${tableValueText(value)};

export const ${camel(keys.id)} = Object.keys(${camel(owner.id)});

export const ${camel(fn.id)} = (${camel(arg.id)}) =>
  ${camel(receiver.id)}.includes(${camel(arg.id)});
`;
  }
  const candidate = snake(arg.id) === 'candidate' ? 'entry' : 'candidate';
  return `${valueType}
use std::sync::{LazyLock, RwLock};

fn initial_record() -> Value {
    ${rustValueText(value)}
}

${comment}pub static ${upper(table.id)}: LazyLock<RwLock<Value>> = LazyLock::new(|| RwLock::new(initial_record()));

pub static ${upper(keys.id)}: LazyLock<RwLock<Vec<String>>> = LazyLock::new(|| {
    let Value::Record(entries) = initial_record() else { unreachable!() };
    RwLock::new(entries.into_iter().map(|(key, _)| key).collect())
});

pub fn ${snake(fn.id)}(${snake(arg.id)}: &str) -> bool {
    ${upper(receiver.id)}.read().unwrap().iter().any(|${candidate}| ${candidate} == ${snake(arg.id)})
}
`;
}

function readTableRust(source) {
  const start = source.indexOf('fn initial_record() -> Value {');
  requireShape(start >= 0);
  const { take, value } = rustConstructors(source, start);
  take('fn', 'initial_record', '(', ')', '->', 'Value', '{');
  const record = value(0);
  take('}');
  const bindings = [...source.matchAll(/^pub static (\w+):/gmu)];
  const fn = /^pub fn (\w+)\((\w+): &str\) -> bool \{/mu.exec(source);
  const doc = /^\/\/(.+)$/mu.exec(source);
  requireShape(fn && bindings.length === 2);
  return tableGraph(
    [bindings[0][1], bindings[1][1], fn[1], fn[2]],
    record,
    doc?.[1]
  );
}

function translateTable(source, js) {
  if (
    !(js
      ? source.includes('Object.keys(') && source.includes('.includes(')
      : source.startsWith(valueType) &&
        source.includes('fn initial_record()')) ||
    !reaches(tableProfile, 'module-export')
  ) {
    return undefined;
  }
  try {
    const meta = js ? readTableJs(source) : readTableRust(source);
    requireShape(emitTable(meta, js) === source);
    const output = emitTable(meta, !js);
    requireShape((js ? readTableRust(output) : readTableJs(output)) === meta);
    return { profile: tableProfile, meta, output };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}
