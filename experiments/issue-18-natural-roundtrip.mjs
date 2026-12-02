// Read every natural text of a task back and report the meaning difference.
import { readFileSync } from 'node:fs';
import { createTranslator } from '../js/src/index.js';
import { meaningDifference } from '../js/src/meta/tree.js';
import { readNatural } from '../js/src/natural/reader.js';
import { naturalLanguageIds } from '../js/src/natural/catalog.js';

const translator = createTranslator();
const [task] = process.argv.slice(2);
const meta = translator.toMeta(
  readFileSync(`examples/programs/${task}.js`, 'utf8'),
  'javascript'
);
for (const language of naturalLanguageIds()) {
  const text = translator.fromMeta(meta, language);
  const back = readNatural(text, language);
  const difference = meaningDifference(meta, back);
  console.log(`${language}: ${difference ?? 'same'}`);
  if (difference && process.argv.includes('--text')) {
    console.log(text);
  }
}
