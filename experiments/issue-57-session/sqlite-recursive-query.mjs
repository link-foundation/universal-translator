import { readFileSync } from 'node:fs';
import gcd from '../../examples/rosetta/790.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [rust] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const [file, runs] of [
  ['gcd-recursive-query.sql', gcd.runs],
  ['sqlite-recursive-state.sql', [{ stdout: '1\n9\n' }]],
]) {
  const sql = readFileSync(new URL(file, import.meta.url), 'utf8');
  assertBehavior(observeProgram, sql, 'sql', runs);
  for (const engine of engines) {
    verifySource({ sources: { sql }, runs }, 'sql', engine);
    console.log(`${engine.name} verified SQLite ${file} lifting and read-back`);
  }
}
