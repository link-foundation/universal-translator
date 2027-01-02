// Check unreviewed controlled SQL readers without executing the programs.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const selected = new Set(process.argv.slice(2).map(Number));
const engine = javascriptEngine();
const input = createReadStream('examples/rosetta/priority/controlled.jsonl');
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (
    selected.size
      ? !selected.has(pageid)
      : profiles.sql.reviewed.includes(pageid)
  ) {
    continue;
  }
  let stage = 'render';
  try {
    const sql = profiles.sql.render(rows);
    stage = 'read';
    checkedTranslation(engine, sql, 'sql', 'javascript');
    console.log(pageid, 'accepted');
  } catch (error) {
    console.log(
      pageid,
      stage,
      (error.cause ?? error).message.split('\n')[0].slice(0, 160)
    );
    if (process.env.ROSETTA_VERBOSE === '1' && stage === 'read') {
      console.error(
        (error.cause ?? error).stack.split('\n').slice(1, 6).join('\n')
      );
    }
  }
}
