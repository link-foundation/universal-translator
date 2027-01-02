// Apply the pinned tests/defs.bzl program_test expectations to translated
// sources. The interpreter consumes MIR, independently of AnTT proofs.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createTranslator } from '../js/src/index.js';
import { runCompiler } from './rattle-project.mjs';
import { translateRattleProject } from './translate-rattle-project.mjs';

export function label(rule) {
  return (
    rule.package + (basename(rule.package) === rule.name ? '' : `:${rule.name}`)
  );
}

function sourcePath(rule, dir) {
  if (rule.root) {
    assert.match(rule.root, /^\w+\.r[ts]$/u);
    return join(dir, rule.root);
  }
  const base = join(dir, 'src', rule.binary ? 'main' : 'lib');
  const roots = [`${base}.rs`, `${base}.rt`].filter(existsSync);
  assert.equal(roots.length, 1, label(rule));
  return roots[0];
}

// Only follow these three links into pinned vendor trees.
function moduleInput(root, path) {
  const source = join(root, path);
  const target = realpathSync(source);
  if (target !== source) {
    const vendor = {
      'tests/first_programs/generic_search_tree/src/main.rt':
        'comprehensive-rust',
      'tests/language/families/app/src/main.rt': 'rust-blog',
      'tests/language/families/lending/src/lib.rt': 'rust',
    }[path];
    assert(vendor && target === join(root, 'third_party', vendor, path), path);
  }
  return target;
}

function prepare(rule, root, work, translator) {
  const source = sourcePath(rule, join(root, rule.package));
  if (rule.package.startsWith('library/')) {
    // Compile every consumer against the translated dependency, including
    // its nested modules. Stage the library's checked vendor links and AnTT
    // inputs together, using the same engine as the program.
    const destination = join(work, rule.package);
    mkdirSync(dirname(destination), { recursive: true });
    translateRattleProject(join(root, rule.package), destination, {
      library: true,
      translator,
    });
    if (process.env.RATTLE_VERBOSE === '1') {
      console.error('Staged translated library', rule.package);
    }
    return sourcePath(rule, destination);
  }
  const files = rule.root
    ? [source]
    : readdirSync(dirname(source), { recursive: true })
        .filter((path) => /\.r[ts]$/u.test(path))
        .map((path) => join(dirname(source), path));
  for (const file of files) {
    const path = relative(root, file);
    const output = join(work, path);
    if (existsSync(output)) {
      continue;
    }
    const input = moduleInput(root, path);
    if (process.env.RATTLE_VERBOSE === '1') {
      console.error('Staging', path, 'for', label(rule));
    }
    mkdirSync(dirname(output), { recursive: true });
    // The macro discards the branch that declares this deliberately invalid
    // file. Retain it so an accidental module load still fails compilation.
    if (path === 'tests/language/macros/modules/src/unused.rs') {
      copyFileSync(input, output);
    } else {
      writeFileSync(
        output,
        translator.translate(readFileSync(input, 'utf8'), 'rattle', 'rattle')
      );
    }
  }
  return join(work, relative(root, source));
}

export function dependencies(rule) {
  const deps = (rule.deps ?? []).map((dep) => {
    if (dep.startsWith(':')) {
      return rule.package + dep;
    }
    assert(dep.startsWith('//'), dep);
    return dep.slice(2);
  });
  return rule.uses_core === false ? deps : ['library/core', ...deps];
}

export function environment(rule) {
  return Object.entries(rule.crate_env ?? {}).flatMap(([name, value]) => [
    '--env',
    `${rule.name}/${name}=${value}`,
  ]);
}

function options(rule, providers, step) {
  const args = ['--crate-name', rule.name, '--threads', '1'];
  if (rule.package.startsWith('library/')) {
    args.push('--library-crates', rule.name);
  }
  args.push(...environment(rule));
  for (const dep of providers) {
    args.push('--interface', `${dep.prefix}.rti`);
    // bazel/rules.bzl passes every provider layout when exporting a
    // library interface. Only cross-crate constants need them for MIR.
    if (step === 'interface' || rule.const_eval) {
      args.push('--codegen-interface', `${dep.prefix}.rtc`);
    }
  }
  return args;
}

function interpret(crate, compile) {
  const { rule, prefix, closure } = crate;
  const outcome = `${prefix}.outcome`;
  const output = compile(
    'interpret',
    [
      '--crate-name',
      rule.name,
      '--output',
      outcome,
      ...[...closure, crate].map((item) => `${item.prefix}.rtm`),
    ],
    'pipe'
  );
  const first = readFileSync(outcome, 'utf8').split('\n')[0];
  if (rule.status === 132 || rule.status === 133) {
    assert.match(first, /^aborted/u);
  } else {
    assert.equal(first, `returned ${rule.status ?? 0}`, label(rule));
  }
  return output;
}

// Use the pinned program_test stack limit and scratch directory argument.
export function runExecutable(binary) {
  const runner = process.env.RATTLE_QEMU;
  const command = runner
    ? [runner, '-s', '8388608', '-cpu', 'max', binary]
    : [binary];
  try {
    return spawnSync(
      'bash',
      [
        '-c',
        'ulimit -c 0 && ulimit -s 8192 && ulimit -v 1048576 && exec "$@"',
        'rattle-program',
        ...command,
        dirname(binary),
      ],
      { stdio: ['ignore', 'pipe', 'inherit'] }
    );
  } finally {
    rmSync(binary, { force: true });
  }
}

// tests/defs.bzl gives each program a baseline twin and requests two
// additional builds for optimize_too. Both must succeed on the first try.
export function extraBuilds(rule) {
  const modes = [{ suffix: '.baseline', flags: ['--baseline'] }];
  if (rule.optimize_too) {
    modes.push(
      { suffix: '.o3', flags: ['-O3', '--whole-program', '--no-fallback'] },
      { suffix: '.o3_crates', flags: ['-O3', '--no-fallback'] }
    );
  }
  return modes;
}

// Build the translated sources independently of the interpreter. Only
// standard library crates may declare intrinsics and language items.
function execute(crate, compile, run, { suffix, flags }) {
  const { rule, prefix, closure } = crate;
  const binary = `${prefix}.bin${suffix}`;
  const inputs = [...closure, crate];
  const libraries = inputs
    .filter((item) => item.rule.package.startsWith('library/'))
    .map((item) => item.rule.name);
  const crates = inputs.map(({ rule: input, source, providers }) =>
    [`${input.name}=${source}`, ...providers.map((p) => p.rule.name)].join(',')
  );
  compile('build', [
    '--unproved',
    ...flags,
    '--threads',
    '1',
    '--crate-name',
    rule.name,
    '--output',
    binary,
    ...(libraries.length ? ['--library-crates', libraries.join(',')] : []),
    ...inputs.flatMap((item) => environment(item.rule)),
    ...crates,
  ]);
  return executableOutput(rule, run(binary));
}

export function executableOutput(rule, result) {
  if (result.error) {
    throw result.error;
  }
  // tests/defs.bzl uses distinct shell statuses for panic and overflow.
  const status = { SIGILL: 132, SIGTRAP: 133 }[result.signal] ?? result.status;
  assert.equal(status, rule.status ?? 0, `Executable status in ${label(rule)}`);
  return result.stdout;
}

export function stagePrograms(
  root,
  work,
  rules,
  translator = createTranslator()
) {
  const catalog = new Map(rules.map((rule) => [label(rule), rule]));
  assert.equal(catalog.size, rules.length, 'Duplicate Rattle label');
  const sources = new Map();
  for (const rule of rules) {
    assert.match(rule.name, /^\w+$/u);
    if (rule.output) {
      assert.match(rule.output, /^[\w.-]+$/u);
    }
    for (const id of dependencies(rule)) {
      assert(catalog.has(id), `Missing Rattle dependency ${id}`);
    }
    sources.set(label(rule), prepare(rule, root, work, translator));
  }
  return { catalog, sources };
}

export function checkPrograms(
  root,
  work,
  rules,
  compile = runCompiler,
  { translator, run = runExecutable } = {}
) {
  const { catalog, sources } = stagePrograms(root, work, rules, translator);
  const cache = new Map();
  const attempted = new Set();
  function build(id) {
    if (cache.has(id)) {
      return cache.get(id);
    }
    assert(!attempted.has(id), `Cyclic or failed Rattle dependency ${id}`);
    attempted.add(id);
    const rule = catalog.get(id);
    const providers = dependencies(rule).map(build);
    const closure = new Set(providers.flatMap((dep) => [...dep.closure, dep]));
    const prefix = join(work, 'objects', rule.package, rule.name);
    mkdirSync(dirname(prefix), { recursive: true });
    const source = sources.get(id);
    if (!rule.binary) {
      compile('interface', [
        ...options(rule, providers, 'interface'),
        '--output',
        `${prefix}.rti`,
        '--codegen-output',
        `${prefix}.rtc`,
        source,
      ]);
    }
    if (rule.interpret !== false) {
      compile('mir', [
        ...options(rule, providers, 'mir'),
        '--output',
        `${prefix}.rtm`,
        source,
      ]);
    }
    const crate = { rule, providers, closure, prefix, source };
    cache.set(id, crate);
    return crate;
  }
  const failures = [];
  for (const rule of rules.filter((item) => item.binary)) {
    const id = label(rule);
    try {
      const crate = build(id);
      const expected = rule.output
        ? readFileSync(join(root, rule.package, rule.output))
        : Buffer.alloc(0);
      if (rule.interpret !== false) {
        assert.deepEqual(
          interpret(crate, compile),
          expected,
          `MIR output in ${id}`
        );
      }
      // The proof suite builds the other variants of proved programs
      // from the linked theorems, without repeating unproved builds here.
      const modes = [{ suffix: '', flags: [] }];
      if (rule.proved === false) {
        modes.push(...extraBuilds(rule));
      }
      for (const mode of modes) {
        const name = id + mode.suffix;
        const stdout = execute(crate, compile, run, mode);
        assert.deepEqual(stdout, expected, `Executable output in ${name}`);
        console.log(
          name,
          rule.interpret === false || mode.suffix
            ? 'executable'
            : 'MIR + executable',
          rule.status ?? 0,
          stdout.length,
          'stdout bytes'
        );
      }
    } catch (error) {
      console.error(id, error.message);
      if (error.code === 'ERR_ASSERTION') {
        console.error('Expected', error.expected, 'received', error.actual);
      }
      failures.push(id);
    }
  }
  assert.deepEqual(
    failures,
    [],
    `Failed Rattle programs: ${failures.join(', ')}`
  );
}

export async function languageInputs() {
  const root = realpathSync(join(process.env.RATTLE_LIBRARY, '..'));
  const adapter = fileURLToPath(
    new URL('./rattle-language-inputs.py', import.meta.url)
  );
  const rules = JSON.parse(execFileSync('python3', [adapter, root]));
  const programs = rules.filter((rule) => rule.binary);
  const first = programs.filter((rule) =>
    rule.package.startsWith('tests/first_programs/')
  );
  assert.equal(programs.length, 183);
  assert.equal(first.length, 26);
  assert.equal(first.filter((rule) => rule.status === 132).length, 6);
  assert.equal(rules.filter((rule) => rule.interpret === false).length, 5);
  assert.equal(
    rules.filter((rule) => rule.binary && rule.optimize_too).length,
    27
  );
  const rust = process.env.UT_RUST;
  const translator = rust
    ? (await import('./check-rosetta.mjs')).rustEngine(rust)
    : createTranslator();
  console.log('Translating Rattle with', rust ? 'Rust' : 'JavaScript');
  return { root, rules, translator };
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const { root, rules, translator } = await languageInputs();
  checkPrograms(root, resolve(process.argv[2]), rules, runCompiler, {
    translator,
  });
}
