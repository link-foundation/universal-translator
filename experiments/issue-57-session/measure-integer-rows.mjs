// Measure the recursive query independently when the flow reader rejects
// a fixture. Only use with reviewed, finite programs from the repository.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

for (const id of process.argv.slice(2)) {
  assert.match(id, /^\d+$/u);
  const fixture = new URL(`../../examples/rosetta/${id}.json`, import.meta.url);
  const {
    sources: { sql },
    runs,
  } = JSON.parse(await readFile(fixture, 'utf8'));
  const jumps = [];
  const lines = sql.trim().split('\n');
  const end = lines.pop();
  assert.equal(
    end,
    'SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick;'
  );
  for (const [i, line] of lines.entries()) {
    const match = /^ {2}FROM ut_run WHERE ut_pc = (\d+)$/u.exec(line);
    if (!match) {
      continue;
    }
    const pc = Number(match[1]);
    if (!lines[i - 1].startsWith(`  SELECT ut_tick + 1, ${pc + 1}, NULL, `)) {
      jumps.push(pc);
    }
  }
  const input = `${lines.join('\n')}
SELECT MAX(ut_tick), SUM(ut_pc IN (${jumps.join(', ')})), group_concat(ut_row, char(10))
FROM ut_run;`;
  const [rows, transitions, output] = execFileSync(
    'sqlite3',
    ['-batch', ':memory:'],
    { input, encoding: 'utf8' }
  ).split('|');
  assert.equal(output, runs[0].stdout);
  console.log(
    JSON.stringify({ id, rows: Number(rows), transitions: Number(transitions) })
  );
}
