#!/usr/bin/env node
// Owned texts examples: a text built at run time is an owned String in Rust.
//
// Written: the Rust written for owned-texts.ts is the expected file, rustc
// compiles it, the program prints the bytes of the original, and the written
// program reads back to the meta program it came from.
//
// Common library: the same program written with calls of the common library,
// whose operations take a &str, is compiled with the library and prints the
// same bytes.
//
// Read: the hand-written owned-spellings.rs reads as the expected Python,
// and both programs print the same bytes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const file = (name) => new URL(`./${name}`, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8');
const options = { encoding: 'utf8', maxBuffer: 64 * 1024, stdio: 'pipe' };
const run = (command, ...words) => execFileSync(command, words, options);

const translator = createTranslator();
const meta = translator.toMeta(read('owned-texts.ts'), 'typescript');
const written = translator.fromMeta(meta, 'rust');
assert.equal(written, read('owned-texts.rs'));
assert.equal(
  meaningDifference(meta, translator.toMeta(written, 'rust')),
  undefined
);
assert.equal(
  translator.translate(read('owned-spellings.rs'), 'rust', 'python'),
  read('owned-spellings.py')
);

const folder = mkdtempSync(join(tmpdir(), 'owned-texts-'));
try {
  const compiled = (name) => {
    const binary = join(folder, name);
    run('rustc', '-o', binary, fileURLToPath(file(`${name}.rs`)));
    return run(binary);
  };
  assert.equal(compiled('owned-texts'), read('owned-texts.txt'));
  const program = join(folder, 'library.rs');
  writeFileSync(
    program,
    translator.fromMeta(meta, 'rust', { commonLibrary: true })
  );
  copyFileSync(
    file('../../common-library/common_library.rs'),
    join(folder, 'common_library.rs')
  );
  run('rustc', '-o', join(folder, 'library'), program);
  assert.equal(run(join(folder, 'library')), read('owned-texts.txt'));
  assert.equal(
    compiled('owned-spellings'),
    run('python3', fileURLToPath(file('owned-spellings.py')))
  );
} finally {
  rmSync(folder, { recursive: true, force: true });
}
console.log(
  'PASS owned texts: written Rust, its meta program and its output bytes'
);
console.log('PASS owned texts: the common library route and its output bytes');
console.log('PASS owned spellings: read Rust and its output bytes');
