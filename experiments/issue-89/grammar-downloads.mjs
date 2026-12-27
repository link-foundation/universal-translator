// Reproduce bare HTTP 403s from a hosted conversion report, checking live
// mirror bytes against each source's immutable pin in the current catalog.
// node experiments/issue-89/grammar-downloads.mjs grammar-report/formal/report.json
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifact } from '../../scripts/grammar-cache.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };

const report = JSON.parse(await readFile(process.argv[2], 'utf8'));
for (const { id, error } of report.sources) {
  const name = error?.match(/^HTTP 403 retrieving (.+)$/u)?.[1];
  if (!name) {
    continue;
  }
  const entry = catalog.sources.find((item) => item.id === id);
  const file = entry.artifacts.find((item) => item.name === name);
  const directory = await mkdtemp(join(tmpdir(), 'ut-mirror-'));
  try {
    assert.equal(new URL(file.url).origin, 'https://raw.githubusercontent.com');
    await artifact(file, directory, (url, options) =>
      url.href === file.url
        ? new globalThis.Response(null, { status: 403 })
        : fetch(url, options)
    );
    console.log('verified', id, name);
  } catch (failure) {
    console.error(id, failure.message);
    process.exitCode = 1;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
