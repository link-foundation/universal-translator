// Test the installed consumers of the overridden packages, including their
// CommonJS/ESM boundary.
import assert from 'node:assert/strict';
import { close, createReadStream } from 'node:fs';
import {
  access,
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { URL } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const require = createRequire(
  new URL('../examples/universal-app/package.json', import.meta.url)
);
const { AsarPackager } = require('app-builder-lib/out/asar/asarUtil.js');
const {
  checkFileInArchive,
} = require('app-builder-lib/out/asar/asarFileChecker.js');
// Signing and mobile tooling both consume the synchronous XML API via require().
const plist = require('plist');
const info = { CFBundleName: 'Sample & Test', Enabled: true };
assert.deepEqual(plist.parse(plist.build(info)), info);
const asar = require('@electron/asar');
const temp = require('temp').track();
const { createTempDir } = require('electron-winstaller/lib/temp-utils.js');
// electron-winstaller loads asar through require(), then extracts package.json.
require('electron-winstaller');
const tar = require('tar');
const { extractArchive } = require('app-builder-lib/out/util/electronGet.js');
const { extractTemplate } = require('@capacitor/cli/dist/util/template.js');

// tar 8 with the calls of its consumers: app-builder-lib packs an archive
// target and unpacks a downloaded toolset, and the Capacitor CLI unpacks a
// platform template.
async function checkTar(root, source, fixtures) {
  const script = join(source, 'run.sh');
  await writeFile(script, '#!/bin/sh\n', { mode: 0o755 });
  const packed = join(root, 'packed.tar');
  await tar.create(
    { file: packed, portable: true, cwd: source, prefix: 'fixture-1.0.0' },
    ['.']
  );
  const archive = join(root, 'packed.tar.gz');
  await writeFile(archive, gzipSync(await readFile(packed)));
  const toolset = join(root, 'toolset');
  await extractArchive(archive, toolset);
  for (const [name, bytes] of fixtures) {
    assert.deepEqual(await readFile(join(toolset, name)), bytes);
  }
  const template = join(root, 'android');
  await extractTemplate(
    require.resolve('@capacitor/cli/assets/android-template.tar.gz'),
    template
  );
  await access(join(template, 'app', 'build.gradle'));
  if (process.platform !== 'win32') {
    for (const file of [join(toolset, 'run.sh'), join(template, 'gradlew')]) {
      assert.equal((await stat(file)).mode & 0o111, 0o111, file);
    }
  }
  await rm(script);
}

const root = await mkdtemp(join(tmpdir(), 'desktop-compat-'));
try {
  const source = join(root, 'source');
  await mkdir(join(source, 'nested'), { recursive: true });
  const fixtures = new Map([
    ['package.json', Buffer.from('{"name":"desktop-compat-fixture"}')],
    ['nested/bytes.bin', Buffer.from([0, 255, 13, 10, 128])],
  ]);
  const streams = [];
  for (const [name, bytes] of fixtures) {
    const file = join(source, name);
    await writeFile(file, bytes);
    streams.push({
      path: name,
      type: 'file',
      stat: await stat(file),
      unpacked: name.endsWith('.bin'),
      streamGenerator: () => createReadStream(file),
    });
  }
  await checkTar(root, source, fixtures);
  const packager = new AsarPackager({}, { resourcePath: root });
  await packager.executeElectronAsar(streams);
  for (const [name, bytes] of fixtures) {
    assert.deepEqual(asar.extractFile(packager.outFile, name), bytes);
    const metadata = await checkFileInArchive(
      packager.outFile,
      name,
      'fixture'
    );
    assert.equal(metadata.size, bytes.length);
  }
  await assert.rejects(
    checkFileInArchive(packager.outFile, 'missing', 'fixture'),
    /does not exist|corrupted/
  );
  const asyncDirectory = await createTempDir({ dir: root, prefix: 'async-' });
  await writeFile(join(asyncDirectory, 'file'), 'temporary');
  const file = await temp.open({ dir: root });
  await promisify(close)(file.fd);
  assert.deepEqual(await temp.cleanup(), { files: 1, dirs: 1 });
  await assert.rejects(access(asyncDirectory), { code: 'ENOENT' });
  await assert.rejects(access(file.path), { code: 'ENOENT' });
  const syncDirectory = temp.mkdirSync({ dir: root, prefix: 'sync-' });
  await writeFile(join(syncDirectory, 'file'), 'temporary');
  assert.deepEqual(temp.cleanupSync(), { files: 0, dirs: 1 });
  await assert.rejects(access(syncDirectory), { code: 'ENOENT' });
  console.log(
    'Desktop consumers: ASAR packed/unpacked bytes, tar archives and temp cleanup passed.'
  );
} finally {
  asar.uncacheAll();
  await rm(root, { recursive: true, force: true });
}
