// Screen classes compiled with the private static convention in typed-recipes.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
const [directory, ...pages] = process.argv.slice(2);
const failures = new Map();
const accepted = [];
for (const line of readFileSync(typedFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, jvm } = JSON.parse(line);
  if (jvm || (pages.length && !pages.includes(String(pageid)))) {
    continue;
  }
  const file = join(directory, String(pageid), 'Main.class');
  if (!existsSync(file)) {
    continue;
  }
  try {
    checkedTranslation(engine, readFileSync(file), 'jvm-class', 'javascript');
    accepted.push(pageid);
  } catch (error) {
    const key = error.message
      .split('\n')[0]
      .replace(/^Cannot read JVM class at byte \d+: /u, '')
      .slice(0, 100);
    const related = failures.get(key) ?? [];
    related.push(pageid);
    failures.set(key, related);
  }
}
for (const [key, ids] of [...failures].sort(
  (a, b) => b[1].length - a[1].length
)) {
  console.log(ids.length, key, ids.slice(0, 3).join(' '));
}
console.log('Candidates', accepted.length, accepted.join(' '));
