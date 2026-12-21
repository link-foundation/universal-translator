#!/usr/bin/env node
// Keep the handwritten, controlled-language and binary fixtures. For
// dialects without a post-test, a nonzero sentinel forces the first pass.
// Set it to the new remainder only after incrementing and printing.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import { independentSources } from './integer-fixtures.mjs';

const path = new URL('../../examples/rosetta/1175.json', import.meta.url);
const task = JSON.parse(await readFile(path));
assert.equal(task.revision, 419876);
const handWritten = new Set([
  ...naturalLanguageIds(),
  'c',
  'cpp',
  'csharp',
  'java',
  'python',
  'ruby',
  'swift@1',
  'typescript',
  'wat',
]);
const sources = independentSources(`counter = 0
residue = 1
while residue != 0:
    counter = counter + 1
    print(counter)
    residue = counter % 6`);
const check = process.argv.includes('--check');
for (const [target, source] of Object.entries(sources)) {
  if (!handWritten.has(target)) {
    if (check) {
      assert.equal(task.sources[target], source, target);
    } else {
      task.sources[target] = source;
    }
  }
}
if (!check) {
  await writeFile(path, `${JSON.stringify(task, null, 2)}\n`);
}
console.log('Loops/Do-while', Object.keys(task.sources).length + 1, 'profiles');
