import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, it } from 'test-anywhere';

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

describe('Original Rosetta Code evidence', () => {
  it('counts historical native results once per page across engines, sources and routes', () => {
    const pages = new Map(
      records('issue-57/data/task-catalog.jsonl').map(({ title, pageid }) => [
        title,
        pageid,
      ])
    );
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

  it('reads back eight published Loops/Continue solutions via JavaScript', () => {
    const task = JSON.parse(
      readFileSync(
        new URL('../../examples/rosetta/1185.json', import.meta.url),
        'utf8'
      )
    );
    assert.equal(task.revision, 418313);
    const archive = new URL(
      // eslint-disable-next-line local/no-changelog-comments -- literal archive path
      `issue-57/data/2026-12-07-continuation/rosetta-revision-${task.revision}.wikitext.gz`,
      studies
    );
    const originals = extractSolutions(
      gunzipSync(readFileSync(archive)).toString('utf8')
    );
    const engine = javascriptEngine();
    for (const language of [
      'd',
      'go',
      'groovy',
      'julia',
      'kotlin',
      'nim',
      'r',
      'swift',
    ]) {
      const source = task.sources[language];
      assert.ok(originals[language].includes(source), language);
      const translated = checkedTranslation(
        engine,
        source,
        language,
        'javascript'
      );
      checkedTranslation(engine, translated, 'javascript', language);
    }
  });
});
