#!/usr/bin/env node
// Keep the large GFDL inputs in an ignored local cache. Reuse only the
// requested page/revision with the exact MediaWiki content digest.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import {
  fetchPinnedRevisions,
  readCatalog,
} from '../../scripts/rosetta-catalog.mjs';

const root = new URL('../../.cache/rosetta-pinned/', import.meta.url);
const path = ({ pageid, revision }) =>
  new URL(`${pageid}-${revision}.json.gz`, root);

export async function cachedRevision(task) {
  const { pageid, revision, sha1, wikitext } = JSON.parse(
    gunzipSync(await readFile(path(task)))
  );
  if (
    pageid !== task.pageid ||
    revision !== task.revision ||
    createHash('sha1').update(wikitext).digest('hex') !== sha1
  ) {
    throw new Error(`Invalid cached revision for ${task.title}`);
  }
  return { ...task, sha1, wikitext };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await mkdir(root, { recursive: true });
  const missing = [];
  const selected = new Set(process.argv.slice(2).map(Number));
  const catalog = await readCatalog();
  const tasks = selected.size
    ? catalog.filter(({ pageid }) => selected.has(pageid))
    : catalog;
  if (selected.size && selected.size !== tasks.length) {
    throw new Error('Expected catalog page numbers');
  }
  for (const task of tasks) {
    try {
      await cachedRevision(task);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      missing.push(task);
    }
  }
  for await (const page of fetchPinnedRevisions(missing)) {
    await writeFile(path(page), gzipSync(JSON.stringify(page), { level: 1 }));
    console.log(page.pageid, page.revision, page.sha1);
  }
}
