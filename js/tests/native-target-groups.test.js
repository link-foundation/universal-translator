import { describe, expect, it } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  programFiles,
  selectTargets,
  shardOf,
} from '../../examples/programs/verify-native.mjs';
import { itUnless, noPosixShell, sandboxed } from './helpers/skip.js';

const workflow = readFileSync(
  '.github/workflows/release.yml',
  'utf8'
).replaceAll('\r\n', '\n');
const nativeJob = workflow.slice(
  workflow.indexOf('\n  native-translation:\n'),
  workflow.indexOf('\n  docker-build:\n')
);

describe('native target cost groups', () => {
  for (const commonLibrary of [false, true]) {
    it(`checks every pair exactly once across groups and workers (commonLibrary=${commonLibrary})`, () => {
      const all = selectTargets({ commonLibrary });
      const groups = ['jvm-dotnet', 'other'].map((group) =>
        selectTargets({ group, commonLibrary })
      );
      expect(groups.flat().sort()).toEqual([...all].sort());
      for (let task = 0; task < 8; task += 1) {
        const checked = [];
        for (const targets of groups) {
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

  it('runs both groups independently, gates release on the whole matrix, and runs focused checks once', () => {
    expect(nativeJob).toContain('target-group: [jvm-dotnet, other]');
    expect(nativeJob).toContain('fail-fast: false');
    expect(nativeJob).toContain(
      'name: Native translation (${{ matrix.target-group }})'
    );
    expect(
      nativeJob.match(/NATIVE_TARGET_GROUP: \$\{\{ matrix.target-group \}\}/g)
        ?.length
    ).toBe(2);
    expect(nativeJob).toContain(
      '--require-all --target-group="$NATIVE_TARGET_GROUP"'
    );
    expect(nativeJob).toContain(
      '--require-all --common-library --target-group="$NATIVE_TARGET_GROUP"'
    );
    expect(nativeJob).toContain(
      "- name: Run native verification for focused examples and experiments\n        if: matrix.target-group == 'other'"
    );
    expect(
      workflow.match(/needs\.native-translation\.result == 'success'/g)?.length
    ).toBe(2);
    expect(workflow).toContain('      - native-translation\n');
  });

  itUnless(sandboxed, noPosixShell)(
    'forwards the group to workers and still fails a compiler error under --require-all',
    () => {
      const root = mkdtempSync(join(tmpdir(), 'native-groups-'));
      try {
        const calls = join(root, 'calls');
        const output = 'Hello World!\n';
        for (const tool of [
          'kotlinc',
          'java',
          'scala',
          'scalac',
          'groovy',
          'dotnet',
        ]) {
          writeFileSync(
            join(root, tool),
            `#!/usr/bin/env node\nimport { appendFileSync } from 'node:fs';\nappendFileSync(process.env.NATIVE_CALLS, JSON.stringify(process.argv.slice(1)) + '\\n');\nif (process.argv.includes('--version')) console.log('8.0.0');\nelse if (!process.argv[1].endsWith('kotlinc')) process.stdout.write(${JSON.stringify(output)});\nif (process.env.NATIVE_FAIL && process.argv[1].endsWith('kotlinc')) process.exitCode = 1;\n`,
            { mode: 0o755 }
          );
        }
        const run = (extra, env = {}) =>
          spawnSync(
            'node',
            [
              resolve('examples/programs/verify-native.mjs'),
              '--jobs=2',
              '--tasks=hello-world',
              '--require-all',
              '--target-group=jvm-dotnet',
              ...extra,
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
        for (const args of [[], ['--common-library']]) {
          const result = run(args);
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
        }
        expect(readFileSync(calls, 'utf8')).toContain('kotlinc');
        const failed = run([], { NATIVE_FAIL: '1' });
        expect(failed.status).toBe(1);
        expect(failed.stdout).toContain('FAIL hello-world.js -> kotlin');
        const debug = run(['kotlin'], { NATIVE_DEBUG: '1' });
        expect(debug.status).toBe(0);
        expect(debug.stderr).toMatch(/TIME hello-world.js -> kotlin: \d+ms/);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );
});
