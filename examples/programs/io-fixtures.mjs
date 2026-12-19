import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const fileSegment = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/u;

export function isFixturePath(file) {
  return (
    typeof file === 'string' &&
    file.split('/').every((part) => fileSegment.test(part))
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

export function prepareExecution(cwd, fixture) {
  mkdirSync(cwd, { recursive: true });
  for (const [file, contents] of Object.entries(fixture.files ?? {})) {
    const path = fixturePath(cwd, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, fixtureFileBytes(contents));
  }
  return { cwd, args: fixture.args ?? [], input: fixture.input ?? '' };
}

export function observeFiles(cwd, fixture) {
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
