import { parse } from 'yaml';
import { describe, expect, it } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  programFiles,
  selectTargets,
  shardOf,
  usesObjpak,
} from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../src/index.js';
import { profileIds } from '../../scripts/parity/profiles.mjs';
import { validatorPrograms } from '../../experiments/issue-89/regex-validator.mjs';
import { regexTargets } from '../../experiments/issue-89/regex-targets.mjs';
import { itUnless, noPosixShell, sandboxed } from './helpers/skip.js';

const workflow = readFileSync(
  '.github/workflows/release.yml',
  'utf8'
).replaceAll('\r\n', '\n');
const releaseWorkflow = parse(workflow);
const { jobs } = releaseWorkflow;
const native = jobs['native-translation'];
const groups = native.strategy.matrix['target-group'];
const nativeJob = workflow.slice(
  workflow.indexOf('\n  native-translation:\n'),
  workflow.indexOf('\n  docker-build:\n')
);
const fakeTool = `#!/bin/sh
printf '%s\\n' "\${0##*/}" >> "$NATIVE_CALLS"
if [ "\${1-}" = --version ]; then
  printf '8.0.0\\n'
elif [ "\${0##*/}" != kotlinc ]; then
  printf 'Hello World!\\n'
elif [ -n "$NATIVE_FAIL" ]; then
  printf 'partial stdout\\n'
  printf 'compiler error\\n' >&2
  exit 34
fi
`;

function runNativeGroup(args, env = {}, group = 'jvm-dotnet') {
  const root = mkdtempSync(join(tmpdir(), 'native-groups-'));
  const calls = join(root, 'calls');
  try {
    for (const tool of [
      'kotlinc',
      'java',
      'scala',
      'scalac',
      'groovy',
      'dotnet',
    ]) {
      writeFileSync(join(root, tool), fakeTool, { mode: 0o755 });
    }
    const result = spawnSync(
      'node',
      [
        resolve('examples/programs/verify-native.mjs'),
        '--jobs=2',
        '--tasks=hello-world',
        '--require-all',
        `--target-group=${group}`,
        ...args,
      ],
      {
        encoding: 'utf8',
        timeout: 20000,
        env: {
          ...process.env,
          PATH: `${root}:${process.env.PATH}`,
          NATIVE_CALLS: calls,
          NATIVE_DEBUG: '',
          NATIVE_FAIL: '',
          ...env,
        },
      }
    );
    return { ...result, tools: readFileSync(calls, 'utf8') };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

it('keeps modern Objective-C loop declarations on the GNU toolchain during observation', () => {
  const source = createTranslator().translate(
    'function valid(s: string): boolean { return /^[a-z]+$/u.test(s); }',
    'typescript',
    'objc',
    { allOrNothing: true }
  );
  expect(source).toContain('for (const unsigned char *');
  expect(usesObjpak(source)).toBe(false);
  expect(usesObjpak('#include <objpak.h>')).toBe(true);
  expect(usesObjpak('#import "objpak.h"')).toBe(true);
});

it('executes each distinct native form of the regex validator once', () => {
  expect(validatorPrograms('typescript').size).toBe(3);
  expect(validatorPrograms('python').size).toBe(1);
});

itUnless(sandboxed, noPosixShell)(
  'reports missing Swift 1 native verification as a failure',
  () => {
    const result = spawnSync(
      process.execPath,
      ['experiments/issue-89/regex-native.mjs', 'swift@1'],
      { env: { ...process.env, PATH: '' }, encoding: 'utf8' }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'Native Swift 1 verification requires swiftc-1'
    );
  }
);

it('assigns each programming and machine profile to one native regex check', () => {
  const profiles = groups.flatMap(regexTargets);
  const expected = profileIds(createTranslator().languages());
  // These checks use dedicated harnesses outside the general native runners.
  const actual = [
    ...profiles.map(({ target }) => target),
    'sql', // regex-profiles.mjs
    'elixir', // regex-elixir.mjs
    'agda',
    'crystal',
    'kova',
    'blood',
    'rattle', // regex-compiled.mjs
  ];
  expect(actual.sort()).toEqual(expected.sort());
  const runners = new Map(
    profiles.map(({ target, runner }) => [target, runner])
  );
  expect(runners.get('python@3')).toBe('python');
  expect(runners.get('python@2')).toBe('python@2');
  expect(runners.get('swift@1')).toBe('swift@1');
  expect(
    regexTargets('other').some(({ runner }) => runner === 'scala@2.9')
  ).toBe(true);
  expect(() => regexTargets('typo')).toThrow('Unknown target group');
});

describe('native target cost groups', () => {
  for (const commonLibrary of [false, true]) {
    it(`checks every pair exactly once across groups and workers (commonLibrary=${commonLibrary})`, () => {
      const all = selectTargets({ commonLibrary });
      const partitions = groups.map((group) =>
        selectTargets({ group, commonLibrary })
      );
      expect(partitions.flat().sort()).toEqual([...all].sort());
      for (const task of programFiles().keys()) {
        const checked = [];
        for (const targets of partitions) {
          for (let shard = 0; shard < 4; shard += 1) {
            checked.push(
              ...targets.filter((_, index) => shardOf(task, index, 4) === shard)
            );
          }
        }
        expect(checked.sort()).toEqual([...all].sort());
      }
    });
  }

  it('isolates the five measured compiler costs and preserves explicit target selection', () => {
    expect(selectTargets({ group: 'scala' })).toEqual(['scala']);
    expect(selectTargets({ group: 'kotlin' })).toEqual(['kotlin']);
    expect(selectTargets({ group: 'scala-kotlin' }).sort()).toEqual([
      'kotlin',
      'scala',
    ]);
    expect(selectTargets({ group: 'groovy-dotnet' }).sort()).toEqual([
      'csharp',
      'groovy',
      'vb',
    ]);
    expect(selectTargets({ group: 'jvm-dotnet' }).sort()).toEqual([
      'csharp',
      'groovy',
      'kotlin',
      'scala',
      'vb',
    ]);
    expect(
      selectTargets({ targets: ['kotlin', 'javascript'], group: 'other' })
    ).toEqual(['javascript']);
    expect(
      selectTargets({ targets: ['javascript', 'wat'], commonLibrary: true })
    ).toEqual(['javascript']);
    expect(() => selectTargets({ group: 'typo' })).toThrow(
      'Unknown target group'
    );
    expect(() => selectTargets({ targets: ['typo'] })).toThrow(
      'Unknown native target'
    );
  });

  it('runs the groups independently, gates release on the whole matrix, and runs focused checks once', () => {
    expect(groups).toEqual(['scala', 'kotlin', 'groovy-dotnet', 'other']);
    const conditionFor = (command) =>
      native.steps.find((step) => step.run?.includes(command)).if;
    expect(conditionFor('check-native-examples.sh managed')).toBe(
      "matrix.target-group == 'groovy-dotnet'"
    );
    expect(conditionFor('check-native-examples.sh greetings')).toBe(
      "matrix.target-group == 'groovy-dotnet' || matrix.target-group == 'other'"
    );
    expect(conditionFor('100-doors-squares.mjs')).toBe(
      "matrix.target-group == 'kotlin' || matrix.target-group == 'other'"
    );
    expect(nativeJob).toContain('fail-fast: false');
    expect(nativeJob).toContain(
      'name: Native translation (${{ matrix.target-group }})'
    );
    for (const [stepName, flags] of [
      ['Run every translation with its native toolchain', '--require-all'],
      [
        'Run every common library translation with its native toolchain',
        '--require-all --common-library',
      ],
    ]) {
      const step = native.steps.find(
        (candidate) => candidate.name === stepName
      );
      expect(step.env.NATIVE_TARGET_GROUP).toBe('${{ matrix.target-group }}');
      expect(step.run).toContain('run-with-budget-warning.sh 540');
      expect(step.run).toContain(
        `verify-native.mjs ${flags} --target-group="$NATIVE_TARGET_GROUP"`
      );
    }
    expect(nativeJob).toContain(
      "- name: Run native verification for focused examples and experiments\n        if: matrix.target-group == 'other'"
    );
    const conformance = jobs['rosetta-native'];
    expect(native.outputs.translator).toBe(
      '${{ steps.upload-translator.outputs.artifact-id }}'
    );
    expect(conformance.if).toContain(
      "needs.native-translation.outputs.translator != ''"
    );
    expect(conformance.if).not.toContain('needs.native-translation.result');
    for (const check of ['native-translation', 'rosetta-native']) {
      expect(jobs['pipeline-status'].needs).toContain(check);
      for (const release of [jobs.release, jobs['instant-release']]) {
        expect(release.needs).not.toContain(check);
        expect(release.if).not.toContain(`needs.${check}.result`);
      }
    }
  });
});

describe('translation-only CI', () => {
  const optIn =
    "github.event_name == 'workflow_dispatch' && inputs.release_mode == 'native'";

  it('requires an explicit dispatch to execute generated programs', () => {
    const mode = releaseWorkflow.on.workflow_dispatch.inputs.release_mode;
    expect(mode.default).toBe('checks');
    expect(mode.options).toContain('native');
    expect(releaseWorkflow.env.UT_TRANSLATION_ONLY).toBe(
      "${{ (github.event_name != 'workflow_dispatch' || inputs.release_mode != 'native') && '1' || '' }}"
    );
    for (const name of ['native-translation', 'rosetta-native']) {
      expect(jobs[name].if).toContain(optIn);
    }
    expect(jobs['rosetta-conformance'].env.UT_TRANSLATION_ONLY).toBe('1');
    expect(
      jobs.translation.steps.some(
        (step) =>
          step.run?.includes('--network none') &&
          step.run.includes('scripts/check-translation-only.sh')
      )
    ).toBe(true);
  });

  it('only requests the Rattle proof on a dedicated manual dispatch', () => {
    const mode = releaseWorkflow.on.workflow_dispatch.inputs.release_mode;
    expect(mode.options).toContain('rattle');
    expect(jobs['rattle-proof'].if).toBe(
      "github.event_name == 'workflow_dispatch' && inputs.release_mode == 'rattle'"
    );
    expect(jobs['pipeline-status'].needs).toContain('rattle-proof');
    expect(jobs['rattle-proof'].strategy).toEqual({
      'fail-fast': false,
      matrix: { suite: ['contracts', 'core', 'dialect', 'language'] },
    });
    expect(jobs['rattle-proof'].env.RATTLE_SUITE).toBe('${{ matrix.suite }}');
    expect(
      jobs['rattle-proof'].steps.some((step) =>
        step.run?.includes(
          'bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh'
        )
      )
    ).toBe(true);
  });

  it('requires the pinned verdicts for Rattle and native dispatches independently of publication', () => {
    const job = jobs['rattle-verdicts'];
    expect(job.if).toContain("github.event_name == 'workflow_dispatch'");
    expect(job.if).toContain("inputs.release_mode == 'rattle'");
    expect(job.if).toContain("inputs.release_mode == 'native'");
    expect(job.with.native).toBe(`\${{ ${optIn} }}`);
    expect(jobs['pipeline-status'].needs).toContain('rattle-verdicts');
    expect(
      jobs['pipeline-status'].steps.filter((step) =>
        step.if?.includes("needs.rattle-verdicts.result != 'success'")
      ).length
    ).toBe(2);
    expect(jobs.release.needs.includes('rattle-verdicts')).toBe(false);
    const worker = parse(readFileSync(job.uses, 'utf8')).jobs[
      'rattle-verdicts'
    ];
    expect(worker.env.RATTLE_SUITE).toBe('proofs');
    expect(worker.strategy['fail-fast']).toBe(false);
    expect(worker.strategy.matrix.engine).toBe(
      `\${{ fromJSON(inputs.native && '["rust"]' || '["javascript","rust"]') }}`
    );
    const build = worker.steps.find((step) =>
      step.run?.includes('cargo build --locked --bin universal-translator')
    );
    expect(build.if).toBe("matrix.engine == 'rust' && !inputs.native");
    expect(build.env.CARGO_BUILD_JOBS).toBe('1');
    expect(build.run).toContain('RATTLE_SUITE=language-proofs');
    expect(
      worker.steps.some(
        (step) =>
          step.if === "matrix.engine == 'rust'" &&
          step.run?.includes('UT_RUST=')
      )
    ).toBe(true);
  });

  for (const name of ['cross-language', 'priority-inputs']) {
    it(`makes target toolchains optional in ${name}`, () => {
      const reusable = parse(readFileSync(jobs[name].uses, 'utf8'));
      expect(jobs[name].with.native).toBe(`\${{ ${optIn} }}`);
      expect(reusable.on.workflow_call.inputs.native).toEqual({
        type: 'boolean',
        default: false,
      });
      expect(reusable.env.UT_TRANSLATION_ONLY).toBe(
        "${{ !inputs.native && '1' || '' }}"
      );
      const setup = Object.values(reusable.jobs)
        .flatMap((job) => job.steps)
        .filter((step) =>
          /setup-native|rust-toolchain|install-(native|legacy|ilasm)|check-regex-toolchains|with-rattle/.test(
            step.uses ?? step.run
          )
        );
      expect(setup.length).toBeGreaterThan(0);
      for (const step of setup) {
        expect(step.if).toContain('inputs.native &&');
      }
    });
  }
});

describe('native target workers', () => {
  for (const commonLibrary of [false, true]) {
    itUnless(sandboxed, noPosixShell)(
      `forwards the group to workers (commonLibrary=${commonLibrary})`,
      () => {
        const result = runNativeGroup(
          commonLibrary ? ['--common-library'] : []
        );
        expect([
          result.status,
          result.stderr,
          result.stdout.match(/^FAIL.*$/gm),
        ]).toEqual([0, '', null]);
        const programs = programFiles().filter(
          ({ task }) => task === 'hello-world'
        ).length;
        expect(result.stdout.match(/^PASS /gm)?.length).toBe(programs * 5);
        expect(result.stdout).not.toContain('SKIP');
        expect(result.tools).toContain('kotlinc');
      }
    );
  }

  itUnless(sandboxed, noPosixShell)(
    'forwards the managed partitions without duplicating compilers',
    () => {
      const first = runNativeGroup([], {}, 'scala-kotlin');
      const second = runNativeGroup([], {}, 'groovy-dotnet');
      expect([first.status, second.status]).toEqual([0, 0]);
      const programs = programFiles().filter(
        ({ task }) => task === 'hello-world'
      ).length;
      expect(first.stdout.match(/^PASS /gm)?.length).toBe(programs * 2);
      expect(second.stdout.match(/^PASS /gm)?.length).toBe(programs * 3);
      expect(first.tools).toContain('kotlinc');
      expect(first.tools).not.toContain('dotnet');
      expect(second.tools).toContain('dotnet');
      expect(second.tools).not.toContain('kotlinc');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'fails a compiler error under --require-all',
    () => {
      const failed = runNativeGroup([], { NATIVE_FAIL: '1' });
      expect(failed.status).toBe(1);
      expect(failed.stdout).toContain('FAIL hello-world.js -> kotlin');
      expect(failed.stdout).toContain('exit status 34');
      expect(failed.stdout).toContain('compiler error');
      expect(failed.stdout).toContain('partial stdout');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'reports debug timing for the selected target',
    () => {
      const debug = runNativeGroup(['kotlin'], { NATIVE_DEBUG: '1' });
      expect(debug.status).toBe(0);
      expect(debug.stderr).toMatch(/TIME hello-world.js -> kotlin: \d+ms/);
    }
  );
});
