#!/usr/bin/env node
// Opt-in compiler checks for native Rattle crates. See the
// dependency's bazel/{logic,proofs}.bzl for file order and step boundaries.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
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

export function runCompiler(step, args, stdout = 'inherit') {
  const compiler = process.env.RATTLE || 'rattle';
  const qemu = process.env.RATTLE_QEMU;
  const prefix = qemu ? ['-s', '67108864', '-cpu', 'max', compiler] : [];
  if (process.env.RATTLE_VERBOSE === '1') {
    console.error(`Rattle ${args[args.indexOf('--crate-name') + 1]} ${step}`);
  }
  return execFileSync(qemu || compiler, [...prefix, step, ...args], {
    stdio: ['ignore', stdout, 'inherit'],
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

export function checkedLogic({ root, binary, dir }, compile) {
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
  return ['--checked-logic', checked, ...options];
}

// Match the pinned library/core/BUILD.bazel. Its sliced theorem is the
// input to a verdict, while the separate typing step checks the library.
// Only the compiler's own core tree can declare lang items and intrinsics.
const coreSelection = [
  '--sliced',
  ...flags('--unproved-module', [
    'any-outline-unproved',
    'mem-unproved',
    'object-unproved',
    'slice-disjoint-unproved',
  ]),
];

function checkCrate(project, name, dir, state, dependency = false) {
  const { verify, run, interfaces, layouts, settings } = state;
  const core =
    dependency && state.root && project === resolve(state.root, 'core');
  const { source, binary } = crateRoot(project);
  if (dependency && binary) {
    throw new Error('A Rattle dependency must be a library');
  }
  const compile = (step, args) => {
    const output = join(dir, `${name}.${step === 'interface' ? 'rti' : step}`);
    run(step, [
      '--crate-name',
      name,
      ...(core || (step === 'contracts' && state.hasCore)
        ? ['--library-crates', 'core']
        : []),
      ...crateFlags(name, dependency ? {} : settings),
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
  const imports = [
    ...flags('--interface', interfaces),
    ...flags('--codegen-interface', layouts),
  ];
  const layout = join(dir, `${name}.rtc`);
  const api = compile('interface', [
    ...(dependency ? ['--codegen-output', layout] : []),
    ...imports,
    source,
  ]);
  compile('mir', [...imports, source]);
  if (dependency) {
    if (!existsSync(layout) || !statSync(layout).size) {
      throw new Error('Rattle wrote no dependency layout');
    }
    interfaces.push(api);
    layouts.push(layout);
  }
  if (verify) {
    verifyCrate(
      { project, source, binary, core, imports, dependency },
      state,
      compile
    );
  }
}

function verifyCrate(
  { project, source, binary, core, imports, dependency },
  state,
  compile
) {
  const context = (state.context ??= checkedLogic(state, compile));
  const result = proveCrate({
    project,
    source,
    binary,
    imports,
    context,
    compile,
    contracts: state.contracts,
    theorems: state.theorems,
    selection: core ? coreSelection : [],
    sliced: core,
    executable: Boolean(state.executable),
  });
  // A later sibling can still fail. Export after all verdicts succeed.
  if (binary && state.executable) {
    state.outputs.push([result.verdict, state.executable]);
  }
  // Independent siblings share only explicit dependency proofs.
  if (dependency) {
    state.theorems.push(result.linked);
    if (core) {
      state.hasCore = true;
    }
    state.contracts.push(result.contracts);
  }
}

// Shared by linear project checks and the pinned Bazel dependency graph.
// A library's theorem sees direct contracts. Its typing step also needs the
// private layouts of transitive dependencies. A binary obtains both checks
// from its own verdict, using the linked theorems in dependency order.
export function proveCrate({
  project,
  source,
  binary,
  imports,
  context,
  compile,
  contracts: direct,
  allContracts = direct,
  theorems,
  selection,
  sliced,
  executable,
}) {
  const below = flags('--contracts', direct);
  const specs = [
    ...anttFiles(project, 'specs'),
    ...anttFiles(project, 'lemmas'),
  ];
  const proofs = anttFiles(project, 'proofs');
  const shared = ['--untracked', ...context, ...imports, ...below];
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
    ...selection,
    ...(binary ? flags('--spec', specs) : ['--contracts', contracts]),
    ...flags('--antt', proofs),
    source,
  ]);
  if (binary) {
    const verdictArgs = [
      ...context,
      ...(executable ? [] : ['--mir']),
      ...theorems,
      theorem,
    ];
    return { verdict: compile('verdict', verdictArgs), verdictArgs };
  }
  const typed = compile('typing', [
    ...context,
    ...flags('--contracts', allContracts),
    ...(sliced ? ['--sliced'] : []),
    theorem,
  ]);
  return { contracts, linked: sliced ? theorem : typed };
}

function crateNames(crates, name) {
  const names = [...crates.map((path) => basename(resolve(path))), name];
  if (names.some((id) => !/^[A-Za-z_][A-Za-z0-9_]*$/u.test(id))) {
    throw new Error('Expected a Rattle crate name');
  }
  if (new Set(names).size !== names.length) {
    throw new Error('Expected distinct Rattle crate names');
  }
  return names;
}

function validateInputs({
  binary,
  executable,
  verify,
  interfaces,
  layouts,
  libraries,
  binaries,
}) {
  if (executable && (!verify || !binary)) {
    throw new Error('Only a verified binary can produce an executable');
  }
  if (verify && (interfaces.length || layouts.length)) {
    throw new Error(
      'Verification requires dependency contracts in addition to interfaces'
    );
  }
  if (
    libraries.length &&
    (!verify || libraries.some((lib) => crateRoot(resolve(lib)).binary))
  ) {
    throw new Error(
      'Expected library projects in verify mode for --verify-library'
    );
  }
  if (
    binaries.length &&
    (!verify ||
      !binary ||
      binaries.some((item) => !crateRoot(resolve(item.path)).binary))
  ) {
    throw new Error(
      'Expected binary projects in verify mode for --verify-binary'
    );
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
    crates = [],
    libraries = [],
    binaries = [],
    interfaces = [],
    layouts = [],
    settings = {},
    executable,
  } = Array.isArray(dependencies) ? { interfaces: dependencies } : dependencies;
  const siblings = [...crates, ...libraries].map((project) => ({
    path: project,
  }));
  const sources = [...siblings, ...binaries];
  const names = crateNames(
    sources.map((item) => item.path),
    name
  );
  const { binary } = crateRoot(resolve(path));
  validateInputs({
    binary,
    executable,
    verify,
    interfaces,
    layouts,
    libraries,
    binaries,
  });
  const dir = mkdtempSync(join(tmpdir(), 'ut-rattle-'));
  try {
    // Build the ordered dependencies once. Keep their sidecars alive
    // through each independent library check and binary verdict.
    const state = {
      verify,
      run,
      root,
      dir,
      settings,
      binary,
      outputs: [],
      interfaces: [...interfaces],
      layouts: [...layouts],
      contracts: [],
      theorems: [],
    };
    for (const [index, project] of [
      ...sources,
      { path, executable },
    ].entries()) {
      const output = join(dir, String(index));
      mkdirSync(output);
      state.executable = project.executable;
      checkCrate(
        resolve(project.path),
        names[index],
        output,
        state,
        index < crates.length
      );
    }
    for (const [verdict, destination] of state.outputs) {
      copyFileSync(verdict, destination, constants.COPYFILE_EXCL);
    }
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
  const crates = [];
  const libraries = [];
  const binaries = [];
  const interfaces = [];
  const layouts = [];
  const settings = { features: [] };
  let executable;
  const inputs = new Map([
    ['--dependency', crates],
    ['--verify-library', libraries],
    ['--feature', settings.features],
    ['--interface', interfaces],
    ['--codegen-interface', layouts],
  ]);
  while (['check', 'verify'].includes(mode) && extra.length) {
    const [option, value] = extra;
    if (option === '--no-debug-assertions') {
      settings.debugAssertions = false;
      extra.shift();
      continue;
    }
    if (!value || value.startsWith('--')) {
      break;
    }
    if (option === '--executable' && executable === undefined) {
      executable = value;
    } else if (option === '--verify-binary') {
      const [project, output] = value.split(/=(.*)/su);
      if (!project || output === '') {
        throw new Error('Expected --verify-binary DIRECTORY[=FILE]');
      }
      binaries.push({ path: project, executable: output });
    } else if (option === '--edition' && settings.edition === undefined) {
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
      { crates, libraries, binaries, interfaces, layouts, settings, executable }
    );
    console.log(
      mode === 'verify'
        ? `Verified ${[...libraries, ...binaries.map((item) => item.path), crate].map((lib) => basename(resolve(lib))).join(', ')}`
        : `Checked ${crate} interface and MIR. Proofs unchecked.`
    );
  } else {
    throw new Error(
      'Usage: rattle-project.mjs check CRATE_DIRECTORY [NAME] [--dependency DIRECTORY]... [--interface FILE]... [--codegen-interface FILE]... [--edition YEAR] [--feature NAME]... [--no-debug-assertions] or verify CRATE_DIRECTORY [NAME] [--dependency DIRECTORY]... [--verify-library DIRECTORY]... [--verify-binary DIRECTORY[=FILE]]... [--executable FILE] or translate CRATE_DIRECTORY OUTPUT_DIRECTORY or translate-library LIBRARY_CRATE OUTPUT_DIRECTORY'
    );
  }
}
