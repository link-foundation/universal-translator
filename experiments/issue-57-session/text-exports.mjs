// Closed internal modules with immutable text bindings. There are no imports,
// expressions with effects, or writable fields shared between importers.
import { Link, formatNested } from 'links-notation';
import { parseLinks, reference, references } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const profile = 'static-text-export';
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
  const bindings = new Map();
  for (const item of file.program.body) {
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
  if (!source.startsWith(js ? 'export ' : 'pub(crate) const ', start)) {
    return undefined;
  }
  if (
    js &&
    !/^export (?:default "|const [A-Z][A-Z_0-9]* = ")/u.test(
      source.slice(start)
    )
  ) {
    return undefined;
  }
  const bindings = js ? readJs(source) : readRust(source, start);
  if (!bindings?.size || !reaches(profile, 'module-export')) {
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

function emit(meta, language) {
  const js = language === 'javascript';
  const bindings = parseLinks(meta)[0].values;
  const docs =
    bindings[0]?.id === 'documentation' ? bindings.shift().values : [];
  const lines = references(docs).map((text) => (js ? '// ' : '//! ') + text);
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
  return { profile, meta, output };
}
