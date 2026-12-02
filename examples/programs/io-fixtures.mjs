import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
    writeFileSync(join(cwd, file), contents);
  }
  return { cwd, args: fixture.args ?? [], input: fixture.input ?? '' };
}

export function observeFiles(cwd, fixture) {
  return (fixture.written ?? []).map((file) => [
    file,
    readFileSync(join(cwd, file)),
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
