// Closed internal modules initialized with text constants or literal tables.
// There are no imports or expressions with effects during initialization.
import { Link, formatNested } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { parseLinks, reference, references } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'static-text-export';
const table = 'text-table-export';
const constant = /^[A-Z][A-Z_0-9]*$/u;
const raw = /pub\(crate\) const ([A-Z][A-Z_0-9]*): &str = r(#{2,255})"/uy;

function delimiter(value) {
  // Rust permits at most 255 hash marks. Start with two to match the
  // existing generated runtime and avoid every closing token in the body.
  let count = 2;
  for (const [match] of value.matchAll(/"#+/gu)) {
    count = Math.max(count, match.length);
  }
  return count <= 255 ? '#'.repeat(count) : undefined;
}

function readJs(source) {
  let file;
  try {
    file = parseModule(source, 'module.js');
  } catch {
    return undefined;
  }
  const body = file.program.body;
  const first = body[0]?.declaration?.declarations?.[0];
  if (body.length === 1 && first?.init?.type === 'ObjectExpression') {
    return readJsTable(body[0], first);
  }
  return readJsConstants(body);
}

function readJsTable(item, first) {
  if (
    first.id.type !== 'Identifier' ||
    item.type !== 'ExportNamedDeclaration'
  ) {
    return undefined;
  }
  const entries = [];
  for (const prop of first.init.properties) {
    if (
      prop.type !== 'ObjectProperty' ||
      prop.computed ||
      prop.key.type !== 'StringLiteral' ||
      prop.value.type !== 'StringLiteral'
    ) {
      return undefined;
    }
    entries.push([prop.key.value, prop.value.value]);
  }
  return { name: neutralName(first.id.name), entries };
}

function readJsConstants(body) {
  const bindings = new Map();
  for (const item of body) {
    const declaration = item.declaration;
    if (
      item.type === 'ExportDefaultDeclaration' &&
      declaration.type === 'StringLiteral'
    ) {
      bindings.set('default', declaration.value);
      continue;
    }
    if (
      item.type !== 'ExportNamedDeclaration' ||
      declaration?.kind !== 'const' ||
      declaration.declarations.length !== 1
    ) {
      return undefined;
    }
    const [{ id, init }] = declaration.declarations;
    if (
      id.type !== 'Identifier' ||
      !constant.test(id.name) ||
      id.name === 'DEFAULT' ||
      init?.type !== 'StringLiteral'
    ) {
      return undefined;
    }
    bindings.set(id.name, init.value);
  }
  return bindings;
}

function readRust(source, start) {
  if (source.startsWith('pub(crate) static ', start)) {
    return readTable(source.slice(start));
  }
  const bindings = new Map();
  while (start < source.length) {
    raw.lastIndex = start;
    const match = raw.exec(source);
    if (!match) {
      return undefined;
    }
    const [, name, hashes] = match;
    const close = `"${hashes}`;
    const end = source.indexOf(close, raw.lastIndex);
    if (end < 0 || !source.startsWith(';\n', end + close.length)) {
      return undefined;
    }
    bindings.set(
      name === 'DEFAULT' ? 'default' : name,
      source.slice(raw.lastIndex, end)
    );
    start = end + close.length + 2;
  }
  return bindings;
}

// Restrict table inputs to the writer's exact syntax. In particular a raw
// string may span lines and contain the apparent start of another entry.
const tableStart =
  /^pub\(crate\) static ([A-Z][A-Z_0-9]*): std::sync::LazyLock<[^\n]+\n {4}std::sync::RwLock::new\(std::collections::BTreeMap::from\(\[\n/u;
const tableEnd = '    ]))\n});\n';
function readTable(source) {
  const header = tableStart.exec(source);
  if (!header) {
    return undefined;
  }
  const entry =
    / {8}\("([a-zA-Z][.a-zA-Z_0-9-]*)"\.to_owned\(\), r(#{2,255})"/uy;
  let start = header[0].length;
  const entries = [];
  while (start < source.length && !source.startsWith(tableEnd, start)) {
    entry.lastIndex = start;
    const match = entry.exec(source);
    if (!match) {
      return undefined;
    }
    const [, key, hashes] = match;
    const close = `"${hashes}`;
    const end = source.indexOf(close, entry.lastIndex);
    const suffix = '.to_owned()),\n';
    if (end < 0 || !source.startsWith(suffix, end + close.length)) {
      return undefined;
    }
    entries.push([key, source.slice(entry.lastIndex, end)]);
    start = end + close.length + suffix.length;
  }
  return { name: neutralName(header[1]), entries };
}

function read(source, language) {
  const js = language === 'javascript';
  const prefix = js ? '// ' : '//! ';
  const docs = [];
  let start = 0;
  while (source.startsWith(prefix, start)) {
    const end = source.indexOf('\n', start);
    if (end < 0) {
      return undefined;
    }
    docs.push(new Link(source.slice(start + prefix.length, end)));
    start = end + 1;
  }
  if (!source.startsWith(js ? 'export ' : 'pub(crate) ', start)) {
    return undefined;
  }
  if (
    js &&
    !/^export (?:default "|const [A-Z][A-Z_0-9]* = "|const [a-z][a-zA-Z0-9]* = \{\n {2}")/u.test(
      source.slice(start)
    )
  ) {
    return undefined;
  }
  const bindings = js ? readJs(source) : readRust(source, start);
  if (!bindings || !reaches(bindings.name ? table : profile, 'module-export')) {
    return undefined;
  }
  const meta = describe(docs, bindings);
  // Detect trailing code, attributes, duplicate names, and noncanonical
  // escapes or delimiters. These would lose information on the return trip.
  return meta && emit(meta, language) === source ? meta : undefined;
}

function describe(docs, bindings) {
  // An empty leading leaf would put a value on the root line. In Links
  // that spelling starts a path, so omit absent documentation entirely.
  const items = docs.length ? [new Link('documentation', docs)] : [];
  if (bindings.name) {
    const fields = [new Link(bindings.name)];
    let previous = '';
    for (const [key, value] of bindings.entries) {
      // Sorted non-index keys preserve initial enumeration order in Rust.
      if (
        !/^[a-zA-Z][.a-zA-Z_0-9-]*$/u.test(key) ||
        key <= previous ||
        !value.isWellFormed() ||
        value.includes('\r') ||
        !delimiter(value)
      ) {
        return undefined;
      }
      previous = key;
      fields.push(new Link('entry', [new Link(key), new Link(value)]));
    }
    if (fields.length === 1) {
      return undefined;
    }
    items.push(new Link(table, fields));
    return formatNested([new Link('module', items)]);
  }
  if (!bindings.size) {
    return undefined;
  }
  for (const [name, value] of bindings) {
    if (!value.isWellFormed() || value.includes('\r') || !delimiter(value)) {
      return undefined;
    }
    items.push(
      new Link(profile, [new Link(name), new Link('text', [new Link(value)])])
    );
  }
  return formatNested([new Link('module', items)]);
}

function emitTable(lines, [name, ...pairs], js) {
  const id = spellName(name.id, js ? 'camel' : 'snake');
  if (js) {
    lines.push(`export const ${id} = {`);
  } else {
    lines.push(
      `pub(crate) static ${id.toUpperCase()}: std::sync::LazyLock<std::sync::RwLock<std::collections::BTreeMap<String, String>>> = std::sync::LazyLock::new(|| {`,
      '    std::sync::RwLock::new(std::collections::BTreeMap::from(['
    );
  }
  for (const pair of pairs) {
    const [key, value] = references(pair.values);
    const hashes = delimiter(value);
    lines.push(
      js
        ? `  "${key}": ${JSON.stringify(value)},`
        : `        ("${key}".to_owned(), r${hashes}"${value}"${hashes}.to_owned()),`
    );
  }
  return [...lines, js ? '};\n' : tableEnd].join('\n');
}

function emit(meta, language) {
  const js = language === 'javascript';
  const bindings = parseLinks(meta)[0].values;
  const docs =
    bindings[0]?.id === 'documentation' ? bindings.shift().values : [];
  const lines = references(docs).map((text) => (js ? '// ' : '//! ') + text);
  if (bindings[0]?.id === table) {
    return emitTable(lines, bindings[0].values, js);
  }
  for (const {
    values: [name, text],
  } of bindings) {
    const value = reference(text.values);
    if (js) {
      const prefix = name.id === 'default' ? 'default' : `const ${name.id} =`;
      lines.push(`export ${prefix} ${JSON.stringify(value)};`);
    } else {
      const hashes = delimiter(value);
      lines.push(
        `pub(crate) const ${name.id.toUpperCase()}: &str = r${hashes}"${value}"${hashes};`
      );
    }
  }
  return `${lines.join('\n')}\n`;
}

export function translateTextExports(source, language) {
  const meta = read(source, language);
  if (!meta) {
    return undefined;
  }
  const other = language === 'rust' ? 'javascript' : 'rust';
  const output = emit(meta, other);
  if (read(output, other) !== meta) {
    return undefined;
  }
  const isTable = parseLinks(meta)[0].values.at(-1).id === table;
  return { profile: isTable ? table : profile, meta, output };
}
