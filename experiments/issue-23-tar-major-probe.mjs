// Issue 23: do the dependents of `tar` in examples/universal-app work with tar 8?
//
// The audit of the example app's lock reports advisories whose only fix is
// tar 8, while @capacitor/cli, app-builder-lib and node-gyp all ask for tar 7.
// An override would hand them tar 8, so this probe calls tar the way each of
// them does and tells which calls still work.
//
//   node experiments/issue-23-tar-major-probe.mjs <directory with node_modules/tar>
//
// Install the version to probe in a scratch directory outside the repository:
//
//   mkdir /tmp/tar8 && cd /tmp/tar8 && npm init -y && npm install --ignore-scripts tar@8
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';

const directory = resolve(process.argv[2] ?? '.');
// The dependents are CommonJS: they `require('tar')`.
const tar = createRequire(join(directory, 'probe.cjs'))('tar');
const version = JSON.parse(
  readFileSync(join(directory, 'node_modules/tar/package.json'), 'utf8')
).version;

const work = mkdtempSync(join(tmpdir(), 'tar-probe-'));
const source = join(work, 'source');
mkdirSync(join(source, 'inner'), { recursive: true });
writeFileSync(join(source, 'inner/file.txt'), 'content\n');
const archive = join(work, 'archive.tar.gz');
const target = (name) => {
  const path = join(work, name);
  mkdirSync(path);
  return path;
};

const calls = {
  // app-builder-lib out/targets/archive.js: create(tarArgs, [tarDirectory])
  'app-builder-lib create({file, portable, cwd, prefix, gzip}, [dir])':
    async () => {
      await tar.create(
        {
          file: archive,
          portable: true,
          cwd: source,
          prefix: 'top',
          gzip: true,
        },
        ['.']
      );
      return existsSync(archive);
    },
  // @capacitor/cli dist/util/template.js: extract({ file, cwd })
  '@capacitor/cli await extract({file, cwd})': async () => {
    const cwd = target('capacitor');
    await tar.extract({ file: archive, cwd });
    return existsSync(join(cwd, 'top/inner/file.txt'));
  },
  // app-builder-lib out/util/electronGet.js: extract({ file, cwd, strip: 1 })
  'app-builder-lib await extract({file, cwd, strip: 1})': async () => {
    const cwd = target('builder');
    await tar.extract({ file: archive, cwd, strip: 1 });
    return existsSync(join(cwd, 'inner/file.txt'));
  },
  // node-gyp lib/install.js, a tarball on disk
  'node-gyp await extract({file, strip, filter, onwarn, cwd})': async () => {
    const cwd = target('gyp-file');
    await tar.extract({
      file: archive,
      strip: 1,
      filter: () => true,
      onwarn: () => {},
      cwd,
    });
    return existsSync(join(cwd, 'inner/file.txt'));
  },
  // node-gyp lib/install.js, a downloaded tarball: extract() as a stream
  'node-gyp pipeline(body, extract({strip, cwd, filter, onwarn}))':
    async () => {
      const cwd = target('gyp-stream');
      const extraction = tar.extract({
        strip: 1,
        cwd,
        filter: () => true,
        onwarn: () => {},
      });
      // tar 8 returns a promise here, rejected for the missing archive: the
      // pipeline below reports that it is not a stream.
      extraction.catch?.(() => {});
      const body = createReadStream(archive);
      try {
        await pipeline(body, extraction);
      } finally {
        // A refused pipeline leaves the file open: close it before the cleanup.
        await new Promise((resolve) => body.close(resolve));
      }
      return existsSync(join(cwd, 'inner/file.txt'));
    },
};

let broken = 0;
console.log(`tar ${version}`);
for (const [name, call] of Object.entries(calls)) {
  let outcome;
  try {
    outcome = (await call()) ? 'works' : 'runs, but the files are missing';
  } catch (error) {
    outcome = `fails: ${String(error.message).split('\n')[0]}`;
  }
  broken += outcome === 'works' ? 0 : 1;
  console.log(`  ${outcome === 'works' ? 'ok  ' : 'FAIL'} ${name}: ${outcome}`);
}
rmSync(work, { recursive: true, force: true });
process.exitCode = broken ? 1 : 0;
