// Read the task requirements from verified revisions, without printing the
// often much larger contributed solutions. Keep local extracts out of Git.
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { cachedRevision } from './cache-pinned-revisions.mjs';

const pages = new Set(process.argv.slice(2).map(Number));
for (const task of await readCatalog()) {
  if (pages.size && !pages.has(task.pageid)) {
    continue;
  }
  const { wikitext } = await cachedRevision(task);
  const statement = wikitext.split(/^={2,}\s*\{\{header\s*[:|]/imu, 1)[0];
  console.log(JSON.stringify({ ...task, statement: statement.trim() }));
}
