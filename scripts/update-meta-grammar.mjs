#!/usr/bin/env node
// Materialize the pinned dependency; upstream source files are never committed.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchMetaLanguage } from '../vendor/meta-language-grammar/patches.mjs';
import { HttpError, isTransient, retryRead } from './github-api.mjs';

const defaultRoot = fileURLToPath(
  new URL('../vendor/meta-language-grammar/', import.meta.url)
);
const fetchBatchSize = 4;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function matches(path, expected) {
  try {
    return digest(await readFile(path)) === expected;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

function safePath(root, path) {
  const destination = resolve(root, path);
  if (!path || relative(root, destination).startsWith('..')) {
    throw new Error(`Invalid dependency path: ${path}`);
  }
  return destination;
}

async function replaceFile(destination, bytes) {
  await mkdir(dirname(destination), { recursive: true });
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}

function validatePin(repository, revision, check, updating) {
  if (check && updating) {
    throw new Error('Cannot update the dependency pin in check mode');
  }
  if (
    repository !== 'https://github.com/link-foundation/meta-language' ||
    !/^[a-f0-9]{40}$/u.test(revision)
  ) {
    throw new Error('Review the pinned Meta Language repository and commit');
  }
}

async function fetchDependency(path, entry, options) {
  const { repository, revision, fetchSource, updating, trace } = options;
  const upstream = path === 'LICENSE' ? path : `js/${path}`;
  trace(`Downloading ${upstream} at ${revision}`);
  const download = (url) =>
    retryRead(
      async () => {
        const response = await fetchSource(url);
        if (!response.ok) {
          throw HttpError.download(response, upstream);
        }
        return Buffer.from(await response.arrayBuffer());
      },
      { sleepFn: options.sleepFn, trace }
    );
  const primary = `https://raw.githubusercontent.com/link-foundation/meta-language/${revision}/${upstream}`;
  const bytes = await download(primary).catch((error) => {
    // A mirror can only supply bytes whose two digests we already know.
    // Raw GitHub sometimes gives a bare 403 for public files on cold CI
    // installs. Never retry explicit updates or rate limits on the CDN.
    const unavailable = error.status === 403 && !error.retryAfter;
    if (
      updating ||
      error.status === 429 ||
      !(unavailable || isTransient(error))
    ) {
      throw error;
    }
    trace(`${error.message}, trying the pinned revision on jsDelivr`);
    return download(
      `https://cdn.jsdelivr.net/gh/link-foundation/meta-language@${revision}/${upstream}`
    );
  });
  if (bytes.length > 1024 * 1024) {
    throw new Error(`Review unexpectedly large upstream source: ${path}`);
  }
  if (!updating && digest(bytes) !== entry.upstreamSha256) {
    throw new Error(`Upstream digest mismatch: ${path}`);
  }
  const patched = patchMetaLanguage(path, bytes, revision, repository);
  if (!updating && digest(patched) !== entry.sha256) {
    throw new Error(`Patched digest mismatch: ${path}`);
  }
  return { bytes, patched };
}

async function materializeFile(path, entry, options) {
  const { root, check, updating } = options;
  const destination = safePath(root, path);
  if (!updating && (await matches(destination, entry.sha256))) {
    return;
  }
  if (check) {
    throw new Error(`Missing or modified dependency: ${path}`);
  }
  const { bytes, patched } = await fetchDependency(path, entry, options);
  await replaceFile(destination, patched);
  if (updating) {
    entry.upstreamSha256 = digest(bytes);
    entry.sha256 = digest(patched);
  }
}

export async function materializeMetaLanguage({
  root = defaultRoot,
  check = false,
  revision: requestedRevision,
  fetchSource = fetch,
  sleepFn,
  trace = () => {},
} = {}) {
  const manifest = JSON.parse(
    await readFile(join(root, 'SOURCE.json'), 'utf8')
  );
  const { repository, files } = manifest;
  const revision = requestedRevision ?? manifest.revision;
  const updating = requestedRevision !== undefined;
  validatePin(repository, revision, check, updating);
  const options = {
    root,
    check,
    repository,
    revision,
    fetchSource,
    sleepFn,
    updating,
    trace,
  };
  const entries = Object.entries(files);
  for (let start = 0; start < entries.length; start += fetchBatchSize) {
    const batch = entries.slice(start, start + fetchBatchSize);
    // Let in-flight writes settle before the caller handles a failed batch.
    const results = await Promise.allSettled(
      batch.map(([path, entry]) => materializeFile(path, entry, options))
    );
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) {
      throw failure.reason;
    }
  }
  if (updating) {
    manifest.revision = revision;
    await replaceFile(
      join(root, 'SOURCE.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );
  }
  return `Verified ${Object.keys(files).length} pinned grammar files at ${revision}`;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  const revisions = args.filter((arg) => /^[a-f0-9]{40}$/u.test(arg));
  if (
    revisions.length > 1 ||
    args.some((arg) => !['--check', '--trace', ...revisions].includes(arg))
  ) {
    throw new Error(
      'Usage: node scripts/update-meta-grammar.mjs [FULL_COMMIT_SHA | --check] [--trace]'
    );
  }
  console.log(
    await materializeMetaLanguage({
      check: args.includes('--check'),
      revision: revisions[0],
      trace: args.includes('--trace') ? console.error : undefined,
    })
  );
}
