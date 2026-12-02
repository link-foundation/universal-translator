// Show the meta difference of a task written in a language and read back.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../js/src/index.js';
import { meaningDifference } from '../js/src/meta/tree.js';
import { splitVersion } from '../js/src/formal/versions.js';
import { formatMeta } from '../js/src/meta/notation.js';

const translator = createTranslator();
const [task, ...targets] = process.argv.slice(2);
const source = readFileSync(`examples/programs/${task}.js`, 'utf8');
const meta = translator.toMeta(source, 'javascript');
for (const target of targets) {
  const written = translator.fromMeta(meta, target);
  const back = translator.toMeta(written, splitVersion(target).id);
  console.log(`===== ${task} -> ${target}: ${meaningDifference(meta, back)}`);
  console.log(written);
  if (process.argv.includes('--meta')) {
    console.log(formatMeta(meta));
    console.log('--- back');
    console.log(formatMeta(back));
  }
}
