#!/usr/bin/env node

// Select suites using repository-relative paths and a complete Git diff.
// An unrecognized input takes the widest selection.

import { execFileSync, spawnSync } from 'child_process';
import { appendFileSync } from 'fs';

import { getJsRoot, parseJsRootConfig } from './js-paths.mjs';

const workflowPathPrefix = '.github/workflows/';
const docFixtures = new Set([
  'docs/case-studies/issue-1/data/corpus-coverage.lino',
  'docs/case-studies/issue-14/data/hello-world-collection/programs.json',
  'docs/case-studies/issue-14/hello-world-coverage.lino',
]);
const isDocFixture = (file) =>
  docFixtures.has(file) ||
  /^docs\/case-studies\/issue-(1|6|8|14)\/requirements\.lino$/.test(file);

/**
 * Path prefix of the JavaScript package relative to the repository root:
 * `js/` in a multi-language repository, `''` in a single-package one.
 *
 * `git diff --name-only` prints repository-root-relative paths, while the
 * ignore list is package-relative, so this prefix has to be stripped before
 * the two are compared.
 *
 * @returns {string} Prefix ending with `/`, or an empty string.
 */
function getPackagePathPrefix() {
  let jsRoot;
  try {
    jsRoot = getJsRoot({ jsRoot: parseJsRootConfig() });
  } catch {
    // No package.json anywhere: treat the repository root as the package root.
    return '';
  }
  return !jsRoot || jsRoot === '.' ? '' : `${jsRoot.replace(/\/+$/, '')}/`;
}

/**
 * Re-express repository-root-relative paths as package-relative ones.
 *
 * Files belonging to another language's package (`rust/Cargo.toml`) are
 * dropped, since they are not JavaScript code changes. Workflow files are
 * genuinely repository-root-relative and are kept as they are.
 *
 * @param {string[]} changedFiles Repository-root-relative paths.
 * @param {string} prefix Package prefix from {@link getPackagePathPrefix}.
 * @returns {string[]} Package-relative paths plus root-level workflow files.
 */
function toPackagePaths(changedFiles, prefix) {
  if (!prefix) {
    return changedFiles;
  }

  return changedFiles
    .filter(
      (file) => file.startsWith(prefix) || file.startsWith(workflowPathPrefix)
    )
    .map((file) =>
      file.startsWith(prefix) ? file.slice(prefix.length) : file
    );
}

function execGit(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf-8' });
  } catch (error) {
    console.error(`Error executing command: git ${args.join(' ')}`);
    console.error(error.message);
    throw error;
  }
}

function diffFiles(base, head) {
  console.log(`Comparing ${base} to ${head}`);
  setOutput('compare-base', execGit(['rev-parse', base]).trim());
  return execGit(['diff', '--name-only', '--no-renames', '-z', base, head])
    .split('\0')
    .filter(Boolean);
}

function setOutput(name, value) {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile) {
    appendFileSync(outputFile, `${name}=${value}\n`);
  }
  console.log(`${name}=${value}`);
}

function resolveCommit(ref) {
  try {
    return execFileSync('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

function getWorkflowFile() {
  // GITHUB_WORKFLOW_REF looks like
  // owner/repo/.github/workflows/release.yml@refs/pull/1/merge
  const workflowRef = process.env.GITHUB_WORKFLOW_REF ?? '';
  const marker = '.github/workflows/';
  const markerIndex = workflowRef.indexOf(marker);

  if (markerIndex === -1) {
    return null;
  }
  const file = workflowRef
    .slice(markerIndex + marker.length)
    .split('@')[0]
    .trim();
  return file || null;
}

async function successfulPushes() {
  const workflow = getWorkflowFile();
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!workflow || !repository || !token) {
    return [];
  }
  const api = process.env.GITHUB_API_URL ?? 'https://api.github.com';
  const branch = process.env.GITHUB_REF_NAME ?? 'main';
  const url = `${api}/repos/${repository}/actions/workflows/${workflow}/runs`;
  const query = new URLSearchParams({
    branch,
    event: 'push',
    status: 'success',
    per_page: '30',
  });
  try {
    const response = await fetch(`${url}?${query}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.log(`Successful push lookup returned HTTP ${response.status}.`);
      return [];
    }
    const { workflow_runs: runs } = await response.json();
    return runs.filter(
      (run) =>
        run.head_branch === branch &&
        run.event === 'push' &&
        run.conclusion === 'success' &&
        /^[a-f0-9]{40}$/.test(run.head_sha)
    );
  } catch (error) {
    console.log(`Successful push lookup failed: ${error.message}`);
    return [];
  }
}

async function getChangedFiles() {
  if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
    // Compare the actual merge result with its first parent. A previous PR
    // workflow can be green with its heavy jobs skipped, and it may have run
    // against a different base. Every revision must cover its own inputs.
    return diffFiles('HEAD^1', 'HEAD');
  }

  const before = process.env.GITHUB_BEFORE_SHA;
  const after = process.env.GITHUB_AFTER_SHA || 'HEAD';
  if (!before) {
    return resolveCommit('HEAD^1')
      ? diffFiles('HEAD^1', after)
      : execGit(['ls-tree', '--name-only', '-r', '-z', after])
          .split('\0')
          .filter(Boolean);
  }

  if (
    !resolveCommit(before) ||
    spawnSync('git', ['merge-base', '--is-ancestor', before, after]).status !==
      0
  ) {
    // New branch, force push or missing history. Check all known inputs.
    console.log(
      'The push predecessor is unavailable; checking the entire tree.'
    );
    return execGit(['ls-tree', '--name-only', '-r', '-z', after])
      .split('\0')
      .filter(Boolean);
  }

  const green = new Set((await successfulPushes()).map((run) => run.head_sha));
  if (green.has(before)) {
    return diffFiles(before, after);
  }
  const greenAncestor =
    green.size &&
    execGit(['rev-list', '--first-parent', before])
      .split('\n')
      .find((sha) => green.has(sha));
  if (greenAncestor) {
    return diffFiles(greenAncestor, after);
  }

  console.log('No verified predecessor was found; checking the entire tree.');
  return execGit(['ls-tree', '--name-only', '-r', '-z', after])
    .split('\0')
    .filter(Boolean);
}

const allSuites = ['bun', 'rust', 'native', 'docker'];
const coveragePolicy =
  /^\.(jscpd\.json|prettier(?:rc|ignore)|secretlintrc\.json)$/;

function suitesFor(file) {
  if (isDocFixture(file)) {
    return ['rust'];
  }
  if (file === 'js/tests/fixtures/lychee-report.md') {
    return ['bun'];
  }
  if (
    file.endsWith('.md') ||
    file.endsWith('/.gitkeep') ||
    /^(?:docs|dev\/log|\.changeset)\//.test(file) ||
    /^(?:\.gitkeep|LICENSE|deno\.(?:json|lock)|\.lycheeignore|\.gitignore)$/.test(
      file
    )
  ) {
    return [];
  }
  if (/^(?:rust\/|Cargo\.(?:toml|lock)$)/.test(file)) {
    return ['rust'];
  }
  if (/^(?:js\/tests\/|examples\/universal-app\/|bunfig\.toml$)/.test(file)) {
    return ['bun'];
  }
  if (/^(?:Dockerfile$|\.dockerignore$)/.test(file)) {
    return ['docker'];
  }
  if (/^(?:examples\/|experiments\/)/.test(file)) {
    // These trees supply committed fixtures used by both implementations
    // and by the native program verifiers.
    return ['bun', 'rust', 'native'];
  }
  if (
    coveragePolicy.test(file) ||
    /^(?:eslint-rules\/|eslint\.config\.js$)/.test(file)
  ) {
    return ['lint'];
  }
  return allSuites;
}

async function detectChanges() {
  const changedFiles = await getChangedFiles();
  const packageFiles = toPackagePaths(changedFiles, getPackagePathPrefix());
  const suites = new Set(packageFiles.flatMap(suitesFor));
  const codeChanged = suites.size > 0;
  if (process.env.CI_CHANGE_DEBUG === '1') {
    for (const file of packageFiles) {
      console.log(
        `${JSON.stringify(file)} => ${suitesFor(file).join(', ') || 'none'}`
      );
    }
  }
  setOutput(
    'js-changed',
    packageFiles.some(
      (file) => suitesFor(file).length && /\.(mjs|cjs|js)$/.test(file)
    )
  );
  setOutput(
    'docs-changed',
    packageFiles.some(
      (file) =>
        file.endsWith('.md') &&
        !/^(?:docs\/case-studies|dev\/log|\.changeset)\//.test(file)
    )
  );
  setOutput('any-code-changed', codeChanged);
  for (const suite of allSuites) {
    setOutput(`${suite}-changed`, suites.has(suite));
  }
  setOutput(
    'package-metadata-changed',
    packageFiles.some((file) =>
      /^(?:package\.json|scripts\/check-version\.mjs|\.github\/workflows\/release\.yml)$/.test(
        file
      )
    )
  );
  setOutput(
    'release-metadata-changed',
    packageFiles.some(
      (file) =>
        file.startsWith('.changeset/') && file !== '.changeset/README.md'
    )
  );
  // An audit's external inputs are checked by Security's schedule. On a
  // commit, only lock/manifest changes or changes to its own tooling matter.
  const codeqlTooling = packageFiles.some((file) =>
    /^(?:\.github\/(?:codeql\/|workflows\/security\.yml$)|scripts\/(?:check-codeql-results\.mjs|detect-code-changes\.mjs|js-paths\.mjs)$)/.test(
      file
    )
  );
  const codeqlLanguages = [];
  if (
    codeqlTooling ||
    packageFiles.some(
      (file) =>
        /(?:\.(?:[cm]?js|tsx?|jsx)$|(?:^|\/)package(?:-lock)?\.json$)/.test(
          file
        ) && !/^(?:experiments|examples\/programs|docs|dev\/log)\//.test(file)
    )
  ) {
    codeqlLanguages.push('javascript-typescript');
  }
  if (
    codeqlTooling ||
    packageFiles.some((file) =>
      /^\.github\/(?:workflows|actions)\/.*\.ya?ml$/.test(file)
    )
  ) {
    codeqlLanguages.push('actions');
  }
  setOutput('codeql-languages', JSON.stringify(codeqlLanguages));
  const securityTooling = packageFiles.some((file) =>
    /^(?:\.github\/(?:codeql\/|workflows\/security\.yml$)|scripts\/(?:detect-code-changes\.mjs|js-paths\.mjs|check-codeql-results\.mjs|check-deprecated-packages\.mjs|npm-audit-report\.mjs|run-with-budget-warning\.sh))/.test(
      file
    )
  );
  const auditDirectories = ['.', 'examples/universal-app'].filter(
    (directory) => {
      const prefix = directory === '.' ? '' : `${directory}/`;
      return (
        securityTooling ||
        ['package.json', 'package-lock.json'].some((name) =>
          packageFiles.includes(prefix + name)
        )
      );
    }
  );
  setOutput('audit-directories', JSON.stringify(auditDirectories));
  setOutput(
    'rust-lock-changed',
    securityTooling || packageFiles.includes('Cargo.lock')
  );
  setOutput(
    'dependency-changed',
    securityTooling ||
      packageFiles.some((file) =>
        /(?:^|\/)(?:package(?:-lock)?\.json|Cargo\.(?:toml|lock)|deno\.lock)$/.test(
          file
        )
      )
  );
}

// Run the detection
detectChanges().catch((error) => {
  console.error(error?.message ?? error);
  process.exit(1);
});
