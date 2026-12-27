#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { independentSources } from './integer-fixtures.mjs';
import { binaries } from './fixture-binaries.mjs';

const catalog = await readCatalog();
const pages = new Set(
  process.argv
    .slice(2)
    .filter((arg) => arg !== '--check')
    .map(Number)
);
for (const page of pages) {
  assert.ok(
    tasks.some((task) => task.pageid === page),
    `Unknown integer search ${page}`
  );
}
for (const {
  pageid,
  revision,
  sqlTemporaries,
  narrowRocqState,
  expected,
  stdoutFormat,
  js,
  python,
} of tasks) {
  if (pages.size && !pages.has(pageid)) {
    continue;
  }
  const task = catalog.find((t) => t.pageid === pageid);
  assert.equal(task.revision, revision);
  const path = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const sources = independentSources(python, sqlTemporaries, narrowRocqState);
  const contract = {
    revision,
    source: `${js}\n`,
    sources,
    runs: [
      {
        stdout: [...expected, ''].join('\n'),
        ...(stdoutFormat && { stdoutFormat }),
      },
    ],
    binaries: await binaries(sources),
  };
  if (process.argv.includes('--check')) {
    assert.deepEqual(JSON.parse(await readFile(path)), contract);
  } else {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(
    pageid,
    task.title,
    Object.keys(sources).length + 1,
    'textual profiles,',
    expected.length,
    'outputs'
  );
}
