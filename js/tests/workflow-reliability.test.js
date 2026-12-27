import { execFileSync } from 'node:child_process';
import { describe, it, expect } from 'test-anywhere';

import {
  getJobBlock,
  expectOrdered,
  listWorkflowPaths,
  readWorkflow,
  getUnsupportedConcurrencyKeys,
  getMultilineIfExpression,
  evaluateWorkflowIf,
} from './helpers/workflow.js';

function expectMainWriterConcurrency(jobBlock) {
  expect(jobBlock).toContain(
    '    concurrency:\n      group: main-writer-${{ github.repository }}-main\n      cancel-in-progress: false'
  );
}

function createTestJobContext({
  eventName = 'pull_request',
  eventAction,
  pullRequest = {},
  releaseMode,
  outputs = {},
  result = 'skipped',
} = {}) {
  return {
    cancelled: false,
    inputs: { release_mode: releaseMode },
    github: {
      event_name: eventName,
      event: {
        action: eventAction,
        pull_request: pullRequest,
        inputs: {
          release_mode: releaseMode,
        },
      },
    },
    needs: {
      'detect-changes': {
        result: 'success',
        outputs: {
          'any-code-changed': 'false',
          'js-changed': 'false',
          'docs-changed': 'false',
          ...outputs,
        },
      },
      'changeset-check': { result },
      'test-compilation': { result },
      lint: { result },
      'check-file-line-limits': { result },
      'release-preflight': { result: 'success' },
    },
  };
}

describe('workflow concurrency policy', () => {
  it('detects unsupported keys in a concurrency block', () => {
    const invalidWorkflow = [
      'jobs:',
      '  publish:',
      '    concurrency:',
      '      group: main-writer',
      '      cancel-in-progress: false',
      '      queue: unbounded',
      '    steps: []',
    ].join('\n');

    expect(getUnsupportedConcurrencyKeys(invalidWorkflow)).toEqual(['queue']);
  });

  it('uses only keys supported by GitHub Actions', () => {
    const violations = [];

    for (const workflowPath of listWorkflowPaths()) {
      const workflow = readWorkflow(workflowPath);

      for (const key of getUnsupportedConcurrencyKeys(workflow)) {
        violations.push(`${workflowPath}: ${key}`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('only cancels release validation on draft synchronization', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const triggers = workflow.slice(0, workflow.indexOf('\njobs:\n'));
    expect(triggers).toContain(
      "cancel-in-progress: ${{ github.event_name == 'pull_request' && github.event.action == 'synchronize' && github.event.pull_request.draft }}"
    );

    for (const jobName of ['release', 'instant-release', 'changeset-pr']) {
      const job = getJobBlock(workflow, jobName);
      expectMainWriterConcurrency(job);
      expect(job).toContain('queue: max');
    }
  });

  it('runs every hosted check on Linux', () => {
    for (const path of listWorkflowPaths()) {
      const workflow = readWorkflow(path);
      for (const [, runner] of workflow.matchAll(/^ {4}runs-on: (.+)$/gm)) {
        if (runner === '${{ matrix.runner }}') {
          const matrixRunners = [...workflow.matchAll(/^ {12}runner: (.+)$/gm)];
          expect(matrixRunners.length).toBeGreaterThan(0);
          for (const [, value] of matrixRunners) {
            expect(value).toMatch(/^ubuntu-/);
          }
        } else {
          expect(runner).toMatch(/^ubuntu-/);
        }
      }
    }
  });
});

describe('change detection checkout', () => {
  it('keeps history and limits the files needed to select checks', () => {
    for (const name of [
      'example-app',
      'grammars',
      'links',
      'security',
      'workflows',
    ]) {
      const job = getJobBlock(
        readWorkflow(`.github/workflows/${name}.yml`),
        'detect-changes'
      );
      expectOrdered(job, [
        'fetch-depth: 0',
        'sparse-checkout-cone-mode: false',
        'sparse-checkout: |',
        '/scripts/detect-code-changes.mjs',
        '/scripts/js-paths.mjs',
        '/package.json',
        '/js/package.json',
        'persist-credentials: false',
        'node scripts/detect-code-changes.mjs',
      ]);
    }
    const release = readWorkflow('.github/workflows/release.yml');
    expectOrdered(getJobBlock(release, 'detect-changes'), [
      '&read-history',
      'fetch-depth: 0',
      "filter: 'blob:none'",
    ]);
    expectOrdered(getJobBlock(release, 'version-check'), [
      'fetch-depth: 0',
      'sparse-checkout-cone-mode: false',
      'sparse-checkout: |',
      '/scripts/check-version.mjs',
      '/scripts/js-paths.mjs',
      '/scripts/package-info.mjs',
      '/scripts/pr-comparison.mjs',
      '/package.json',
      '/js/package.json',
      'persist-credentials: false',
      'node scripts/check-version.mjs',
    ]);
  });
});

describe('workflow reliability policy', () => {
  it('fetches just the workflow definitions and their status checks', () => {
    const job = getJobBlock(
      readWorkflow('.github/workflows/workflows.yml'),
      'status-gate-coverage'
    );
    expectOrdered(job, [
      'sparse-checkout-cone-mode: false',
      'sparse-checkout: |',
      '/.github/workflows/',
      '/.github/actions/',
      '/scripts/check-ci-workflows.mjs',
      '/scripts/check-status-gate-covers-all-jobs.mjs',
      'persist-credentials: false',
      'node scripts/check-ci-workflows.mjs',
      'node scripts/check-status-gate-covers-all-jobs.mjs',
    ]);
  });

  it('reuses the pinned grammar in the app and translation jobs before integrity checks', () => {
    const release = readWorkflow('.github/workflows/release.yml');
    const app = readWorkflow('.github/workflows/example-app.yml');
    const comparisons = readWorkflow('.github/workflows/cross-language.yml');
    const native = readWorkflow(
      '.github/actions/setup-native-toolchains/action.yml'
    );
    const key =
      "key: meta-grammar-v1-${{ hashFiles('vendor/meta-language-grammar/SOURCE.json') }}";
    for (const workflow of [release, app, comparisons, native]) {
      expectOrdered(workflow, [
        'uses: actions/cache/restore@v6',
        'path: vendor/meta-language-grammar/src',
        key,
        'restore-keys: meta-grammar-v1-',
      ]);
    }
    expectOrdered(getJobBlock(release, 'lint'), [
      'uses: actions/cache@v6',
      'with: *grammar-cache',
      'npm ci --no-audit --no-fund',
    ]);
    for (const job of [
      'test',
      'language-parity',
      'rosetta-inventory',
      'translation',
    ]) {
      expectOrdered(getJobBlock(release, job), [
        '*restore-grammar',
        'npm ci --no-audit --no-fund',
      ]);
    }
    for (const job of [
      'web-build',
      'desktop-package',
      'android-build',
      'web-e2e',
      'preview-check',
      'preview-regen',
    ]) {
      expectOrdered(getJobBlock(app, job), [
        'restore-grammar',
        'node scripts/update-meta-grammar.mjs',
      ]);
    }
    expectOrdered(comparisons, [key, 'npm ci --no-audit --no-fund']);
    expectOrdered(native, [key, 'scripts/install-native-test-dependencies.sh']);
  });

  it('sets Git default branch config before checkout initializes repositories', () => {
    const workflowPaths = [
      '.github/workflows/example-app.yml',
      '.github/workflows/release.yml',
      '.github/workflows/links.yml',
    ];
    const gitDefaultBranchEnv = [
      'env:',
      "  GIT_CONFIG_COUNT: '1'",
      '  GIT_CONFIG_KEY_0: init.defaultBranch',
      '  GIT_CONFIG_VALUE_0: main',
    ].join('\n');

    for (const workflowPath of workflowPaths) {
      const workflow = readWorkflow(workflowPath);
      expect(workflow).toContain(gitDefaultBranchEnv);
      expectOrdered(workflow, [
        'workflow_dispatch:',
        gitDefaultBranchEnv,
        'jobs:',
        '- uses: actions/checkout@v7',
      ]);
    }
  });

  it('excludes Vite source HTML from raw lychee file scans', () => {
    const linksWorkflow = readWorkflow('.github/workflows/links.yml');
    const viteSourceHtmlPath = 'examples/universal-app/index.html';
    const viteSourceHtml = readWorkflow(viteSourceHtmlPath);

    expect(viteSourceHtml).toContain('href="/favicon.svg"');
    expect(viteSourceHtml).toContain('src="/src/main.js"');
    expect(linksWorkflow).toContain(`--exclude-path ${viteSourceHtmlPath}`);
    expectOrdered(linksWorkflow, [
      '--hidden',
      '--extensions md,html',
      '--exclude-path docs/case-studies',
      `--exclude-path ${viteSourceHtmlPath}`,
      '--exclude-path js/tests/fixtures',
      '\n            .',
    ]);
  });

  it('uploads preview regeneration artifacts when screenshot rendering fails', () => {
    const exampleAppWorkflow = readWorkflow(
      '.github/workflows/example-app.yml'
    );
    const previewRegenJob = getJobBlock(exampleAppWorkflow, 'preview-regen');

    expect(previewRegenJob).toContain(
      'name: Upload screenshot failure artifacts'
    );
    expect(previewRegenJob).toContain('if: failure()');
    expect(previewRegenJob).toContain('uses: actions/upload-artifact@v7');
    expect(previewRegenJob).toContain(
      'name: preview-regen-failure-${{ github.run_id }}'
    );
    expect(previewRegenJob).toContain('path: docs/screenshots/example-app/');
    // The template's web/ report paths do not exist here, and ignoring a
    // missing upload hid that the artifact was always empty of them.
    expect(previewRegenJob).not.toContain('web/test-results/');
    expect(previewRegenJob).not.toContain('web/playwright-report/');
    expect(previewRegenJob).toContain('retention-days: 7');
    expect(previewRegenJob).toContain('if-no-files-found: error');
  });

  it('uses the official Playwright image for preview regeneration with browser downloads disabled', () => {
    const exampleAppWorkflow = readWorkflow(
      '.github/workflows/example-app.yml'
    );
    const previewRegenJob = getJobBlock(exampleAppWorkflow, 'preview-regen');
    const imageVersion = previewRegenJob.match(
      /image:\s*mcr\.microsoft\.com\/playwright@sha256:[0-9a-f]{64} # v([0-9.]+)-noble/
    )?.[1];
    const packageVersion = previewRegenJob.match(/playwright@([0-9.]+)/)?.[1];

    expect(previewRegenJob).toContain('container:');
    expect(imageVersion).toBe('1.66.1');
    expect(packageVersion).toBe(imageVersion);
    expect(previewRegenJob).toContain("PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1'");
    expect(previewRegenJob).not.toContain('npx playwright install');
    expect(previewRegenJob).not.toContain('~/.cache/ms-playwright');
  });
});

describe('workflow artifact and writer reliability', () => {
  it('checks the web build on pull requests and explains Pages configuration failures on main', () => {
    const workflow = readWorkflow('.github/workflows/example-app.yml');
    const webBuild = getJobBlock(workflow, 'web-build');
    const configurePages = webBuild.match(
      /- name: Configure GitHub Pages\n([\s\S]*?)(?=\n +- name: )/u
    )?.[1];
    expect(configurePages).toContain(
      "if: github.event_name == 'push' && github.ref == 'refs/heads/main'"
    );
    expect(configurePages).toContain('id: configure-pages');
    expect(webBuild).toContain('      pages: read');
    expectOrdered(webBuild, [
      'name: Build app',
      'name: Upload web build artifact',
      'name: Explain GitHub Pages deployment skip',
      "if: github.event_name == 'pull_request'",
      'name: Configure GitHub Pages',
    ]);
    expect(webBuild).toContain(
      "if: failure() && steps.configure-pages.conclusion == 'failure'"
    );
    expect(webBuild).toContain(
      'In Settings > Pages, set the build source to GitHub Actions'
    );
  });

  it('serializes main writers and retries generated pushes after rebasing', () => {
    const exampleAppWorkflow = readWorkflow(
      '.github/workflows/example-app.yml'
    );
    const releaseWorkflow = readWorkflow('.github/workflows/release.yml');
    const pushHelper = readWorkflow('scripts/push-main-with-rebase-retry.mjs');
    const versionAndCommit = readWorkflow('scripts/version-and-commit.mjs');
    const previewRegenJob = getJobBlock(exampleAppWorkflow, 'preview-regen');
    const releaseJob = getJobBlock(releaseWorkflow, 'release');
    const instantReleaseJob = getJobBlock(releaseWorkflow, 'instant-release');
    const dockerPublishJob = getJobBlock(releaseWorkflow, 'docker-publish');
    const changesetPrJob = getJobBlock(releaseWorkflow, 'changeset-pr');
    const pagesDeployJob = getJobBlock(exampleAppWorkflow, 'pages-deploy');

    expectMainWriterConcurrency(previewRegenJob);
    expectMainWriterConcurrency(pagesDeployJob);
    expectMainWriterConcurrency(releaseJob);
    expectMainWriterConcurrency(instantReleaseJob);
    expectMainWriterConcurrency(dockerPublishJob);
    expectMainWriterConcurrency(changesetPrJob);
    expect(previewRegenJob).toContain(
      'node scripts/push-main-with-rebase-retry.mjs'
    );
    expect(previewRegenJob).not.toContain('git push origin HEAD:main');
    expect(versionAndCommit).toContain(
      'node scripts/push-main-with-rebase-retry.mjs'
    );
    expect(versionAndCommit).not.toContain('git push origin main');
    expect(pushHelper).toContain("['push', remote, `HEAD:${branch}`]");
    expect(pushHelper).toContain("'pull', '--rebase', remote, branch");
    // A ruleset rejection is not a lost race: it must reach the pull-request
    // fallback, never a rebase and retry
    // (link-foundation/js-ai-driven-development-pipeline-template#143).
    expect(pushHelper).toContain('isBlockedByRepositoryRule');
    expect(pushHelper).toContain('landViaPullRequest');
    expect(releaseJob).toContain(
      'RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}'
    );
    expect(instantReleaseJob).toContain(
      'RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}'
    );
    expect(previewRegenJob).toContain(
      'RELEASE_PR_TOKEN: ${{ secrets.RELEASE_PR_TOKEN }}'
    );
    expect(previewRegenJob).toContain(
      'GH_TOKEN: ${{ secrets.RELEASE_PR_TOKEN || github.token }}'
    );
    expect(previewRegenJob).not.toContain('if [[ -z "$RELEASE_PR_TOKEN" ]]');
    expect(previewRegenJob).toContain('gh auth setup-git');
    expect(previewRegenJob).not.toContain('preview images [skip ci]');
    expect(changesetPrJob).toContain('token: ${{ secrets.RELEASE_PR_TOKEN }}');
    expect(changesetPrJob).toContain(
      'RELEASE_PR_TOKEN is required to create a changeset pull request'
    );
    // The push helper exits non-zero only when it could not land the commit
    // through any of its strategies; with errexit on, that exit arrives as a
    // rejection, not a result code, so a swallowed push failure cannot report
    // a version that only exists in the runner as released.
    expect(versionAndCommit).toContain('Failed to push version');
    expect(versionAndCommit).not.toContain('pushResult.code !== 0');
  });

  it('verifies desktop package output before uploading artifacts', () => {
    const exampleAppWorkflow = readWorkflow(
      '.github/workflows/example-app.yml'
    );
    const desktopPackageJob = getJobBlock(
      exampleAppWorkflow,
      'desktop-package'
    );
    const packageStepIndex = desktopPackageJob.indexOf(
      'name: Package Electron app'
    );
    const uploadStepIndex = desktopPackageJob.indexOf(
      'name: Upload desktop package'
    );

    expect(packageStepIndex).toBeGreaterThanOrEqual(0);
    expect(uploadStepIndex).toBeGreaterThan(packageStepIndex);
    expect(desktopPackageJob).toContain("node-version: '24.x'");
    expect(desktopPackageJob).not.toContain("node-version: '20.x'");
    expect(desktopPackageJob).toContain('shell: bash');
    expect(desktopPackageJob).toContain('npm run example:desktop:package');
    expect(desktopPackageJob).toContain('find examples/universal-app/out');
    expect(desktopPackageJob).toContain(
      'Desktop package output was not created at examples/universal-app/out'
    );
    expect(desktopPackageJob).toContain('if-no-files-found: error');
  });
});

describe('release workflow change gates', () => {
  it('skips the slow test matrix for pull requests with no code changes', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const testJob = getJobBlock(workflow, 'test');
    const testCondition = getMultilineIfExpression(testJob);
    const nonCodePullRequest = createTestJobContext();

    expect(evaluateWorkflowIf(testCondition, nonCodePullRequest)).toBe(false);
  });

  it('runs the slow test matrix for workflow changes after fast checks pass', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const testJob = getJobBlock(workflow, 'test');
    const testCondition = getMultilineIfExpression(testJob);
    const workflowPullRequest = createTestJobContext({
      outputs: {
        'any-code-changed': 'true',
        'bun-changed': 'true',
      },
      result: 'success',
    });

    expect(evaluateWorkflowIf(testCondition, workflowPullRequest)).toBe(true);
  });

  for (const jobName of [
    'test-compilation',
    'check-file-line-limits',
    'lint',
    'test',
    'validate-docs',
  ]) {
    it(`skips ${jobName} for excluded-only pushes`, () => {
      const workflow = readWorkflow('.github/workflows/release.yml');
      const job = getJobBlock(workflow, jobName);
      const condition = getMultilineIfExpression(job);
      const excludedOnlyPush = createTestJobContext({ eventName: 'push' });

      expect(evaluateWorkflowIf(condition, excludedOnlyPush)).toBe(false);
    });
  }
});

const translationGroups = [
  'group: rosetta-core',
  ...Array.from({ length: 48 }, (_, i) => `group: rosetta-priority-${i + 1}`),
  'group: rosetta-vectors',
  'group: rosetta-algebra',
  'group: rosetta-text-scalars',
  'group: rosetta-unixdict',
  'group: rosetta-words',
  'group: rosetta-geometry',
  'group: rosetta-array-methods',
  'group: rosetta-terminal',
  'group: rosetta-integer-search',
  'group: rosetta-prime-sequences',
  'group: rosetta-number-theory',
  'group: rosetta-digit-searches',
  'group: rosetta-divisibility',
  'group: rosetta-prime-pairs',
  'group: rosetta-recursive-sorts',
  'group: rosetta-sorting',
  'group: rosetta-collections',
  'group: rosetta-matrices',
  'group: rosetta-modular',
  'group: rosetta-decimal',
  'group: rosetta-prime-patterns',
  'group: rosetta-numeric-puzzles',
  'group: rosetta-recurrences',
  'group: rosetta-constrained',
  'group: rosetta-representations',
  'group: rosetta-prime-digits',
  'group: rosetta-divisor-counts',
  'group: rosetta-binaries',
  'group: rosetta-loops',
  'group: rosetta-newline-omission',
  'group: rosetta-standard-error',
  'group: rosetta-post-test',
  'group: rosetta-loop-control',
  'group: rosetta-loop-continue',
  'group: rosetta-loop-break',
  'group: rosetta-loop-break-native',
  'group: rosetta-loop-break-jvm',
  'group: rosetta-arithmetic',
  'group: rosetta-integer-comparison',
  'group: rosetta-palindrome',
  'group: rosetta-file-io',
  'group: rosetta-native-arrays',
  'group: rosetta-native-streams-scripts',
  'group: rosetta-native-streams-compilers',
  'group: rosetta-native-zig',
  'group: rosetta-quarter-square',
  'group: rosetta-sum-of-squares',
  'group: controlled-length',
  'group: controlled-gcd',
  'group: controlled-arithmetic',
  'group: controlled-tasks',
  'group: controlled-integers',
  'group: controlled-text',
  'group: controlled-terminal',
  'group: controlled-terminal-cursor',
  'group: controlled-terminal-colour',
  'group: controlled-sum-of-squares',
  'group: controlled-loops-for',
  'group: controlled-loop-variants',
  'group: controlled-loop-continue',
  'group: controlled-loop-break',
  'group: file-io-sources-bytes',
  'group: file-io-sources-pairs',
  'group: file-io-streams',
  'group: file-io-binaries-pinned',
  'group: file-io-binaries-independent',
  'group: portable-syntax',
  'group: portable-programs',
];

describe('translation checks', () => {
  it('checks Rust parity when translator changes are pushed to an open PR', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const condition = getMultilineIfExpression(
      getJobBlock(workflow, 'translation')
    );
    for (const changed of ['true', 'false']) {
      const context = createTestJobContext({
        eventAction: 'synchronize',
        result: 'success',
        outputs: { 'rust-changed': changed },
      });
      expect(evaluateWorkflowIf(condition, context)).toBe(changed === 'true');
    }
  });

  it('keeps both merge parents and Rosetta audits while skipping diagnostic archives', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    expectOrdered(getJobBlock(workflow, 'check-file-line-limits'), [
      '&read-preview',
      'fetch-depth: 2',
      'sparse-checkout-cone-mode: false',
      'sparse-checkout: |',
      '/*',
      '!/docs/case-studies/**/*.gz',
      '!/dev/log/**/*.gz',
      '/docs/case-studies/issue-57/data/*/*.jsonl.gz',
      '/docs/case-studies/issue-57/data/*/*.wikitext.gz',
      '&fresh-merge',
    ]);
    for (const job of ['test', 'translation']) {
      expectOrdered(getJobBlock(workflow, job), [
        '*read-preview',
        '*fresh-merge',
      ]);
    }
    expectOrdered(getJobBlock(workflow, 'native-translation'), [
      '*read-preview',
      'bash scripts/simulate-fresh-merge.sh',
    ]);
  });
});

describe('translation suites', () => {
  it('checks the golden files and both command lines', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const groups = readWorkflow('.github/workflows/cross-language.yml');
    expectOrdered(getJobBlock(workflow, 'translation'), [
      'bun examples/programs/write-translations.mjs --check',
      'bun scripts/build-natural-sources.mjs --check',
      'bun examples/programs/write-natural.mjs --check',
      'bun scripts/check-requirements.mjs',
      'cargo build --locked --bin universal-translator',
      '"Rust test suite" cargo test --locked',
      'uses: actions/upload-artifact@v7',
    ]);
    expectOrdered(getJobBlock(workflow, 'cross-language'), [
      'needs: [translation]',
      "!cancelled() && needs.translation.result == 'success' &&",
      "(github.event_name != 'pull_request' || github.event.action == 'ready_for_review')",
      'uses: ./.github/workflows/cross-language.yml',
      'artifact-name: ${{ needs.translation.outputs.artifact-name }}',
      'source-tree: ${{ needs.translation.outputs.source-tree }}',
    ]);
    expectOrdered(getJobBlock(workflow, 'translation'), [
      'cargo test --locked --test integer_arithmetic --no-run --message-format=json',
      'operator_inventory::typed_operators_across_registered_profiles: test',
      'name: ${{ steps.cross-binary.outputs.artifact-name }}-operators',
      'path: target/debug/operator-inventory',
    ]);
    expectOrdered(getJobBlock(groups, 'operators'), [
      'fail-fast: false',
      'shard: [1/8, 2/8, 3/8, 4/8, 5/8, 6/8, 7/8, 8/8]',
      'name: ${{ inputs.artifact-name }}-operators',
      'UT_OPERATOR_SHARD: ${{ matrix.shard }}',
      '--exact operator_inventory::typed_operators_across_registered_profiles',
    ]);
    expectOrdered(getJobBlock(groups, 'check'), [
      'fail-fast: false',
      ...translationGroups,
      'fetch-depth: 2',
      'bash scripts/simulate-fresh-merge.sh',
      "git rev-parse 'HEAD^{tree}'",
      'uses: actions/download-artifact@v8',
      'bash scripts/run-with-budget-warning.sh "$CHECK_BUDGET"',
      'bash scripts/check-cross-language.sh "$CHECK_GROUP"',
    ]);
    expectOrdered(readWorkflow('scripts/check-cross-language.sh'), [
      'bun scripts/update-meta-grammar.mjs --check',
      'bun experiments/issue-57-100-doors.mjs --native-binaries "$translator"',
      '"$phase" == rosetta-collections',
      'for page in 245 1917 10163; do',
      'bun scripts/check-rosetta.mjs probe 96 python,arabic,english-ace,japanese,minimal-polish "$translator"',
      'bun scripts/check-rosetta.mjs probe 19 python,arabic,english-ace,japanese,minimal-polish "$translator"',
      '"$phase" == rosetta-post-test',
      'bun experiments/issue-57-session/build-post-test.mjs --check',
      'bun experiments/issue-57-session/do-while.mjs "$translator"',
      '"$phase" == rosetta-loop-control',
      'bun experiments/issue-57-session/wasm-loop-continue.mjs "$translator"',
      '"$phase" == rosetta-loop-continue',
      'bun scripts/check-rosetta.mjs probe 1185',
      '"$phase" == rosetta-loop-break',
      'bun experiments/issue-57-session/loops-break-dotnet.mjs "$translator"',
      '"$phase" == rosetta-loop-break-native',
      'bun experiments/issue-57-session/loops-break-go.mjs "$translator"',
      'bun experiments/issue-57-session/loops-break-sql.mjs "$translator"',
      'bun scripts/check-rosetta.mjs probe-text 2206',
      '"$phase" == rosetta-loop-break-jvm',
      'bun experiments/issue-57-session/loops-break-java.mjs "$translator"',
      'bun experiments/issue-57-session/loops-break-kotlin.mjs "$translator"',
      'bun experiments/issue-57-session/loops-break-groovy.mjs "$translator"',
      'bun experiments/issue-57-session/loops-break-scala.mjs "$translator"',
      '"$phase" == rosetta-loops',
      'bun experiments/issue-57-session/100-doors-fortran.mjs "$translator"',
      'bun scripts/check-rosetta.mjs probe 2331',
      'if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-newline-omission ]]',
      'bun experiments/issue-57-session/build-hello-no-newline.mjs --check',
      'check_rosetta_native_and_controlled 7485',
      'if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-standard-error ]]',
      'bun experiments/issue-57-session/build-controlled-standard-error.mjs --check',
      'bun experiments/issue-57-session/build-standard-error-machine.mjs --check',
      'check_rosetta_native_and_controlled 1623',
      'bun experiments/issue-57-session/standard-error-dialects.mjs "$translator" ada,bash,matlab,gml,sql',
      'bun experiments/issue-57-session/standard-error.mjs "$translator" fortran,pascal,cil,lean,zig,perl,r,swift,rocq',
      '"$phase" == rosetta-representations',
      'for page in 2221 1658; do',
      'bun experiments/issue-57-session/radix-native.mjs ada pascal',
      '"$phase" == rosetta-arithmetic',
      'bun scripts/check-rosetta.mjs probe 1331',
      'bun experiments/issue-57-session/fibonacci.mjs "$translator"',
      'bun experiments/issue-57-session/integer-comparison-wasm.mjs "$translator"',
      '"$phase" == rosetta-integer-comparison',
      'bun experiments/issue-57-session/build-input-programs.mjs --check',
      'check_rosetta_native 469',
      '"$phase" == rosetta-palindrome',
      'bun experiments/issue-57-session/palindrome.mjs "$translator" --binaries-only',
      'check_rosetta_native 1541',
      '"$phase" == rosetta-quarter-square',
      'bun experiments/issue-57-session/build-quarter-square.mjs --check',
      'check_rosetta_native 22873',
      '"$phase" == rosetta-sum-of-squares',
      'bun experiments/issue-57-session/build-sum-of-squares.mjs --check',
      'check_rosetta_native 780',
      '"$phase" == controlled-length',
      'bun experiments/issue-57-session/string-length.mjs "$translator" controlled',
      '"$phase" == controlled-gcd',
      'bun experiments/issue-57-session/build-controlled-greatest-common-divisor.mjs --check',
      'bun experiments/issue-57-session/greatest-common-divisor.mjs "$translator" controlled',
      'bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check',
      'bun scripts/check-rosetta.mjs probe 1331 "$profiles" "$translator"',
      'bun scripts/check-rosetta.mjs probe 563 "$profiles" "$translator"',
      'bun scripts/check-rosetta.mjs probe 1022 "$profiles" "$translator"',
      'if [[ "$phase" == all || "$phase" == controlled-sum-of-squares ]]',
      'bun scripts/check-rosetta.mjs probe-text 780 "$profiles" "$translator"',
      'if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loops-for ]]',
      'bun experiments/issue-57-session/build-controlled-loops-for.mjs --check',
      'bun scripts/check-rosetta.mjs probe 1170 "$profiles" "$translator"',
      'PYTHON=python3 bun experiments/issue-57-session/python-stepped-range.mjs --natural',
      'bun scripts/check-rosetta.mjs probe 2331 "$profiles" "$translator"',
      'if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loop-variants ]]',
      'bun scripts/check-rosetta.mjs probe-text 1181 "$profiles" "$translator"',
      'bun scripts/check-rosetta.mjs probe 564 "$profiles" "$translator"',
      'if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-continue ]]',
      'bun experiments/issue-57-session/controlled-loop-control.mjs "$translator"',
      'bun scripts/check-rosetta.mjs probe-text 1185 "$profiles" "$translator"',
      'if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-break ]]',
      'bun scripts/check-rosetta.mjs probe-text 2206 "$profiles" "$translator"',
      'bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" sources',
      '"$phase" == file-io-streams',
      'bun experiments/issue-57-session/character-input.mjs "$translator"',
      'bun experiments/issue-57-session/standard-input.mjs "$translator" --stream-only',
      '"$phase" == file-io-binaries',
      'bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" binaries',
      '"$phase" == rosetta-file-io',
      'ROSETTA_FILE_IO_GROUP=extended bun experiments/issue-57-session/verify-file-input-output.mjs "$translator"',
      '"$phase" == rosetta-native-arrays',
      'bun experiments/issue-57-session/probe-rosetta-targets.mjs 6760,6783 c "$translator"',
      'if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-text-scalars ]]',
      'bun experiments/issue-57-session/probe-rosetta-targets.mjs 11603,20594 ada,pascal "$translator"',
      '"$phase" == rosetta-native-streams',
      '"$phase" == rosetta-native-streams-scripts',
      '"$phase" == rosetta-native-streams-compilers',
      'for page in 403 7581; do',
      'bun experiments/issue-57-session/standard-input.mjs "$translator" lean,rocq,matlab,gml,zig --stream-only',
      'bun experiments/issue-57-session/character-input.mjs "$translator" lean,rocq',
      '"$phase" == rosetta-native-zig',
      'bun experiments/issue-57-session/character-input.mjs "$translator" zig',
      'bun experiments/issue-57-session/linked-paths.mjs "$translator" zig',
      'bun experiments/verify-syntax-exchange.mjs',
    ]);
  });
});

it('checks whole programs and open parity groups independently of Rosetta', () => {
  const workflow = readWorkflow('.github/workflows/release.yml');
  const parity = getJobBlock(workflow, 'language-parity');
  expect(parity).not.toContain('needs:');
  expect(parity).not.toContain('continue-on-error');
  expectOrdered(parity, [
    'fail-fast: false',
    'shard: [programs, validators, 1/4, 2/4, 3/4, 4/4]',
    "if: matrix.shard == 'programs'",
    'node scripts/check-program-parity.mjs',
    "if: matrix.shard != 'programs' && matrix.shard != 'validators'",
    'UT_OPERATOR_SHARD: ${{ matrix.shard }}',
    'node scripts/parity/operators.mjs --directions --summary',
    "if: ${{ !cancelled() && matrix.shard == 'programs' }}",
    'bun experiments/issue-89/regions.mjs',
    "if: ${{ !cancelled() && matrix.shard == 'programs' }}",
    'bun experiments/issue-89/trivia.mjs',
    "if: matrix.shard == 'validators'",
    'bash scripts/check-native-examples.sh regex',
    "if: ${{ !cancelled() && matrix.shard == 'programs' }}",
    'node scripts/check-active-requirements.mjs --parity',
  ]);
  expectOrdered(readWorkflow('scripts/check-native-examples.sh'), [
    'regex|regex-compiled)',
    'bun experiments/issue-89/regex-profiles.mjs',
    'bun experiments/issue-89/regex-elixir.mjs',
    'bun experiments/issue-89/elixir-runtime.mjs',
    'bun experiments/issue-89/elixir-recipes.mjs --native',
    'bun experiments/issue-89/regex-compiled.mjs',
    'bun experiments/issue-89/agda-character-input.mjs',
    'bun experiments/issue-89/agda-filesystem.mjs',
    'bun experiments/issue-89/path-recipes.mjs agda --native',
    'sqlite)',
    'bun scripts/check-rosetta.mjs probe-text 1541 sql',
  ]);
  expect(getJobBlock(workflow, 'pipeline-status')).toContain(
    "needs.language-parity.result != 'success'"
  );
});

describe('Rosetta Code workflow checks', () => {
  it('reports the checked-in contracts and contacts the wiki even when contracts are incomplete', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    expectOrdered(getJobBlock(workflow, 'rosetta-inventory'), [
      'bun scripts/check-rosetta.mjs inventory',
      'Check direct Python, JavaScript, Rust and Go translations\n        if: ${{ !cancelled() }}',
      'env:\n          ROSETTA_DIRECTION_SHARD: ${{ matrix.shard }}',
      'bun scripts/check-rosetta.mjs directions --parallel',
      "Check both upstream task categories for inventory drift\n        if: ${{ !cancelled() && matrix.shard == '1/2' }}",
      'ROSETTA_ALLOW_CLOUDFLARE_CHALLENGE:',
      'bun scripts/rosetta-catalog.mjs check',
    ]);
  });

  it('allows a live catalog challenge only on PRs and manual branch checks', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const job = getJobBlock(workflow, 'rosetta-inventory');
    const expression = job.match(
      /ROSETTA_ALLOW_CLOUDFLARE_CHALLENGE: \$\{\{ (.+) \}\}/
    )?.[1];
    expect(typeof expression).toBe('string');
    const cases = [
      ['pull_request', '58/merge', undefined, true],
      ['workflow_dispatch', 'issue-57', 'checks', true],
      ['workflow_dispatch', 'main', 'checks', false],
      ['workflow_dispatch', 'issue-57', 'instant', false],
      ['push', 'main', undefined, false],
      ['workflow_dispatch', 'v0.31.3', 'checks', false, 'tag'],
    ];
    for (const [event, ref, mode, allowed, refType = 'branch'] of cases) {
      const context = {
        github: {
          event_name: event,
          ref_name: ref,
          ref_type: refType,
          event: { repository: { default_branch: 'main' } },
        },
        inputs: { release_mode: mode },
      };
      expect(evaluateWorkflowIf(expression, context)).toBe(allowed);
      context.incomplete = 'true';
      expect(evaluateWorkflowIf(expression, context)).toBe(allowed);
    }
  });

  it('runs the complete Rosetta behavior check on pull request updates when the inventory passes', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const inventory = getJobBlock(workflow, 'rosetta-inventory');
    const native = getJobBlock(workflow, 'native-translation');
    const conformance = getJobBlock(workflow, 'rosetta-conformance');
    const condition = getMultilineIfExpression(native);
    const context = createTestJobContext({ eventAction: 'synchronize' });
    context.needs['rosetta-inventory'] = {
      result: 'success',
      outputs: { shards: '["1/1"]' },
    };
    context.needs['native-translation'] = { result: 'success' };

    expect(evaluateWorkflowIf(condition, context)).toBe(true);
    const shardCondition = getMultilineIfExpression(conformance);
    expect(evaluateWorkflowIf(shardCondition, context)).toBe(true);
    const gate = getJobBlock(workflow, 'pipeline-status');
    expect(gate).toContain("needs.rosetta-inventory.result != 'success'");
    expect(gate).toContain("needs.rosetta-conformance.result != 'success'");
    expect(workflow).not.toContain('ROSETTA_WARN_INCOMPLETE');
    expect(workflow).not.toContain('outputs.incomplete');
    expect(inventory).not.toContain('continue-on-error');
    expectOrdered(inventory, [
      'fail-fast: false',
      'shard: [1/2, 2/2]',
      'ROSETTA_DIRECTION_SHARD: ${{ matrix.shard }}',
      'bun scripts/check-rosetta.mjs inventory',
      'if: ${{ !cancelled() }}',
      'env:\n          ROSETTA_DIRECTION_SHARD: ${{ matrix.shard }}',
      'bun scripts/check-rosetta.mjs directions --parallel',
      'bun scripts/rosetta-catalog.mjs check',
      '- name: Plan verification shards',
      "ROSETTA_SHARD_COUNT: '64'",
    ]);
    expectOrdered(native, [
      "- name: Build the shared Rosetta Code translator\n        if: matrix.target-group == 'other'",
      'cargo build --locked --bin universal-translator',
      '- name: Verify native machine string length',
      '- name: Upload the Rosetta Code translator',
      "if: matrix.target-group == 'other' && needs.rosetta-inventory.outputs.shards != ''",
      'name: rosetta-translator',
      'if-no-files-found: error',
    ]);
    expectOrdered(conformance, [
      'fail-fast: false',
      'fromJSON(needs.rosetta-inventory.outputs.shards)',
      '- name: Download the Rosetta Code translator',
      'name: rosetta-translator',
      './.github/actions/setup-native-toolchains',
      '- name: Extract the pinned Rosetta Code runtimes',
      'bash experiments/issue-57-session/install-legacy-runtimes.sh',
      'ROSETTA_SHARD: ${{ matrix.shard }}',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun scripts/check-rosetta.mjs verify target/debug/universal-translator "$ROSETTA_SHARD"',
    ]);

    context.needs.lint.result = 'failure';
    expect(evaluateWorkflowIf(condition, context)).toBe(false);
    context.needs.lint.result = 'success';
    context.needs['rosetta-inventory'].result = 'failure';
    expect(evaluateWorkflowIf(condition, context)).toBe(false);
    context.needs['detect-changes'].outputs['native-changed'] = 'true';
    expect(evaluateWorkflowIf(condition, context)).toBe(true);
    context.needs['detect-changes'].outputs['native-changed'] = 'false';
    context.needs['native-translation'].result = 'skipped';
    expect(evaluateWorkflowIf(shardCondition, context)).toBe(false);

    context.needs['rosetta-inventory'].result = 'success';
    context.needs['native-translation'].result = 'failure';
    expect(evaluateWorkflowIf(shardCondition, context)).toBe(false);

    context.github.event.action = 'ready_for_review';
    context.needs['rosetta-inventory'].result = 'failure';
    expect(evaluateWorkflowIf(condition, context)).toBe(true);
    context.needs['native-translation'].result = 'success';
    expect(evaluateWorkflowIf(shardCondition, context)).toBe(true);
    context.needs['rosetta-inventory'].outputs.shards = '';
    expect(evaluateWorkflowIf(shardCondition, context)).toBe(false);
  });
});

function getManualReleaseContext({
  releaseMode,
  lintResult = 'success',
  testResult = 'success',
  translationResult = 'success',
  crossLanguageResult = 'success',
  nativeTranslationResult = 'success',
  rosettaInventoryResult = 'success',
  rosettaConformanceResult = 'success',
  cancelled = false,
}) {
  const context = createTestJobContext({
    eventName: 'workflow_dispatch',
    releaseMode,
    result: 'skipped',
  });

  context.cancelled = cancelled;
  context.needs['detect-changes'].result = 'skipped';
  context.needs.lint.result = lintResult;
  context.needs.test = { result: testResult };
  context.needs['language-parity'] = { result: 'success' };
  context.needs.translation = { result: translationResult };
  context.needs['priority-inputs'] = { result: 'success' };
  context.needs['cross-language'] = { result: crossLanguageResult };
  context.needs['native-translation'] = { result: nativeTranslationResult };
  context.needs['rosetta-inventory'] = {
    result: rosettaInventoryResult,
    outputs: {},
  };
  context.needs['rosetta-conformance'] = { result: rosettaConformanceResult };
  return context;
}

it('requires positive conformance evidence in both release paths', () => {
  const workflow = readWorkflow('.github/workflows/release.yml');
  for (const job of ['release', 'instant-release']) {
    const condition = getMultilineIfExpression(getJobBlock(workflow, job));
    const context = getManualReleaseContext({
      releaseMode: 'instant',
      rosettaConformanceResult: 'skipped',
    });
    if (job === 'release') {
      context.github.ref = 'refs/heads/main';
      context.github.event_name = 'push';
      context.needs['detect-changes'].outputs['should-release'] = 'true';
    }
    expect(evaluateWorkflowIf(condition, context)).toBe(false);
    context.needs['rosetta-conformance'].result = 'success';
    expect(evaluateWorkflowIf(condition, context)).toBe(true);
    for (const gate of [
      'language-parity',
      'rosetta-inventory',
      'rosetta-conformance',
      'native-translation',
      'priority-inputs',
      'cross-language',
    ]) {
      const previous = context.needs[gate].result;
      for (const result of ['failure', 'cancelled', 'skipped']) {
        context.needs[gate].result = result;
        expect(evaluateWorkflowIf(condition, context)).toBe(false);
      }
      context.needs[gate].result = previous;
    }
  }
});

describe('manual release quality gates', () => {
  it('runs native checks in manual checks mode even when the inventory fails', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const condition = getMultilineIfExpression(
      getJobBlock(workflow, 'native-translation')
    );
    const context = getManualReleaseContext({
      releaseMode: 'checks',
      rosettaInventoryResult: 'failure',
    });

    expect(evaluateWorkflowIf(condition, context)).toBe(true);
    context.needs['detect-changes'].result = 'failure';
    expect(evaluateWorkflowIf(condition, context)).toBe(false);
    expect(
      evaluateWorkflowIf(
        condition,
        getManualReleaseContext({ releaseMode: 'docs' })
      )
    ).toBe(false);
  });

  it('fetches the document checker and every required file in the small checkout', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const job = getJobBlock(workflow, 'validate-docs');
    const script = 'scripts/check-required-docs.sh';
    const rows = execFileSync('bash', [script, '--list'], { encoding: 'utf8' })
      .trim()
      .split('\n');
    const paths = new Set([script, ...rows.map((row) => row.split('\t')[0])]);
    expect(job).toContain('sparse-checkout-cone-mode: false');
    const checkout = job.match(
      /sparse-checkout: \|\n((?: +\/[^\n]+\n)+)/u
    )?.[1];
    expect(checkout?.trim().split(/\s+/u).sort()).toEqual(
      [...paths].map((path) => `/${path}`).sort()
    );
  });

  it('checks document sections and file limits in docs mode', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const context = createTestJobContext({
      eventName: 'workflow_dispatch',
      releaseMode: 'docs',
    });

    for (const jobName of ['check-file-line-limits', 'validate-docs', 'test']) {
      const condition = getMultilineIfExpression(
        getJobBlock(workflow, jobName)
      );
      expect(evaluateWorkflowIf(condition, context)).toBe(jobName !== 'test');
    }
  });

  it('runs lint and tests before an instant manual release', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const lintJob = getJobBlock(workflow, 'lint');
    const testJob = getJobBlock(workflow, 'test');
    const translationJob = getJobBlock(workflow, 'translation');
    const nativeTranslationJob = getJobBlock(workflow, 'native-translation');
    const instantReleaseJob = getJobBlock(workflow, 'instant-release');
    const context = getManualReleaseContext({ releaseMode: 'instant' });

    expect(evaluateWorkflowIf(getMultilineIfExpression(lintJob), context)).toBe(
      true
    );
    expect(evaluateWorkflowIf(getMultilineIfExpression(testJob), context)).toBe(
      true
    );
    expect(
      evaluateWorkflowIf(getMultilineIfExpression(translationJob), context)
    ).toBe(true);
    expect(
      evaluateWorkflowIf(
        getMultilineIfExpression(nativeTranslationJob),
        context
      )
    ).toBe(true);
    expect(instantReleaseJob).toContain('needs: *publish-checks');
    expect(
      evaluateWorkflowIf(getMultilineIfExpression(instantReleaseJob), context)
    ).toBe(true);
  });

  it('blocks an instant manual release after a quality gate fails', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const condition = getMultilineIfExpression(
      getJobBlock(workflow, 'instant-release')
    );

    const failures = [
      { lintResult: 'failure' },
      { testResult: 'failure' },
      { translationResult: 'failure' },
      ...['failure', 'cancelled', 'skipped'].map((crossLanguageResult) => ({
        crossLanguageResult,
      })),
      { nativeTranslationResult: 'failure' },
      { rosettaInventoryResult: 'failure' },
      ...['failure', 'cancelled', 'skipped'].map(
        (rosettaConformanceResult) => ({
          rosettaConformanceResult,
        })
      ),
    ];
    for (const failedGate of failures) {
      expect(
        evaluateWorkflowIf(
          condition,
          getManualReleaseContext({ releaseMode: 'instant', ...failedGate })
        )
      ).toBe(false);
    }
  });

  it('waits for successful lint before creating a manual changeset PR', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const changesetPrJob = getJobBlock(workflow, 'changeset-pr');
    const condition = getMultilineIfExpression(changesetPrJob);

    expect(changesetPrJob).toContain('    needs: [lint]');
    expect(
      evaluateWorkflowIf(
        condition,
        getManualReleaseContext({ releaseMode: 'changeset-pr' })
      )
    ).toBe(true);
    expect(
      evaluateWorkflowIf(
        condition,
        getManualReleaseContext({
          releaseMode: 'changeset-pr',
          lintResult: 'failure',
        })
      )
    ).toBe(false);
  });

  for (const jobName of ['instant-release', 'changeset-pr']) {
    it(`does not run ${jobName} after cancellation`, () => {
      const workflow = readWorkflow('.github/workflows/release.yml');
      const condition = getMultilineIfExpression(
        getJobBlock(workflow, jobName)
      );
      const releaseMode =
        jobName === 'instant-release' ? 'instant' : 'changeset-pr';

      expect(
        evaluateWorkflowIf(
          condition,
          getManualReleaseContext({ releaseMode, cancelled: true })
        )
      ).toBe(false);
    });
  }
});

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
      'name: Execute the translated regex validator in every native target group',
      'env: *native-group',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun experiments/issue-89/regex-native.mjs --target-group="$NATIVE_TARGET_GROUP"',
      'PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"',
      'bun experiments/issue-57-session/verify-file-input-output.mjs',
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
    const job = getJobBlock(
      readWorkflow('.github/workflows/release.yml'),
      'native-translation'
    );
    const prefix =
      'ROSETTA_FILE_IO_GROUP=managed bash scripts/run-with-budget-warning.sh 300';
    const phases = job
      .split('\n')
      .filter((line) => line.includes(prefix))
      .map((line) => line.trim().split(' ').at(-1));
    expect(phases).toEqual(['pinned', 'independent']);
    expect(job).toContain(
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

describe('npm publish token bootstrap', () => {
  // The first publish of a brand-new package cannot use OIDC trusted publishing
  // (npm returns E404 because a trusted publisher can only be configured for an
  // existing package). Every Publish-to-npm step must therefore expose an
  // optional NODE_AUTH_TOKEN fallback sourced from secrets.NPM_TOKEN.
  for (const jobName of ['release', 'instant-release']) {
    it(`passes secrets.NPM_TOKEN as NODE_AUTH_TOKEN on the ${jobName} publish step`, () => {
      const workflow = readWorkflow('.github/workflows/release.yml');
      const job = getJobBlock(workflow, jobName);

      expect(job).toContain('node scripts/publish-to-npm.mjs');
      expect(job).toContain('NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}');
    });
  }
});

describe('npm user config cleanup', () => {
  for (const jobName of ['release', 'instant-release']) {
    it(`removes deprecated always-auth before npm commands in the ${jobName} job`, () => {
      const workflow = readWorkflow('.github/workflows/release.yml');
      const job = getJobBlock(workflow, jobName);

      expectOrdered(job, [
        'uses: actions/setup-node@v7',
        '- name: Remove deprecated npm auth config',
        '- name: Install dependencies',
      ]);
      expect(job).toContain('run: node scripts/sanitize-npm-userconfig.mjs');
    });
  }
});

it('smoke-tests the published version before creating either release', () => {
  const workflow = readWorkflow('.github/workflows/release.yml');
  expectOrdered(getJobBlock(workflow, 'release'), [
    '- name: Publish to npm',
    '- &smoke-package',
    'PACKAGE_VERSION: ${{ steps.publish.outputs.published_version }}',
    `SMOKE_TEST_CLI_ARGS: '["--version"]'`,
    'node scripts/smoke-test-package.mjs --package-version "$PACKAGE_VERSION"',
    '- &create-release',
    '- &format-release',
  ]);
  expectOrdered(getJobBlock(workflow, 'instant-release'), [
    '- name: Publish to npm',
    '- *smoke-package',
    '- *create-release',
    '- *format-release',
  ]);
});

describe('Pages delivery across skipped dependencies', () => {
  it('requires the uploaded build on main even when PR detection is skipped', () => {
    const workflow = readWorkflow('.github/workflows/example-app.yml');
    const deploy = getJobBlock(workflow, 'pages-deploy');
    expect(deploy).toContain(
      "!cancelled() && needs.web-build.result == 'success'"
    );
    expect(deploy).toContain(
      "github.event_name == 'push' && github.ref == 'refs/heads/main'"
    );
    expect(deploy).toContain('needs.web-build.outputs.digest');
    const gate = getJobBlock(workflow, 'pipeline-status');
    expect(gate).toContain('needs.pages-deploy.result');
    expect(gate).toContain('if [ "$DELIVERY" != success ]');
  });

  it('builds the tag in the publishing run for both release modes and gates delivery', () => {
    const workflow = readWorkflow('.github/workflows/release.yml');
    const build = getJobBlock(workflow, 'release-web');
    expect(build).toContain('!cancelled()');
    for (const job of ['release', 'instant-release']) {
      expect(build).toContain(`needs.${job}.outputs.published == 'true'`);
      expect(build).toContain(`needs.${job}.outputs.published_version`);
    }
    expect(build).toContain('refs/tags/v${{ env.RELEASE_VERSION }}');
    expect(build).toContain("GITHUB_PAGES: 'true'");
    expect(build).toContain('commit: ${{ steps.source.outputs.commit }}');
    const deploy = getJobBlock(workflow, 'release-pages');
    expectMainWriterConcurrency(deploy);
    expect(deploy).toContain(
      "!cancelled() && needs.release-web.result == 'success'"
    );
    for (const output of ['artifact', 'digest', 'version', 'commit']) {
      expect(deploy).toContain(`needs.release-web.outputs.${output}`);
    }
    expect(getJobBlock(workflow, 'pipeline-status')).toContain(
      'needs.release-pages.result'
    );
  });
});
