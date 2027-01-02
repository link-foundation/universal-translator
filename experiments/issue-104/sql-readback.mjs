// Check unreviewed controlled SQL readers without executing the programs.
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const selected = new Set(process.argv.slice(2).map(Number));
const engine = javascriptEngine();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (
    selected.size
      ? !selected.has(pageid)
      : profiles.sql.reviewed.includes(pageid)
  ) {
    continue;
  }
  const { sources } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  if (Object.hasOwn(sources, 'sql')) {
    console.log(pageid, 'standalone');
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
