// Only the reviewed inputs in the examples directory are eligible.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { format, resolveConfig } from 'prettier';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { fixtureGroups } from '../../examples/rosetta/priority/fixtures.mjs';

const selected = new Set(
  process.argv.slice(2).filter((arg) => arg !== '--check')
);
for (const page of selected) {
  assert.ok(
    fixtureGroups.some(([tasks]) =>
      tasks.some(({ pageid }) => String(pageid) === page)
    ),
    `Unknown priority page ${page}`
  );
}
const catalog = await readCatalog();
const config = await resolveConfig(
  new URL('../../examples/rosetta/', import.meta.url)
);
for (const [tasks, build] of fixtureGroups) {
  for (const task of tasks) {
    if (selected.size && !selected.has(String(task.pageid))) {
      continue;
    }
    const page = catalog.find(({ pageid }) => pageid === task.pageid);
    assert.equal(page.revision, task.revision);
    const fixture = build(task);
    const file = new URL(
      `../../examples/rosetta/${page.pageid}.json`,
      import.meta.url
    );
    const text = await format(JSON.stringify(fixture, null, 2), {
      ...config,
      parser: 'json',
    });
    if (process.argv.includes('--check')) {
      assert.equal(await readFile(file, 'utf8'), text, file.pathname);
    } else {
      await writeFile(file, text);
    }
    console.log(
      page.pageid,
      page.title,
      task.inputs?.length ?? fixture.runs.length,
      task.inputs ? 'calls' : 'runs'
    );
  }
}
