// Only the reviewed inputs in the examples directory are eligible.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { fixtureGroups } from '../../examples/rosetta/priority/fixtures.mjs';

const catalog = await readCatalog();
for (const [tasks, build] of fixtureGroups) {
  for (const task of tasks) {
    const page = catalog.find(({ pageid }) => pageid === task.pageid);
    assert.equal(page.revision, task.revision);
    const fixture = build(task);
    const file = new URL(
      `../../examples/rosetta/${page.pageid}.json`,
      import.meta.url
    );
    if (process.argv.includes('--check')) {
      assert.deepEqual(JSON.parse(await readFile(file)), fixture);
    } else {
      await writeFile(file, `${JSON.stringify(fixture, null, 2)}\n`);
    }
    console.log(
      page.pageid,
      page.title,
      task.inputs?.length ?? fixture.runs.length,
      task.inputs ? 'calls' : 'runs'
    );
  }
}
