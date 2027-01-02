// Resolved API declarations describe shapes and signatures, without supplying
// executable bodies. Every referenced interface must already be defined.
import { readModules, formatModules } from './module-links.mjs';
import { runtime } from './mutable-tables.mjs';
import { readSource } from './module-bindings.mjs';
import {
  checkImports,
  importKind,
  rustPath,
  jsPath,
} from './declaration-bindings.mjs';
import { Link } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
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
const document = (items) => formatModules([term(profile, ...items)]);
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
  const args = node.typeArguments?.params ?? [];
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

function fieldDocs(node) {
  const comments = node.leadingComments ?? [];
  if (!comments.length) {
    return [];
  }
  const [comment] = comments;
  check(comments.length === 1 && comment.type === 'CommentBlock');
  const text = comment.value;
  check(text.startsWith('*') && !/[\r\u2028\u2029]/u.test(text));
  const lines = text
    .slice(1)
    .trim()
    .split('\n')
    .map((line) => line.trimStart().replace(/^\* /u, ''));
  check(lines.every((line) => line.length));
  return [term('Documentation', ...lines)];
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
        tsType(node.typeAnnotation?.typeAnnotation, interfaces, depth),
        ...fieldDocs(node)
      );
    })
  );
}

function typeName(name, interfaces) {
  check(
    typeof name === 'string' &&
      /^[A-Z][A-Za-z0-9]*$/u.test(name) &&
      portableRecordName(name) &&
      !interfaces.has(name) &&
      !/^(?:Bindings|Functions|String|Vec|Option|Box|Array|Map|Record|(?:Shape|Tags)\d+)$/u.test(
        name
      )
  );
}

function parameters(nodes, interfaces) {
  let optional = false;
  return distinct(
    nodes.map((p) => {
      check(p.type === 'Identifier' && (!optional || p.optional));
      optional = !!p.optional;
      return term(
        optional ? 'Optional' : 'Field',
        binding(p.name),
        tsType(p.typeAnnotation?.typeAnnotation, interfaces, 1)
      );
    })
  );
}

function functionResult(node, interfaces) {
  if (
    node?.type === 'TSTypeLiteral' &&
    node.members.length &&
    node.members.every((m) => m.type === 'TSMethodSignature')
  ) {
    return methods(node.members, interfaces);
  }
  return tsType(node, interfaces);
}

function methods(nodes, interfaces) {
  return term(
    'Methods',
    ...distinct(
      nodes.map((m) => {
        check(
          !m.computed && !m.optional && !m.typeParameters && m.kind === 'method'
        );
        return term(
          'Method',
          binding(m.key.name),
          tsType(m.returnType?.typeAnnotation, interfaces, 1),
          ...parameters(m.params, interfaces)
        );
      })
    )
  );
}

// A structural union also accepts objects carrying multiple properties.
// Bound the number of required text fields because overlaps grow exponentially.
function mapAlias(node, interfaces) {
  const name = node.id.name;
  typeName(name, interfaces);
  const type = node.typeAnnotation;
  check(
    type.type === 'TSTypeReference' &&
      type.typeName.name === 'Map' &&
      type.typeArguments?.params.length === 2
  );
  const [key, value] = type.typeArguments.params;
  check(
    key.type === 'TSStringKeyword' &&
      value.type === 'TSUnionType' &&
      [2, 3].includes(value.types.length)
  );
  const fields = distinct(
    value.types.map((arm) => {
      check(arm.type === 'TSTypeLiteral' && arm.members.length === 1);
      const [field] = tsFields(arm.members, interfaces);
      check(
        field.id === 'Field' &&
          field.values[1].id === 'Text' &&
          field.values[0].id !== 'both'
      );
      return field;
    })
  );
  interfaces.add(name);
  return term('MapAlias', name, ...fields);
}

function declaration(node, interfaces) {
  if (node?.type === 'TSTypeAliasDeclaration') {
    if (node.typeAnnotation.type === 'TSUnionType') {
      const name = node.id.name;
      typeName(name, interfaces);
      const tags = tagList(node.typeAnnotation.types);
      interfaces.add(name);
      return term('TagAlias', name, tags);
    }
    return mapAlias(node, interfaces);
  }

  check(node);
  if (node.type === 'TSInterfaceDeclaration') {
    const name = node.id.name;
    typeName(name, interfaces);
    const fields = tsFields(node.body.body, interfaces);
    interfaces.add(name);
    return term('Interface', name, ...fields);
  }
  if (node.type === 'TSDeclareFunction') {
    const args = parameters(node.params, interfaces);
    return term(
      'Function',
      binding(node.id.name),
      functionResult(node.returnType?.typeAnnotation, interfaces),
      ...args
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
    if (item.type === 'ImportDeclaration') {
      const [spec] = item.specifiers;
      check(
        item.importKind === 'type' &&
          item.specifiers.length === 1 &&
          spec.type === 'ImportSpecifier' &&
          spec.imported.name === spec.local.name
      );
      const name = spec.local.name;
      typeName(name, interfaces);
      interfaces.add(name);
      importKind(item.source.value);
      return term('TypeImport', name, item.source.value);
    }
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
    case 'Methods':
      return block(values, indent);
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

function fieldText({ id, values: [name, type, ...args] }, indent) {
  if (id === 'Method') {
    return `${camel(name.id)}(${args.map((arg) => fieldText(arg, indent)).join(', ')}): ${typeText(type, indent)}`;
  }
  return id === 'Extra'
    ? '[property: string]: unknown'
    : `${camel(name.id)}${id === 'Optional' ? '?' : ''}: ${typeText(type, indent)}`;
}

function docs(item) {
  const last = item.values.at(-1);
  return last?.id === 'Documentation' ? last.values.map((v) => v.id) : [];
}

function block(fields, indent) {
  const lines = fields.flatMap((item) => {
    const comments = docs(item);
    const prefix = `${indent}  `;
    const field = `${prefix}${fieldText(item, prefix)};`;
    if (comments.length === 0) {
      return [field];
    }
    return comments.length === 1
      ? [`${prefix}/** ${comments[0]} */`, field]
      : [
          `${prefix}/**`,
          ...comments.map((line) => `${prefix} * ${line}`),
          `${prefix} */`,
          field,
        ];
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

function emitDeclarations(meta) {
  const items = readModules(meta)[0].values;
  return items
    .map(({ id, values: [name, ...rest] }, index) => {
      if (id === 'TypeImport') {
        const spec = rest[0].id;
        const deno =
          importKind(spec) === 'local'
            ? `// @deno-types="${spec.slice(0, -3)}.d.ts"\n`
            : '';
        return `${deno}import type { ${name.id} } from '${spec}';\n`;
      }
      const before =
        index && (id !== 'Constant' || items[index - 1].id !== id) ? '\n' : '';
      if (id === 'MapAlias') {
        const union = rest
          .map((field) => `{ ${fieldText(field, '')} }`)
          .join(' | ');
        return `${before}export type ${name.id} = Map<\n  string,\n  ${union}\n>;\n`;
      }
      if (id === 'Interface') {
        return `${before}export interface ${name.id} ${block(rest, '')}\n`;
      }
      const [result, ...params] = rest;
      const type = typeText(result, '');
      if (id === 'TagAlias') {
        const head = `export type ${name.id} =`;
        const sep = head.length + type.length + 2 <= 80 ? ' ' : '\n  ';
        return `${before}${head}${sep}${type};\n`;
      }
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

function rustMap(name, fields) {
  const keys = fields.map((field) => field.values[0].id);
  const members = keys.map((key) => `${snake(key)}: String`);
  const labels = keys.map((key) => variant(camel(key)));
  const variants = labels.map((label, i) => `    ${label} { ${members[i]} },`);
  // Preserve the two-property API when a third alternative is introduced.
  const overlaps = [[0, 1]];
  if (keys.length === 3) {
    overlaps.push([0, 2], [1, 2], [0, 1, 2]);
  }
  const names = new Set(labels);
  for (const indices of overlaps) {
    const label =
      indices.at(-1) === 1 ? 'Both' : indices.map((i) => labels[i]).join('And');
    check(!names.has(label));
    names.add(label);
    const parts = indices.map((i) => members[i]).join(', ');
    variants.push(`    ${label} { ${parts} },`);
  }
  return `pub enum ${name}Value {
${variants.join('\n')}
}
pub type ${name} = properties::Entries<${name}Value>;`;
}

function emitRust(meta) {
  const items = readModules(meta)[0].values;
  const names = new Set(items.map((item) => item.values[0].id));
  let external;
  let parent = '';
  const groups = [];
  function emitImport(name, spec) {
    if (importKind(spec) === 'local') {
      groups.push(`use ${rustPath(spec)}::${name};`);
    } else {
      external = name;
      const trait = `${spec.split('-').map(variant).join('')}Types`;
      check(!names.has(trait));
      groups.push(`pub trait ${trait} {\n    type ${name};\n}`);
      parent = `: ${trait}`;
    }
  }

  let shapes = 0;
  let tags = 0;

  function rustType({ id, values }, allowExternal = false) {
    if (primitives.has(id)) {
      return primitives.get(id)[2];
    }
    switch (id) {
      case 'List':
        return `Vec<${rustType(values[0])}>`;
      case 'Dictionary':
        return `${dictionary}${rustType(values[0])}>`;
      case 'Reference':
        if (values[0].id === external) {
          check(allowExternal);
          return `Self::${external}`;
        }
        return values[0].id;
      case 'Methods': {
        const name = `Shape${++shapes}`;
        const methods = values.map(({ values: [id, result, ...params] }) => {
          const args = ['&self', ...params.map((param) => field(param))].join(
            ', '
          );
          return `    fn ${snake(id.id)}(${args}) -> ${rustType(result)};`;
        });
        groups.push(`pub trait ${name} {\n${methods.join('\n')}\n}`);
        return `Box<dyn ${name}>`;
      }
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

  function field({ id, values: [name, type] }, parameter = false) {
    if (id === 'Extra') {
      return `extra_properties: ${dictionary}Box<dyn std::any::Any>>`;
    }
    const value = rustType(type, parameter);
    return `${snake(name.id)}: ${id === 'Optional' ? `Option<${value}>` : value}`;
  }
  function struct(name, fields) {
    const lines = fields.flatMap((item) => [
      ...docs(item).map((line) => `    /// ${line}`),
      `    pub ${field(item)},`,
    ]);
    groups.push(`pub struct ${name} {\n${lines.join('\n')}\n}`);
  }
  const constants = [];
  const functions = [];
  for (const item of items) {
    const [name, ...rest] = item.values;
    if (item.id === 'TypeImport') {
      emitImport(name.id, rest[0].id);
    } else if (item.id === 'MapAlias') {
      check(!names.has(`${name.id}Value`));
      if (!groups.includes(runtime)) {
        groups.push(runtime);
      }
      groups.push(rustMap(name.id, rest));
    } else if (item.id === 'TagAlias') {
      groups.push(`pub type ${name.id} = ${rustType(rest[0])};`);
    } else if (item.id === 'Interface') {
      struct(name.id, rest);
    } else if (item.id === 'Constant') {
      constants.push(item);
    } else {
      const [result, ...params] = rest;
      functions.push(
        `    fn ${snake(name.id)}(${params.map((param) => field(param, true)).join(', ')}) -> ${rustType(result)};`
      );
    }
  }
  if (constants.length) {
    struct('Bindings', constants);
  }
  check(!external || functions.length);
  if (functions.length) {
    groups.push(`pub trait Functions${parent} {\n${functions.join('\n')}\n}`);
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

function rustBinding(header, fields, types) {
  const tags = /^pub type (\w+) = (Tags\d+);$/u.exec(header);
  if (tags) {
    const union = rustType(tags[2], types);
    check(union.id === 'Tags');
    types.set(tags[1], term('Reference', tags[1]));
    return term('TagAlias', tags[1], union);
  }
  const use = /^use (super::[\w:]+)::(\w+);$/u.exec(header);
  if (use) {
    types.set(use[2], term('Reference', use[2]));
    return term('TypeImport', use[2], jsPath(use[1]));
  }
  const associated = /^pub trait (\w+)Types \{$/u.exec(header);
  if (associated) {
    const name = /^ {4}type (\w+);$/u.exec(fields[0])?.[1];
    check(name);
    types.set(`Self::${name}`, term('Reference', name));
    return term('TypeImport', name, neutralName(associated[1]));
  }
  const alias = /^pub enum (\w+)Value \{$/u.exec(header);
  if (alias) {
    // One case per nonempty subset and a closing brace. The full
    // re-emission check below validates each overlap and the map alias.
    check(fields.length === 4 || fields.length === 8);
    const keys = fields.slice(0, Math.log2(fields.length)).map((line) => {
      const key = /\{ (r#type|\w+): String \}/u.exec(line)?.[1];
      check(key);
      return term(
        'Field',
        key === 'r#type' ? 'type' : neutralName(key),
        term('Text')
      );
    });
    types.set(alias[1], term('Reference', alias[1]));
    return term('MapAlias', alias[1], ...keys);
  }
  return undefined;
}

function rustMembers(fields, types, kind) {
  const members = [];
  const comments = [];
  for (const line of fields) {
    if (line.startsWith('    /// ')) {
      comments.push(line.slice(8));
      continue;
    }
    const field = rustField(line.slice(8, -1), types, kind);
    if (comments.length) {
      check(['Field', 'Optional'].includes(field.id));
      field.values.push(term('Documentation', ...comments.splice(0)));
    }
    members.push(field);
  }
  check(!comments.length);
  return members;
}

// Rebuild the graph from Rust alone, resolving hoisted anonymous types as
// they appear. Re-emission checks the entire Rust syntax and tag mapping.
function readRust(source) {
  const items = [];
  const types = new Map();
  for (const group of source.trimEnd().split('\n\n')) {
    const [header, ...lines] = group.split('\n');
    const fields = lines.slice(0, -1);
    if (group === runtime) {
      continue;
    }
    const binding = rustBinding(header, fields, types);
    if (binding) {
      items.push(binding);
      continue;
    }
    const shape = /^pub trait (Shape\d+) \{$/u.exec(header);
    if (shape) {
      const methods = fields.map((line) => {
        const fn = rustFunction(line.replace(/\(&self(?:, )?/u, '('), types);
        return term('Method', ...fn.values);
      });
      types.set(`Box<dyn ${shape[1]}>`, term('Methods', ...methods));
      continue;
    }
    const tags = /^pub enum (Tags\d+) /u.exec(header);
    if (tags) {
      const labels = Array.from(
        group.matchAll(/=> "([A-Za-z0-9]+)",/gu),
        (match) => match[1]
      );
      check(labels.length);
      types.set(tags[1], term('Tags', ...labels));
    } else if (/^pub trait Functions(?:: \w+Types)? \{$/u.test(header)) {
      items.push(...fields.map((line) => rustFunction(line, types)));
    } else {
      const match = /^pub struct (\w+) \{$/u.exec(header);
      check(match);
      const [, name] = match;
      const members = rustMembers(
        fields,
        types,
        name === 'Bindings' ? 'Constant' : 'Field'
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

function translate(source, language, path, load, resolved, depth) {
  check(depth < 12);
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

  checkImports(readModules(meta)[0].values, path, load, (target) => {
    if (!resolved.has(target)) {
      check(resolved.size < 64);
      // Reserve the entry first to reject cyclic imports.
      resolved.set(target, undefined);
      resolved.set(
        target,
        translate(load(target), 'typescript', target, load, resolved, depth + 1)
      );
    }
    return resolved.get(target);
  });
  return { profile, meta, output: ts ? rust : declarations };
}

export function translateDeclarations(
  source,
  language = 'typescript',
  path,
  load = readSource
) {
  if (
    !['typescript', 'rust'].includes(language) ||
    !reaches(profile, 'typescript-declaration')
  ) {
    return undefined;
  }
  try {
    return translate(
      source,
      language,
      path,
      load,
      new Map([[path, undefined]]),
      0
    );
  } catch (error) {
    if (error instanceof SyntaxError || error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}
