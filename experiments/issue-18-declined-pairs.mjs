// List every (example program, target) pair the translator declines, with
// the capability and the reason, and whether a golden translation exists.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createTranslator } from '../js/src/index.js';
import { extensions } from '../examples/programs/verify-native.mjs';

const translator = createTranslator();
const dir = 'examples/programs';
const tasks = readdirSync(dir)
  .filter((f) => f.endsWith('.js'))
  .map((f) => f.slice(0, -3));
const targets = [...translator.languages().map((l) => l.id)];
for (const task of tasks) {
  const source = readFileSync(join(dir, `${task}.js`), 'utf8');
  for (const to of targets) {
    let declined;
    try {
      declined = translator.unsupportedConcepts(source, 'javascript', to);
    } catch (error) {
      console.log(`${task}\t${to}\tERROR\t${error.message}`);
      continue;
    }
    if (declined.length === 0) {
      continue;
    }
    const golden = join(
      dir,
      'translated',
      task,
      `${task}${extensions[to] ?? ''}`
    );
    console.log(
      `${task}\t${to}\t${declined.map((d) => d.concept).join(',')}\tgolden=${existsSync(golden)}`
    );
  }
}
