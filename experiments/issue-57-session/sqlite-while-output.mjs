import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const sql = await readFile(
  new URL(
    '../../examples/rosetta/loops-while/loops-while.sql',
    import.meta.url
  ),
  'utf8'
);
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const [seed, stdout] of [
  [-14, '2\n1\n0\n1\n'],
  [0, ''],
]) {
  const independent = sql
    .replace('(0, 1024)', `(0, ${seed})`)
    .replaceAll('1 <= amount', 'amount < 0')
    .replace('SELECT amount FROM', 'SELECT abs(amount % 3) FROM');
  const test = {
    source: `let remaining = ${seed};
      while (remaining < 0) {
        console.log(Math.abs(remaining % 3));
        remaining = Math.trunc(remaining / 2);
      }`,
    sources: { sql: independent },
    runs: [{ stdout }],
  };
  assertBehavior(observeProgram, independent, 'sql', test.runs);
  for (const engine of engines) {
    verifyPair(test, 'sql', engine);
    verifySource(test, 'sql', engine);
    console.log(
      `${engine.name} verifies ordered SQLite output with seed ${seed}`
    );
  }
}
