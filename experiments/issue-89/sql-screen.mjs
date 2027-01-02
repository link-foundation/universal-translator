// Separate independent recipe gaps from unsupported JavaScript lowerings
// on a bounded selection. Only sql-survey checks actual native results.
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { createTranslator } from '../../js/src/index.js';

const selected = new Set(process.argv.slice(2).map(Number));
if (!selected.size) {
  throw new Error('Supply candidate page IDs');
}
const translator = createTranslator();
const base = new URL('../../examples/rosetta/', import.meta.url);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (!selected.has(pageid) || profiles.sql.reviewed.includes(pageid)) {
    continue;
  }
  const { source, sources } = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  if (Object.hasOwn(sources, 'sql')) {
    console.log(pageid, 'standalone');
    continue;
  }
  let status = 'accepted';
  try {
    translator.translate(source, 'javascript', 'sql');
  } catch (error) {
    status = 'rejected';
    if (process.env.UT_SQL_TRACE) {
      console.error(pageid, error.message.split('\n')[0]);
    }
  }
  let phase = 'render';
  try {
    const sql = profiles.sql.render(rows);
    phase = 'parse';
    translator.toMeta(sql, 'sql');
    console.log(pageid, status, 'parsed');
  } catch (error) {
    console.log(
      pageid,
      status,
      phase,
      error.message.split('\n')[0].slice(0, 100)
    );
  }
}
