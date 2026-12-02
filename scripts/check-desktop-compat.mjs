// Test the installed desktop consumers, including their CommonJS/ESM boundary.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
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
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
const asar = require('@electron/asar');
const temp = require('temp').track();
const { createTempDir } = require('electron-winstaller/lib/temp-utils.js');
// electron-winstaller loads asar through require(), then extracts package.json.
require('electron-winstaller');

// tar 8 under the three packages that ask for tar 7: app-builder-lib and
// @capacitor/cli call it directly, node-gyp through compat/node-gyp-tar.
async function checkTarConsumers(root) {
  const version = process.versions.node;
  const name = `node-v${version}-headers`;
  const headers = join(root, 'headers');
  const files = new Map([
    ['include/node/node.h', '#define DESKTOP_COMPAT 1\n'],
    ['include/node/common.gypi', '{}\n'],
    ['README.md', 'not a header\n'],
  ]);
  await mkdir(join(headers, 'include/node'), { recursive: true });
  for (const [file, text] of files) {
    await writeFile(join(headers, file), text);
  }
  const extracted = async (directory, expected) => {
    for (const [file, text] of files) {
      const path = join(directory, file);
      if (expected(file)) {
        assert.equal(await readFile(path, 'utf8'), text);
      } else {
        await assert.rejects(access(path), { code: 'ENOENT' });
      }
    }
  };

  // app-builder-lib archives a directory with these arguments (targets/archive.js).
  const builder = createRequire(
    require.resolve('app-builder-lib/package.json')
  );
  const tarFile = join(root, `${name}.tar`);
  await builder('tar').create(
    { file: tarFile, portable: true, cwd: headers, prefix: name },
    ['.']
  );
  const archive = gzipSync(await readFile(tarFile));
  const tarball = join(root, `${name}.tar.gz`);
  await writeFile(tarball, archive);

  // app-builder-lib unpacks a downloaded toolset without its top directory.
  const { extractArchive } = require('app-builder-lib/out/util/electronGet.js');
  await extractArchive(tarball, join(root, 'toolset'));
  await extracted(join(root, 'toolset'), () => true);

  // @capacitor/cli unpacks the platform templates it ships.
  const { extractTemplate } = require('@capacitor/cli/dist/util/template.js');
  const template = join(root, 'template');
  await extractTemplate(
    join(
      dirname(require.resolve('@capacitor/cli/package.json')),
      'assets/capacitor-cordova-android-plugins.tar.gz'
    ),
    template
  );
  await access(join(template, 'src/main/AndroidManifest.xml'));

  // node-gyp installs the headers from a download, a stream, and from a
  // tarball on disk; it keeps the header and gyp files and checks the download.
  const served = new Map([
    [`/v${version}/${name}.tar.gz`, archive],
    [
      `/v${version}/SHASUMS256.txt`,
      `${createHash('sha256').update(archive).digest('hex')}  ${name}.tar.gz\n`,
    ],
  ]);
  const server = createServer((request, response) => {
    const body = served.get(request.url);
    response.writeHead(body ? 200 : 404).end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    for (const source of [[], ['--tarball', tarball]]) {
      const devdir = await mkdtemp(join(root, 'node-gyp-'));
      await promisify(execFile)(process.execPath, [
        ...process.execArgv,
        require.resolve('node-gyp/bin/node-gyp.js'),
        'install',
        '--devdir',
        devdir,
        '--dist-url',
        `http://127.0.0.1:${server.address().port}`,
        ...source,
      ]);
      await extracted(join(devdir, version), (file) => file !== 'README.md');
      await access(join(devdir, version, 'installVersion'));
    }
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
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
  await checkTarConsumers(root);
  console.log(
    'Desktop consumers: ASAR packed/unpacked bytes, temp cleanup and tar archives passed.'
  );
} finally {
  asar.uncacheAll();
  await rm(root, { recursive: true, force: true });
}
