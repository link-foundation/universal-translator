import { describe, it, expect } from 'test-anywhere';
import { readdirSync, readFileSync } from 'node:fs';
import { findConditionalRegistrations } from './helpers/conditional-registration.js';
import { itUnless, missingDenoPermissions } from './helpers/skip.js';
import { blankEnv } from './helpers/env.js';

const lines = (...rows) => rows.join('\n');

describe('findConditionalRegistrations', () => {
  it('flags swapped registrars and skipped suites', () => {
    const source = lines(
      'const suite = canRun ? ' + 'describe : () => {};',
      'const suite = canRun ? () => {} : ' + 'describe;',
      'describe' + ".skip('fixture', () => {});"
    );
    expect(
      findConditionalRegistrations(source).map((finding) => finding.kind)
    ).toEqual(['swapped', 'swapped', 'swapped']);
  });

  it('flags tests registered inside an if block', () => {
    const source = lines(
      "describe('x', () => {",
      '  if (canRunBash) {',
      "    it('runs', () => {});",
      '  }',
      '});'
    );

    expect(findConditionalRegistrations(source)).toEqual([
      { line: 2, kind: 'wrapped', text: 'if (canRunBash) {' },
    ]);
  });

  it('flags a describe callback that returns before registering', () => {
    const source = lines(
      "describe('x', () => {",
      '  // Deno cannot spawn here.',
      "  if (typeof Deno !== 'undefined') {",
      '    return; // nothing below runs',
      '  }',
      "  it('runs', () => {});",
      '});'
    );

    expect(findConditionalRegistrations(source).map((f) => f.kind)).toEqual([
      'early-return',
    ]);
  });

  it('flags a test body that passes early on an environment check', () => {
    const source = lines(
      "it('spawns', () => {",
      '  if (readOnlyRuntime()) {',
      '    return;',
      '  }',
      '  expect(run()).toBe(0);',
      '});',
      "it('lists', () => {",
      "  if (process.platform === 'win32') return;",
      '});'
    );

    expect(findConditionalRegistrations(source).map((f) => f.line)).toEqual([
      2, 8,
    ]);
  });

  it('leaves early returns on data and helper functions alone', () => {
    const source = lines(
      'function parse(text) {',
      "  if (typeof Deno !== 'undefined') {",
      '    return;',
      '  }',
      '}',
      "it('reads', () => {",
      '  if (!match) {',
      '    return;',
      '  }',
      '});'
    );

    expect(findConditionalRegistrations(source)).toEqual([]);
  });
});

describe('test registration', () => {
  const files = readdirSync('js/tests').filter((file) =>
    file.endsWith('.test.js')
  );

  for (const file of files) {
    it(`${file} registers every test unconditionally`, () => {
      const findings = findConditionalRegistrations(
        readFileSync(`js/tests/${file}`, 'utf8')
      ).map((finding) => `${file}:${finding.line} ${finding.kind}`);

      expect(findings).toEqual([]);
    });

    it(`${file} passes blank environment values to child fixtures`, () => {
      expect(readFileSync(`js/tests/${file}`, 'utf8')).not.toMatch(
        /\bdelete\s+\w*env\w*(?:\.\w+|\[[^\]]+\])/i
      );
    });

    // Deno's --parallel workers share one process working directory.
    it(`${file} leaves the process working directory alone`, () => {
      expect(readFileSync(`js/tests/${file}`, 'utf8')).not.toMatch(
        /\b(?:process|Deno)\.chdir\(/
      );
    });
  }
});

describe('test file discovery', () => {
  // Node runs js/tests/*.test.js and deno.json includes js/tests/, but a bare
  // `bun test` collects every file named like a test anywhere in the tree,
  // so a test-named file elsewhere changes only Bun's counts.
  const BUN_TEST_NAME = /[._](?:test|spec)\.[cm]?[jt]sx?$/;
  const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'tests']);

  function testNamedFiles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const entryPath = dir === '.' ? entry.name : `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        return SKIPPED_DIRS.has(entry.name) ? [] : testNamedFiles(entryPath);
      }
      return BUN_TEST_NAME.test(entry.name) ? [entryPath] : [];
    });
  }

  it('keeps test-named files inside js/tests/, so every runner runs the same set', () => {
    expect(testNamedFiles('.')).toEqual([]);
  });
});

describe('Deno CI leg', () => {
  const workflow = readFileSync('.github/workflows/release.yml', 'utf8');

  it('grants the permissions required by fixture tests', () => {
    // A Windows checkout ends lines with CRLF.
    expect(workflow).toMatch(
      /"Deno test suite" deno test -A --parallel --shard "\$DENO_TEST_SHARD"\r?\n/
    );
  });

  it('runs all Deno shards within independent CI jobs', () => {
    const shards = Array.from(
      workflow.matchAll(/- runtime: deno\r?\n +shard: '([^']+)'/g),
      ([, shard]) => shard
    );
    expect(shards).toEqual(['1/5', '2/5', '3/5', '4/5', '5/5']);
    expect(workflow).toContain('DENO_TEST_SHARD: ${{ matrix.shard }}');
  });

  it('gives only the controlled-language shard more than 100 seconds', () => {
    expect(workflow).toMatch(
      /if \[\[ "\$DENO_TEST_SHARD" == '3\/5' \]\]; then\s+(?:#[^\n]*\n\s*)?bash scripts\/run-with-budget-warning\.sh 140 "Deno test suite"[^\n]*\s+else\s+bash scripts\/run-with-budget-warning\.sh 100 "Deno test suite"/
    );
  });
});

describe('skip helpers', () => {
  const fakeDeno = (granted) => ({
    permissions: {
      querySync: ({ name }) => ({
        state: granted.includes(name) ? 'granted' : 'prompt',
      }),
    },
  });

  it('lists the Deno permissions a run lacks', () => {
    expect(missingDenoPermissions(fakeDeno(['read', 'env']))).toEqual([
      'write',
      'run',
      'sys',
      'net',
      'ffi',
    ]);
    expect(
      missingDenoPermissions(
        fakeDeno(['read', 'write', 'run', 'env', 'sys', 'net', 'ffi'])
      )
    ).toEqual([]);
    expect(missingDenoPermissions(null)).toEqual([]);
  });

  it('returns the plain registrar when no reason applies', () => {
    expect(itUnless(null, false, undefined)).toBe(it);
  });

  it('returns a skipping registrar when a reason applies', () => {
    expect(itUnless(null, 'no shell')).not.toBe(it);
  });
});

describe('fixture environment isolation', () => {
  it('blanks selected values and preserves the parent environment', () => {
    const parent = { CI: 'true', GITHUB_BASE_SHA: 'runner-sha', PATH: '/bin' };
    expect(blankEnv(parent, (name) => /^(CI$|GITHUB_)/.test(name))).toEqual({
      CI: '',
      GITHUB_BASE_SHA: '',
      PATH: '/bin',
    });
    expect(parent).toEqual({
      CI: 'true',
      GITHUB_BASE_SHA: 'runner-sha',
      PATH: '/bin',
    });
  });
});
