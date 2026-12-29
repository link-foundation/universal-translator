#!/usr/bin/env node
// Opt-in compiler checks for native Rattle crates. See the
// dependency's bazel/{logic,proofs}.bzl for file order and step boundaries.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { callTable } from './rattle-call-table.mjs';
import { crateRoot } from './rattle-crate.mjs';

function modules(folder) {
  return readdirSync(folder, { recursive: true })
    .filter((path) => path.endsWith('.antt'))
    .sort();
}

// Match upstream hash_library.sh without running a build script or loading
// all of the logic into memory at once.
export function libraryHash(name, root) {
  const paths = modules(root);
  const length = paths.reduce(
    (size, path) => size + statSync(join(root, path)).size + 1,
    0
  );
  const prefix = Buffer.alloc(8);
  prefix.writeBigUInt64LE(BigInt(length));
  const hash = createHash('sha256').update(prefix);
  for (const path of paths) {
    hash.update(readFileSync(join(root, path))).update('\0');
  }
  return [name, hash.digest('hex'), ...paths].join(' ');
}

function logicLibraries(root, binary, dir) {
  const build = (folder) =>
    readFileSync(join(root, folder, 'BUILD.bazel'), 'utf8');
  const packages = new Map();
  const own = /antt_own_library\(\s*name = "(\w+)",\s*folder = "([\w/-]+)"/gu;
  for (const [, name, folder] of build('antt').matchAll(own)) {
    packages.set(`antt:${name}`, join('antt', folder));
  }
  const libraries = new Map();
  const definition = /"\/\/(antt:\w+|logic\/[\w/]+)": "(\w+)"/gu;
  for (const [, key, name] of build('bazel').matchAll(definition)) {
    if (!binary && name === 'RattleLinuxHost') {
      continue;
    }
    const path =
      name === 'RattleCallTable'
        ? callTable(root, dir)
        : join(root, packages.get(key) ?? key, 'src');
    if (!existsSync(path) || libraries.has(name)) {
      throw new Error(
        `Missing or duplicate Rattle logic library ${name}: ${path}`
      );
    }
    libraries.set(name, path);
  }
  if (!libraries.has('RattleGenerated') || !libraries.has('std')) {
    throw new Error('Incomplete Rattle logic dependency');
  }
  return libraries;
}

// Preserve the module names expected by AnTT. Proofs/Impls contributes
// definitions to the contracts. Loop invariants are ordinary proof inputs.
export function anttFiles(project, folder) {
  const dir = join(project, folder);
  if (!existsSync(dir)) {
    return [];
  }
  return modules(dir).map((path) => {
    const name = folder === 'lemmas' ? `Lemmas/${path}` : path;
    return `${name}=${join(dir, path)}`;
  });
}

const flags = (flag, values) => values.flatMap((value) => [flag, value]);

function runCompiler(step, args) {
  const compiler = process.env.RATTLE || 'rattle';
  const qemu = process.env.RATTLE_QEMU;
  const prefix = qemu ? ['-s', '67108864', '-cpu', 'max', compiler] : [];
  execFileSync(qemu || compiler, [...prefix, step, ...args], {
    stdio: 'inherit',
  });
}

function crateFlags(name, { edition, features = [], debugAssertions }) {
  if (edition !== undefined && !/^(?:2015|2018|2021|2024)$/u.test(edition)) {
    throw new Error('Expected a Rust edition');
  }
  if (
    features.some((feature) => !/^[a-zA-Z0-9_][a-zA-Z0-9_+.-]*$/u.test(feature))
  ) {
    throw new Error('Expected a Rattle feature name');
  }
  return [
    ...(edition ? ['--edition', `${name}/${edition}`] : []),
    ...flags(
      '--feature',
      features.map((feature) => `${name}/${feature}`)
    ),
    ...(debugAssertions === false ? ['--no-debug-assertions', name] : []),
  ];
}

function checkCrate(
  project,
  name,
  dir,
  { verify, run, root, interfaces, layouts, settings }
) {
  const { source, binary } = crateRoot(project);
  const compile = (step, args) => {
    const output = join(dir, step);
    run(step, [
      '--crate-name',
      name,
      ...crateFlags(name, settings),
      '--threads',
      '1',
      '--output',
      output,
      ...args,
    ]);
    if (!existsSync(output) || !statSync(output).size) {
      throw new Error(`Rattle wrote no ${step} output`);
    }
    return output;
  };
  const sources = [
    ...flags('--interface', interfaces),
    ...flags('--codegen-interface', layouts),
    source,
  ];
  compile('interface', sources);
  compile('mir', sources);
  if (!verify) {
    return;
  }
  if (!root) {
    throw new Error(
      'Set RATTLE_LIBRARY to the pinned rattle/library directory'
    );
  }
  const libraries = logicLibraries(dirname(resolve(root)), binary, dir);
  const hashes = join(dir, 'logic.hashes');
  writeFileSync(
    hashes,
    [...libraries].map(([id, path]) => `${libraryHash(id, path)}\n`).join('')
  );
  const options = [
    '--logic-hashes',
    hashes,
    ...flags(
      '--logic',
      [...libraries].map(([id, path]) => `${id}=${path}`)
    ),
  ];
  const checked = compile('logic', options);
  const context = ['--checked-logic', checked, ...options];
  const specs = [
    ...anttFiles(project, 'specs'),
    ...anttFiles(project, 'lemmas'),
  ];
  const proofs = anttFiles(project, 'proofs');
  const shared = ['--untracked', ...context];
  let contracts;
  if (!binary) {
    const impls = proofs.filter((file) => /^Impls(?:\.antt=|\/)/u.test(file));
    contracts = compile('contracts', [
      ...shared,
      ...flags('--antt', [
        ...specs,
        ...impls.map((file) => `../proofs/${file}`),
      ]),
      source,
    ]);
  }
  const theorem = compile('theorem', [
    ...shared,
    ...(binary ? flags('--spec', specs) : ['--contracts', contracts]),
    ...flags('--antt', proofs),
    source,
  ]);
  if (binary) {
    compile('verdict', [...context, '--mir', theorem]);
  } else {
    compile('typing', [...context, theorem]);
  }
}

export function checkRattleProject(
  path,
  name,
  verify = false,
  run = runCompiler,
  root = process.env.RATTLE_LIBRARY,
  dependencies = {}
) {
  const {
    interfaces = [],
    layouts = [],
    settings = {},
  } = Array.isArray(dependencies) ? { interfaces: dependencies } : dependencies;
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(name)) {
    throw new Error('Expected a Rattle crate name');
  }
  if (verify && (interfaces.length || layouts.length)) {
    throw new Error(
      'Verification requires dependency contracts in addition to interfaces'
    );
  }
  const dir = mkdtempSync(join(tmpdir(), 'ut-rattle-'));
  try {
    checkCrate(resolve(path), name, dir, {
      verify,
      run,
      root,
      interfaces,
      layouts,
      settings,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , mode, path, ...extra] = process.argv;
  const name = extra[0]?.startsWith('--') ? undefined : extra.shift();
  const interfaces = [];
  const layouts = [];
  const settings = { features: [] };
  const inputs = new Map([
    ['--feature', settings.features],
    ['--interface', interfaces],
    ['--codegen-interface', layouts],
  ]);
  while (mode === 'check' && extra.length) {
    const [option, value] = extra;
    if (option === '--no-debug-assertions') {
      settings.debugAssertions = false;
      extra.shift();
      continue;
    }
    if (!value || value.startsWith('--')) {
      break;
    }
    if (option === '--edition' && settings.edition === undefined) {
      settings.edition = value;
    } else if (inputs.has(option)) {
      inputs.get(option).push(value);
    } else {
      break;
    }
    extra.splice(0, 2);
  }
  if (
    ['translate', 'translate-library'].includes(mode) &&
    path &&
    name &&
    !extra.length
  ) {
    const { translateRattleProject } =
      await import('./translate-rattle-project.mjs');
    translateRattleProject(path, name, {
      library: mode === 'translate-library',
    });
    console.log(`Translated ${path} into ${name}. Proofs unchecked.`);
  } else if (['check', 'verify'].includes(mode) && path && !extra.length) {
    const crate = name ?? basename(resolve(path));
    checkRattleProject(
      path,
      crate,
      mode === 'verify',
      runCompiler,
      process.env.RATTLE_LIBRARY,
      { interfaces, layouts, settings }
    );
    console.log(
      mode === 'verify'
        ? `Verified ${crate}`
        : `Checked ${crate} interface and MIR. Proofs unchecked.`
    );
  } else {
    throw new Error(
      'Usage: rattle-project.mjs check CRATE_DIRECTORY [NAME] [--interface FILE]... [--codegen-interface FILE]... [--edition YEAR] [--feature NAME]... [--no-debug-assertions] or verify CRATE_DIRECTORY [NAME] or translate CRATE_DIRECTORY OUTPUT_DIRECTORY or translate-library LIBRARY_CRATE OUTPUT_DIRECTORY'
    );
  }
}
