// The same schema reads and writes manifests, inline modules and shards.
// Only the document root is defined. Nested heads are references, including
// repeated engine names, paths and implementation labels.
import { formatBinaryReference as quote } from 'links-notation';
import {
  linkFields,
  parseLinks,
  readRelations,
  reference,
  references,
} from '../js/src/meta/links.js';

const atoms = {
  write: (values) => values.map((value) => quote(String(value))).join(' '),
  read: references,
};
const atom = { write: (value) => atoms.write([value]), read: reference };
const version = { ...atom, read: (values) => Number(reference(values)) };

function branch(id, codec, value, root = false) {
  const child = codec.write(value);
  const label = root ? `${quote(id)}:` : quote(id);
  if (typeof child === 'string') {
    return [child ? `${label} ${child}` : label];
  }
  return [label, ...child.map((line) => `  ${line}`)];
}

function fields(select) {
  return {
    write: (record) =>
      Object.entries(record).flatMap(([key, value]) =>
        branch(key, select(key), value)
      ),
    read: (values) =>
      Object.fromEntries(
        [...linkFields(values)].map(([key, children]) => [
          key,
          select(key).read(children),
        ])
      ),
  };
}

function record(schema) {
  return fields((key) => {
    if (!Object.hasOwn(schema, key)) {
      throw new Error(`Unknown parity field: ${key}`);
    }
    return schema[key];
  });
}

// A path can occur more than once, e.g. two engines watch common-library,
// or a file contains several overloads of the same symbol.
function list(key, codec) {
  return {
    write: (entries) =>
      entries.flatMap(({ [key]: id, ...value }) => branch(id, codec, value)),
    read: (values) =>
      values.map(({ id, values: children }) => {
        if (!id) {
          throw new Error(`Expected parity ${key}`);
        }
        return { [key]: id, ...codec.read(children) };
      }),
  };
}

const reexports = {
  write: (routes) => routes.map(({ name }) => quote(name)),
  read: (values) =>
    references(values).map((name) => ({ name, kind: 'reexport' })),
};
const file = record({ sha256: atom, reexports });
const implementation = {
  write: ({ kind, name, line }) => atoms.write([kind, name, line]),
  read(values) {
    const [kind, name, line] = references(values);
    if (values.length !== 3 || !/^[1-9]\d*$/u.test(line)) {
      throw new Error('Expected symbol kind, name and line number');
    }
    return { kind, name, line: Number(line) };
  },
};
const modules = list(
  'id',
  record({
    kind: atom,
    files: fields(() => list('path', file)),
    api: list(
      'name',
      record({
        implementations: fields(() => list('path', implementation)),
      })
    ),
    declaration: record({ capability: atom, target: atom, reason: atom }),
  })
);
const manifest = record({
  version,
  engines: atoms,
  trees: list('path', record({ engine: atom, extensions: atoms })),
  inventory: list('path', file),
  modules,
});

function document(source, name, codec) {
  const links = readRelations(parseLinks(source));
  if (links.length !== 1 || links[0].id !== name) {
    throw new Error(`Expected one ${name} link`);
  }
  return codec.read(links[0].values);
}

export const formatManifest = (value) =>
  `${branch('parity', manifest, value, true).join('\n')}\n`;
export const formatModule = (entry) =>
  modules
    .write([entry])
    .map((line) => `  ${line}\n`)
    .join('');
export const parseManifest = (source) => document(source, 'parity', manifest);
export const parseShard = (source) => document(source, 'modules', modules);
