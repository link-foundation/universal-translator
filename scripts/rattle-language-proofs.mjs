// Follow the pinned bazel/proofs.bzl rules. An unproved build or a passing
// interpreter test cannot substitute for the verdict of a proved target.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  dependencies,
  environment,
  executableOutput,
  extraBuilds,
  label,
  languageInputs,
  runExecutable,
  stagePrograms,
} from './check-rattle-language.mjs';
import { checkedLogic, proveCrate, runCompiler } from './rattle-project.mjs';

const standard = ({ rule }) => rule.package.startsWith('library/');

function compiler(crate, invoke) {
  const { rule, prefix, below } = crate;
  return (step, args, { suffix = '', flags = ['--no-fallback'] } = {}) => {
    const output = `${prefix}.${step === 'bodies' ? 'rtb' : step}${suffix}`;
    const libraries = step === 'contracts' ? below.filter(standard) : [];
    if (standard(crate)) {
      libraries.push(crate);
    }
    const depth =
      ['contracts', 'theorem'].includes(step) &&
      rule.needs_type_depth !== undefined
        ? ['--max-type-depth', String(rule.needs_type_depth)]
        : [];
    invoke(step, [
      '--crate-name',
      rule.name,
      '--threads',
      '1',
      ...(libraries.length
        ? ['--library-crates', libraries.map((dep) => dep.rule.name).join(',')]
        : []),
      ...environment(rule),
      ...depth,
      // program_test requires the first optimization attempt to succeed.
      // As in bazel/proofs.bzl, supply each crate's optimizer input once.
      ...(step === 'verdict' ? flags : []),
      ...(step === 'verdict' && !flags.includes('--baseline')
        ? [...below, crate].flatMap((dep) => ['--bodies', dep.bodies])
        : []),
      '--output',
      output,
      ...args,
    ]);
    assert(statSync(output).size > 0, `Empty ${step} for ${label(rule)}`);
    return output;
  };
}

function importsFor(providers, layout) {
  return providers.flatMap((dep) => [
    '--interface',
    dep.api,
    ...(layout ? ['--codegen-interface', dep.layout] : []),
  ]);
}

export function checkLanguageProofs(
  root,
  work,
  rules,
  {
    translator,
    invoke = runCompiler,
    run = runExecutable,
    log = console.log,
  } = {}
) {
  const proved = rules.filter((rule) => rule.proved !== false);
  const { catalog, sources } = stagePrograms(root, work, proved, translator);
  const cache = new Map();
  const attempted = new Set();
  let context;
  function verify(id) {
    if (cache.has(id)) {
      return cache.get(id);
    }
    assert(!attempted.has(id), `Cyclic or failed proof dependency ${id}`);
    attempted.add(id);
    const rule = catalog.get(id);
    const providers = dependencies(rule).map(verify);
    for (const dep of providers) {
      assert(!dep.rule.binary, `Binary dependency of ${id}`);
      assert(!rule.sliced || dep.rule.sliced, `Unsliced dependency of ${id}`);
    }
    // Keep a single copy of a shared provider in postorder, even for
    // diamonds. Siblings must never import one another's proof by accident.
    const below = [...new Set(providers.flatMap((dep) => [...dep.below, dep]))];
    const prefix = join(work, 'objects', rule.package, rule.name);
    mkdirSync(dirname(prefix), { recursive: true });
    const crate = { rule, below, prefix };
    const source = sources.get(id);
    const compile = compiler(crate, invoke);
    const exports = `${prefix}.rtg`;
    crate.bodies = compile('bodies', [
      '--export-output',
      exports,
      ...importsFor(providers, true),
      source,
    ]);
    assert(statSync(exports).size > 0, `Empty exports for ${id}`);
    if (!rule.binary) {
      crate.layout = `${prefix}.rtc`;
      crate.api = compile('interface', [
        '--codegen-output',
        crate.layout,
        ...importsFor(providers, true),
        source,
      ]);
      assert(statSync(crate.layout).size > 0, `Empty layout for ${id}`);
    }
    context ??= checkedLogic(
      { root: join(root, 'library'), dir: work, binary: true },
      compile
    );
    const proof = proveCrate({
      project: join(standard(crate) ? work : root, rule.package),
      source,
      compile,
      context,
      binary: rule.binary,
      executable: true,
      imports: importsFor(providers, rule.const_eval),
      contracts: below
        .filter((dep) => standard(dep) || providers.includes(dep))
        .map((dep) => dep.contracts),
      allContracts: below.map((dep) => dep.contracts),
      theorems: below.map((dep) => dep.linked),
      sliced: rule.sliced,
      selection: [
        ...(rule.sliced ? ['--sliced'] : []),
        ...(rule.unproved ?? []).flatMap((name) => ['--unproved-module', name]),
      ],
    });
    if (rule.binary) {
      const expected = rule.output
        ? readFileSync(join(root, rule.package, rule.output))
        : Buffer.alloc(0);
      function checkVerdict(path, name) {
        const stdout = executableOutput(rule, run(path));
        assert.deepEqual(stdout, expected, `Verdict output in ${name}`);
        log(
          name,
          'verified executable',
          rule.status ?? 0,
          stdout.length,
          'stdout bytes'
        );
      }
      checkVerdict(proof.verdict, id);
      for (const mode of extraBuilds(rule)) {
        checkVerdict(
          compile('verdict', proof.verdictArgs, mode),
          id + mode.suffix
        );
      }
    } else {
      Object.assign(crate, proof);
      log(id, 'verified library', rule.unproved ?? []);
    }
    cache.set(id, crate);
    return crate;
  }
  const failures = [];
  for (const rule of proved) {
    const id = label(rule);
    try {
      verify(id);
    } catch (error) {
      console.error(id, error.message);
      failures.push(id);
    }
  }
  assert.deepEqual(
    failures,
    [],
    `Failed Rattle proofs: ${failures.join(', ')}`
  );
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const { root, rules, translator } = await languageInputs();
  const proved = rules.filter((rule) => rule.proved !== false);
  assert.equal(proved.filter((rule) => rule.binary).length, 121);
  assert.equal(proved.filter((rule) => !rule.binary).length, 28);
  checkLanguageProofs(root, resolve(process.argv[2]), rules, { translator });
}
