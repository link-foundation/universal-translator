import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, it } from 'test-anywhere';

import { observePortableOutput } from '../../experiments/issue-57-session/observe-portable-output.mjs';
import { createTranslator } from '../src/index.js';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { extractSolutions } from '../../scripts/rosetta-code.mjs';

const studies = new URL('../../docs/case-studies/', import.meta.url);

function records(path) {
  return readFileSync(new URL(path, studies), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
}

const catalog = records('issue-57/data/task-catalog.jsonl');
const translator = createTranslator();
const engine = javascriptEngine(translator);

// The page digests come from the archived Issue 57 pinned source catalog.
function archivedTask(pageid, revision, sha1) {
  const page = catalog.find((entry) => entry.pageid === pageid);
  assert.equal(page.revision, revision);
  assert.ok(page.categories.includes('Programming_Tasks'));
  const task = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  assert.equal(task.revision, revision);
  const archive = new URL(
    // eslint-disable-next-line local/no-changelog-comments -- literal archive path
    `issue-57/data/2026-12-07-continuation/rosetta-revision-${revision}.wikitext.gz`,
    studies
  );
  const wiki = gunzipSync(readFileSync(archive), { maxOutputLength: 300000 });
  assert.equal(createHash('sha1').update(wiki).digest('hex'), sha1);
  return { task, originals: extractSolutions(wiki.toString('utf8')) };
}

function roundTrip(source, language) {
  const translated = checkedTranslation(engine, source, language, 'javascript');
  const back = checkedTranslation(engine, translated, 'javascript', language);
  return { translated, back };
}

function checkLoop({ task, originals }, languages) {
  assert.equal(task.runs.length, 1);
  const observe = (source, from) =>
    observePortableOutput(translator.toMeta(source, from));
  for (const language of languages) {
    const source = originals[language][0];
    const { translated, back } = roundTrip(source, language);
    const expected = task.runs[0].stdout;
    assert.equal(observe(source, language), expected, language);
    assert.equal(observe(translated, 'javascript'), expected, language);
    assert.equal(observe(back, language), expected, language);
  }
}

describe('Original Rosetta Code evidence', () => {
  it('counts historical native results once per page across engines, sources and routes', () => {
    const pages = new Map(catalog.map(({ title, pageid }) => [title, pageid]));
    const native = (file) => records(`issue-16/logs/${file}`);
    const results = [
      // The two single-task logs omit titles. See issue-16/ROSETTA-CODE.md.
      ...native('ascending-primes-native.txt').map((row) => ({
        title: 'Ascending primes',
        revid: 419038,
        ...row,
      })),
      ...native('rosetta-c-stdio.txt').map((row) => ({
        title: 'Copy stdin to stdout',
        ...row,
      })),
      ...native('rosetta-containers-native.txt'),
      ...native('rosetta-initializer-native.jsonl'),
      ...native('rosetta-rust-print-native.txt').filter(
        ({ title }) => title === 'String interpolation (included)'
      ),
    ];
    const observations = (name) =>
      results
        .filter(({ engine }) => engine === name)
        .map((row) => ({ ...row, engine: undefined }));
    const pairs = observations('JavaScript');
    assert.deepEqual(pairs, observations('Rust'));
    assert.equal(pairs.length, 42);
    for (const row of pairs) {
      assert.ok(pages.has(row.title), row.title);
      assert.ok(row.revid && row.sourceSha256);
      assert.ok(
        row.stdout || row.assertions || row.observed || row.bytes,
        row.title
      );
    }
    assert.equal(new Set(pairs.map((row) => row.sourceSha256)).size, 40);
    assert.equal(new Set(pairs.map((row) => pages.get(row.title))).size, 39);
  });

  it('checks two original Loops/Do-while blocks against the task output', () => {
    const page = archivedTask(
      1175,
      419876,
      '085874558ffe0102300b5a04d5e8b2e3298b20fe'
    );
    checkLoop(page, ['c', 'csharp']);
  });

  it('checks fourteen original Loops/Continue blocks against the task output', () => {
    const page = archivedTask(
      1185,
      418313,
      '0155c29482da3131a9c0a82b6cf96c8c4e1c9d42'
    );
    const matches = [
      'd',
      'go',
      'groovy',
      'julia',
      'kotlin',
      'nim',
      'r',
      'swift',
    ];
    for (const language of matches) {
      assert.equal(
        page.originals[language][0],
        page.task.sources[language],
        language
      );
    }
    checkLoop(page, [
      ...matches,
      'c',
      'cpp',
      'csharp',
      'java',
      'python',
      'rust',
    ]);
  });

  it('reads back the original TypeScript Sum digits of an integer block via JavaScript', () => {
    const page = archivedTask(
      8845,
      420382,
      'a333190b80dd07edaed1805f3280b9d241efe5f9'
    );
    roundTrip(page.originals.typescript[0], 'typescript');
  });
});
