import { describe, expect, it } from 'test-anywhere';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  publishWithRetry,
  waitForVersionOnRegistry,
} from '../../scripts/publish-retry.mjs';
import { parseArgs, waitForNpmVersion } from '../../scripts/wait-for-npm.mjs';
import { itUnless, sandboxed } from './helpers/skip.js';

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const workflow = read('.github/workflows/workflows.yml');

function dependencyInstallScripts(packages) {
  return (
    Object.entries(packages)
      // npm may record the project's own lifecycle separately at the root.
      .filter(([entry, info]) => entry !== '' && info.hasInstallScript)
      .map(([entry, info]) => [
        info.name ?? entry.split('node_modules/').at(-1),
        info.version,
      ])
  );
}

describe('repository-wide workflow audit coverage', () => {
  it('triggers on all GitHub configs/actions and every script the jobs execute', () => {
    const scripts = [
      ...new Set(workflow.match(/scripts\/[\w.-]+\.(?:mjs|sh)/g)),
    ];
    const [, filter] = workflow.match(
      /^ {4}paths: &workflows-paths\n((?: {6}- .+\n)+)/m
    );
    expect(workflow).toContain('paths: *workflows-paths');
    expect(filter).toContain("'.github/**'");
    for (const script of scripts) {
      expect(filter).toContain(
        script.endsWith('.sh') ? "'**.sh'" : `'${script}'`
      );
    }
  });

  it('reproduces the regular action audit against the entire repository', () => {
    expect(workflow).toMatch(/--min-confidence low --persona regular \./);
  });

  it('authenticates the pedantic audit and scans the entire repository', () => {
    const step = workflow.slice(
      workflow.indexOf('- name: Audit for pedantic-only')
    );
    expect(step).toContain('GH_TOKEN: ${{ github.token }}');
    expect(step).toMatch(/--min-confidence high \\\n\s+\.\n/);
  });
});

describe('link checker input selection', () => {
  it('walks hidden Markdown and HTML while retaining ignore/exclusion rules', () => {
    const workflow = read('.github/workflows/links.yml');
    const args = workflow.match(/^ {10}args: >-\n((?: {12}.*\n)+)/m)[1];
    expect(args).toContain('--hidden');
    expect(args).toContain('--extensions md,html');
    expect(args).not.toContain('*');
    expect(args.trim().endsWith('\n            .')).toBe(true);
    for (const file of [
      'docs/case-studies',
      'examples/universal-app/index.html',
      'js/tests/fixtures',
    ]) {
      expect(args).toContain(`--exclude-path ${file}`);
    }
  });
});

describe('Deno lock and npm install script policies', () => {
  it('only collects dependency scripts when npm records a root lifecycle', () => {
    expect(
      dependencyInstallScripts({
        '': { name: 'project', version: '2.0.0', hasInstallScript: true },
        'node_modules/outer': { version: '3.0.0' },
        'node_modules/outer/node_modules/optional': {
          version: '1.2.3',
          hasInstallScript: true,
          optional: true,
        },
      })
    ).toEqual([['optional', '1.2.3']]);
  });

  it('keeps Deno workspace dependency ranges synchronized with package.json', () => {
    const lock = JSON.parse(read('deno.lock'));
    const pkg = JSON.parse(read('package.json'));
    const expected = Object.entries({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    })
      .map(
        ([name, range]) =>
          `npm:${name}@${range.replace(/^\^(0\.[1-9]\d*\.\d+)/, '~$1')}`
      )
      .sort();
    expect([...lock.workspace.packageJson.dependencies].sort()).toEqual(
      expected
    );
    for (const dependency of expected) {
      expect(typeof lock.specifiers[dependency]).toBe('string');
    }
  });

  const installScripts = (root) =>
    dependencyInstallScripts(
      JSON.parse(read(`${root}package-lock.json`)).packages
    );

  for (const [root, expected] of [
    ['', { 'node-pty': false }],
    [
      'examples/universal-app/',
      {
        'electron-winstaller@5.4.0': true,
        'esbuild@0.25.12': true,
        'fsevents@2.3.3': true,
        'tesseract.js': false,
      },
    ],
  ]) {
    it(`requires an explicit decision for every install script in ${root || 'the root'} lock, including optional OS packages`, () => {
      const pkg = JSON.parse(read(`${root}package.json`));
      const scripts = installScripts(root);
      expect(scripts.length).toBeGreaterThan(0);
      // An approval names the exact locked version, so a new release of the
      // package needs a new review; a denial may name the package alone.
      for (const [name, version] of scripts) {
        expect(
          pkg.allowScripts?.[`${name}@${version}`] === true ||
            pkg.allowScripts?.[name] === false
        ).toBe(true);
      }
      expect(pkg.allowScripts).toEqual(expected);
    });
  }

  it('records Deno install-script decisions separately from npm', () => {
    const { allowScripts } = JSON.parse(read('deno.json'));
    const npmPolicy = JSON.parse(read('package.json')).allowScripts ?? {};
    for (const [name, version] of installScripts('')) {
      const decision = npmPolicy[name] === false ? 'deny' : 'allow';
      expect(allowScripts?.[decision] ?? []).toContain(
        `npm:${name}@${version}`
      );
    }
  });
});

describe('npm propagation tail', () => {
  it('verifies a version visible after 950 seconds without publishing twice', async () => {
    let now = 0;
    let publishes = 0;
    const logs = [];
    const result = await publishWithRetry({
      publish: async () => {
        publishes++;
        return { success: true };
      },
      verify: async () => now >= 950000,
      sleepFn: async (ms) => {
        now += ms;
      },
      log: (message) => logs.push(message),
    });
    expect(result.success).toBe(true);
    expect(publishes).toBe(1);
    expect(now).toBe(960000);
    expect(logs.at(-1)).toContain('after ~960s');
  });

  it('bounds absent-version verification at 25.5 minutes and reports elapsed wait', async () => {
    let now = 0;
    const logs = [];
    expect(
      await waitForVersionOnRegistry({
        verify: async () => false,
        sleepFn: async (ms) => {
          now += ms;
        },
        log: (message) => logs.push(message),
      })
    ).toBe(false);
    expect(now).toBe(1530000);
    expect(logs.at(-1)).toContain('1530s');
  });

  it('gives smoke/Docker waits the same 25.5-minute polling span', async () => {
    let now = 0;
    const { maxAttempts, sleepSeconds } = parseArgs([], {});
    const result = await waitForNpmVersion({
      packageName: 'fixture',
      version: '1.0.0',
      maxAttempts,
      sleepSeconds,
      checkAvailability: async () => now >= 950,
      sleepFn: async (seconds) => {
        now += seconds;
      },
      stdout: () => {},
    });
    expect(result.available).toBe(true);
    expect((maxAttempts - 1) * sleepSeconds).toBe(1530);
  });
});

describe('quiet, effective tooling configuration', () => {
  it('uses jscpd 5 weak mode to omit comments', () => {
    const config = JSON.parse(read('.jscpd.json'));
    expect(config.mode).toBe('weak');
    expect(config.skipComments).toBe(undefined);
  });

  itUnless(sandboxed)(
    'the installed jscpd parser accepts every config field',
    () => {
      const fixture = mkdtempSync(path.join(tmpdir(), 'jscpd-config-'));
      try {
        writeFileSync(
          path.join(fixture, 'sample.js'),
          'export const value = 1;\n'
        );
        const result = spawnSync(
          process.execPath,
          [
            path.resolve('node_modules/jscpd/run-jscpd.js'),
            '--config',
            path.resolve('.jscpd.json'),
            '--reporters',
            'silent',
            '--threshold',
            '100',
            fixture,
          ],
          { encoding: 'utf8', timeout: 15000 }
        );
        expect(`${result.stdout}${result.stderr}`).not.toMatch(
          /unknown field/i
        );
        expect(result.status).toBe(0);
      } finally {
        rmSync(fixture, { recursive: true, force: true });
      }
    }
  );

  it('retains captured failure analysis without replaying live publish output', () => {
    const script = read('scripts/publish-to-npm.mjs');
    expect(script).not.toContain("console.log('Changeset output:'");
    expect(script).toContain('detectPublishFailure(combinedOutput)');
  });
});
