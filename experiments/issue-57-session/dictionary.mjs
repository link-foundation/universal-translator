// The word list is data only. Compare full ordered output for every source
// and direct translation, using the same execution path as the small cases.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import {
  dictionaries,
  dictionaryFixture,
  dictionaryRun,
} from '../../examples/rosetta/priority/dictionary.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';
import {
  priorityLanguages,
  verificationCounts,
} from '../../scripts/rosetta-coverage.mjs';

const [binary, file, ...pages] = process.argv.slice(2);
if (!binary || !file) {
  throw new Error(
    'Usage: dictionary.mjs RUST_TRANSLATOR_OR_- UNIXDICT_FILE [PAGE ...]'
  );
}

for (const page of pages) {
  assert(
    dictionaries.some(({ pageid }) => String(pageid) === page),
    `Unknown dictionary page ${page}`
  );
}

const bytes = await readFile(file);
assert.equal(
  createHash('sha256').update(bytes).digest('hex'),
  'c3c2872e59c307d7e429a6a90c6d3be90746a36bee03389058d0214aa38973bc',
  'Expected the original unixdict.txt from the 2018 archive'
);
const contents = bytes.toString('utf8');
const engines = [javascriptEngine()];
if (binary !== '-') {
  engines.push(rustEngine(binary));
}
const totals = verificationCounts();
for (const task of dictionaries) {
  if (pages.length && !pages.includes(String(task.pageid))) {
    continue;
  }
  const title = `unixdict.txt page ${task.pageid}`;
  const fixture = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${task.pageid}.json`, import.meta.url)
    )
  );
  assert.deepEqual(fixture, dictionaryFixture(task));
  let run;
  if (task.run) {
    assert(
      process.env.UT_WORDS_ALPHA,
      'Set UT_WORDS_ALPHA to the pinned words_alpha.txt file'
    );
    const extra = await readFile(process.env.UT_WORDS_ALPHA);
    assert.equal(
      createHash('sha256').update(extra).digest('hex'),
      '3ed0c94610d8bcf7c11bbb49c56aa49c7234d32b66824df91f554169e572da48',
      'Expected words_alpha.txt at dwyl/english-words commit 20f5cc9b'
    );
    run = task.run(contents, extra.toString('utf8'));
  } else {
    run = dictionaryRun(task, contents);
  }
  const words = run.stdout.trimEnd().split('\n');
  assert.equal(words.length, task.count, title);
  console.log(title, words.length, 'expected output rows');
  if (process.env.ROSETTA_VERBOSE === '1') {
    console.log(run.stdout);
  }
  const { record, finish } = totals.task();
  let passed = 0;
  let failed = 0;
  verifyContract(
    { ...fixture, runs: [run] },
    { title },
    engines,
    (error) => {
      process.exitCode = 1;
      console.error(error);
    },
    priorityLanguages,
    {
      direct: true,
      formats: [],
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
  console.log(title, passed, 'passed,', failed, 'failed');
}
console.log(totals.summary().join('\n'));
