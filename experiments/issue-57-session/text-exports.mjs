// Text constants and tables may refer to pure default text exports.
import { readModules, formatModules } from './module-links.mjs';
import {
  readImports,
  importLines,
  importLinks,
  translateImports,
} from './text-imports.mjs';
import { Link } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { reference, references } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'static-text-export';
const table = 'text-table-export';
const templates = 'template-table-export';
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

function readJs(source, count) {
  let file;
  try {
    file = parseModule(source, 'module.js');
  } catch {
    return undefined;
  }
  const body = file.program.body.slice(count);
  const first = body[0]?.declaration?.declarations?.[0];
  if (body.length === 1 && first?.init?.type === 'ObjectExpression') {
    return readJsTable(body[0], first);
  }
  return count ? undefined : readJsConstants(body);
}

function readJsTable(item, first) {
  if (
    first.id.type !== 'Identifier' ||
    item.type !== 'ExportNamedDeclaration'
  ) {
    return undefined;
  }
  const entries = [];
  const [example] = first.init.properties;
  const ordered = example?.key?.type === 'Identifier';
  const quoted = ordered && example.value?.type === 'StringLiteral';
  for (const prop of first.init.properties) {
    if (prop.type !== 'ObjectProperty' || prop.computed) {
      return undefined;
    }
    const pair = tableEntry(prop, ordered, quoted);
    if (!pair) {
      return undefined;
    }
    entries.push(pair);
  }
  return { name: neutralName(first.id.name), entries, ordered, quoted };
}

function tableEntry({ key, value }, ordered, quoted) {
  if (ordered) {
    if (key.type !== 'Identifier') {
      return undefined;
    }
    if (quoted) {
      return value.type === 'StringLiteral'
        ? [key.name, value.value]
        : undefined;
    }
    return value.type === 'TemplateLiteral' && !value.expressions.length
      ? [key.name, value.quasis[0].value.cooked]
      : undefined;
  }
  if (key.type !== 'StringLiteral') {
    return undefined;
  }
  if (value.type === 'StringLiteral') {
    return [key.value, value.value];
  }
  return value.type === 'Identifier'
    ? [key.value, { binding: neutralName(value.name) }]
    : undefined;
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
  /^pub\(crate\) static ([A-Z][A-Z_0-9]*): std::sync::LazyLock<[^\n]+\n {4}std::sync::RwLock::new\((std::collections::BTreeMap::from\(|Vec::from\(|vec!)\[\n/u;
const tableEnd = (template) => (template ? '    ])\n});\n' : '    ]))\n});\n');
function readTable(source) {
  const header = tableStart.exec(source);
  if (!header) {
    return undefined;
  }
  const entry =
    / {8}\("([a-zA-Z][.a-zA-Z_0-9-]*)"\.to_owned\(\), r(#{2,255})"/uy;
  const imported =
    / {8}\("([a-zA-Z][.a-zA-Z_0-9-]*)"\.to_owned\(\), ut_([a-z][a-z0-9_]*)::DEFAULT\.to_owned\(\)\),\n/uy;
  const quoted = header[2] === 'Vec::from(';
  const template = header[2] === 'vec!';
  const ordered = quoted || template;
  const ending = tableEnd(template);
  let start = header[0].length;
  const entries = [];
  while (start < source.length && !source.startsWith(ending, start)) {
    imported.lastIndex = start;
    const external = !ordered && imported.exec(source);
    if (external) {
      entries.push([external[1], { binding: neutralName(external[2]) }]);
      start = imported.lastIndex;
      continue;
    }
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
  return { name: neutralName(header[1]), entries, ordered, quoted };
}

function tableKind(bindings) {
  return bindings.ordered && !bindings.quoted ? templates : table;
}

function supportedBindings(bindings, imports) {
  const kind = bindings.name ? tableKind(bindings) : profile;
  return (
    reaches(kind, 'module-export') &&
    (!imports.size ||
      (kind === table &&
        !bindings.ordered &&
        reaches('module-import', 'source-capability')))
  );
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
  const header = readImports(source, start, js);
  start = header.start;
  if (!source.startsWith(js ? 'export ' : 'pub(crate) ', start)) {
    return undefined;
  }
  if (
    js &&
    !/^export (?:default "|const [A-Z][A-Z_0-9]* = "|const [a-z][a-zA-Z0-9]* = \{\n {2}["a-zA-Z])/u.test(
      source.slice(start)
    )
  ) {
    return undefined;
  }
  const bindings = js
    ? readJs(source, header.imports.size)
    : readRust(source, start);
  if (!bindings || !supportedBindings(bindings, header.imports)) {
    return undefined;
  }
  const meta = describe(docs, bindings, header);
  // Detect trailing code, attributes, duplicate names, and noncanonical
  // escapes or delimiters. These would lose information on the return trip.
  return meta && emit(meta, language) === source ? meta : undefined;
}

function describeTable(bindings, imports) {
  const unused = new Set(imports.keys());
  const fields = [new Link(bindings.name)];
  const seen = new Set();
  let previous = '';
  for (const [key, value] of bindings.entries) {
    // BTreeMap sorts its keys. An association list preserves declaration
    // order for identifier keys, including unsorted ones.
    if (
      !/^[a-zA-Z][.a-zA-Z_0-9-]*$/u.test(key) ||
      seen.has(key) ||
      (bindings.ordered
        ? !/^[a-zA-Z][a-zA-Z_0-9]*$/u.test(key)
        : key <= previous)
    ) {
      return undefined;
    }
    seen.add(key);
    previous = key;
    let text;
    if (typeof value === 'string') {
      if (!value.isWellFormed() || value.includes('\r') || !delimiter(value)) {
        return undefined;
      }
      text = new Link(value);
    } else if (imports.has(value.binding)) {
      unused.delete(value.binding);
      text = new Link('module-import', [new Link(value.binding)]);
    } else {
      return undefined;
    }
    fields.push(
      new Link(bindings.quoted ? 'identifier-entry' : 'entry', [
        new Link(key),
        text,
      ])
    );
  }
  if (fields.length === 1 || unused.size) {
    return undefined;
  }
  return new Link(tableKind(bindings), fields);
}

function describe(docs, bindings, header) {
  // An empty leading leaf would put a value on the root line. In Links
  // that spelling starts a path, so omit absent documentation entirely.
  const items = docs.length ? [new Link('documentation', docs)] : [];
  if (bindings.name) {
    items.push(...importLinks(header));
    const layout = describeTable(bindings, header.imports);
    if (!layout) {
      return undefined;
    }
    items.push(layout);
    return formatModules([new Link('module', items)]);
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
  return formatModules([new Link('module', items)]);
}

function emitField(key, value, template, quoted) {
  if (!template && !quoted) {
    return `  "${key}": ${JSON.stringify(value)},`;
  }
  if (quoted) {
    const escaped = JSON.stringify(value)
      .slice(1, -1)
      .replaceAll('\\"', '"')
      .replaceAll("'", "\\'");
    return `  ${key}: '${escaped}',`;
  }
  const escaped = value.replace(/\\|`|\$\{/gu, (token) => `\\${token}`);
  return `  ${key}: \`${escaped}\`,`;
}

function emitTable(lines, [name, ...pairs], js, template) {
  const id = spellName(name.id, js ? 'camel' : 'snake');
  const quoted = pairs[0].id === 'identifier-entry';
  if (js) {
    lines.push(`export const ${id} = {`);
  } else {
    const type =
      template || quoted
        ? 'Vec<(String, String)>'
        : 'std::collections::BTreeMap<String, String>';
    const initializer = template
      ? 'vec!'
      : quoted
        ? 'Vec::from('
        : 'std::collections::BTreeMap::from(';
    lines.push(
      `pub(crate) static ${id.toUpperCase()}: std::sync::LazyLock<std::sync::RwLock<${type}>> = std::sync::LazyLock::new(|| {`,
      `    std::sync::RwLock::new(${initializer}[`
    );
  }
  for (const pair of pairs) {
    const [field, text] = pair.values;
    if (text.values.length) {
      const binding = spellName(reference(text.values), js ? 'camel' : 'snake');
      lines.push(
        js
          ? `  "${field.id}": ${binding},`
          : `        ("${field.id}".to_owned(), ut_${binding}::DEFAULT.to_owned()),`
      );
      continue;
    }
    const [key, value] = references(pair.values);
    if (js) {
      lines.push(emitField(key, value, template, quoted));
    } else {
      const hashes = delimiter(value);
      lines.push(
        `        ("${key}".to_owned(), r${hashes}"${value}"${hashes}.to_owned()),`
      );
    }
  }
  return [...lines, js ? '};\n' : tableEnd(template)].join('\n');
}

function emit(meta, language) {
  const js = language === 'javascript';
  const bindings = readModules(meta)[0].values;
  const docs =
    bindings[0]?.id === 'documentation' ? bindings.shift().values : [];
  const lines = references(docs).map((text) => (js ? '// ' : '//! ') + text);
  lines.push(...importLines(bindings, js));
  if ([table, templates].includes(bindings[0]?.id)) {
    return emitTable(
      lines,
      bindings[0].values,
      js,
      bindings[0].id === templates
    );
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

export function translateTextExports(source, language, path, load) {
  const meta = read(source, language);
  if (!meta) {
    return undefined;
  }
  const other = language === 'rust' ? 'javascript' : 'rust';
  const output = emit(meta, other);
  if (read(output, other) !== meta) {
    return undefined;
  }
  const items = readModules(meta)[0].values;
  const dependencies = translateImports(
    items,
    language,
    path,
    load,
    translateTextExports
  );
  if (!dependencies) {
    return undefined;
  }
  const result = { profile: items.at(-1).id, meta, output };
  return dependencies.size ? { ...result, dependencies } : result;
}
