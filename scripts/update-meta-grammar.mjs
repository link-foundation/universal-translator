#!/usr/bin/env node
// Materialize the pinned dependency; upstream source files are never committed.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchMetaLanguage } from '../vendor/meta-language-grammar/patches.mjs';

const defaultRoot = fileURLToPath(
  new URL('../vendor/meta-language-grammar/', import.meta.url)
);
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

export async function materializeMetaLanguage({
  root = defaultRoot,
  check = false,
  fetchSource = fetch,
  trace = () => {},
} = {}) {
  const manifest = JSON.parse(
    await readFile(join(root, 'SOURCE.json'), 'utf8')
  );
  const { repository, revision, files } = manifest;
  if (
    repository !== 'https://github.com/link-foundation/meta-language' ||
    !/^[a-f0-9]{40}$/u.test(revision)
  ) {
    throw new Error('Review the pinned Meta Language repository and commit');
  }
  for (const [path, entry] of Object.entries(files)) {
    const destination = safePath(root, path);
    if (await matches(destination, entry.sha256)) {
      continue;
    }
    if (check) {
      throw new Error(`Missing or modified dependency: ${path}`);
    }
    const upstream = path === 'LICENSE' ? path : `js/${path}`;
    trace(`Downloading ${upstream} at ${revision}`);
    const response = await fetchSource(
      `https://raw.githubusercontent.com/link-foundation/meta-language/${revision}/${upstream}`
    );
    if (!response.ok) {
      throw new Error(
        `Could not retrieve ${upstream}: HTTP ${response.status}`
      );
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    if (digest(bytes) !== entry.upstreamSha256) {
      throw new Error(`Upstream digest mismatch: ${path}`);
    }
    const patched = patchMetaLanguage(path, bytes, revision, repository);
    if (digest(patched) !== entry.sha256) {
      throw new Error(`Patched digest mismatch: ${path}`);
    }
    await mkdir(dirname(destination), { recursive: true });
    const temporary = `${destination}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, patched, { flag: 'wx' });
      await rename(temporary, destination);
    } finally {
      await rm(temporary, { force: true });
    }
  }
  return `Verified ${Object.keys(files).length} pinned grammar files at ${revision}`;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  if (args.some((arg) => !['--check', '--trace'].includes(arg))) {
    throw new Error(
      'Usage: node scripts/update-meta-grammar.mjs [--check] [--trace]'
    );
  }
  console.log(
    await materializeMetaLanguage({
      check: args.includes('--check'),
      trace: args.includes('--trace') ? console.error : undefined,
    })
  );
}
