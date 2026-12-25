// Closed, ordered lookup tables. Preserve duplicate keys and first-match
// search, declaration visibility and the distinction between absent and
// fallback indices. Both writers take the reparsed Links as their only input.
import { readModules, formatModules } from './module-links.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { references } from '../../js/src/meta/links.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { runtime, mutableDeclaration, emitMutable } from './mutable-tables.mjs';

const link = (id, ...values) =>
  new Link(
    id,
    values.map((v) => (typeof v === 'string' ? new Link(v) : v))
  );
const unique = (values) => new Set(values).size === values.length;
const typeName = (v) =>
  /^[A-Z][a-z]+(?:[A-Z][a-z]+)*$/u.test(v) &&
  portableRecordName(v) &&
  !['Option', 'Object', 'String', 'TypeError'].includes(v);
const tableName = (v) => /^[A-Z][A-Z_]*$/u.test(v);
const word = (v) => /^[a-z][a-zA-Z0-9-]*$/u.test(v);
const local = (v) =>
  /^[a-z]+$/u.test(v) &&
  portableRecordName(v) &&
  !['undefined', 'then', 'index', 'entry', 'constructor'].includes(v);
const quote = JSON.stringify;
const quoted = (items) => items.map(quote).join(', ');
function check(condition) {
  if (!condition) {
    throw new SyntaxError('Unsupported table definition');
  }
}

function enumeration(body, js) {
  const name = (
    js
      ? /^export const (\w+) = Object.freeze\(\{/u
      : /^#\[derive\(Clone, Copy, Debug, PartialEq, Eq\)\]\npub enum (\w+) \{/u
  ).exec(body)?.[1];
  if (!name) {
    return;
  }
  const variants = Array.from(
    body.matchAll(js ? /^ {2}(\w+):/gmu : /^ {4}(\w+),/gmu),
    (m) => m[1]
  );
  check(
    typeName(name) &&
      variants.length &&
      unique(variants) &&
      variants.every(typeName)
  );
  return link('enumeration', name, ...variants);
}

function record(body, js) {
  const columns = js
    ? /^export class (\w+) \{\n {2}constructor\((\w+), (\w+), (\w+)\) \{\n {4}if \(!Object.values\((\w+)\)/u
    : /^pub struct (\w+) \{\n {4}pub (\w+): &'static str,\n {4}pub (\w+): &'static \[&'static str\],\n {4}pub (\w+): (\w+),/u;
  const names = columns.exec(body)?.slice(1);
  if (!names) {
    return;
  }
  check(typeName(names[0]) && unique(names) && names.slice(1, 4).every(local));
  return link('tagged-record', ...names);
}

function taggedRows(body, js) {
  const head = js
    ? /^export const (\w+) = Object.freeze\(\[\n {2}new (\w+)\(/u
    : /^pub const (\w+): \[(\w+);/u;
  const names = head.exec(body)?.slice(1);
  if (!names) {
    return;
  }
  const pattern = js
    ? /^ {2}new \w+\("([\w-]+)", \[([^\]]*)\], \w+\.(\w+)\),/gmu
    : /^ {4}\w+ \{\n {8}\w+: "([\w-]+)",\n {8}\w+: &\[([^\]]*)\],\n {8}\w+: \w+::(\w+),/gmu;
  const rows = Array.from(body.matchAll(pattern), ([, name, list, variant]) => {
    const keys = Array.from(list.matchAll(/"([\w-]+)"/gu), (m) => m[1]);
    check(word(name) && keys.every(word));
    return link('row', name, link('keys', ...keys), variant);
  });
  check(rows.length && tableName(names[0]));
  return link('record-table', ...names, ...rows);
}

function pairs(body, js) {
  const name = (
    js
      ? /^const (\w+) = Object.freeze\(\[/u
      : /^const (\w+): \[\(&str, &str\);/u
  ).exec(body)?.[1];
  if (!name) {
    return;
  }
  const cells = Array.from(
    body.matchAll(/\/\/ ([^\n]+)|[[(]"([\w-]+)", "([\w-]+)"[)\]]/gu),
    ([, note, k, v]) => {
      if (note) {
        return link('documentation', note);
      }
      check(word(k) && word(v));
      return link('pair', k, v);
    }
  );
  check(tableName(name) && cells.some((item) => item.id === 'pair'));
  return link('pair-table', name, ...cells);
}

function lookup(body, js) {
  const signature = (
    js ? /^export function (\w+)\((\w+)\) \{/u : /^pub fn (\w+)\((\w+): &str\)/u
  ).exec(body);
  if (!signature) {
    return;
  }
  const name = neutralName(signature[1]);
  const arg = signature[2];
  check(
    local(arg) &&
      ['snake', 'camel'].every((style) =>
        portableRecordName(spellName(name, style))
      ) &&
      !['then', 'undefined'].includes(name)
  );
  const index = (
    js
      ? /const index = (\w+)\.findIndex\(\((\w+)\) => \w+\.(\w+)/u
      : /\n {4}(\w+)\n {8}\.iter\(\)\n {8}\.position\(\|(\w+)\| \w+\.(\w+)/u
  ).exec(body);
  if (index) {
    const [, table, item, column] = index;
    check(local(item) && item !== arg);
    const membership = body.includes(js ? '.includes(' : '.contains(');
    return link(
      membership ? 'first-containing-index' : 'first-index-or-last',
      name,
      arg,
      table,
      item,
      column
    );
  }
  const chain = (
    js
      ? /return \[\.\.\.(\w+), \.\.\.(\w+)\]\.find/u
      : /\n {4}(\w+)\n {8}\.iter\(\)\n {8}\.chain\((\w+)\.iter/u
  ).exec(body);
  if (chain) {
    return link('first-inverse-pair', name, arg, ...chain.slice(1));
  }
  const single = (
    js ? /return (\w+)\.find/u : /\n {4}(\w+)\n {8}\.iter\(\)/u
  ).exec(body);
  check(single && arg !== 'name');
  return link('first-pair', name, arg, single[1]);
}

function declaration(block, js, mutable) {
  const lines = block.split('\n');
  const prefix = js || mutable ? '//' : '///';
  const docs = [];
  while (lines[0]?.startsWith(prefix)) {
    docs.push(lines.shift().slice(prefix.length).trimStart());
  }
  const body = lines.join('\n');
  const item = mutable
    ? mutableDeclaration(body, js)
    : (enumeration(body, js) ??
      record(body, js) ??
      taggedRows(body, js) ??
      pairs(body, js) ??
      lookup(body, js));
  check(item);
  return link('declaration', link('documentation', ...docs), item);
}

function emitRecord([name, text, list, tag, kind], js) {
  if (js) {
    return `export class ${name} {
  constructor(${text}, ${list}, ${tag}) {
    if (!Object.values(${kind}).includes(${tag})) throw new TypeError();
    this.${text} = ${text};
    this.${list} = Object.freeze([...${list}]);
    this.${tag} = ${tag};
    Object.freeze(this);
  }
}`;
  }
  return `pub struct ${name} {
    pub ${text}: &'static str,
    pub ${list}: &'static [&'static str],
    pub ${tag}: ${kind},
}`;
}

function emitRows(values, js, resolve) {
  const [{ id: name }, { id: kind }, ...rows] = values;
  const [, text, list, tag, enumName] = references(
    resolve(kind, 'tagged-record')
  );
  const variants = references(resolve(enumName, 'enumeration')).slice(1);
  const items = rows.map(({ values: [key, keys, variant] }) => {
    check(variants.includes(variant.id));
    const entries = references(keys.values);
    const flat = quoted(entries);
    if (js) {
      return `  new ${kind}("${key.id}", [${flat}], ${enumName}.${variant.id}),`;
    }
    const formatted =
      flat.length > 60
        ? `\n${entries
            .map((v) => `            ${quote(v)},\n`)
            .join('')}        `
        : flat;
    return `    ${kind} {
        ${text}: "${key.id}",
        ${list}: &[${formatted}],
        ${tag}: ${enumName}::${variant.id},
    },`;
  });
  return js
    ? `export const ${name} = Object.freeze([\n${items.join('\n')}\n]);`
    : `pub const ${name}: [${kind}; ${rows.length}] = [\n${items.join('\n')}\n];`;
}

function emitPairs([{ id: name }, ...cells], js) {
  const items = cells.map(({ id, values }) => {
    if (id === 'documentation') {
      return `// ${values[0].id}`;
    }
    const text = quoted(references(values));
    return js ? `Object.freeze([${text}])` : `(${text})`;
  });
  if (js) {
    return `const ${name} = Object.freeze([\n${items.map((v) => `  ${v}${v.startsWith('//') ? '' : ','}`).join('\n')}\n]);`;
  }
  const size = cells.filter((item) => item.id === 'pair').length;
  const flat = items.join(', ');
  const value =
    size === items.length && flat.length <= 60
      ? flat
      : `\n${items
          .map((v) => `    ${v}${v.startsWith('//') ? '' : ','}\n`)
          .join('')}`;
  return `const ${name}: [(&str, &str); ${size}] = [${value}];`;
}
function emitIndex(id, [name, arg, table, item, column], js, resolve) {
  const contains = id === 'first-containing-index';
  const kind = resolve(table, 'record-table')[1].id;
  const recordFields = resolve(kind, 'tagged-record');
  check(column === recordFields[contains ? 2 : 1].id);
  const field = `${item}.${column}`;
  if (js) {
    const predicate = contains
      ? `${field}.includes(${arg})`
      : `${field} === ${arg}`;
    return `export function ${spellName(name, 'camel')}(${arg}) {
  const index = ${table}.findIndex((${item}) => ${predicate});
  return index < 0 ? ${contains ? 'undefined' : `${table}.length - 1`} : index;
}`;
  }
  const predicate = contains
    ? `${field}.contains(&${arg})`
    : `${field} == ${arg}`;
  return `pub fn ${spellName(name, 'snake')}(${arg}: &str) -> ${contains ? 'Option<usize>' : 'usize'} {
    ${table}
        .iter()
        .position(|${item}| ${predicate})${contains ? '' : `\n        .unwrap_or(${table}.len() - 1)`}
}`;
}

function emitFind([name, arg, table, second], js, resolve) {
  resolve(table, 'pair-table');
  if (second) {
    resolve(second, 'pair-table');
    check(arg !== 'template');
  }
  if (js) {
    const from = second ? `[...${table}, ...${second}]` : table;
    return `export function ${spellName(name, 'camel')}(${arg}) {
  return ${from}.find((entry) => entry[${second ? 1 : 0}] === ${arg})?.[${second ? 0 : 1}];
}`;
  }
  const find = second ? '(_, template)| *template' : '(name, _)| *name';
  const project = second ? '(operator, _)| *operator' : '(_, key)| *key';
  return `pub fn ${spellName(name, 'snake')}(${arg}: &str) -> Option<&'static str> {
    ${table}
        .iter()${second ? `\n        .chain(${second}.iter())` : ''}
        .find(|${find} == ${arg})
        .map(|${project})
}`;
}

function emitItem({ id, values }, js, resolve) {
  switch (id) {
    case 'enumeration': {
      const [name, ...variants] = references(values);
      return js
        ? `export const ${name} = Object.freeze({\n${variants.map((v) => `  ${v}: ${quote(v)},`).join('\n')}\n});`
        : `#[derive(Clone, Copy, Debug, PartialEq, Eq)]\npub enum ${name} {\n${variants.map((v) => `    ${v},`).join('\n')}\n}`;
    }
    case 'tagged-record':
      resolve(values[4].id, 'enumeration');
      return emitRecord(references(values), js);
    case 'record-table':
      return emitRows(values, js, resolve);
    case 'pair-table':
      return emitPairs(values, js);
    case 'first-pair':
    case 'first-inverse-pair':
      return emitFind(references(values), js, resolve);
    default:
      return emitIndex(id, references(values), js, resolve);
  }
}

const comment = (docs, prefix) =>
  references(docs.values)
    .map((text) => (text ? `${prefix} ${text}` : prefix))
    .join('\n');

function emit(meta, js) {
  const items = [...readModules(meta)[0].values];
  const output = [];
  const symbols = new Map();
  const resolve = (name, id) => {
    const found = symbols.get(name);
    check(found?.id === id);
    return found.values;
  };
  if (items[0]?.id === 'documentation') {
    output.push(comment(items.shift(), js ? '//' : '//!'));
  }
  const mutable = items.some(({ values }) =>
    values[1].id.endsWith('-snapshot')
  );
  if (mutable && !js) {
    output.push(runtime);
  }
  for (const {
    values: [docs, item],
  } of items) {
    const name = item.values[0].id;
    check(!symbols.has(name));
    const lines = comment(docs, js || mutable ? '//' : '///');
    const body = mutable
      ? emitMutable(item, js, resolve)
      : emitItem(item, js, resolve);
    output.push(lines ? `${lines}\n${body}` : body);
    symbols.set(name, item);
  }
  return `${output.join('\n\n')}\n`;
}

function read(source, js, mutable) {
  const blocks = source.slice(0, -1).split('\n\n');
  const prefix = js ? '//' : '//!';
  const headers = blocks[0].split('\n');
  const docs = headers.every((line) => line.startsWith(prefix))
    ? blocks
        .shift()
        .split('\n')
        .map((line) => line.slice(prefix.length).replace(/^ /u, ''))
    : [];
  if (mutable && !js) {
    check(blocks.shift() === runtime);
  }
  const items = blocks.map((block) => declaration(block, js, mutable));
  check(
    items.some(({ values }) =>
      mutable
        ? values[1].id.endsWith('-snapshot')
        : values[1].id.startsWith('first-')
    )
  );
  const tree = [
    link(
      'module',
      ...(docs.length ? [link('documentation', ...docs)] : []),
      ...items
    ),
  ];
  const meta = formatModules(tree);
  check(
    isDeepStrictEqual(readModules(meta), tree) && emit(meta, js) === source
  );
  return meta;
}

export function translateTableModule(source, language) {
  const mutable =
    language === 'rust'
      ? source.includes(runtime)
      : /^export const \w+ = Object\.fromEntries\(/mu.test(source);
  if (
    !['javascript', 'rust'].includes(language) ||
    !source.isWellFormed() ||
    /[\r\u2028\u2029]/u.test(source) ||
    !source.endsWith('\n') ||
    (!mutable &&
      !/(?:\.findIndex\(|\.find\(\(entry\)|\.position\(\||\.find\(\|\()/u.test(
        source
      ))
  ) {
    return;
  }
  try {
    const js = language === 'javascript';
    const meta = read(source, js, mutable);
    const output = emit(meta, !js);
    check(read(output, !js, mutable) === meta);
    parseModule(js ? source : output, 'tables.js');
    return {
      meta,
      output,
      profile: mutable ? 'mutable-table-snapshots' : 'ordered-table-lookups',
    };
  } catch {
    return undefined;
  }
}
