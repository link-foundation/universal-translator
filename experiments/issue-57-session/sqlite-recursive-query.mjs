import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import gcd from '../../examples/rosetta/790.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [rust] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');

const fixture = '../../examples/rosetta/greatest-common-divisor/gcd.sql';
assert.equal(read(fixture), gcd.sources.sql);
for (const [file, runs] of [
  [fixture, gcd.runs],
  ['sqlite-recursive-state.sql', [{ stdout: '1\n9\n' }]],
]) {
  const sql = read(file);
  assertBehavior(observeProgram, sql, 'sql', runs);
  for (const engine of engines) {
    verifySource({ sources: { sql }, runs }, 'sql', engine);
    const written = engine.translate(sql, 'sql', 'sql');
    engine.assertMeaning(sql, written, 'sql', 'sql');
    assertBehavior(observeProgram, written, 'sql', runs);
    console.log(
      `${engine.name} verified SQLite ${file} lifting and regeneration`
    );
  }
}

const closed = {
  source: read('sqlite-closed-integer-function.mjs'),
  runs: [{ stdout: '3\n1\n11\n' }],
};
const sum = {
  source: read('sqlite-recursive-sum.js'),
  runs: [{ stdout: '19\n7\n19\n' }],
};
assertBehavior(observeProgram, closed.source, 'javascript', closed.runs);
assertBehavior(observeProgram, sum.source, 'javascript', sum.runs);
for (const engine of engines) {
  verifyPair(gcd, 'sql', engine);
  verifyPair(closed, 'sql', engine);
  verifyPair(sum, 'sql', engine);
  console.log(
    `${engine.name} verified native SQLite output and recursive read-back for GCD, lazy branches and a recursive sum`
  );
}
