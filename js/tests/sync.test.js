import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'test-anywhere';
import {
  fingerprint,
  inspectSync,
  readInventory,
  repositoryPath,
} from '../../bin/sync.js';
import { runCli } from '../../bin/universal-translator.js';

const digest = fingerprint('original');
function fixture(callback) {
  const root = mkdtempSync(join(tmpdir(), 'translator-sync-'));
  try {
    mkdirSync(join(root, 'js'));
    mkdirSync(join(root, 'rust'));
    writeFileSync(join(root, 'js/parser.js'), 'original');
    writeFileSync(join(root, 'rust/parser.rs'), 'original');
    const manifest = {
      version: 1,
      engines: ['js', 'rust'],
      trees: [{ path: 'js' }, { path: 'rust' }],
      modules: [
        {
          id: 'parser',
          files: {
            js: [{ path: 'js/parser.js', sha256: digest }],
            rust: [{ path: 'rust/parser.rs', sha256: digest }],
          },
        },
      ],
    };
    callback(root, manifest);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
function cli(args) {
  const output = [];
  const errors = [];
  const status = runCli(['sync', ...args], {
    write: (text) => output.push(text),
    stderr: (text) => errors.push(text),
  });
  return { status, output: output.join(''), errors };
}

describe('repository synchronization', () => {
  it('reports the changed engine, module and file without rewriting anything', () =>
    fixture((root, manifest) => {
      assert.equal(inspectSync(root, manifest).clean, true);
      writeFileSync(join(root, 'rust/parser.rs'), 'changed');
      const report = inspectSync(root, manifest);
      assert.deepEqual(report.drift, [
        {
          module: 'parser',
          engine: 'rust',
          path: 'rust/parser.rs',
          status: 'changed',
        },
      ]);
      assert.equal(report.clean, false);
      assert.equal(
        readFileSync(join(root, 'rust/parser.rs'), 'utf8'),
        'changed'
      );
    }));

  it('detects removals and new files independently', () =>
    fixture((root, manifest) => {
      rmSync(join(root, 'rust/parser.rs'));
      writeFileSync(join(root, 'js/new.js'), 'new');
      assert.deepEqual(
        inspectSync(root, manifest).drift.map(({ status }) => status),
        ['missing', 'unlisted']
      );
    }));

  it('reports files in a removed implementation directory as missing', () =>
    fixture((root, manifest) => {
      rmSync(join(root, 'rust'), { recursive: true });
      const report = inspectSync(root, manifest);
      assert.equal(report.clean, false);
      assert.deepEqual(
        report.drift.map(({ status }) => status),
        ['missing']
      );
    }));

  it('keeps declared gaps visible without claiming an implementation', () =>
    fixture((root, manifest) => {
      delete manifest.modules[0].files.rust;
      manifest.trees.pop();
      const report = inspectSync(root, manifest);
      assert.equal(report.clean, true);
      assert.deepEqual(report.gaps, [{ module: 'parser', engine: 'rust' }]);
    }));

  it('fails on duplicate module ids, unknown engines and malformed hashes', () =>
    fixture((root, manifest) => {
      manifest.modules.push(manifest.modules[0]);
      assert.throws(() => readInventory(root, manifest), /unique module id/u);
      manifest.modules.pop();
      manifest.modules[0].files.other = [];
      assert.throws(() => readInventory(root, manifest), /Unknown engine/u);
      delete manifest.modules[0].files.other;
      manifest.modules[0].files.js[0].sha256 = 'bad';
      assert.throws(() => readInventory(root, manifest), /SHA-256/u);
    }));

  it('verifies inventory hashes before trusting records', () =>
    fixture((root, manifest) => {
      const text = `${JSON.stringify(manifest.modules[0])}\n`;
      writeFileSync(join(root, 'inventory.jsonl'), text);
      delete manifest.modules;
      manifest.inventory = [
        { path: 'inventory.jsonl', sha256: fingerprint(text) },
      ];
      assert.equal(inspectSync(root, manifest).clean, true);
      writeFileSync(join(root, 'inventory.jsonl'), `${text}\n`);
      assert.throws(
        () => inspectSync(root, manifest),
        /Inventory hash mismatch/u
      );
    }));

  it('rejects traversal, absolute paths and escaping symlinks', () =>
    fixture((root) => {
      for (const path of [
        '../secret',
        '/secret',
        'js/../secret',
        'js\\secret',
        '',
      ]) {
        assert.throws(() => repositoryPath(root, path), /repository-relative/u);
      }
      symlinkSync(tmpdir(), join(root, 'outside'));
      assert.throws(
        () => repositoryPath(root, 'outside'),
        /leaves the repository/u
      );
    }));

  it('supports arbitrary engine names, shared data and tree extensions', () =>
    fixture((root, manifest) => {
      manifest.engines = ['go', 'python', 'swift'];
      manifest.modules[0].files = {
        shared: [{ path: 'js/parser.js', sha256: digest }],
      };
      manifest.trees = [{ path: 'js', extensions: ['.js'] }];
      writeFileSync(join(root, 'js/notes.txt'), 'ignored');
      assert.deepEqual(inspectSync(root, manifest).gaps, []);
      assert.equal(inspectSync(root, manifest).clean, true);
    }));

  it('integrates JSON, human output and exit codes into the installed CLI', () =>
    fixture((root, manifest) => {
      writeFileSync(join(root, 'custom.json'), JSON.stringify(manifest));
      const args = ['--root', root, '--manifest', 'custom.json'];
      assert.match(cli(args).output, /In sync: 1 modules/u);
      assert.equal(cli(args).status, 0);
      writeFileSync(join(root, 'rust/parser.rs'), 'changed');
      const result = cli([...args, '--json']);
      assert.equal(result.status, 1);
      assert.equal(JSON.parse(result.output).drift[0].module, 'parser');
      assert.match(cli(args).output, /changed: parser \[rust\]/u);
      assert.equal(cli(['--unknown']).status, 1);
      assert.equal(cli(['--root']).status, 1);
      assert.equal(cli(['--json', '--json']).status, 1);
    }));

  it('checks this repository against the committed inventory', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const manifest = JSON.parse(
      readFileSync(join(root, 'parity.json'), 'utf8')
    );
    const report = inspectSync(root, manifest);
    assert.equal(report.clean, true, JSON.stringify(report.drift));
    assert.ok(report.modules > 3500);
    const modules = readInventory(root, manifest);
    assert.ok(modules.some((entry) => entry.kind === 'support'));
    for (const prefix of [
      'examples/programs/translated/',
      'examples/programs/natural/',
    ]) {
      assert.ok(
        modules.some((entry) =>
          entry.files.shared?.some(({ path }) => path.startsWith(prefix))
        )
      );
    }
  });
});
