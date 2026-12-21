import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

const fileSegment = /^\.?[\p{L}0-9`][\p{L}\p{M}0-9`'_. -]*$/u;

export function isFixturePath(file) {
  return (
    typeof file === 'string' &&
    file
      .split('/')
      .every((part) => !part.endsWith(' ') && fileSegment.test(part))
  );
}

function decodeFixtureBase64(value) {
  if (
    !value ||
    typeof value !== 'object' ||
    !Object.hasOwn(value, 'base64') ||
    typeof value.base64 !== 'string' ||
    Object.keys(value).length !== 1
  ) {
    return null;
  }
  const bytes = Buffer.from(value.base64, 'base64');
  return bytes.toString('base64') === value.base64 ? bytes : null;
}

export function isFixtureFileValue(value) {
  return typeof value === 'string' || decodeFixtureBase64(value) !== null;
}

export function isRandomDrawFixture(value) {
  const { bound, values } = value ?? {};
  return (
    Number.isInteger(bound) &&
    bound >= 1 &&
    bound <= 2_147_483_647 &&
    Array.isArray(values) &&
    values.length >= 1 &&
    values.length <= 1_000 &&
    values.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < bound)
  );
}

export function fixtureFileBytes(value) {
  if (typeof value === 'string' || value instanceof Uint8Array) {
    return Buffer.from(value);
  }
  const bytes = decodeFixtureBase64(value);
  if (!bytes) {
    throw new TypeError(
      'Fixture contents must be UTF-8 text or canonical Base64'
    );
  }
  return bytes;
}

function fixturePath(cwd, file) {
  if (!isFixturePath(file)) {
    throw new Error(`Invalid fixture path: ${file}`);
  }
  return join(cwd, file);
}

const lines = 'first\r\n\r\ncafé\nlast line';
const contents = '\uFEFFfirst\r\n\r\ncafé\nlast line\0';

export const ioFixtures = new Map([
  ['user-input-text', { input: 'café au lait\r\nunused\n' }],
  ['read-a-file-line-by-line', { files: { 'input.txt': lines } }],
  [
    'write-entire-file',
    {
      files: { 'input.txt': contents, 'output.txt': 'stale output' },
      written: ['output.txt'],
    },
  ],
  ['command-line-arguments', { args: ['one two', '', 'café', '-flag'] }],
]);

export function validStdin({ input, stdinFile, files }) {
  if (stdinFile === undefined) {
    return input === undefined || typeof input === 'string';
  }
  return (
    input === undefined &&
    isFixturePath(stdinFile) &&
    Object.hasOwn(files ?? {}, stdinFile)
  );
}

function validSymlinks(links) {
  return (
    links !== null &&
    typeof links === 'object' &&
    !Array.isArray(links) &&
    Object.entries(links).every(
      ([path, target]) => isFixturePath(path) && isFixturePath(target)
    )
  );
}

export function validFilesystem({
  symlinks,
  rootArgument,
  directories,
  emptyDirectories,
  absent,
}) {
  return (
    (symlinks === undefined || validSymlinks(symlinks)) &&
    (rootArgument === undefined || typeof rootArgument === 'boolean') &&
    [directories, emptyDirectories, absent].every(
      (paths) =>
        paths === undefined ||
        (Array.isArray(paths) && paths.every(isFixturePath))
    )
  );
}

function prepareSymlinks(cwd, symlinks = {}) {
  // Finish all writes and create the parents before installing links, so
  // no fixture write traverses a link. Targets are relative to the parent.
  const links = Object.entries(symlinks);
  for (const [file] of links) {
    mkdirSync(dirname(fixturePath(cwd, file)), { recursive: true });
  }
  for (const [file, target] of links) {
    symlinkSync(target, fixturePath(cwd, file));
  }
}

export function prepareExecution(cwd, fixture) {
  if (!validFilesystem(fixture)) {
    throw new Error('Invalid filesystem fixture');
  }
  if (!validStdin(fixture)) {
    throw new Error('Use either input text or a stdinFile declared in files');
  }
  mkdirSync(cwd, { recursive: true });
  if (fixture.rootArgument) {
    mkdirSync(join(cwd, 'root'), { recursive: true });
  }
  for (const directory of fixture.directories ?? []) {
    mkdirSync(fixturePath(cwd, directory), { recursive: true });
  }
  for (const [file, contents] of Object.entries(fixture.files ?? {})) {
    const path = fixturePath(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, fixtureFileBytes(contents));
  }
  prepareSymlinks(cwd, fixture.symlinks);
  const args = fixture.rootArgument
    ? [`${resolve(cwd, 'root')}${sep}`, ...(fixture.args ?? [])]
    : (fixture.args ?? []);
  return fixture.stdinFile === undefined
    ? { cwd, args, input: fixture.input ?? '' }
    : { cwd, args, stdinFile: fixturePath(cwd, fixture.stdinFile) };
}

export function observeFiles(cwd, fixture) {
  for (const [file, target] of Object.entries(fixture.symlinks ?? {})) {
    const path = fixturePath(cwd, file);
    if (
      !lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() ||
      readlinkSync(path) !== target
    ) {
      throw new Error(`expected symbolic link: ${file} -> ${target}`);
    }
  }
  for (const path of fixture.absent ?? []) {
    if (lstatSync(fixturePath(cwd, path), { throwIfNoEntry: false })) {
      throw new Error(`expected absent path: ${path}`);
    }
  }
  for (const path of fixture.emptyDirectories ?? []) {
    const directory = fixturePath(cwd, path);
    if (
      !lstatSync(directory, { throwIfNoEntry: false })?.isDirectory() ||
      readdirSync(directory).length
    ) {
      throw new Error(`expected empty directory: ${path}`);
    }
  }
  return (fixture.written ?? []).map((file) => [
    file,
    readFileSync(fixturePath(cwd, file)),
  ]);
}

export function compareExecution(expected, stdout, files) {
  if (stdout !== expected.stdout) {
    throw new Error(`stdout differs:\n${stdout}`);
  }
  for (const [index, [file, actual]] of files.entries()) {
    if (!actual.equals(expected.files[index][1])) {
      throw new Error(`file contents differ: ${file}`);
    }
  }
}
