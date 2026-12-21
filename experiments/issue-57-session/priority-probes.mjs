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

const [binary, ...args] = process.argv.slice(2);
const pages = args.filter((arg) => arg !== '--readback');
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
  if (task.pageid === 11717 && process.env.UT_LES_MISERABLES) {
    const bytes = await readFile(process.env.UT_LES_MISERABLES);
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      'b04459f038249004b264f4a2c42105955904702b97d8ebbd6f9b4bece315c734',
      'Unexpected Project Gutenberg edition'
    );
    const { frequencyRun } =
      await import('../../examples/rosetta/priority/word-frequency.mjs');
    const run = frequencyRun(bytes.toString('utf8'), 10);
    // Independent line-by-line Python Counter on the pinned bytes.
    assert.equal(
      run.stdout,
      `the 40910
of 19835
and 14872
a 14500
to 13872
in 11157
he 9646
was 8620
that 7909
it 6646
`
    );
    fixture.runs.push(run);
    console.log('Checking ten most frequent words in Les Misérables');
    console.log(run.stdout);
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
  if ([1440, 1447].includes(task.pageid) && process.env.UT_READINGS) {
    const bytes = await readFile(process.env.UT_READINGS);
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      'd93bd3e82631827fadf0d3a5d16eaa5ddf99900873720d3f9599772d3026b72a',
      'Unexpected station readings'
    );
    const { readingsRun } =
      await import('../../examples/rosetta/priority/readings.mjs');
    const run = readingsRun(task.pageid, bytes.toString('utf8'));
    fixture.runs.push(run);
    console.log(
      'Checking 5,471 station records',
      run.stdout.trim().split('\n').slice(-5)
    );
  }
  if (task.pageid === 14165 && process.env.UT_TRACEBACK_SAMPLE === '1') {
    const { cachedRevision } = await import('./cache-pinned-revisions.mjs');
    const { sha1, wikitext } = await cachedRevision(task);
    assert.equal(sha1, 'd8bff8b34363f382f2749ee411cbd662f194721f');
    const [sample, expected] = wikitext.matchAll(/<pre>\n([\s\S]*?)<\/pre>/gu);
    const prefix = 'cat Traceback.txt :\n\n';
    assert(sample[1].startsWith(prefix));
    assert.equal(expected[1].split('----------------\n').length, 5);
    fixture.runs.push({
      files: { 'Traceback.txt': sample[1].slice(prefix.length) },
      stdout: expected[1],
    });
    console.log(
      'Checking all four expected paragraphs from the pinned revision'
    );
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
      readbackTargets: args.includes('--readback') ? group.readbackTargets : [],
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
