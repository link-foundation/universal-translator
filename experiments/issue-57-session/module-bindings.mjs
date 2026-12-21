// Resolve static ES module bindings without evaluating the programs. External
// bindings are explicit obligations, including host and package namespaces.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { formatNested, Link } from 'links-notation';
import { parseLinks } from '../../js/src/meta/links.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { parseModule } from '../issue-32/source-obligations.mjs';

const root = new URL('../../', import.meta.url);
export const readSource = (path) => readFileSync(new URL(path, root), 'utf8');
const spelling = (node) => node.name ?? node.value;
function checkAttributes(target, asset, attributes = []) {
  if (
    asset
      ? attributes.length !== 1 ||
        spelling(attributes[0].key) !== 'type' ||
        attributes[0].value.value !== 'json'
      : attributes.length
  ) {
    throw new Error(`Invalid module attributes for ${target}`);
  }
}

const localPath = (path) => path.startsWith('./') || path.startsWith('../');

function request(path, node) {
  const specifier = node.source.value;
  const host = !localPath(specifier);
  const target = host ? specifier : posix.join(posix.dirname(path), specifier);
  if (
    !specifier ||
    /[?#%\\]/u.test(specifier) ||
    target === '..' ||
    target.startsWith('../') ||
    target.startsWith('/') ||
    (host && /^(?:file|data):/u.test(target))
  ) {
    throw new Error(`Unsupported module specifier in ${path}: ${specifier}`);
  }
  const asset = !host && target.endsWith('.json');
  checkAttributes(target, asset, node.attributes);
  const concept = host
    ? 'module-host-import'
    : asset
      ? 'module-asset-import'
      : 'module-import';
  return { concept, specifier, target };
}

function names(node) {
  switch (node.type) {
    case 'Identifier':
      return [node.name];
    case 'ArrayPattern':
      return node.elements.filter(Boolean).flatMap(names);
    case 'ObjectPattern':
      return node.properties.flatMap((entry) => names(entry.value ?? entry));
    case 'AssignmentPattern':
      return names(node.left);
    case 'RestElement':
      return names(node.argument);
    default:
      throw new Error(`Unknown exported binding ${node.type}`);
  }
}

function registerExports(node, target, record) {
  const { exports, stars } = record;
  if (node.type === 'ExportAllDeclaration') {
    stars.push(target);
  } else if (node.type === 'ExportDefaultDeclaration') {
    // A default expression captures the value during initialization. Only a
    // named function or class declaration shares its local binding.
    const named = ['ClassDeclaration', 'FunctionDeclaration'].includes(
      node.declaration.type
    );
    exports.set('default', {
      local:
        named && node.declaration.id ? node.declaration.id.name : '*default*',
    });
  } else if (node.declaration) {
    const ids = node.declaration.declarations ?? [node.declaration];
    for (const { id } of ids) {
      for (const local of names(id)) {
        exports.set(local, { local });
      }
    }
  } else {
    for (const item of node.specifiers) {
      const local = item.local ? spelling(item.local) : null;
      exports.set(
        spelling(item.exported),
        target ? { target, local } : { local }
      );
    }
  }
}

function describe(path, source) {
  const record = {
    requests: [],
    imports: new Map(),
    exports: new Map(),
    stars: [],
  };
  if (path.endsWith('.json')) {
    JSON.parse(source);
    record.exports.set('default', { local: '*default*' });
    return record;
  }
  const { program } = parseModule(source, path);
  for (const node of program.body) {
    if (!node.type.startsWith('Export') && node.type !== 'ImportDeclaration') {
      continue;
    }
    const edge = node.source && request(path, node);
    if (edge) {
      record.requests.push(edge);
    }
    if (node.type === 'ImportDeclaration') {
      for (const item of node.specifiers) {
        const local = item.imported
          ? spelling(item.imported)
          : item.type === 'ImportDefaultSpecifier'
            ? 'default'
            : null;
        record.imports.set(item.local.name, { target: edge.target, local });
      }
    } else {
      registerExports(node, edge?.target, record);
    }
  }
  return record;
}

function exportNames(modules, path, seen = new Set()) {
  if (seen.has(path)) {
    return [];
  }
  seen.add(path);
  const record = modules.get(path);
  if (!record) {
    throw new Error(`Cannot enumerate external star export from ${path}`);
  }
  const result = new Set(record.exports.keys());
  for (const star of record.stars) {
    for (const name of exportNames(modules, star, seen)) {
      if (name !== 'default') {
        result.add(name);
      }
    }
  }
  return result;
}

// A namespace has no local name. Visiting a (module, name) pair a second
// time stops that path only. Star exports may reach the same cell twice.
function resolveName(modules, path, name, seen = new Set()) {
  const record = modules.get(path);
  if (!record || name === null) {
    return { path, name, external: !record };
  }
  const key = JSON.stringify([path, name]);
  if (seen.has(key)) {
    return undefined;
  }
  seen.add(key);
  const explicit = record.exports.get(name);
  if (explicit) {
    const ref = explicit.target ? explicit : record.imports.get(explicit.local);
    return ref
      ? resolveName(modules, ref.target, ref.local, seen)
      : { path, name: explicit.local, external: false };
  }
  if (name === 'default') {
    return undefined;
  }
  let found;
  for (const star of record.stars) {
    const next = resolveName(modules, star, name, seen);
    if (next && found && !isDeepStrictEqual(found, next)) {
      return 'ambiguous';
    }
    found ??= next;
  }
  return found;
}

function bindings(modules, path, record) {
  const lookup = (target, local) => {
    const origin = resolveName(modules, target, local);
    if (!origin || origin === 'ambiguous') {
      throw new Error(
        `${path}: ${origin ?? 'unresolved'} export ${local} from ${target}`
      );
    }
    return origin;
  };
  const imports = new Map();
  for (const [name, { target, local }] of record.imports) {
    imports.set(name, lookup(target, local));
  }
  const exports = new Map();
  const ambiguous = [];
  for (const name of exportNames(modules, path)) {
    if (
      !record.exports.has(name) &&
      resolveName(modules, path, name) === 'ambiguous'
    ) {
      ambiguous.push(name);
    } else {
      exports.set(name, lookup(path, name));
    }
  }
  return { requests: record.requests, imports, exports, ambiguous };
}

export function linkModules(entries, read = readSource) {
  const modules = new Map();
  const queue = new Set(entries);
  const packages = new Set();
  for (const path of queue) {
    const record = describe(path, read(path));
    modules.set(path, record);
    for (const { target, concept } of record.requests) {
      if (concept === 'module-host-import') {
        packages.add(target);
      } else {
        queue.add(target);
      }
    }
  }
  for (const host of packages) {
    if (modules.has(host)) {
      throw new Error(`Cannot disambiguate host and local module ${host}`);
    }
  }
  return new Map(
    Array.from(modules, ([path, record]) => [
      path,
      bindings(modules, path, record),
    ])
  );
}

function term(concept, ...values) {
  if (!reaches(concept, 'source-capability')) {
    throw new Error(`Unknown source concept ${concept}`);
  }
  return new Link(
    concept,
    values.map((value) => new Link(value))
  );
}

export function bindingLinks(modules) {
  const records = [];
  for (const [path, record] of modules) {
    const items = [new Link('path', [new Link(path)])];
    for (const { concept, specifier, target } of record.requests) {
      items.push(term(concept, specifier, target));
    }
    for (const group of ['imports', 'exports']) {
      for (const [name, origin] of record[group]) {
        const concept =
          group === 'imports'
            ? 'module-import'
            : origin.path === path && !origin.external
              ? 'module-export'
              : 'module-reexport';
        items.push(
          term(
            concept,
            name,
            origin.path,
            origin.name ?? '*namespace*',
            origin.external ? 'host' : 'local'
          )
        );
      }
    }
    for (const name of record.ambiguous) {
      items.push(term('module-reexport', name, 'ambiguous'));
    }
    records.push(new Link('module', items));
  }
  const document = formatNested(records);
  if (!isDeepStrictEqual(parseLinks(document), records)) {
    throw new Error('Links failed to preserve the binding graph');
  }
  return document;
}
