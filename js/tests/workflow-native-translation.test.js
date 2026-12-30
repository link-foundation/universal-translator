import { execFileSync, spawnSync } from 'node:child_process';
import { describe, it, expect } from 'test-anywhere';

import {
  getJobBlock,
  expectOrdered,
  readWorkflow,
} from './helpers/workflow.js';

describe('native translation tool setup', () => {
  it('only requests Python 3.12 from APT when the runner lacks it', () => {
    const setup = readWorkflow('scripts/install-native-tools.sh');
    expect(setup).toMatch(
      /if ! command -v python3\.12 >\/dev\/null; then\s+packages\+=\(python3\.12\)\s+fi/u
    );
    expect(setup.match(/python3\.12/gu).length).toBe(2);
    const cli = readWorkflow('.github/workflows/cross-language.yml');
    expect(cli).toContain('bash scripts/install-native-tools.sh --cli-only');
    expect(cli).not.toContain('apt-get');
  });

  it('updates signed Ubuntu package indexes before installing native tools', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const job = getJobBlock(workflow, 'native-translation');
    const toolchains = readWorkflow(
      '.github/actions/setup-native-toolchains/action.yml'
    );

    expectOrdered(readWorkflow('scripts/install-native-tools.sh'), [
      'signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://archive.ubuntu.com/ubuntu noble main universe',
      'signed-by=/usr/share/keyrings/ubuntu-archive-keyring.gpg] https://security.ubuntu.com/ubuntu noble-security main universe',
      '-o "Dir::Etc::sourcelist=$apt_sources" -o \'Dir::Etc::sourceparts=-\'',
      'sudo apt-get "${apt_options[@]}" update --error-on=any',
      'exec sudo apt-get "${apt_options[@]}" install --yes --no-install-recommends "${packages[@]}"',
      'Acquire::ForceHash=SHA256 --print-uris',
      'bash scripts/restore-native-packages.sh "$cache" "$archives"',
      '\nsudo apt-get "${apt_options[@]}" install --yes --no-install-recommends "${packages[@]}"',
      'ilasm',
    ]);
    expectOrdered(toolchains, [
      'name: Restore Ubuntu native package downloads',
      'name: Install native tools',
      'bash scripts/install-native-tools.sh',
      'name: Save Ubuntu native package downloads',
      'name: Extract the pinned Rosetta Code runtimes',
      'bash experiments/issue-57-session/install-legacy-runtimes.sh',
    ]);
    expect(toolchains).not.toContain('GITHUB_PATH');
    expectOrdered(job, [
      './.github/actions/setup-native-toolchains',
      'name: Run every translation with its native toolchain',
      'env: &native-group',
      'NATIVE_TARGET_GROUP: ${{ matrix.target-group }}',
      'bun examples/programs/verify-native.mjs --require-all',
      'name: Verify native Rosetta Code greeting, empty programs and file I/O',
      "if: matrix.target-group == 'other'",
      'env: &native-tools',
      'run: bash scripts/check-native-rosetta.sh',
      'name: Upload the Rosetta Code translator',
      'id: upload-translator',
      'name: Execute the translated regex validator in every native target group',
      'env: *native-group',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun experiments/issue-89/regex-native.mjs --target-group="$NATIVE_TARGET_GROUP"',
      "steps.build-translator.outcome == 'success'",
      'UT_RUST: target/debug/universal-translator',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun experiments/issue-89/regex-native.mjs --all',
    ]);
  });

  it('keeps controlled loop fixtures reproducible when the reader accepts derived forms', () => {
    const result = execFileSync(
      process.execPath,
      ['experiments/issue-57-session/build-controlled-tasks.mjs', '--check'],
      { encoding: 'utf8' }
    );
    expect(result).toContain('1173 ');
  });

  it('keeps comparison and palindrome fixtures reproducible with partial input overrides', () => {
    const result = execFileSync(
      process.execPath,
      ['experiments/issue-57-session/build-input-programs.mjs', '--check'],
      { encoding: 'utf8' }
    );
    expect(result).toContain('input programs for 469');
    expect(result).toContain('input programs for 1541');
  });

  it('budgets both managed binary input families independently', () => {
    const script = readWorkflow('scripts/check-native-rosetta.sh');
    expectOrdered(script, [
      'bun scripts/check-rosetta.mjs probe 19 cil,gml,lean,lua,rocq',
      'bun scripts/check-rosetta.mjs probe 96 cil,gml,lean,lua,rocq',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun scripts/check-rosetta.mjs probe 19 java@1.4',
      'bun scripts/check-rosetta.mjs probe 96 java@1.4',
      'export LUA=lua5.3',
      'bun experiments/issue-57-session/verify-file-input-output.mjs - sources',
    ]);
    const prefix =
      'ROSETTA_FILE_IO_GROUP=managed bash scripts/run-with-budget-warning.sh 300';
    const phases = script
      .split('\n')
      .filter((line) => line.includes(prefix))
      .map((line) => line.trim().split(' ').at(-1));
    expect(phases).toEqual(['pinned', 'independent']);
    expect(script).toContain(
      'ROSETTA_FILE_IO_GROUP=other bash scripts/run-with-budget-warning.sh 300'
    );
  });

  it('gives the native program matrices and focused checks separate steps', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const job = getJobBlock(workflow, 'native-translation');
    const examples = readWorkflow('scripts/check-native-examples.sh');
    expectOrdered(readWorkflow('scripts/install-native-archives.sh'), [
      'JAVA_HOME=$JAVA_HOME_21_X64',
      '$JAVA_HOME_21_X64/bin',
      'GROOVY_HOME=$tools/groovy-',
    ]);

    expectOrdered(job, [
      'name: Run every translation with its native toolchain',
      'env: &native-group',
      'NATIVE_TARGET_GROUP: ${{ matrix.target-group }}',
      'bun examples/programs/verify-native.mjs --require-all',
      'name: Run native verification for focused examples and experiments',
      'run-with-budget-warning.sh 240 "Native examples and experiments"',
      'bash scripts/check-native-examples.sh sources',
      'name: Run native verification for focused binary examples and experiments',
      'run-with-budget-warning.sh 240 "Native binary examples and experiments"',
      'bash scripts/check-native-examples.sh binaries',
      'bash scripts/check-native-examples.sh managed',
      'bash scripts/check-native-examples.sh greetings',
      'name: Run every common library translation with its native toolchain',
      'bun examples/programs/verify-native.mjs --require-all --common-library',
    ]);
    expectOrdered(examples, [
      'sources)',
      'bun experiments/issue-89/rocq-recipes.mjs --native',
      'bun examples/translation/verify-portable-programs.mjs --native-logic',
      'binaries)',
      'bun experiments/issue-16-wasm-binary.mjs',
      'bun experiments/issue-16-jvm-class.mjs',
      'managed)',
      'priority-native.mjs scala',
      'priority-native.mjs vb',
      'priority-native.mjs groovy',
      'greetings)',
      'probe-text 19 kotlin,csharp,vb,groovy,scala',
      'probe 96 "$targets"',
      'sqlite-literal-output.mjs',
    ]);
  });
});

it('waits for both native source checks and fails if either one fails', () => {
  for (const fail of ['none', 'native-regressions', 'extended-arrays']) {
    const result = spawnSync(
      'bash',
      [
        '-c',
        `
        bun() { echo "$*"; [[ "$*" != *"$FAIL_CHECK"* ]]; }
        export -f bun
        bash scripts/check-native-examples.sh sources
      `,
      ],
      { encoding: 'utf8', env: { ...process.env, FAIL_CHECK: fail } }
    );
    expect(result.status).toBe(fail === 'none' ? 0 : 1);
    expect(result.stdout).toContain('native-regressions.mjs');
    expect(result.stdout).toContain('--extended-arrays');
    if (fail !== 'native-regressions') {
      expect(result.stdout).toContain('path-recipes.mjs bash --native');
    }
    if (fail !== 'extended-arrays') {
      expect(result.stdout).toContain('100-doors-fortran.mjs');
    }
  }
});
