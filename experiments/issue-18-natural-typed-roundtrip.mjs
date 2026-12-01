// Read every natural text of every task back through the full pipeline
// (reading, type inference, meaning rules) and report the difference.
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator } from '../js/src/index.js';
import { meaningDifference } from '../js/src/meta/tree.js';
import { naturalLanguageIds } from '../js/src/natural/catalog.js';

const translator = createTranslator();
const tasks = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const all = readdirSync('examples/programs')
  .filter((f) => f.endsWith('.js'))
  .map((f) => f.slice(0, -3));
for (const task of tasks.length ? tasks : all) {
  const meta = translator.toMeta(
    readFileSync(`examples/programs/${task}.js`, 'utf8'),
    'javascript'
  );
  for (const language of naturalLanguageIds()) {
    const text = translator.fromMeta(meta, language);
    const back = translator.toMeta(text, language);
    const difference = meaningDifference(meta, back);
    if (difference) {
      console.log(`${task} ${language}: ${difference}`);
    }
  }
  console.log(`${task}: done`);
}
