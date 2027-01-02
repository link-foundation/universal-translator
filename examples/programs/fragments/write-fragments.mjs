#!/usr/bin/env node
// Write the translation of every fragment in this folder (a statement, a
// block, functions or a whole program) into every grammar language under
// translated/<fragment>/. The JavaScript and Rust tests compare their output
// with these files and read each of them back into the same JavaScript
// fragment, so both implementations stay in step.
//
//   node examples/programs/fragments/write-fragments.mjs          # rewrite
//   node examples/programs/fragments/write-fragments.mjs --check  # drift

import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGrammarTranslator } from '../../../js/src/translator.js';
import { grammarLanguageIds } from '../../../js/src/formal/languages.js';
import {
  exampleKinds,
  exampleParts,
  writeExamplePart,
} from '../../universal-app/src/examples.js';
import { extensions } from '../verify-native.mjs';
import { writeOrCheck } from '../write-translations.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const translator = createGrammarTranslator();

/** Every JavaScript fragment in this folder: its name and its source. */
export function fragmentSources() {
  return readdirSync(folder)
    .filter((file) => file.endsWith('.js'))
    .sort()
    .map((file) => ({
      name: basename(file, '.js'),
      source: readFileSync(join(folder, file), 'utf8'),
    }));
}

/** The golden file of a fragment in a language. */
export function fragmentPath(name, language) {
  return join(folder, 'translated', name, `${name}${extensions[language]}`);
}

export function expectedFragments() {
  return fragmentSources().flatMap(({ name, source }) =>
    grammarLanguageIds.map((target) => ({
      name,
      target,
      path: fragmentPath(name, target),
      text: translator.translateFragment(source, 'javascript', target),
    }))
  );
}

// Rust doesn't run the web picker. Give it precisely the same inputs,
// including nested operands and repeated selections, without target goldens.
export function demoInputs() {
  const lines = [];
  const programs = join(folder, '..');
  const names = readdirSync(programs).filter((name) => name.endsWith('.js'));
  for (const name of names.sort()) {
    const source = readFileSync(join(programs, name), 'utf8');
    const meta = translator.toMeta(source, 'javascript');
    for (const kind of exampleKinds) {
      if (kind === 'Program') {
        continue;
      }
      const inputs = exampleParts(meta, kind).map((part) =>
        writeExamplePart(translator, meta, kind, part)
      );
      lines.push(JSON.stringify([name, kind, inputs]));
    }
  }
  return {
    path: join(folder, 'demo-inputs.jsonl'),
    text: `${lines.join('\n')}\n`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeOrCheck([...expectedFragments(), demoInputs()]);
}
