#!/usr/bin/env node
// Compare the executable Rocq translation with its JavaScript source.
// Optionally pass the path to the Rust CLI as the first argument.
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
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryFiles, runners } from '../examples/programs/verify-native.mjs';
import { createTranslator } from '../js/src/index.js';

const binary = process.argv[2];
const translator = createTranslator();
const cases = [
  ['lean-io-short-circuit.js', 'skip\nfirst\nsecond\nthird\n'],
  ['lean-io-short-circuit.js', 'read\nfirst\nsecond\nthird\n'],
  ['rocq-io-flow.js', 'more\nmore\nstop\nno\nmaybe\nunused\nfinal\n'],
  ['rocq-io-flow.js', 'stop\nyes\nunused\nfinal\n'],
];

for (const [file, input] of cases) {
  const cwd = mkdtempSync(join(tmpdir(), 'rocq-io-'));
  try {
    const sourceFile = fileURLToPath(new URL(file, import.meta.url));
    const source = readFileSync(sourceFile, 'utf8');
    const target = join(cwd, 'program.v');
    writeFileSync(
      target,
      binary
        ? execFileSync(
            resolve(binary),
            ['translate', 'javascript', 'rocq', sourceFile, '--all-or-nothing'],
            { encoding: 'utf8' }
          )
        : translator.fromMeta(translator.toMeta(source, 'javascript'), 'rocq', {
            from: 'javascript',
          })
    );
    for (const library of libraryFiles.rocq) {
      copyFileSync(
        new URL(`../common-library/${library}`, import.meta.url),
        join(cwd, library)
      );
    }
    const execution = { cwd, args: ['café', '-two words', ''], input };
    assert.equal(
      runners.rocq.run(target, [], execution),
      runners.javascript.run(sourceFile, [], execution),
      file
    );
    console.log(`PASS ${file} with ${JSON.stringify(input)}`);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}
