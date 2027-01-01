import { isShard } from './shards.mjs';
import { readFileSync } from 'node:fs';
import { javascriptSymbols, rustSymbols } from './symbols.mjs';
import { fileURLToPath } from 'node:url';
import { fingerprint, treeFiles } from '../../bin/sync.js';
import { rustPortPaths } from '../../experiments/issue-32/module-paths.mjs';
import { parseLinks, readRelations } from '../../js/src/meta/links.js';

export const trees = [
  { path: 'js/src', engine: 'javascript', extensions: ['.js', '.mjs', '.ts'] },
  { path: 'bin', engine: 'javascript', extensions: ['.js'] },
  { path: 'rust/src', engine: 'rust', extensions: ['.rs'] },
  {
    path: 'common-library',
    engine: 'javascript',
    extensions: ['.mjs', '.cjs', '.ts', '.d.mts'],
  },
  { path: 'common-library', engine: 'rust', extensions: ['.rs'] },
  { path: 'data', extensions: ['.json', '.lino', '.ebnf', '.keywords'] },
  { path: 'examples/rules' },
  { path: 'examples/programs/translated' },
  { path: 'examples/programs/natural' },
  { path: 'examples/programs/fragments/translated' },
];

// Connected components prevent split/merged ports from being listed twice.
const implementationPath = (path) => path.replace(/\.d\.(m?)ts$/u, '.$1js');

function moduleGroups(code, rust) {
  const groups = [];
  for (const path of code) {
    const ports = rustPortPaths(implementationPath(path), rust);
    const connected = groups.filter(
      (group) =>
        ports.some((port) => group.rust.has(port)) ||
        group.javascript.some(
          (other) => implementationPath(other) === implementationPath(path)
        )
    );
    const group = { javascript: [path], rust: new Set(ports) };
    for (const prior of connected) {
      group.javascript.push(...prior.javascript);
      for (const port of prior.rust) {
        group.rust.add(port);
      }
      groups.splice(groups.indexOf(prior), 1);
    }
    groups.push(group);
  }
  const assigned = new Set(groups.flatMap((group) => [...group.rust]));
  for (const path of rust) {
    if (!assigned.has(path)) {
      groups.push({ javascript: [], rust: new Set([path]) });
    }
  }
  return groups;
}

function publicApi(files) {
  const api = new Map();
  for (const [engine, entries] of Object.entries(files)) {
    for (const entry of entries) {
      entry.reexports = entry.public.filter(({ kind }) => kind === 'reexport');
      for (const symbol of entry.public.filter(
        ({ kind }) => kind !== 'reexport'
      )) {
        const key = symbol.name
          .split('.')
          .at(-1)
          .replaceAll('_', '')
          .toLowerCase();
        if (!api.has(key)) {
          api.set(key, { name: key, implementations: {} });
        }
        (api.get(key).implementations[engine] ??= []).push({
          path: entry.path,
          ...symbol,
        });
      }
      delete entry.public;
    }
  }
  return [...api.values()].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  );
}

function moduleRecord(group, file) {
  const javascript = group.javascript.sort();
  const ports = [...group.rust].sort();
  const files = {
    javascript: javascript.map((path) => file(path, 'javascript')),
    rust: ports.map((path) => file(path, 'rust')),
  };
  return {
    id: `module:${javascript.find((path) => path === implementationPath(path)) ?? javascript[0] ?? ports[0]}`,
    kind: 'module',
    files,
    api: publicApi(files),
  };
}

export function buildInventory(root) {
  const modules = [];
  const file = (path, engine) => {
    const bytes = readFileSync(new URL(path, root));
    const entry = { path, sha256: fingerprint(bytes) };
    if (engine) {
      entry.public =
        engine === 'javascript'
          ? javascriptSymbols(bytes.toString('utf8'), path)
          : rustSymbols(bytes.toString('utf8'));
    }
    return entry;
  };
  const base = fileURLToPath(root);
  const paths = { javascript: [], rust: [], shared: [] };
  for (const tree of trees) {
    paths[tree.engine ?? 'shared'].push(...treeFiles(base, tree));
  }
  for (const group of moduleGroups(paths.javascript, new Set(paths.rust))) {
    modules.push(moduleRecord(group, file));
  }
  for (const path of paths.shared) {
    if (isShard(path)) {
      continue;
    }
    const shared = file(path);
    if (path === 'data/ontology/support.lino') {
      const [support] = readRelations(
        parseLinks(readFileSync(new URL(path, root), 'utf8'))
      );
      for (const capability of support.values) {
        for (const target of capability.values) {
          modules.push({
            id: `support:${capability.id}:${target.id}`,
            kind: 'support',
            files: { shared: [shared] },
            declaration: {
              capability: capability.id,
              target: target.id,
              reason: target.values.map((value) => value.id).join(' '),
            },
          });
        }
      }
    } else {
      const kind = path.startsWith('examples/programs/')
        ? 'golden'
        : 'rule-set';
      modules.push({
        id: `${kind}:${path}`,
        kind,
        files: { shared: [shared] },
      });
    }
  }
  return modules.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
