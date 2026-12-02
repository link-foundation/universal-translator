#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extensions,
  libraryFiles,
  runners,
} from '../programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';

const targets = process.argv.slice(2);
const source = new URL('./growing-text.js', import.meta.url);
const input = readFileSync(source, 'utf8');
const expected = runners.javascript.run(fileURLToPath(source));
const translator = createTranslator();
const folder = mkdtempSync(join(tmpdir(), 'growing-text-'));
try {
  for (const target of targets.length
    ? targets
    : ['c', 'objc', 'fortran', 'pascal', 'ada', 'zig']) {
    for (const commonLibrary of [false, true]) {
      const mode = commonLibrary ? 'common library' : 'native';
      const directory = join(folder, `${target}-${mode.replace(' ', '-')}`);
      mkdirSync(directory);
      const program = join(directory, `main${extensions[target]}`);
      const library = [];
      if (commonLibrary) {
        for (const name of [libraryFiles[target]].flat()) {
          const local = join(directory, name);
          copyFileSync(
            new URL(`../../common-library/${name}`, import.meta.url),
            local
          );
          library.push(local);
        }
      }
      writeFileSync(
        program,
        translator.translate(input, 'javascript', target, { commonLibrary })
      );
      assert.equal(
        runners[target].run(program, library),
        expected,
        `${target} ${mode}`
      );
      console.log(`PASS growing text: ${target} (${mode})`);
    }
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
