import { blankEnv } from './helpers/env.js';
import { describe, expect } from 'test-anywhere';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { itUnless, sandboxed } from './helpers/skip.js';

const scriptPath = fileURLToPath(
  new URL('../../scripts/detect-code-changes.mjs', import.meta.url)
);

function runGit(root, args) {
  const result = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(' ')} failed\nstdout:\n${result.stdout}\nstderr:\n${
        result.stderr
      }`
    );
  }
}

function commit(root, message) {
  runGit(root, ['add', '.']);
  runGit(root, ['commit', '-m', message]);
}

function createMergeCommitFixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'detect-code-changes-'));

  runGit(root, ['init', '-b', 'main']);
  runGit(root, ['config', 'user.email', 'ci@example.com']);
  runGit(root, ['config', 'user.name', 'CI Test']);

  writeFileSync(path.join(root, 'README.md'), '# Fixture\n');
  commit(root, 'Initial commit');

  runGit(root, ['checkout', '-b', 'feature']);
  mkdirSync(path.join(root, 'src'), { recursive: true });
  writeFileSync(
    path.join(root, 'src', 'index.mjs'),
    'export const value = 1;\n'
  );
  commit(root, 'Add source change');

  mkdirSync(path.join(root, 'docs'), { recursive: true });
  writeFileSync(path.join(root, 'docs', 'notes.md'), '# Notes\n');
  commit(root, 'Add docs change');

  runGit(root, ['checkout', 'main']);
  runGit(root, ['merge', '--no-ff', 'feature', '-m', 'Merge feature']);

  return root;
}

function createChangeFixture(filePath, eventName, options = {}) {
  const { packageRoot = '.' } = options;
  const root = mkdtempSync(path.join(tmpdir(), 'detect-code-changes-'));

  runGit(root, ['init', '-b', 'main']);
  runGit(root, ['config', 'user.email', 'ci@example.com']);
  runGit(root, ['config', 'user.name', 'CI Test']);

  writeFileSync(path.join(root, 'README.md'), '# Fixture\n');
  mkdirSync(path.join(root, packageRoot), { recursive: true });
  writeFileSync(
    path.join(root, packageRoot, 'package.json'),
    '{ "name": "fixture" }\n'
  );
  commit(root, 'Initial commit');

  if (eventName === 'pull_request') {
    runGit(root, ['checkout', '-b', 'feature']);
  }

  mkdirSync(path.dirname(path.join(root, filePath)), { recursive: true });
  // Bun reads bunfig.toml from its working directory, so it must parse.
  const content = filePath.endsWith('.toml')
    ? '# Fixture change\n'
    : 'export const ignored = true;\n';
  writeFileSync(path.join(root, filePath), content);
  commit(root, 'Add excluded file');

  if (eventName === 'pull_request') {
    runGit(root, ['checkout', 'main']);
    runGit(root, ['merge', '--no-ff', 'feature', '-m', 'Synthetic PR merge']);
  }

  return root;
}

function runDetectCodeChanges(root, eventName) {
  const outputFile = path.join(root, 'github-output.txt');
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...blankEnv(process.env, (key) => /^(GITHUB_|CI$|JS_ROOT$)/.test(key)),
      GITHUB_EVENT_NAME: eventName,
      GITHUB_OUTPUT: outputFile,
    },
  });

  return {
    outputs: readFileSync(outputFile, 'utf8'),
    result,
  };
}

describe('detect-code-changes CLI', () => {
  itUnless(sandboxed)(
    'detects code introduced by a real merge commit pushed to main',
    () => {
      const root = createMergeCommitFixture();

      try {
        const { outputs, result } = runDetectCodeChanges(root, 'push');

        expect(result.status).toBe(0);
        expect(outputs).toContain('js-changed=true\n');
        expect(outputs).toContain('docs-changed=true\n');
        expect(outputs).toContain('any-code-changed=true\n');
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    }
  );

  itUnless(sandboxed)('checks all commits in the synthetic PR merge', () => {
    const root = createMergeCommitFixture();

    try {
      const { outputs, result } = runDetectCodeChanges(root, 'pull_request');

      expect(result.status).toBe(0);
      expect(outputs).toContain('js-changed=true\n');
      expect(outputs).toContain('docs-changed=true\n');
      expect(outputs).toContain('any-code-changed=true\n');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });

  for (const eventName of ['pull_request', 'push']) {
    for (const filePath of [
      'dev/log/repro.js',
      'docs/case-studies/issue-113/repro.md',
    ]) {
      itUnless(sandboxed)(`ignores ${filePath} changes on ${eventName}`, () => {
        const root = createChangeFixture(filePath, eventName);

        try {
          const { outputs, result } = runDetectCodeChanges(root, eventName);

          expect(result.status).toBe(0);
          expect(outputs).toContain('js-changed=false\n');
          expect(outputs).toContain('docs-changed=false\n');
          expect(outputs).toContain('any-code-changed=false\n');
          expect(outputs).not.toContain('mjs-changed=');
          expect(outputs).not.toContain('package-changed=');
          expect(outputs).not.toContain('workflow-changed=');
        } finally {
          rmSync(root, { force: true, recursive: true });
        }
      });
    }
  }

  for (const [filePath, expectedOutput] of [
    ['src/relevant.mjs', 'js-changed=true\n'],
    ['docs/relevant.md', 'docs-changed=true\n'],
    ['data/profiles.lino', 'any-code-changed=true\n'],
    ['examples/translation/verify-corpus.py', 'any-code-changed=true\n'],
    [
      'docs/case-studies/issue-1/data/corpus-coverage.lino',
      'any-code-changed=true\n',
    ],
  ]) {
    itUnless(sandboxed)(
      `keeps detecting non-ignored ${filePath} changes`,
      () => {
        const root = createChangeFixture(filePath, 'push');

        try {
          const { outputs, result } = runDetectCodeChanges(root, 'push');

          expect(result.status).toBe(0);
          expect(outputs).toContain(expectedOutput);
        } finally {
          rmSync(root, { force: true, recursive: true });
        }
      }
    );
  }

  // git prints repository-root-relative paths, so in the multi-language
  // layout (package.json in js/) the package-relative ignore list matches
  // only after the js/ prefix has been stripped.
  for (const eventName of ['pull_request', 'push']) {
    for (const filePath of [
      'js/.changeset/tidy-cats-shine.md',
      'js/dev/log/repro.js',
      'js/docs/case-studies/issue-141/repro.md',
    ]) {
      itUnless(sandboxed)(
        `ignores ${filePath} changes on ${eventName} in the multi-language layout`,
        () => {
          const root = createChangeFixture(filePath, eventName, {
            packageRoot: 'js',
          });

          try {
            const { outputs, result } = runDetectCodeChanges(root, eventName);

            expect(result.status).toBe(0);
            expect(outputs).toContain('js-changed=false\n');
            expect(outputs).toContain('docs-changed=false\n');
            expect(outputs).toContain('any-code-changed=false\n');
          } finally {
            rmSync(root, { force: true, recursive: true });
          }
        }
      );
    }
  }

  for (const [filePath, expectedOutputs] of [
    ['js/src/relevant.mjs', ['js-changed=true\n', 'any-code-changed=true\n']],
    ['js/docs/relevant.md', ['docs-changed=true\n']],
    ['.github/workflows/ci.yml', ['any-code-changed=true\n']],
  ]) {
    itUnless(sandboxed)(
      `keeps detecting ${filePath} changes in the multi-language layout`,
      () => {
        const root = createChangeFixture(filePath, 'push', {
          packageRoot: 'js',
        });

        try {
          const { outputs, result } = runDetectCodeChanges(root, 'push');

          expect(result.status).toBe(0);
          for (const expected of expectedOutputs) {
            expect(outputs).toContain(expected);
          }
        } finally {
          rmSync(root, { force: true, recursive: true });
        }
      }
    );
  }

  itUnless(sandboxed)(
    'ignores changes belonging to another language package',
    () => {
      const root = createChangeFixture('rust/Cargo.toml', 'push', {
        packageRoot: 'js',
      });

      try {
        const { outputs, result } = runDetectCodeChanges(root, 'push');

        expect(result.status).toBe(0);
        expect(outputs).toContain('js-changed=false\n');
        expect(outputs).toContain('any-code-changed=false\n');
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    }
  );
});

describe('detect-code-changes file types', () => {
  // The pipeline runs shell scripts, publishes type declarations and builds
  // the Dockerfile, so a change to any of them must run the checks.
  for (const eventName of ['pull_request', 'push']) {
    for (const filePath of [
      'scripts/check-pages.sh',
      'src/index.d.ts',
      'Dockerfile',
      'bunfig.toml',
      'tests/fixtures/pages-stub/gh',
    ]) {
      itUnless(sandboxed)(`counts ${filePath} as code on ${eventName}`, () => {
        const root = createChangeFixture(filePath, eventName);

        try {
          const { outputs, result } = runDetectCodeChanges(root, eventName);

          expect(result.status).toBe(0);
          expect(outputs).toContain('any-code-changed=true\n');
        } finally {
          rmSync(root, { force: true, recursive: true });
        }
      });
    }
  }

  itUnless(sandboxed)('does not count a .gitkeep placeholder as code', () => {
    const root = createChangeFixture('assets/.gitkeep', 'push');

    try {
      const { outputs, result } = runDetectCodeChanges(root, 'push');

      expect(result.status).toBe(0);
      expect(outputs).toContain('any-code-changed=false\n');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
});

// A pull request can carry several commits, and a superseded run may never
// have tested the previous head. These fixtures exercise the push-range
// logic against a stub of the Actions API bound to GITHUB_API_URL, driving
// the real script - offline, no mocking of the code under test.
function createMultiCommitFixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'detect-code-changes-push-'));

  runGit(root, ['init', '-b', 'main']);
  runGit(root, ['config', 'user.email', 'ci@example.com']);
  runGit(root, ['config', 'user.name', 'CI Test']);

  writeFileSync(path.join(root, 'package.json'), '{ "name": "fixture" }\n');
  commit(root, 'Initial commit');
  const baseSha = spawnGit(root, ['rev-parse', 'HEAD']);

  runGit(root, ['checkout', '-b', 'feature']);
  mkdirSync(path.join(root, 'src'), { recursive: true });
  writeFileSync(path.join(root, 'src', 'feature.mjs'), 'export const x = 1;\n');
  commit(root, 'Add code change');
  const codeSha = spawnGit(root, ['rev-parse', 'HEAD']);

  mkdirSync(path.join(root, 'docs'), { recursive: true });
  writeFileSync(path.join(root, 'docs', 'notes.md'), '# Notes\n');
  commit(root, 'Add docs change');
  const headSha = spawnGit(root, ['rev-parse', 'HEAD']);

  runGit(root, ['checkout', 'main']);
  runGit(root, ['merge', '--no-ff', 'feature', '-m', 'Merge pull request']);

  return { root, baseSha, codeSha, headSha };
}

function spawnGit(root, args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return result.stdout.trim();
}

function startStubApi(responder) {
  return new Promise((resolve) => {
    const requests = [];
    const server = createServer((req, res) => {
      req.on('end', () => {
        requests.push(req.url);
        responder(req, res);
      });
      req.resume();
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, requests });
    });
  });
}

async function runDetector(root, extraEnv) {
  const outputFile = path.join(root, 'github-output.txt');

  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [scriptPath],
      {
        cwd: root,
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: 'pull_request',
          GITHUB_OUTPUT: outputFile,
          ...extraEnv,
        },
      },
      (error) => {
        if (error) {
          reject(error);
        }
      }
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('close', (status) => {
      resolve({
        status,
        stdout,
        stderr,
        outputs: readFileSync(outputFile, 'utf8'),
      });
    });
  });
}

function pushRangeEnv(beforeSha, afterSha, port) {
  return {
    GITHUB_EVENT_NAME: 'push',
    GITHUB_REF_NAME: 'main',
    GITHUB_API_URL: `http://127.0.0.1:${port}`,
    GITHUB_REPOSITORY: 'owner/repo',
    GITHUB_WORKFLOW_REF:
      'owner/repo/.github/workflows/release.yml@refs/heads/main',
    GITHUB_TOKEN: 'stub-token',
    GITHUB_BEFORE_SHA: beforeSha,
    GITHUB_AFTER_SHA: afterSha,
  };
}

itUnless(sandboxed)(
  'routes a code follow-up from the sparse merge without any remote access',
  async () => {
    const { root, baseSha, headSha } = createMultiCommitFixture();
    const checkout = path.join(root, 'checkout');
    try {
      runGit(root, ['config', 'uploadpack.allowFilter', 'true']);
      runGit(root, [
        'clone',
        '--no-local',
        '--filter=blob:none',
        '--no-checkout',
        '.',
        checkout,
      ]);
      runGit(checkout, [
        'sparse-checkout',
        'set',
        '--no-cone',
        '/package.json',
      ]);
      runGit(checkout, ['checkout', 'main']);
      runGit(checkout, ['remote', 'set-url', 'origin', './missing-origin']);
      const missing = spawnGit(checkout, [
        'rev-list',
        '--objects',
        '--missing=print',
        'HEAD',
      ]);
      expect(missing).toMatch(/^\?[0-9a-f]+$/mu);
      const trace = path.join(root, 'git.trace');
      const { status, outputs } = await runDetector(checkout, {
        GITHUB_EVENT_ACTION: 'synchronize',
        GITHUB_PR_NUMBER: '42',
        GITHUB_BASE_REF: 'main',
        GITHUB_BEFORE_SHA: baseSha,
        GITHUB_AFTER_SHA: headSha,
        GITHUB_TOKEN: '',
        GIT_TRACE: trace,
      });
      expect(status).toBe(0);
      const commands = readFileSync(trace, 'utf8');
      expect(commands).toContain('git merge-base --is-ancestor');
      expect(commands).not.toMatch(/git (?:fetch|ls-remote) /u);
      expect(outputs).toContain('inert-pr-follow-up=false\n');
      expect(outputs).toContain('js-changed=true\n');
      expect(outputs).toContain('docs-changed=true\n');
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  }
);

describe('detect-code-changes push ranges', () => {
  for (const [label, predecessor, statusCode, expectedCode] of [
    ['uses the entire push from a green predecessor', 'baseSha', 200, true],
    ['does not retest earlier green changes', 'codeSha', 200, false],
    [
      'recovers unvalidated earlier code from the last green ancestor',
      'baseSha',
      200,
      true,
    ],
    [
      'checks the entire tree if green-run lookup is unavailable',
      'baseSha',
      403,
      true,
    ],
  ]) {
    itUnless(sandboxed)(label, async () => {
      const fixture = createMultiCommitFixture();
      const lastGreen = fixture[predecessor];
      const { server, port, requests } = await startStubApi((_req, res) => {
        res.writeHead(statusCode, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            workflow_runs: [
              {
                head_branch: 'main',
                event: 'pull_request',
                conclusion: 'success',
                head_sha: fixture.codeSha,
              },
              {
                head_branch: 'main',
                event: 'push',
                conclusion: 'success',
                head_sha: lastGreen,
              },
            ],
          })
        );
      });
      const before = label.startsWith('uses the entire')
        ? fixture.baseSha
        : fixture.codeSha;
      try {
        const { status, outputs } = await runDetector(
          fixture.root,
          pushRangeEnv(before, fixture.headSha, port)
        );
        expect(status).toBe(0);
        expect(outputs).toContain(`js-changed=${expectedCode}\n`);
        expect(requests).toEqual([
          '/repos/owner/repo/actions/workflows/release.yml/runs?branch=main&event=push&status=success&per_page=30',
        ]);
      } finally {
        server.close();
        rmSync(fixture.root, { force: true, recursive: true });
      }
    });
  }
});

describe('inert pull request follow-ups', () => {
  for (const [label, action, proof, conclusion, expectedInert] of [
    [
      'trusts a green run on the same base',
      'synchronize',
      'same base',
      'success',
      true,
    ],
    [
      'checks after the base changes',
      'synchronize',
      'old base',
      'success',
      false,
    ],
    [
      'checks without a recorded base',
      'synchronize',
      'missing',
      'success',
      false,
    ],
    [
      'checks after the prior run fails',
      'synchronize',
      'same base',
      'failure',
      false,
    ],
    [
      'checks the ready revision',
      'ready_for_review',
      'same base',
      'success',
      false,
    ],
  ]) {
    itUnless(sandboxed)(label, async () => {
      const { root, baseSha, codeSha, headSha } = createMultiCommitFixture();
      runGit(root, ['update-ref', 'refs/heads/base', baseSha]);
      runGit(root, ['remote', 'add', 'origin', '.']);
      const { server, port, requests } = await startStubApi((req, res) => {
        res.writeHead(200, { 'content-type': 'application/json' });
        if (req.url.includes('/runs/123/jobs')) {
          const recordedBase = proof === 'same base' ? baseSha : codeSha;
          res.end(
            JSON.stringify({
              jobs: [
                {
                  name: 'Pipeline Status',
                  conclusion: 'success',
                  head_sha: codeSha,
                  steps: [
                    {
                      name: `Verified PR 42 base ${recordedBase}`,
                      conclusion: proof === 'missing' ? 'skipped' : 'success',
                    },
                  ],
                },
              ],
            })
          );
          return;
        }
        res.end(
          JSON.stringify({
            workflow_runs: [
              {
                id: 123,
                event: 'pull_request',
                conclusion,
                head_sha: codeSha,
                pull_requests: [
                  {
                    number: 42,
                    // This association is refreshed after the original run.
                    head: { sha: headSha },
                    base: { sha: baseSha },
                  },
                ],
              },
            ],
          })
        );
      });
      try {
        const { status, outputs } = await runDetector(root, {
          ...pushRangeEnv(codeSha, headSha, port),
          GITHUB_EVENT_NAME: 'pull_request',
          GITHUB_EVENT_ACTION: action,
          GITHUB_BASE_REF: 'base',
          GITHUB_PR_NUMBER: '42',
        });
        expect(status).toBe(0);
        expect(outputs).toContain(`inert-pr-follow-up=${expectedInert}\n`);
        expect(outputs).toContain(`bun-changed=${!expectedInert}\n`);
        const expectedRequests = conclusion === 'success' ? 2 : 1;
        expect(requests.length).toBe(
          action === 'synchronize' ? expectedRequests : 0
        );
      } finally {
        server.close();
        rmSync(root, { force: true, recursive: true });
      }
    });
  }
});

describe('suite selection', () => {
  for (const [file, enabled] of [
    ['LICENSE', []],
    ['docs/guide.md', []],
    ['docs/case-studies/issue-59/data/repro.mjs', []],
    ['js/tests/suite.test.js', ['bun']],
    ['js/tests/fixtures/lychee-report.md', ['bun']],
    ['dev/log/issues/56/pulls/68/main.rs', ['bun']],
    ['dev/log/issues/56/pulls/68/notes.rs', []],
    ['dev/log/issues/104/pulls/105/history/threads.jsonl.gz', ['bun']],
    ['dev/log/issues/99/pulls/102/history/merges.jsonl', ['bun', 'rust']],
    ['docs/REQUIREMENTS.md', ['rust']],
    ['docs/requirements-archive/UT-1.1.md', ['rust']],
    ['dev/log/issues/89/pulls/91/issues.jsonl.gz', ['rust']],
    ['dev/log/issues/89/pulls/91/issues-comments.jsonl.gz', ['rust']],
    ['dev/log/issues/89/pulls/91/issue-89.json', ['rust']],
    ['dev/log/issues/89/pulls/91/issues-98-comments.json', ['rust']],
    ['docs/case-studies/issue-57/data/task-catalog.jsonl', ['bun']],
    ['docs/case-studies/issue-57/data/date/published.jsonl.gz', ['bun']],
    ['docs/case-studies/issue-57/data/date/unpaired.jsonl.gz', ['bun']],
    ['deno.json', ['bun']],
    ['deno.lock', ['bun']],
    ['examples/universal-app/src/app.js', ['bun']],
    ['rust/src/lib.rs', ['rust']],
    ['docs/case-studies/issue-8/requirements.lino', ['rust']],
    ['Dockerfile', ['docker']],
    ['examples/programs/hello.lino', ['bun', 'rust', 'native']],
    ['data/profiles.lino', ['bun', 'rust', 'native', 'docker']],
  ]) {
    itUnless(sandboxed)(`routes ${file} to the suites that read it`, () => {
      const root = createChangeFixture(file, 'pull_request');
      try {
        const { outputs, result } = runDetectCodeChanges(root, 'pull_request');
        expect(result.status).toBe(0);
        for (const suite of ['bun', 'rust', 'native', 'docker']) {
          expect(outputs).toContain(
            `${suite}-changed=${enabled.includes(suite)}\n`
          );
        }
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    });
  }

  itUnless(sandboxed)(
    'counts the removed source when a file moves to Markdown',
    () => {
      const root = createChangeFixture('src/demo.js', 'push');
      try {
        runGit(root, ['mv', 'src/demo.js', 'demo.md']);
        commit(root, 'Move source out of source tree');
        const { outputs, result } = runDetectCodeChanges(root, 'push');
        expect(result.status).toBe(0);
        expect(outputs).toContain('bun-changed=true\n');
        expect(outputs).toContain('docker-changed=true\n');
      } finally {
        rmSync(root, { force: true, recursive: true });
      }
    }
  );
});

describe('example and experiment syntax triggers', () => {
  for (const eventName of ['pull_request', 'push']) {
    for (const packageRoot of ['.', 'js']) {
      for (const file of [
        'examples/demo.js',
        'examples/demo.mjs',
        'examples/nested/demo.cjs',
        'experiments/repro.mjs',
      ]) {
        itUnless(sandboxed)(
          `syntax checks ${file} on ${eventName} in ${packageRoot}`,
          () => {
            const filePath =
              packageRoot === '.' ? file : `${packageRoot}/${file}`;
            const root = createChangeFixture(filePath, eventName, {
              packageRoot,
            });
            try {
              const { outputs, result } = runDetectCodeChanges(root, eventName);
              expect(result.status).toBe(0);
              expect(outputs).toContain('js-changed=true\n');
              expect(outputs).toContain('docs-changed=false\n');
              expect(outputs).toContain('any-code-changed=true\n');
            } finally {
              rmSync(root, { force: true, recursive: true });
            }
          }
        );
      }
    }
  }
});
