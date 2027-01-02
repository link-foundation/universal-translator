// Dry-run the real pinned rule graph on low-memory systems. Only the translator
// and Bazel input reader are real here. Proof and execution require hosted CI.
import assert from 'node:assert/strict';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { languageInputs } from '../../scripts/check-rattle-language.mjs';
import { checkLanguageProofs } from '../../scripts/rattle-language-proofs.mjs';

const { root, rules, translator } = await languageInputs();
const temp = mkdtempSync(join(tmpdir(), 'rattle-graph-'));
try {
  const work = join(temp, 'stage');
  const results = new Map();
  const counts = {};
  for (const rule of rules.filter((r) => r.binary && r.proved !== false)) {
    const names = ['', '.baseline'];
    if (rule.optimize_too) {
      names.push('.o3', '.o3_crates');
    }
    for (const suffix of names) {
      results.set(
        join(work, 'objects', rule.package, `${rule.name}.verdict${suffix}`),
        rule
      );
    }
  }
  for (const suite of ['tests/language', 'tests/first_programs']) {
    cpSync(join(root, suite), join(temp, suite), {
      recursive: true,
      dereference: true,
    });
  }
  symlinkSync(join(root, 'library'), join(temp, 'library'));
  for (const [file, body] of [
    ['antt/BUILD.bazel', ''],
    [
      'bazel/BUILD.bazel',
      '{"//logic/std": "std", "//logic/gen": "RattleGenerated"}',
    ],
    ['logic/std/src/Lib.antt', 'std'],
    ['logic/gen/src/Lib.antt', 'gen'],
  ]) {
    const path = join(temp, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  }
  checkLanguageProofs(temp, work, rules, {
    translator,
    log: (...args) => console.log('Mock compiler', ...args),
    invoke(step, args) {
      counts[step] = (counts[step] ?? 0) + 1;
      if (step === 'verdict') {
        const optimized = !args.includes('--baseline');
        assert.equal(args.includes('--no-fallback'), optimized);
        assert.equal(args.includes('--bodies'), optimized);
      }
      for (const flag of ['--output', '--codegen-output', '--export-output']) {
        if (args.includes(flag)) {
          writeFileSync(args[args.indexOf(flag) + 1], step, { flag: 'wx' });
        }
      }
      for (const [index, arg] of args.entries()) {
        if (
          [
            '--contracts',
            '--interface',
            '--codegen-interface',
            '--checked-logic',
            '--bodies',
          ].includes(arg)
        ) {
          assert(readFileSync(args[index + 1]).length);
        }
      }
    },
    run(path) {
      assert.equal(readFileSync(path, 'utf8'), 'verdict');
      const rule = results.get(path);
      assert(results.delete(path));
      return {
        status: rule.status ?? 0,
        stdout: rule.output
          ? readFileSync(join(root, rule.package, rule.output))
          : Buffer.alloc(0),
      };
    },
  });
  assert.equal(results.size, 0);
  assert.deepEqual(counts, {
    logic: 1,
    bodies: 149,
    interface: 28,
    contracts: 28,
    theorem: 149,
    typing: 28,
    verdict: 280,
  });
  console.log('Dry run only. Mock compiler calls', counts);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
