// Closed API declarations describe shapes and signatures, without supplying
// executable bodies. Every referenced interface must already be defined.
import { Link, formatNested } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseLinks } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'declaration-module';
const primitives = new Map([
  ['Text', ['TSStringKeyword', 'string', 'String']],
  ['Real', ['TSNumberKeyword', 'number', 'f64']],
  ['Boolean', ['TSBooleanKeyword', 'boolean', 'bool']],
  ['Unknown', ['TSUnknownKeyword', 'unknown', 'Box<dyn std::any::Any>']],
]);
const dictionary = 'std::collections::BTreeMap<String, ';
const term = (kind, ...items) =>
  new Link(
    kind,
    items.map((item) => (typeof item === 'string' ? new Link(item) : item))
  );
const document = (items) => formatNested([term(profile, ...items)]);
const snake = (name) => (name === 'type' ? 'r#type' : spellName(name, 'snake'));
const camel = (name) => spellName(name, 'camel');
const variant = (tag) => tag[0].toUpperCase() + tag.slice(1);
function check(ok) {
  if (!ok) {
    throw new SyntaxError('Unsupported declaration shape');
  }
}

function binding(name) {
  check(typeof name === 'string' && /^[a-z][A-Za-z0-9]*$/u.test(name));
  const key = neutralName(name);
  check(
    camel(key) === name && (key === 'type' || portableRecordName(snake(key)))
  );
  return key;
}

function distinct(fields) {
  const keys = fields.map(({ values }) => values[0]?.id ?? 'extra-properties');
  check(keys.length === new Set(keys).size);
  return fields;
}

function tagList(nodes) {
  const tags = nodes.map(({ literal }) => {
    check(
      literal?.type === 'StringLiteral' &&
        /^[A-Za-z][A-Za-z0-9]*$/u.test(literal.value)
    );
    check(portableRecordName(variant(literal.value)));
    return literal.value;
  });
  check(new Set(tags.map(variant)).size === tags.length);
  return term('Tags', ...tags);
}

function referenceType(node, interfaces, depth) {
  const name = node.typeName.name;
  const args = node.typeParameters?.params ?? [];
  if (name === 'Array' && args.length === 1) {
    return term('List', tsType(args[0], interfaces, depth));
  }
  if (
    name === 'Record' &&
    args.length === 2 &&
    args[0].type === 'TSStringKeyword'
  ) {
    return term('Dictionary', tsType(args[1], interfaces, depth));
  }
  check(!args.length && interfaces.has(name));
  return term('Reference', name);
}

function tsType(node, interfaces, depth = 0) {
  check(depth < 32 && node);
  for (const [kind, [syntax]] of primitives) {
    if (node.type === syntax) {
      return term(kind);
    }
  }
  switch (node.type) {
    case 'TSTypeLiteral':
      return term('Record', ...tsFields(node.members, interfaces, depth + 1));
    case 'TSArrayType':
      return term('List', tsType(node.elementType, interfaces, depth + 1));
    case 'TSLiteralType':
    case 'TSUnionType':
      return tagList(node.types ?? [node]);
    case 'TSTypeReference':
      return referenceType(node, interfaces, depth + 1);
    default:
      throw new SyntaxError('Unsupported declaration type');
  }
}

function tsFields(nodes, interfaces, depth = 0) {
  return distinct(
    nodes.map((node) => {
      if (node.type === 'TSIndexSignature') {
        check(
          node.parameters[0]?.typeAnnotation?.typeAnnotation.type ===
            'TSStringKeyword' &&
            node.typeAnnotation?.typeAnnotation.type === 'TSUnknownKeyword'
        );
        return term('Extra');
      }
      check(
        node.type === 'TSPropertySignature' && !node.readonly && !node.computed
      );
      return term(
        node.optional ? 'Optional' : 'Field',
        binding(node.key.name),
        tsType(node.typeAnnotation?.typeAnnotation, interfaces, depth)
      );
    })
  );
}

function declaration(node, interfaces) {
  check(node);
  if (node.type === 'TSInterfaceDeclaration') {
    const name = node.id.name;
    check(
      /^[A-Z][A-Za-z0-9]*$/u.test(name) &&
        portableRecordName(name) &&
        !/^(?:Bindings|Functions|String|Vec|Option|Box|Array|Record|(?:Shape|Tags)\d+)$/u.test(
          name
        )
    );
    const fields = tsFields(node.body.body, interfaces);
    interfaces.add(name);
    return term('Interface', name, ...fields);
  }
  if (node.type === 'TSDeclareFunction') {
    const args = node.params.map((p) =>
      term(
        'Field',
        binding(p.name),
        tsType(p.typeAnnotation?.typeAnnotation, interfaces)
      )
    );
    return term(
      'Function',
      binding(node.id.name),
      tsType(node.returnType?.typeAnnotation, interfaces),
      ...distinct(args)
    );
  }
  check(
    node.type === 'VariableDeclaration' && node.kind === 'const' && node.declare
  );
  const { id } = node.declarations[0];
  return term(
    'Constant',
    binding(id.name),
    tsType(id.typeAnnotation?.typeAnnotation, interfaces)
  );
}

function readDeclarations(file) {
  const interfaces = new Set();
  const items = file.program.body.map((item) => {
    check(item.type === 'ExportNamedDeclaration');
    return declaration(item.declaration, interfaces);
  });
  check(items.length);
  return document(distinct(items));
}

function typeText({ id, values }, indent) {
  if (primitives.has(id)) {
    return primitives.get(id)[1];
  }
  switch (id) {
    case 'Reference':
      return values[0].id;
    case 'Tags':
      return values.map((value) => `'${value.id}'`).join(' | ');
    case 'Record':
      return `{ ${values.map((field) => fieldText(field, indent)).join('; ')} }`;
    case 'Dictionary':
      return `Record<string, ${typeText(values[0], indent)}>`;
    case 'List': {
      const [item] = values;
      const text = typeText(item, indent);
      if (item.id === 'Record') {
        return text.length < 50
          ? `Array<${text}>`
          : `${block(item.values, indent)}[]`;
      }
      return item.id === 'Tags' ? `Array<${text}>` : `${text}[]`;
    }
    default:
      throw new SyntaxError('Unexpected declaration type');
  }
}

function fieldText({ id, values: [name, type] }, indent) {
  return id === 'Extra'
    ? '[property: string]: unknown'
    : `${camel(name.id)}${id === 'Optional' ? '?' : ''}: ${typeText(type, indent)}`;
}

function block(fields, indent) {
  const lines = fields.map(
    (item) => `${indent}  ${fieldText(item, `${indent}  `)};`
  );
  return `{\n${lines.join('\n')}\n${indent}}`;
}

function emitDeclarations(meta) {
  const items = parseLinks(meta)[0].values;
  return items
    .map(({ id, values: [name, ...rest] }, index) => {
      const before =
        index && (id !== 'Constant' || items[index - 1].id !== id) ? '\n' : '';
      if (id === 'Interface') {
        return `${before}export interface ${name.id} ${block(rest, '')}\n`;
      }
      const [result, ...params] = rest;
      const type = typeText(result, '');
      if (id === 'Constant') {
        return `${before}export declare const ${camel(name.id)}: ${type};\n`;
      }
      const fn = `export declare function ${camel(name.id)}`;
      const args = params.map((param) => fieldText(param, '  '));
      const short = `${fn}(${args.join(', ')}): ${type};`;
      return `${
        before +
        (short.length <= 80
          ? short
          : `${fn}(\n  ${args.join(',\n  ')}\n): ${type};`)
      }\n`;
    })
    .join('');
}

function emitRust(meta) {
  const groups = [];
  let shapes = 0;
  let tags = 0;

  function rustType({ id, values }) {
    if (primitives.has(id)) {
      return primitives.get(id)[2];
    }
    switch (id) {
      case 'List':
        return `Vec<${rustType(values[0])}>`;
      case 'Dictionary':
        return `${dictionary}${rustType(values[0])}>`;
      case 'Reference':
        return values[0].id;
      case 'Record': {
        const name = `Shape${++shapes}`;
        struct(name, values);
        return name;
      }
      case 'Tags': {
        const name = `Tags${++tags}`;
        const names = values.map((value) => variant(value.id));
        const arms = values.map(
          (value, i) => `        Self::${names[i]} => "${value.id}",`
        );
        groups.push(`pub enum ${name} { ${names.join(', ')} }
impl ${name} {
    pub fn as_str(&self) -> &'static str { match self {
${arms.join('\n')}
    } }
}`);
        return name;
      }
      default:
        throw new SyntaxError('Unexpected Rust type');
    }
  }

  function field({ id, values: [name, type] }) {
    if (id === 'Extra') {
      return `extra_properties: ${dictionary}Box<dyn std::any::Any>>`;
    }
    const value = rustType(type);
    return `${snake(name.id)}: ${id === 'Optional' ? `Option<${value}>` : value}`;
  }
  function struct(name, fields) {
    const lines = fields.map((item) => `    pub ${field(item)},`);
    groups.push(`pub struct ${name} {\n${lines.join('\n')}\n}`);
  }
  const constants = [];
  const functions = [];
  for (const item of parseLinks(meta)[0].values) {
    const [name, ...rest] = item.values;
    if (item.id === 'Interface') {
      struct(name.id, rest);
    } else if (item.id === 'Constant') {
      constants.push(item);
    } else {
      const [result, ...params] = rest;
      functions.push(
        `    fn ${snake(name.id)}(${params.map(field).join(', ')}) -> ${rustType(result)};`
      );
    }
  }
  if (constants.length) {
    struct('Bindings', constants);
  }
  if (functions.length) {
    groups.push(`pub trait Functions {\n${functions.join('\n')}\n}`);
  }
  return `${groups.join('\n\n')}\n`;
}

function rustType(text, types, depth = 0) {
  check(depth < 32);
  for (const [kind, [, , rust]] of primitives) {
    if (text === rust) {
      return term(kind);
    }
  }
  for (const [prefix, kind] of [
    ['Vec<', 'List'],
    [dictionary, 'Dictionary'],
  ]) {
    if (text.startsWith(prefix) && text.endsWith('>')) {
      return term(
        kind,
        rustType(text.slice(prefix.length, -1), types, depth + 1)
      );
    }
  }
  check(types.has(text));
  return types.get(text);
}

function rustField(line, types, kind = 'Field') {
  const match = /^(r#type|[a-z]\w*): (.+)$/u.exec(line);
  check(match);
  const [, name, type] = match;
  if (
    name === 'extra_properties' &&
    type === `${dictionary}Box<dyn std::any::Any>>`
  ) {
    return term('Extra');
  }
  const key = name === 'r#type' ? 'type' : neutralName(name);
  if (type.startsWith('Option<') && type.endsWith('>')) {
    return term('Optional', key, rustType(type.slice(7, -1), types));
  }
  return term(kind, key, rustType(type, types));
}

function rustFunction(line, types) {
  const match = /^ {4}fn (\w+)\((.*)\) -> (.+);$/u.exec(line);
  check(match);
  const [, name, args, result] = match;
  const params = args
    ? args.split(/, (?=(?:r#type|\w+): )/u).map((arg) => rustField(arg, types))
    : [];
  return term(
    'Function',
    neutralName(name),
    rustType(result, types),
    ...params
  );
}

// Rebuild the graph from Rust alone, resolving hoisted anonymous types as
// they appear. Re-emission checks the entire Rust syntax and tag mapping.
function readRust(source) {
  const items = [];
  const types = new Map();
  for (const group of source.trimEnd().split('\n\n')) {
    const [header, ...lines] = group.split('\n');
    const fields = lines.slice(0, -1);
    const tags = /^pub enum (Tags\d+) /u.exec(header);
    if (tags) {
      const labels = Array.from(
        group.matchAll(/=> "([A-Za-z0-9]+)",/gu),
        (match) => match[1]
      );
      check(labels.length);
      types.set(tags[1], term('Tags', ...labels));
    } else if (header === 'pub trait Functions {') {
      items.push(...fields.map((line) => rustFunction(line, types)));
    } else {
      const match = /^pub struct (\w+) \{$/u.exec(header);
      check(match);
      const [, name] = match;
      const members = fields.map((line) =>
        rustField(
          line.slice(8, -1),
          types,
          name === 'Bindings' ? 'Constant' : 'Field'
        )
      );
      if (name === 'Bindings') {
        items.push(...members);
      } else if (/^Shape\d+$/u.test(name)) {
        types.set(name, term('Record', ...members));
      } else {
        types.set(name, term('Reference', name));
        items.push(term('Interface', name, ...members));
      }
    }
  }
  return document(items);
}

export function translateDeclarations(source, language = 'typescript') {
  if (!reaches(profile, 'typescript-declaration')) {
    return undefined;
  }
  try {
    const ts = language === 'typescript';
    const meta = ts
      ? readDeclarations(parseModule(source, 'api.d.ts'))
      : readRust(source);
    const rust = emitRust(meta);
    const declarations = emitDeclarations(meta);
    check((ts ? declarations : rust) === source);
    check(
      (ts
        ? readRust(rust)
        : readDeclarations(parseModule(declarations, 'api.d.ts'))) === meta
    );
    return { profile, meta, output: ts ? rust : declarations };
  } catch (error) {
    if (error instanceof SyntaxError) {
      return undefined;
    }
    throw error;
  }
}
