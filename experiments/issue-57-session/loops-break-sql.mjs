import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'sql';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.sql',
    import.meta.url
  ),
  'utf8'
);
assert.equal(source, task.sources[target]);
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  [target],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS SQLite native replay and recursive read-back');

const observe = (sql, fixture = {}) =>
  observeProgram(sql, target, fixture).stdout;
const draw = (limit) => `SELECT ut_random_below(${limit});`;
const tape = (...values) => ({ randomDraws: { bound: 20, values } });
assert.equal(observe(draw(1)), '0\n');
const max = 2_147_483_647;
const stock = Number(observe(draw(max)).trim());
assert(stock >= 0 && stock < max && Number.isInteger(stock));
assert.equal(
  observe(draw(max), { randomDraws: { bound: max, values: [max - 1] } }),
  `${max - 1}\n`
);
for (const limit of ['0', '-1', '2147483648', '1.0', "'1'", 'NULL']) {
  assert.throws(() => observe(draw(limit)), /invalid bounded random draw/u);
}
assert.throws(() => observe(source, tape(0, 10)), /fixture exhaustion/u);
assert.throws(() => observe(source, tape(10, 0)), /unused random draws/u);
assert.throws(
  () => observe(source.replace('THEN 20', 'THEN 19'), tape(0, 10)),
  /bound differs/u
);
assert.equal(observe("SELECT 'ut_random_below(';"), 'ut_random_below(\n');
assert.equal(
  observe("SELECT 'ut_random_below(' AS [quoted ' alias];"),
  'ut_random_below(\n'
);
assert.equal(observe('SELECT [UT_RANDOM_BELOW] /* bound */ (1);'), '0\n');
console.log('PASS SQLite validates native draw bounds and consumption');

const unreachableSecond = task.source
  .replace('const first', 'const ut_draw_ordinal')
  .replace('console.log(first)', 'console.log(ut_draw_ordinal)')
  .replace('first === 10', 'ut_draw_ordinal === 0')
  .replace('* 20', '* 1')
  .replace('* 20', `* ${max}`);
const nearMisses = [
  source.replace('UNION ALL', 'UNION'),
  source.replace('phase = 1 OR', 'phase = 0 OR'),
  source.replace('ELSE 20', 'ELSE 19'),
  source.replace('WHERE phase', 'WHERE step'),
  source.replace('<> 10', '<> 20'),
  source.replace('ORDER BY step', 'ORDER BY candidate'),
  source.replaceAll('candidate', 'current_time'),
  source.replace('ut_random_below(20)', 'ut_random_below(20.0)'),
  `${source}SELECT 42;\n`,
];
for (const engine of engines) {
  const generated = engine.translate(unreachableSecond, 'javascript', target);
  assert.match(generated, /2147483647/u);
  engine.assertMeaning(generated, unreachableSecond, target);
  assert.equal(observe(generated), '0\n');
  for (const invalid of nearMisses) {
    assert.notEqual(invalid, source);
    assert.throws(() => engine.translate(invalid, target, 'javascript'));
  }
  assert.throws(
    () =>
      engine.translate(
        task.source.replace('first === 10', 'first === 20'),
        'javascript',
        target
      ),
    /non-query-program/u
  );
  console.log(
    `PASS ${engine.name} verifies SQLite exit shape and distinct limits`
  );
}
