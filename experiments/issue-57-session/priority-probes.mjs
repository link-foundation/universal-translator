// Run reviewed four-language references and their direct native translations.
// Use only the committed fixtures, never downloaded wiki programs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
  priorityGroups,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import {
  priorityLanguages,
  verificationCounts,
} from '../../scripts/rosetta-coverage.mjs';

const [binary, ...pages] = process.argv.slice(2);
const catalog = await readCatalog();
if (!pages.length) {
  throw new Error('Provide a Rust translator path or - followed by page IDs');
}
const engines = [javascriptEngine()];
if (binary !== '-') {
  engines.push(rustEngine(binary));
}
const totals = verificationCounts();
for (const page of pages) {
  const task = catalog.find(({ pageid }) => pageid === Number(page));
  if (!task) {
    throw new Error(`Unknown page ${page}`);
  }
  const fixture = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${task.pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const [, group] = priorityGroups([task], new Map([[task.pageid, fixture]]));
  if (!group.tasks.length || group.problems.length) {
    throw new Error(
      `Expected a pinned four-language draft for ${page}: ${JSON.stringify(group.problems)}`
    );
  }
  if (task.pageid === 1404 && process.env.UT_MLIJOBS) {
    const bytes = await readFile(process.env.UT_MLIJOBS);
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      'bba0a3c6e758bddc3e32bc42028ab60334ba58ce4e7507802c0ec294643892ff',
      'Unexpected license log'
    );
    fixture.runs.push({
      files: { 'mlijobs.txt': bytes.toString('utf8') },
      stdout: '99\n2008/10/03_08:39:34\n2008/10/03_08:40:40\n',
    });
    console.log('Checking 10,000 license events alongside the short cases');
  }
  const { record, finish } = totals.task();
  let passed = 0;
  let failed = 0;
  verifyContract(
    fixture,
    task,
    engines,
    (error) => {
      console.error(error);
      process.exitCode = 1;
    },
    priorityLanguages,
    {
      direct: true,
      formats: group.formats,
      record: (target, label, ok, pair) => {
        record(target, label, ok, pair);
        if (ok) {
          passed++;
        } else {
          failed++;
        }
      },
    }
  );
  finish();
  console.log(`${page} ${task.title} ${passed} passed, ${failed} failed`);
}
console.log(totals.summary().join('\n'));
