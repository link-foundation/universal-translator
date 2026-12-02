#!/usr/bin/env node
// Compare executable Rocq and machine translations with their JavaScript source.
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
import {
  extensions,
  libraryFiles,
  runners,
} from '../examples/programs/verify-native.mjs';
import { createTranslator } from '../js/src/index.js';

const [binary, requested] = process.argv.slice(2);
const dialects = requested ? [requested] : ['rocq', 'wat', 'cil', 'jvm'];
const translator = createTranslator();
const cases = [
  ['lean-io-short-circuit.js', 'skip\nfirst\nsecond\nthird\n'],
  ['lean-io-short-circuit.js', 'read\nfirst\nsecond\nthird\n'],
  ['rocq-io-flow.js', 'more\nmore\nstop\nno\nmaybe\nunused\nfinal\n'],
  ['rocq-io-flow.js', 'stop\nyes\nunused\nfinal\n'],
];

for (const dialect of dialects) {
  for (const [file, input] of cases) {
    if (dialect !== 'rocq' && file === 'lean-io-short-circuit.js') {
      continue;
    }
    verify(dialect, file, input);
  }
  if (dialect !== 'rocq') {
    verify(dialect, 'machine-io-values.js', '');
  }
}

function verify(dialect, file, input) {
  const cwd = mkdtempSync(join(tmpdir(), `${dialect}-io-`));
  try {
    writeFileSync(join(cwd, 'input.txt'), 'café\r\n\n');
    const sourceFile = fileURLToPath(new URL(file, import.meta.url));
    const source = readFileSync(sourceFile, 'utf8');
    const target = join(cwd, `program${extensions[dialect]}`);
    writeFileSync(
      target,
      binary
        ? execFileSync(
            resolve(binary),
            [
              'translate',
              'javascript',
              dialect,
              sourceFile,
              '--all-or-nothing',
            ],
            { encoding: 'utf8' }
          )
        : translator.fromMeta(
            translator.toMeta(source, 'javascript'),
            dialect,
            {
              from: 'javascript',
            }
          )
    );
    for (const library of libraryFiles[dialect] ?? []) {
      copyFileSync(
        new URL(`../common-library/${library}`, import.meta.url),
        join(cwd, library)
      );
    }
    const execution = { cwd, args: ['café', '-two words', ''], input };
    assert.equal(
      runners[dialect].run(target, [], execution),
      runners.javascript.run(sourceFile, [], execution),
      file
    );
    console.log(`PASS ${file} -> ${dialect} with ${JSON.stringify(input)}`);
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}
