// Imports are limited to pure default text exports. Resolve the sibling file
// without executing user code, and emit the dependency along with its table.
import { readModules } from './module-links.mjs';
import { posix } from 'node:path';
import { Link } from 'links-notation';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { references } from '../../js/src/meta/links.js';

const jsHeader =
  /import ([a-z][A-Za-z0-9]*) from '\.\/([a-z][a-z0-9-]*\.js)';\n/uy;
const rsHeader =
  /#\[path = "([a-z][a-z0-9-]*\.js)\.rs"\]\nmod ut_([a-z][a-z0-9_]*);\n/uy;

export function readImports(source, start, js) {
  const pattern = js ? jsHeader : rsHeader;
  const imports = new Map();
  for (;;) {
    pattern.lastIndex = start;
    const match = pattern.exec(source);
    if (!match) {
      break;
    }
    const name = neutralName(match[js ? 1 : 2]);
    imports.set(name, match[js ? 2 : 1]);
    start = pattern.lastIndex;
  }
  const directive = '// prettier-ignore\n';
  const ignore = imports.size > 0 && source.startsWith(directive, start);
  if (ignore) {
    start += directive.length;
  }
  return { start, imports, ignore };
}

export function importLinks({ imports, ignore }) {
  const links = Array.from(
    imports,
    ([name, file]) =>
      new Link('module-import', [
        new Link(file),
        new Link('default'),
        new Link(name),
      ])
  );
  if (ignore) {
    // A leaf after the imports would make the next indented link a path.
    links.push(new Link('documentation', [new Link('prettier-ignore')]));
  }
  return links;
}

export function importLines(bindings, js) {
  const lines = [];
  while (bindings[0]?.id === 'module-import') {
    const [file, , name] = references(bindings.shift().values);
    if (js) {
      lines.push(`import ${spellName(name, 'camel')} from './${file}';`);
    } else {
      lines.push(
        `#[path = "${file}.rs"]`,
        `mod ut_${spellName(name, 'snake')};`
      );
    }
  }
  if (bindings[0]?.id === 'documentation') {
    lines.push(
      ...references(bindings.shift().values).map((text) => `// ${text}`)
    );
  }
  return lines;
}

function loadText(input, load) {
  let source;
  try {
    source = load(input);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
  if (
    typeof source !== 'string' ||
    /[\r\u2028\u2029]/u.test(source) ||
    !source.isWellFormed()
  ) {
    return undefined;
  }
  return source;
}

export function translateImports(
  items,
  language,
  path,
  load,
  translateLiteral
) {
  const dependencies = new Map();
  for (const binding of items.filter(({ id }) => id === 'module-import')) {
    if (!path || !load) {
      return undefined;
    }
    const [file] = references(binding.values);
    const target = posix.join(posix.dirname(path), file);
    const js = language === 'javascript';
    const input = js ? target : `${target}.rs`;
    const output = js ? `${target}.rs` : target;
    if (input === path || dependencies.has(output)) {
      return undefined;
    }
    const source = loadText(input, load);
    if (source === undefined) {
      return undefined;
    }
    const literal = translateLiteral(source, language);
    if (literal?.profile !== 'static-text-export') {
      return undefined;
    }
    const exports = readModules(literal.meta)[0].values.filter(
      ({ id }) => id !== 'documentation'
    );
    if (exports.length !== 1 || exports[0].values[0].id !== 'default') {
      return undefined;
    }
    dependencies.set(output, literal.output);
  }
  return dependencies;
}
