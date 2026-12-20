// Only the reviewed inputs in the examples directory are eligible.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import {
  functions,
  functionFixture,
} from '../../examples/rosetta/priority/functions.mjs';
import {
  characterTasks,
  characterFixture,
} from '../../examples/rosetta/priority/character-input.mjs';
import {
  games,
  gameFixture,
} from '../../examples/rosetta/priority/guessing.mjs';
import {
  dictionaries,
  dictionaryFixture,
} from '../../examples/rosetta/priority/dictionary.mjs';
import {
  lineTasks,
  lineFixture,
} from '../../examples/rosetta/priority/line-input.mjs';
import {
  fileTasks,
  fileFixture,
} from '../../examples/rosetta/priority/file-input.mjs';

const catalog = await readCatalog();
for (const [tasks, build] of [
  [functions, functionFixture],
  [lineTasks, lineFixture],
  [games, gameFixture],
  [dictionaries, dictionaryFixture],
  [characterTasks, characterFixture],
  [fileTasks, fileFixture],
]) {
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
