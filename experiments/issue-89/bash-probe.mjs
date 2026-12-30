// Verify pinned runs for selected controlled pages in Bash and JS read-back.
// Example: bun --smol experiments/issue-89/bash-probe.mjs 1535 10230
import { readFileSync } from 'node:fs';
import { bashSource } from '../../examples/rosetta/priority/bash.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const pages = new Set(process.argv.slice(2).map(Number));
if (!pages.size) {
  throw new Error('Provide one or more Rosetta page IDs');
}
const engine = javascriptEngine();
const observe = fixtureObserver();
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!pages.delete(pageid)) {
    continue;
  }
  try {
    const source = bashSource(rows);
    const js = checkedTranslation(engine, source, 'bash', 'javascript');
    const file = new URL(`../${pageid}.json`, controlledFile);
    const { runs } = JSON.parse(readFileSync(file, 'utf8'));
    assertBehavior(observeProgram, source, 'bash', runs);
    assertBehavior(observe, js, 'javascript', runs);
    console.log(pageid, 'ok');
  } catch (error) {
    console.error(pageid, error.message);
    process.exitCode = 1;
  }
  if (!pages.size) {
    break;
  }
}
if (pages.size) {
  throw new Error(`Missing controlled pages ${[...pages].join(', ')}`);
}
