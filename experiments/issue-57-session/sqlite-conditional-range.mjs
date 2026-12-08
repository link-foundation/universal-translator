import { readFile } from 'node:fs/promises';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const source = await readFile(
  new URL('./sqlite-conditional-range.js', import.meta.url),
  'utf8'
);
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const [label, program, stdout] of [
  ['mixed ordered rows', source, "it's 🌍\n2\n\n6\n\n10\n"],
  ['empty range', source.replace('item < 6', 'item < 0'), ''],
  [
    'short-circuited modulo',
    source.replace('item * 2', '8 % item'),
    "it's 🌍\n0\n\n2\n\n3\n",
  ],
]) {
  for (const engine of engines) {
    verifyPair({ source: program, runs: [{ stdout }] }, 'sql', engine);
    console.log(`${engine.name} verifies SQLite output for ${label}`);
  }
}
