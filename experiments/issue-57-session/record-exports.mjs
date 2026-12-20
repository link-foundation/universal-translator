// A closed module may export immutable text bindings and functions that
// allocate fresh records. Use an ordered vector for own fields, including
// heterogeneous nested lists. No imports, getters or prototype operations.
import { Link, formatNested } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseLinks, reference } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'record-factory-export';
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
            portableRecordName(name) &&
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
function readRust(source) {
  let pos = valueType.length;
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
  const bindings = [];
  while (pos < source.length - 1) {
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
  return formatNested([new Link('module', bindings)]);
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
  const items = parseLinks(meta)[0].values.map(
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
