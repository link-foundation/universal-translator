// The word list is data only. Compare full ordered output for every source
// and direct translation, using the same execution path as the small cases.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import {
  dictionaries,
  dictionaryFixture,
  dictionaryTasks,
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
    'Usage: dictionary.mjs RUST_TRANSLATOR_OR_- INPUT [PAGE ... | --file NAME]'
  );
}

const grouped = pages[0] === '--file';
if (grouped) {
  assert.equal(pages.length, 2, 'Expected one primary file name');
}
const primary = grouped ? pages[1] : 'unixdict.txt';
const tasks = grouped ? dictionaryTasks(primary) : dictionaries;
assert(tasks.length > 0, `Unknown dictionary file ${primary}`);
for (const page of grouped ? [] : pages) {
  assert(
    dictionaries.some(({ pageid }) => String(pageid) === page),
    `Unknown dictionary page ${page}`
  );
}

const inputs = {
  'bnc.txt': [
    process.env.UT_BNC,
    '26ec909da36d7d1590f91991075015d2e0357523261544e9ec7d8a41ea381044',
    'latin1',
  ],
  'unixdict.txt': [
    file,
    'c3c2872e59c307d7e429a6a90c6d3be90746a36bee03389058d0214aa38973bc',
  ],
  'words_alpha.txt': [
    process.env.UT_WORDS_ALPHA,
    '3ed0c94610d8bcf7c11bbb49c56aa49c7234d32b66824df91f554169e572da48',
  ],
  'words.txt': [
    process.env.UT_WORDS,
    '39a4ead879cc8283de87f2ec58e7b4b340d6caa724db1b52a91dccf2f273c5e7',
  ],
};
async function checkedFile(name) {
  const [path, digest, encoding = 'utf8'] = inputs[name];
  assert(
    path,
    `Provide the pinned ${name} as described in examples/rosetta/priority.md`
  );
  const bytes = await readFile(path);
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    digest,
    `Unexpected contents for ${name}`
  );
  return bytes.toString(encoding);
}
inputs[primary][0] = file;
const contents = await checkedFile(primary);
const engines = [javascriptEngine()];
if (binary !== '-') {
  engines.push(rustEngine(binary));
}
const totals = verificationCounts();
for (const task of tasks) {
  if (!grouped && pages.length && !pages.includes(String(task.pageid))) {
    continue;
  }
  const title = `${task.file ?? 'unixdict.txt'} page ${task.pageid}`;
  const fixture = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${task.pageid}.json`, import.meta.url)
    )
  );
  assert.deepEqual(fixture, dictionaryFixture(task));
  const list =
    task.file && task.file !== primary
      ? await checkedFile(task.file)
      : contents;
  const run = task.run
    ? task.run(list, await checkedFile(task.supplement))
    : dictionaryRun(task, list);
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
