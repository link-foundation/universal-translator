// Run from the repository root with Bun and the SQLite command line.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
const selected = process.argv.slice(2).map(Number);
for (const id of selected.length
  ? selected
  : [2502, 9242, 10225, 10508, 13005, 13300, 18628, 21051]) {
  const fixture = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const sql = checkedTranslation(engine, fixture.source, 'javascript', 'sql');
  checkedTranslation(engine, sql, 'sql', 'javascript');
  const result = Bun.spawnSync(['sqlite3', '-batch', '-bail', ':memory:'], {
    stdin: Buffer.from(sql),
  });
  assert.equal(result.exitCode, 0, result.stderr.toString());
  assert.equal(fixture.runs.length, 1);
  assert.equal(result.stdout.toString(), fixture.runs[0].stdout);
  console.log(id, 'PASS JavaScript to SQL, SQL readback and SQLite stdout');
}
