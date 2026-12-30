// Build each independent C or Objective-C program as its own translation unit.
// Use the same fixture directories and observations as the other native checks.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import { typedSource } from '../../examples/rosetta/priority/typed-braces.mjs';
import { checkNativeBatch } from './typed-batches.mjs';

const language = process.argv[2];
if (!['c', 'objc'].includes(language)) {
  throw Error('Specify c or objc followed by optional page numbers');
}
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((s) => JSON.parse(s));
const recipes = new Map(entries(controlledFile).map((r) => [r.pageid, r.rows]));
const selected = new Set(process.argv.slice(3).map(Number));
const cases = entries(typedFile).filter(
  (r) => !selected.size || selected.has(r.pageid)
);
if (selected.size && cases.length !== selected.size) {
  throw Error('Missing fixture');
}
const cwd = mkdtempSync(join(tmpdir(), 'ut-native-c-'));
const file = language === 'c' ? 'page.c' : 'page.m';
const exe = join(cwd, 'page');
let passed = 0;
try {
  for (const entry of cases) {
    const { pageid } = entry;
    try {
      const { runs } = JSON.parse(
        readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
      );
      const source = typedSource(recipes.get(pageid), language, entry.wide);
      writeFileSync(join(cwd, file), source);
      run(
        'clang',
        [
          '-std=gnu11',
          '-O0',
          '-ftrapv',
          '-Werror',
          '-I',
          resolve('common-library'),
          file,
          '-lm',
          '-o',
          exe,
        ],
        { cwd }
      );
      passed += checkNativeBatch([{ entry, source, runs }], language, exe);
    } catch (error) {
      console.error(
        pageid,
        (error.cause ?? error).message
          .split('\n')
          .slice(0, 4)
          .join(' ')
          .slice(0, 320)
      );
      process.exitCode = 1;
    }
  }
  console.log(`Verified ${passed}/${cases.length} ${language} inputs`);
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
