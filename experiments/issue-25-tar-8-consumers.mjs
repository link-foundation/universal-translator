// Security check of pull request 35: the audit of examples/universal-app
// fails on advisories that only tar 8.0.2 and later fix, and every dependent
// (@capacitor/cli, app-builder-lib, node-gyp) asks for tar 7. This runs the
// calls those dependents make against the installed tar and compares the
// result with the system tar.
//
//   npm ci --prefix examples/universal-app --ignore-scripts
//   node experiments/issue-25-tar-8-consumers.mjs
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import {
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
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';

const require = createRequire(
  new URL('../examples/universal-app/package.json', import.meta.url)
);
const tar = require('tar');
const { extractTemplate } = require('@capacitor/cli/dist/util/template.js');
const { extractArchive } = require('app-builder-lib/out/util/electronGet.js');
console.log('tar', require('tar/package.json').version);

const listed = (folder) =>
  execFileSync('find', ['.', '-mindepth', '1', '-printf', '%P %y %m\n'], {
    cwd: folder,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .sort();

const root = await mkdtemp(join(tmpdir(), 'tar-8-consumers-'));
try {
  // 1. @capacitor/cli: `cap add android` extracts the platform template.
  const template =
    require.resolve('@capacitor/cli/assets/android-template.tar.gz');
  const byConsumer = join(root, 'template-consumer');
  const bySystem = join(root, 'template-system');
  await extractTemplate(template, byConsumer);
  await mkdir(bySystem);
  execFileSync('tar', ['-xzf', template, '-C', bySystem]);
  const [consumer, system] = [listed(byConsumer), listed(bySystem)];
  const different = consumer.filter((line, index) => line !== system[index]);
  console.log(
    `capacitor template: ${consumer.length} entries, system tar ${system.length}, different ${different.length}`
  );
  different.slice(0, 10).forEach((line) => console.log('  ', line));

  // 2. app-builder-lib: targets/archive.js packs with these options, and
  //    util/electronGet.js extracts a downloaded toolset with `strip: 1`.
  const source = join(root, 'source');
  await mkdir(join(source, 'nested'), { recursive: true });
  await writeFile(
    join(source, 'nested/bytes.bin'),
    Buffer.from([0, 255, 13, 10, 128])
  );
  await writeFile(join(source, 'run.sh'), '#!/bin/sh\n', { mode: 0o755 });
  const packed = join(root, 'packed.tar');
  const created = tar.create(
    { file: packed, portable: true, cwd: source, prefix: 'app-1.0.0' },
    ['.']
  );
  console.log('create returns a promise:', created instanceof Promise);
  await created;
  console.log(
    'system tar reads it:',
    execFileSync('tar', ['-tf', packed], { encoding: 'utf8' })
      .trim()
      .split('\n')
  );
  const zipped = join(root, 'packed.tar.gz');
  await writeFile(zipped, gzipSync(await readFile(packed)));
  const extracted = join(root, 'extracted');
  await extractArchive(zipped, extracted);
  console.log('extractArchive:', listed(extracted));
  console.log(
    'bytes kept:',
    (await readFile(join(extracted, 'nested/bytes.bin'))).equals(
      Buffer.from([0, 255, 13, 10, 128])
    ),
    'mode kept:',
    ((await stat(join(extracted, 'run.sh'))).mode & 0o777).toString(8)
  );

  // 3. node-gyp: lib/install.js extracts a tarball it was given by its path.
  const given = join(root, 'given');
  await mkdir(given);
  const warnings = [];
  await tar.extract({
    file: zipped,
    strip: 1,
    filter: (path) => !path.endsWith('run.sh'),
    onwarn: (code, message) => warnings.push(`${code}: ${message}`),
    cwd: given,
  });
  console.log('node-gyp tarball:', listed(given), 'warnings:', warnings);

  // 4. node-gyp: it also pipes a download into `tar.extract()` with no file,
  //    which was a Node.js stream in tar 7.
  const piped = join(root, 'piped');
  await mkdir(piped);
  const extracting = tar.extract({
    strip: 1,
    cwd: piped,
    filter: () => true,
    onwarn() {},
  });
  if (extracting instanceof Promise) {
    const error = await extracting.then(
      () => undefined,
      (reason) => reason
    );
    console.log('node-gyp pipe fails, extract() is a promise:', error?.message);
  } else {
    await pipeline(createReadStream(zipped), extracting);
    console.log('node-gyp pipe:', listed(piped));
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
