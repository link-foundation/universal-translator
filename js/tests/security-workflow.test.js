import { describe, it, expect } from 'test-anywhere';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const workflowPath = '.github/workflows/security.yml';
const workflow = existsSync(workflowPath)
  ? readFileSync(workflowPath, 'utf8').replaceAll('\r\n', '\n')
  : '';

function getJobBlock(jobName) {
  const lines = workflow.split('\n');
  const start = lines.findIndex((line) => line === `  ${jobName}:`);

  if (start === -1) {
    return '';
  }

  const end = lines.findIndex(
    (line, index) => index > start && /^ {2}[a-zA-Z0-9_-]+:\s*$/.test(line)
  );

  return lines.slice(start, end === -1 ? lines.length : end).join('\n');
}

function listPackageLocks(directory = '.') {
  const locks = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') {
      continue;
    }

    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      locks.push(...listPackageLocks(path));
    } else if (entry.name === 'package-lock.json') {
      locks.push(relative('.', path).replaceAll('\\', '/'));
    }
  }

  return locks.sort();
}

describe('security workflow', () => {
  it('runs on main pushes, pull requests, weekly schedules, and manual dispatches', () => {
    expect(existsSync(workflowPath)).toBe(true);
    expect(workflow).toContain('  push:\n    branches: [main]');
    expect(workflow).toContain('  pull_request:');
    expect(workflow).toContain("    - cron: '0 6 * * 1'");
    expect(workflow).toContain('  workflow_dispatch:');
  });

  it('analyzes JavaScript and GitHub Actions with CodeQL', () => {
    const codeql = getJobBlock('codeql');

    expect(codeql).toContain('    timeout-minutes: 30');
    expect(codeql).toContain('needs.detect-changes.outputs.codeql-languages');
    expect(codeql).toContain('["javascript-typescript","actions"]');
    expect(codeql).toContain('      actions: read');
    expect(codeql).toContain('      security-events: write');
    expect(codeql).toContain('uses: actions/checkout@v7');
    expect(codeql).toContain('uses: github/codeql-action/init@v4');
    expect(codeql).toContain('languages: ${{ matrix.language }}');
    expect(codeql).toContain(
      "trap-caching: ${{ github.event_name == 'pull_request' || (github.event_name == 'push' && github.run_attempt == '1') }}"
    );
    expect(codeql).toContain('uses: github/codeql-action/autobuild@v4');
    expect(codeql).toContain('uses: github/codeql-action/analyze@v4');
  });

  it('rejects high-severity dependency changes only on pull requests', () => {
    const dependencyReview = getJobBlock('dependency-review');

    expect(dependencyReview).toContain(
      "    if: github.event_name == 'pull_request'"
    );
    expect(dependencyReview).toContain('    timeout-minutes: 10');
    expect(dependencyReview).toContain(
      "needs.detect-changes.outputs.dependency-changed == 'true'"
    );
    expect(dependencyReview).toContain('      pull-requests: write');
    expect(dependencyReview).toContain(
      'uses: actions/dependency-review-action@v5'
    );
    expect(dependencyReview).toContain('          fail-on-severity: high');
    expect(dependencyReview).toContain(
      '          comment-summary-in-pr: on-failure'
    );
    // Scorecards stay in the summary; a low one is not a warning (template).
    expect(dependencyReview).toContain(
      '          show-openssf-scorecard: true'
    );
    expect(dependencyReview).toContain(
      '          warn-on-openssf-scorecard-level: 0'
    );
  });

  it('audits the Cargo lock after changes and on a schedule', () => {
    const audit = getJobBlock('rust-audit');
    expect(audit).toContain(
      "needs.detect-changes.outputs.rust-lock-changed == 'true'"
    );
    expect(audit).toContain("github.event_name == 'schedule'");
    expect(audit).toContain('cargo-audit@0.23.0');
    expect(audit).toContain('cargo audit --file Cargo.lock --deny yanked');
    expect(getJobBlock('pipeline-status')).toContain('      - rust-audit');
  });

  it('fails closed on high-severity advisories in every npm lock', () => {
    const audit = getJobBlock('npm-audit');
    const directories = audit.match(
      /fromJSON\(needs.detect-changes.outputs.audit-directories \|\| '([^']+)'\)/
    )?.[1];
    const auditedLocks = JSON.parse(directories)
      .map((directory) =>
        directory === '.'
          ? 'package-lock.json'
          : `${directory}/package-lock.json`
      )
      .sort();

    expect(auditedLocks).toEqual(listPackageLocks());
    expect(audit).toContain('    timeout-minutes: 10');
    expect(audit).toContain('uses: actions/setup-node@v7');
    expect(audit).toContain('node-version: 24');
    expect(audit).toContain('working-directory: ${{ matrix.directory }}');
    expect(audit).toContain('AUDIT_LEVEL: high');
    expect(audit).toContain(
      "AUDIT_FIXABLE_LEVEL: ${{ github.event_name == 'schedule' && 'moderate' || '' }}"
    );
    expect(audit).toContain('scripts/npm-audit-report.mjs');
    // A bare `npm audit --audit-level=high` passes moderate advisories
    // without a word, which hid the open minimatch and fast-uri alerts.
    expect(audit).not.toContain('run: npm audit');
  });

  it('asks the registry about deprecations in every npm lock', () => {
    const audit = getJobBlock('npm-audit');
    expect(audit).toContain('- name: Check live npm deprecations');
    expect(audit).toContain(
      "DEPRECATED_FAIL: ${{ github.event_name == 'schedule' && 'true' || 'false' }}"
    );
    expect(audit).toContain(
      'scripts/check-deprecated-packages.mjs" package-lock.json'
    );
  });
});

it('scans shipped examples and skips fixtures and archives in CodeQL', () => {
  expect(workflow).toContain('config-file: ./.github/codeql/codeql-config.yml');
  const config = readFileSync('.github/codeql/codeql-config.yml', 'utf8');
  const ignored = [...config.matchAll(/^ {2}- (\S+)$/gm)].map(
    ([, path]) => path
  );
  expect(ignored.sort()).toEqual([
    'dev/log',
    'docs/case-studies',
    'examples/programs',
    'experiments',
  ]);
});
