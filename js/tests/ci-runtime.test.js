import { describe, expect } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import {
  javascriptRuntime,
  javascriptStdinArgs,
} from '../../examples/programs/javascript-runtime.mjs';
import { itUnless, noPosixShell, sandboxed } from './helpers/skip.js';
import { evaluateWorkflowIf, getJobBlock } from './helpers/workflow.js';

describe('cross-language JavaScript runtime', () => {
  itUnless(sandboxed, noPosixShell)(
    'retains all stream, file and portable probes across the CI groups',
    () => {
      const directory = mkdtempSync(join(tmpdir(), 'cli-groups-'));
      const script = readFileSync('scripts/check-cross-language.sh', 'utf8');
      const run = (phase) => {
        const result = spawnSync('bash', ['-s', '--', phase], {
          cwd: directory,
          input: `bun() { echo "$*"; }\n${script}`,
          encoding: 'utf8',
          timeout: 5000,
        });
        expect(result.status).toBe(0, result.stderr);
        return result.stdout.trim().split('\n');
      };
      try {
        mkdirSync(join(directory, 'target/debug'), { recursive: true });
        writeFileSync(
          join(directory, 'target/debug/universal-translator'),
          '',
          {
            mode: 0o755,
          }
        );
        for (const [phase, first, second] of [
          ['rosetta-native-streams', 'scripts', 'compilers'],
          ['file-io-sources', 'bytes', 'pairs'],
          ['portable', 'syntax', 'programs'],
        ]) {
          const before = run(`${phase}-${first}`);
          const after = run(`${phase}-${second}`);
          expect(before[0]).toBeTruthy();
          expect(after[0]).toBeTruthy();
          expect([...before, ...after]).toEqual(run(phase));
        }
        const [binary] = run('file-io-binaries');
        for (const phase of ['pinned', 'independent']) {
          expect(run(`file-io-binaries-${phase}`)).toEqual([
            binary.replace(/binaries$/u, phase),
          ]);
        }
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }
  );

  itUnless(sandboxed)('starts its executable parity fixtures with Bun', () => {
    const release = readFileSync('.github/workflows/release.yml', 'utf8');
    const workflow = readFileSync(
      '.github/workflows/cross-language.yml',
      'utf8'
    );
    const comparisonScript = 'scripts/check-cross-language.sh';
    const commands = readFileSync(comparisonScript, 'utf8');
    const nativeScript = 'scripts/check-native-examples.sh';
    const nativeCommands = readFileSync(nativeScript, 'utf8');
    expect(release).toContain('uses: ./.github/workflows/cross-language.yml');
    expect(workflow).toContain(`bash ${comparisonScript} "$CHECK_GROUP"`);
    expect(commands).toContain('translator=target/debug/universal-translator');
    for (const script of [
      'examples/translation/verify-records.mjs',
      'examples/programs/collections/verify-native.mjs',
    ]) {
      expect(commands).toContain(`bun ${script} "$translator"`);
    }
    expect(release).toContain(`bash ${nativeScript} sources`);
    expect(nativeCommands).toContain(
      'bun examples/programs/collections/verify-native.mjs --extended-arrays'
    );
    for (const source of [release, workflow, commands, nativeCommands]) {
      expect(source).not.toMatch(
        /^\s*(?:OBJC=gcc |run: )?node (?:examples|experiments|bin)\//m
      );
    }
  });

  itUnless(sandboxed, !process.versions.bun)(
    'executes piped modules with Bun and forwards program flags',
    () => {
      const source = [
        'import { basename } from "node:path";',
        'const answer: number = 6 * 7;',
        'console.log(answer, basename(process.argv[2]));',
      ].join('\n');
      const { error, status, stdout, stderr } = spawnSync(
        javascriptRuntime,
        javascriptStdinArgs('--ml-check-theorems'),
        { input: source, encoding: 'utf8' }
      );
      expect(error).toBe(undefined);
      expect(status).toBe(0, stderr);
      expect(stdout).toBe('42 --ml-check-theorems\n');
    }
  );
});

describe('Bun coverage verification', () => {
  itUnless(sandboxed)(
    'starts long suites first with the same worker limit in both modes',
    () => {
      const script = readFileSync('scripts/test-bun.sh', 'utf8');
      const timings = JSON.parse(
        readFileSync('scripts/bun-test-timings.json', 'utf8')
      );
      expect(script).toContain(
        '--parallel=4 --no-isolate --timings=scripts/bun-test-timings.json'
      );
      expect(
        script.match(/bun test --timeout 30000 "\$\{workers\[@\]\}"/gu)?.length
      ).toBe(2);
      expect(timings.version).toBe(1);
      // Bun may keep discovery order when most suites lack estimates.
      const suites = readdirSync('js/tests').filter((name) =>
        name.endsWith('.test.js')
      );
      const measured = suites.filter(
        (name) => timings.files[`js/tests/${name}`]
      );
      expect(measured.length).toBeGreaterThan(suites.length / 2);
      for (const suite of ['integer-search', 'wasm', 'jvm']) {
        expect(
          timings.files[`js/tests/rosetta-${suite}.test.js`]
        ).toBeGreaterThan(0);
      }
      expect(
        timings.files['js/tests/rosetta-progress.test.js']
      ).toBeGreaterThan(timings.files['js/tests/grammar-catalog.test.js']);
      for (const [file, ms] of Object.entries(timings.files)) {
        expect(ms).toBeGreaterThan(0);
        expect(readFileSync(file, 'utf8')).toBeTruthy();
      }
    }
  );

  itUnless(sandboxed)(
    'keeps global coverage separate from native execution in both partitions',
    () => {
      const job = getJobBlock(
        readFileSync('.github/workflows/release.yml', 'utf8'),
        'test'
      );
      const partitions = job.match(
        /partition: \$\{\{ fromJSON\((.+)\) \}\}/u
      )[1];
      const coverage = job.match(/COLLECT_COVERAGE: \$\{\{ (.+) \}\}/u)[1];
      const translate = job.match(/UT_TRANSLATION_ONLY: \$\{\{ (.+) \}\}/u)[1];
      const runs = (event, action, mode) => {
        const context = {
          github: { event_name: event, event: { action } },
          inputs: { release_mode: mode },
        };
        return JSON.parse(evaluateWorkflowIf(partitions, context)).map(
          (partition) => {
            const run = { ...context, matrix: { partition } };
            return [
              partition,
              evaluateWorkflowIf(coverage, run),
              evaluateWorkflowIf(translate, run),
            ];
          }
        );
      };
      const full = ['1/1', true, '1'];
      expect(runs('push')).toEqual([full]);
      expect(runs('pull_request', 'ready_for_review')).toEqual([full]);
      expect(runs('workflow_dispatch', '', 'checks')).toEqual([full]);
      expect(runs('pull_request', 'synchronize')).toEqual([
        ['1/2', false, '1'],
        ['2/2', false, '1'],
      ]);
      expect(runs('workflow_dispatch', '', 'native')).toEqual([
        full,
        ['1/2', false, ''],
        ['2/2', false, ''],
      ]);
      expect(job).toContain('LLI: lli-18');
      expect(job).toContain(
        'WAT2WASM: ${{ github.workspace }}/node_modules/.bin/wat2wasm'
      );
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'runs both timed Bun partitions on pull requests and refuses partial coverage',
    () => {
      const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
      expect(workflow).toContain(
        `github.event_name == 'pull_request' && github.event.action != 'ready_for_review' && '["1/2","2/2"]' || '["1/1"]'`
      );
      expect(workflow).toContain('BUN_TEST_PARTITION: ${{ matrix.partition }}');
      const script = readFileSync('scripts/test-bun.sh', 'utf8');
      const run = (partition, coverage) =>
        spawnSync('bash', ['-s'], {
          env: {
            ...process.env,
            BUN_TEST_PARTITION: partition,
            COLLECT_COVERAGE: String(coverage),
          },
          input: `bun() { echo "$*"; }\n${script}`,
          encoding: 'utf8',
        });
      for (const partition of ['1/2', '2/2']) {
        const result = run(partition, false);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain(`--shard=${partition}`);
        expect(run(partition, true).status).toBe(1);
      }
      const full = run('1/1', true);
      expect(full.status).toBe(0);
      expect(full.stdout).toContain('--coverage');
      expect(full.stdout).not.toContain('--shard');
    }
  );

  itUnless(sandboxed)(
    'requires both library and CLI coverage at the configured floor',
    () => {
      const directory = mkdtempSync(join(tmpdir(), 'bun-coverage-'));
      const report = join(directory, 'lcov.info');
      const record = (file, lines) =>
        `SF:${file}\nLF:100\nLH:${lines}\nFNF:1\nFNH:1\nend_of_record\n`;
      const run = (contents) => {
        writeFileSync(report, contents);
        return spawnSync('node', ['scripts/check-bun-coverage.mjs', report], {
          encoding: 'utf8',
        });
      };
      try {
        const library = record('js/src/index.js', 94);
        expect(run(library + record('bin/ut.mjs', 94)).status).toBe(0);
        const low = run(library + record('bin/ut.mjs', 93));
        expect(low.status).toBe(1);
        expect(low.stderr).toContain('lines must reach 94%');
        const missing = run(library + record('js/tests/coverage.test.js', 10));
        expect(missing.status).toBe(1);
        expect(missing.stderr).toContain('for both js/src and bin');
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    }
  );
});

describe('native dependency setup', () => {
  itUnless(sandboxed, noPosixShell)(
    'installs the lockfile without hooks and fetches the grammar once',
    () => {
      const run = (verbose) =>
        spawnSync(
          'bash',
          [
            '-e',
            '-c',
            [
              'npm() { printf "npm %s\\n" "$*"; }',
              'node() { printf "node %s\\n" "$*"; }',
              `source "${resolve('scripts/install-native-test-dependencies.sh')}"`,
            ].join('\n'),
          ],
          {
            encoding: 'utf8',
            env: { ...process.env, CI_INSTALL_VERBOSE: verbose },
          }
        );
      const standard = run('0');
      expect(standard.status).toBe(0);
      expect(standard.stdout.trim().split('\n')).toEqual([
        'npm ci --omit=dev --ignore-scripts --no-audit --no-fund',
        'node scripts/update-meta-grammar.mjs',
      ]);
      const traced = run('1');
      expect(traced.status).toBe(0);
      expect(traced.stdout).toContain('--loglevel=verbose --timing');
      expect(traced.stdout).toContain(
        'node scripts/update-meta-grammar.mjs --trace'
      );
    }
  );
});
