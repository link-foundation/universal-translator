import { describe, expect } from 'test-anywhere';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  assertValidatedRelease,
  prepareReleasePublication,
} from '../../scripts/release-publication.mjs';
import { previewAdvance } from '../../scripts/release-metadata.mjs';
import { runCommand } from '../../scripts/run-command.mjs';
import { itUnless, sandboxed } from './helpers/skip.js';

describe('publication uses the validated main revision', () => {
  itUnless(sandboxed)(
    'recovers its version-only commit and rejects newer untested commits',
    async () => {
      const cwd = mkdtempSync(join(tmpdir(), 'publish-validated-'));
      const git = (...args) =>
        execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
      const write = (file, contents) =>
        writeFileSync(join(cwd, file), contents);
      const packages = (version, dependencies = {}) => {
        const manifest = { name: 'fixture', version, dependencies };
        write('package.json', JSON.stringify(manifest));
        write(
          'package-lock.json',
          JSON.stringify({
            name: 'fixture',
            version,
            lockfileVersion: 3,
            packages: { '': manifest },
          })
        );
      };
      const commit = (message) => {
        git('add', '--all');
        git('commit', '-qm', message);
        return git('rev-parse', 'HEAD');
      };
      try {
        git('init', '-qb', 'main');
        git('config', 'user.name', 'Test');
        git('config', 'user.email', 'test@example.invalid');
        packages('1.0.0');
        write('source.js', 'export const value = 1;\n');
        const preview = 'docs/screenshots/example-app/example-app-en-light.png';
        mkdirSync(join(cwd, 'docs/screenshots/example-app'), {
          recursive: true,
        });
        write(preview, 'old');
        const parentSha = commit('validated');
        const runner = (command, args, options) =>
          runCommand(command, args, { ...options, cwd });
        const options = { parentSha, runner };
        expect(await prepareReleasePublication(options)).toBe(parentSha);

        packages('1.0.1');
        expect(
          await prepareReleasePublication(options).catch(
            (error) => error.message
          )
        ).toContain('git diff');
        const versionSha = commit('version');
        expect(await prepareReleasePublication(options)).toBe(versionSha);

        git('reset', '--hard', parentSha);
        write(preview, 'updated');
        const previewSha = commit('regenerate previews');
        expect(await previewAdvance(parentSha, previewSha, runner)).toBe(true);
        expect(await previewAdvance(previewSha, parentSha, runner)).toBe(false);
        git('update-index', '--chmod=+x', preview);
        git('commit', '-qm', 'unexpected executable');
        expect(
          await previewAdvance(parentSha, git('rev-parse', 'HEAD'), runner)
        ).toBe(false);
        git('reset', '--hard', previewSha);
        // A preview alone must never be treated as a recovered version.
        expect(
          await assertValidatedRelease(options).catch((error) => error.message)
        ).toContain(preview);
        packages('1.0.1');
        const released = commit('release after preview');
        expect(await prepareReleasePublication(options)).toBe(released);

        for (const path of [
          'source.js',
          'docs/screenshots/example-app/other.png',
        ]) {
          git('reset', '--hard', previewSha);
          write(path, 'unexpected');
          commit('other edits before versioning');
          packages('1.0.1');
          commit('version');
          expect(
            await assertValidatedRelease(options).catch(
              (error) => error.message
            )
          ).toContain('differs from validated parent');
        }
        git('reset', '--hard', parentSha);
        packages('1.0.1', { extra: '1.0.0' });
        commit('churn in package metadata');
        expect(
          await assertValidatedRelease(options).catch((error) => error.message)
        ).toContain('Package configuration changed');

        git('reset', '--hard', parentSha);
        packages('1.0.1');
        write('source.js', 'export const value = 2;\n');
        commit('new untested main');
        expect(
          await assertValidatedRelease(options).catch((error) => error.message)
        ).toContain('source.js');
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    }
  );
});
