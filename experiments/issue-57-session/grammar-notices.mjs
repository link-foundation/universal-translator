// Run after changing the meta-language pin. An existing registry and local
// copies of its notices allow an offline rebuild of the attribution index.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const directory = new URL('../../data/grammars/native/', import.meta.url);
const { repository, revision } = JSON.parse(
  await readFile(
    new URL('../../../vendor/meta-language-grammar/SOURCE.json', directory)
  )
);
const base = `https://raw.githubusercontent.com/link-foundation/meta-language/${revision}/`;
const digest = (data) => createHash('sha256').update(data).digest('hex');
async function load(path, local) {
  if (process.argv[2]) {
    return await readFile(local);
  }
  const response = await fetch(base + path);
  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

const registry = await load('parity/grammars/sources.json', process.argv[2]);
const sources = [];
const licenses = new Map();
for (const source of JSON.parse(registry).sources) {
  const {
    language,
    repository: origin,
    revision: commit,
    license,
    licenseFile,
  } = source;
  const name = basename(licenseFile);
  if (!/^tree-sitter-[\w.-]+\.LICENSE$/u.test(name)) {
    throw new Error(`Unexpected license name ${name}`);
  }
  if (!licenses.has(name)) {
    const file = new URL(name, directory);
    const bytes = await load(licenseFile, file);
    if (!process.argv[2]) {
      await writeFile(file, bytes);
    }
    licenses.set(name, digest(bytes));
  }
  sources.push({
    language,
    repository: origin,
    revision: commit,
    license,
    licenseFile: name,
    licenseSha256: licenses.get(name),
  });
}
await writeFile(
  new URL('sources.json', directory),
  `${JSON.stringify({ repository, revision, registrySha256: digest(registry), sources }, null, 2)}\n`
);
