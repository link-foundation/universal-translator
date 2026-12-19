#!/usr/bin/env node
// Keep untrusted wiki text in the ignored cache. Never invoke a compiler,
// interpreter or native runner on these candidates.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { publishedExamples } from '../../scripts/rosetta-code.mjs';
import { cachedRevision } from './cache-pinned-revisions.mjs';

const digest = (text) => createHash('sha256').update(text).digest('hex');

// A page may demonstrate multiple input cases, output formats and methods.
// Equal output groups are review candidates. Input conditions are unknown.
// Unpaired programs have no observations and sort last.
export function draftContracts({ pageid, revision, sha1, wikitext }) {
  const groups = new Map();
  for (const { id, source, stdout } of publishedExamples(wikitext, {
    includeUnpaired: true,
  })) {
    if (!groups.has(stdout)) {
      groups.set(stdout, new Map());
    }
    const programs = groups.get(stdout);
    if (!programs.has(id)) {
      programs.set(id, new Set());
    }
    programs.get(id).add(source);
  }
  return Array.from(groups, ([stdout, programs]) => {
    const alternatives = Object.fromEntries(
      Array.from(programs, ([id, sources]) => [id, [...sources]])
    );
    return {
      pageid,
      revision,
      sha1,
      runs: stdout === undefined ? [] : [{ stdout }],
      alternatives,
    };
  }).sort(
    (a, b) =>
      b.runs.length - a.runs.length ||
      Object.keys(b.alternatives).length - Object.keys(a.alternatives).length
  );
}

export function draftSummary({ pageid, revision, sha1 }, drafts) {
  return {
    pageid,
    revision,
    sha1,
    groups: drafts.map(({ runs, alternatives }) => ({
      output: runs.length ? digest(runs[0].stdout) : null,
      programs: Object.fromEntries(
        Object.entries(alternatives).map(([id, sources]) => [
          id,
          sources.map(digest),
        ])
      ),
    })),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = new URL('../../.cache/rosetta-drafts/', import.meta.url);
  await mkdir(directory, { recursive: true });
  for (const task of await readCatalog()) {
    const page = await cachedRevision(task);
    const drafts = draftContracts(page);
    const path = new URL(`${task.pageid}-${task.revision}.json.gz`, directory);
    await writeFile(path, gzipSync(JSON.stringify(drafts), { level: 1 }));
    console.log(JSON.stringify(draftSummary(page, drafts)));
  }
}
