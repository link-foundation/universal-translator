// A read-only inventory check. Hashes detect unreviewed changes; shared
// conformance tests provide the evidence about behavior.
import { parseManifest, parseShard } from './parity.js';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';

export const fingerprint = (bytes) =>
  createHash('sha256').update(bytes).digest('hex');

export function repositoryPath(root, path) {
  if (
    typeof path !== 'string' ||
    !path ||
    isAbsolute(path) ||
    path.includes('\\') ||
    path.split('/').some((part) => part === '..' || part === '.')
  ) {
    throw new Error(`Expected a repository-relative path: ${path}`);
  }
  const target = resolve(root, path);
  // Resolve existing symlinks before reading, including symlinked parents.
  const actual = realpathSync(target);
  const inside = relative(realpathSync(root), actual);
  if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
    throw new Error(`Path leaves the repository: ${path}`);
  }
  return target;
}

export function treeFiles(root, { path, extensions = [] }) {
  const directory = repositoryPath(root, path);
  return readdirSync(directory, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'))
    .flatMap((entry) => {
      const child = `${path}/${entry.name}`;
      if (entry.isDirectory()) {
        return treeFiles(root, { path: child, extensions });
      }
      if (entry.isSymbolicLink()) {
        throw new Error(`Inventory trees cannot contain symlinks: ${child}`);
      }
      return entry.isFile() &&
        (!extensions.length || extensions.some((ext) => child.endsWith(ext)))
        ? [child]
        : [];
    });
}

export function readInventory(root, manifest) {
  if (
    manifest.version !== 1 ||
    !Array.isArray(manifest.engines) ||
    !manifest.engines.length
  ) {
    throw new Error('Expected parity manifest version 1 and nonempty engines');
  }
  const modules = [...(manifest.modules ?? [])];
  for (const { path, sha256 } of manifest.inventory ?? []) {
    const source = readFileSync(repositoryPath(root, path), 'utf8');
    if (fingerprint(source) !== sha256) {
      throw new Error(`Inventory hash mismatch: ${path}`);
    }
    // Existing third-party manifests can still reference JSON Lines.
    const records = source.trimStart().startsWith('{')
      ? source
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : parseShard(source);
    modules.push(...records);
  }
  if (!modules.length) {
    throw new Error('The parity inventory must contain modules');
  }
  const ids = new Set();
  for (const module of modules) {
    validateModule(module, manifest.engines, ids);
  }
  return modules;
}

function validateModule(module, engines, ids) {
  if (typeof module.id !== 'string' || !module.id || ids.has(module.id)) {
    throw new Error(`Expected a unique module id: ${module.id}`);
  }
  ids.add(module.id);
  if (
    !module.files ||
    !Object.values(module.files).some((files) => files.length)
  ) {
    throw new Error(`Expected implementation files: ${module.id}`);
  }
  for (const [engine, files] of Object.entries(module.files)) {
    if (engine !== 'shared' && !engines.includes(engine)) {
      throw new Error(`Unknown engine: ${engine}`);
    }
    if (!Array.isArray(files)) {
      throw new Error(`Expected file list: ${module.id}/${engine}`);
    }
    for (const file of files) {
      if (
        typeof file.path !== 'string' ||
        !/^[a-f0-9]{64}$/u.test(file.sha256)
      ) {
        throw new Error(`Expected path and SHA-256: ${module.id}/${engine}`);
      }
    }
  }
}

function actualHash(root, path, hashes) {
  if (!hashes.has(path)) {
    try {
      hashes.set(path, fingerprint(readFileSync(repositoryPath(root, path))));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      hashes.set(path, null);
    }
  }
  return hashes.get(path);
}

function moduleChanges(root, module, hashes, tracked) {
  const changes = [];
  for (const [engine, files] of Object.entries(module.files)) {
    for (const { path, sha256 } of files) {
      tracked.add(path);
      const actual = actualHash(root, path, hashes);
      if (actual !== sha256) {
        changes.push({
          module: module.id,
          engine,
          path,
          status: actual === null ? 'missing' : 'changed',
        });
      }
    }
  }
  return changes;
}

function missingApis(module, engines) {
  return (module.api ?? []).flatMap((item) =>
    engines
      .filter((engine) => !item.implementations[engine]?.length)
      .map((engine) => ({ module: module.id, name: item.name, engine }))
  );
}

function existingTreeFiles(root, tree) {
  try {
    return treeFiles(root, tree);
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
}

export function inspectSync(root, manifest) {
  const modules = readInventory(root, manifest);
  const drift = [];
  const gaps = [];
  const apiGaps = [];
  // The manifest already checksums each shard, even under a watched tree.
  const tracked = new Set((manifest.inventory ?? []).map(({ path }) => path));
  const hashes = new Map();
  for (const module of modules) {
    for (const engine of manifest.engines) {
      if (!module.files.shared?.length && !module.files[engine]?.length) {
        gaps.push({ module: module.id, engine });
      }
    }
    apiGaps.push(...missingApis(module, manifest.engines));
    drift.push(...moduleChanges(root, module, hashes, tracked));
  }
  for (const tree of manifest.trees ?? []) {
    for (const path of existingTreeFiles(root, tree)) {
      if (!tracked.has(path)) {
        drift.push({
          module: null,
          engine: tree.engine ?? 'shared',
          path,
          status: 'unlisted',
        });
      }
    }
  }
  return {
    clean: drift.length === 0,
    modules: modules.length,
    drift,
    gaps,
    apiGaps,
  };
}

export function readManifest(root, path) {
  const filename =
    path ??
    (existsSync(resolve(root, 'parity.lino')) ? 'parity.lino' : 'parity.json');
  const source = readFileSync(repositoryPath(root, filename), 'utf8');
  return source.trimStart().startsWith('{')
    ? JSON.parse(source)
    : parseManifest(source);
}

export function runSync(args, { write, stderr }) {
  let root = process.cwd();
  let manifestPath;
  let json = false;
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (seen.has(argument)) {
      throw new Error(`Repeated sync option: ${argument}`);
    }
    seen.add(argument);
    if (argument === '--json') {
      json = true;
    } else if (['--root', '--manifest'].includes(argument)) {
      const value = args[++index];
      if (!value || value.startsWith('--')) {
        throw new Error(`Expected a value for ${argument}`);
      }
      if (argument === '--root') {
        root = value;
      } else {
        manifestPath = value;
      }
    } else {
      throw new Error(`Unexpected sync argument: ${argument}`);
    }
  }
  const manifest = readManifest(root, manifestPath);
  const report = inspectSync(root, manifest);
  if (json) {
    write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    write(
      `${report.clean ? 'In sync' : 'Drift detected'}: ${report.modules} modules, ${report.drift.length} changes, ${report.gaps.length} known engine gaps, ${report.apiGaps.length} API gaps\n`
    );
    for (const item of report.drift) {
      write(
        `${item.status}: ${item.module ?? '(unlisted)'} [${item.engine}] ${item.path}\n`
      );
    }
    for (const item of report.gaps) {
      write(`gap: ${item.module} [${item.engine}]\n`);
    }
  }
  if (!report.clean) {
    stderr(
      'Review changed modules and shared tests before refreshing the inventory.'
    );
  }
  return report.clean ? 0 : 1;
}
