#!/usr/bin/env node
// Print the translation of a JavaScript program into the given targets.
//
//   node experiments/issue-23-translate.mjs <file.js> fortran pascal ada lean
import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../js/src/translator.js';

const [file, ...targets] = process.argv.slice(2);
const translator = createGrammarTranslator();
const meta = translator.toMeta(readFileSync(file, 'utf8'), 'javascript');
for (const target of targets) {
  console.log(`=== ${target}`);
  try {
    console.log(translator.fromMeta(meta, target, { from: 'javascript' }));
  } catch (error) {
    console.log(`ERROR ${error.message}`);
  }
}
