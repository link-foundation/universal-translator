import { HttpError, retryRead } from './github-api.mjs';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import catalog from '../data/grammars/catalog.json' with { type: 'json' };
import pins from '../data/grammars/sources.json' with { type: 'json' };

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const maxBytes = 16 * 1024 * 1024;
export const safeName = (name) =>
  typeof name === 'string' &&
  /^[a-zA-Z0-9._-]+$/u.test(name) &&
  name !== '.' &&
  name !== '..';

// A raw content edge can keep serving a 503 for the entire retry window.
// The contents API serves the same immutable revision through a different host.
function pinnedContents(url, cdn = false) {
  if (url.origin !== 'https://raw.githubusercontent.com') {
    return;
  }
  const [, owner, repo, revision, ...parts] = url.pathname.split('/');
  if (
    !safeName(owner) ||
    !safeName(repo) ||
    !/^[a-f0-9]{40}$/u.test(revision) ||
    !parts.length
  ) {
    return;
  }
  if (cdn) {
    return new URL(
      `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${revision}/${parts.join('/')}`
    );
  }
  return new URL(
    `https://api.github.com/repos/${owner}/${repo}/contents/${parts.join('/')}?ref=${revision}`
  );
}

function bareForbidden(response) {
  return (
    response.status === 403 &&
    !response.headers?.get('retry-after') &&
    response.headers?.get('x-ratelimit-remaining') !== '0'
  );
}

function download(file, fetchResponse, token) {
  const url = new URL(file.url);
  if (url.protocol !== 'https:') {
    throw new Error('Grammar downloads require HTTPS');
  }
  // A cold catalog import can exhaust anonymous raw downloads midway.
  // Only send the workflow token to an API URL constructed from a pin.
  let alternate = token ? pinnedContents(url) : undefined;
  return retryRead(async () => {
    const contents = alternate;
    alternate = undefined;
    let response = contents
      ? await fetchResponse(contents, {
          headers: {
            Accept: 'application/vnd.github.raw+json',
            ...(token && { Authorization: `Bearer ${token}` }),
          },
          redirect: 'error',
        })
      : await fetchResponse(url);
    // A cold runner can get persistent bare 403s for public raw files.
    // As in update-meta-grammar, only mirror immutable, digest-pinned
    // sources. Preserve explicit rate limits and all other refusals.
    if (!contents && bareForbidden(response)) {
      const mirror = pinnedContents(url, true);
      if (mirror) {
        await response.body?.cancel();
        response = await fetchResponse(mirror);
      }
    }
    if (!response.ok) {
      if (!contents && response.status >= 500) {
        alternate = pinnedContents(url);
      }
      throw HttpError.download(response, file.name);
    }
    const chunks = [];
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > maxBytes) {
        throw new Error(`${file.name}: exceeds ${maxBytes} bytes`);
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  });
}

export async function artifact(file, directory, fetchResponse, token) {
  if (!safeName(file.name) || !/^[a-f0-9]{64}$/u.test(file.sha256)) {
    throw new Error('Artifact needs a safe name and SHA-256');
  }
  const destination = join(directory, file.name);
  if (file.bundled === true) {
    const path = file.name === 'LICENSE' ? 'LICENSE' : `scalar/${file.name}`;
    const bytes = await readFile(
      new URL(`../data/grammars/${path}`, import.meta.url)
    );
    if (bytes.length > maxBytes || digest(bytes) !== file.sha256) {
      throw new Error(`${file.name}: bundled SHA-256 or size mismatch`);
    }
    await writeFile(destination, bytes);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  let bytes;
  try {
    bytes = await readFile(destination);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
  if (
    bytes !== undefined &&
    (bytes.length > maxBytes || digest(bytes) !== file.sha256)
  ) {
    bytes = undefined;
  }
  if (bytes === undefined) {
    bytes = await download(file, fetchResponse, token);
    if (digest(bytes) !== file.sha256) {
      throw new Error(`${file.name}: SHA-256 or size mismatch`);
    }
    await writeFile(destination, bytes);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

async function cacheDirectory(id) {
  const directory = join(process.env.GRAMMAR_CACHE || '.cache/grammars', id);
  await mkdir(directory, { recursive: true });
  return directory;
}

export async function catalogInputs(id, names) {
  const entry = catalog.sources.find((source) => source.id === id);
  if (!entry || !safeName(id)) {
    throw new Error(`Unknown grammar ${id}`);
  }
  const directory = await cacheDirectory(id);
  const inputs = new Map();
  for (const name of names) {
    const file = entry.artifacts.find((item) => item.name === name);
    if (!file) {
      throw new Error(`Unknown artifact ${id}/${name}`);
    }
    inputs.set(name, await artifact(file, directory, fetch));
  }
  return inputs;
}

export async function scannerSource(language) {
  if (!Object.hasOwn(pins, language)) {
    throw new Error('Unknown scanner');
  }
  const { repository, revision, scannerSha256 } = pins[language];
  const base = repository.replace(
    'https://github.com/',
    'https://raw.githubusercontent.com/'
  );
  return artifact(
    {
      name: 'scanner.c',
      url: `${base}/${revision}/src/scanner.c`,
      sha256: scannerSha256,
    },
    await cacheDirectory(language),
    fetch
  );
}
