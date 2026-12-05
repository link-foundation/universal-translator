// Preserve existing upstream scanner ports at their own exact source revisions.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('../../', import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`);
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 16 * 1024 * 1024) {
      throw new Error(`${url}: oversized artifact`);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function nativeCatalogSources() {
  const meta = JSON.parse(
    await readFile(new URL('vendor/meta-language-grammar/SOURCE.json', root))
  );
  const base = `https://raw.githubusercontent.com/link-foundation/meta-language/${meta.revision}/`;
  const registryPath = 'parity/grammars/sources.json';
  const registry = await download(`${base}${registryPath}`);
  const upstreams = JSON.parse(registry).sources;
  const result = [];
  for (const language of [
    'c',
    'go',
    'java',
    'javascript',
    'typescript',
    'rust',
  ]) {
    const id = `native-${language}`;
    const directory = new URL(`.cache/issue-57-grammars/${id}/`, root);
    await mkdir(directory, { recursive: true });
    const upstream = upstreams.find((entry) => entry.language === language);
    if (!upstream) {
      throw new Error(`Missing native provenance for ${language}`);
    }
    const grammarPath = `js/src/data/native-grammars/${language}.lino`;
    const paths = {
      'grammar.lino': grammarPath,
      'grammar.LICENSE': upstream.licenseFile,
      LICENSE: 'LICENSE',
      NOTICE: 'js/src/vendor/grammars/NOTICE.md',
      'grammar-sources.json': registryPath,
    };
    const artifacts = [];
    for (const [name, path] of Object.entries(paths)) {
      const bytes =
        path === registryPath ? registry : await download(`${base}${path}`);
      const sha256 = digest(bytes);
      if (
        name === 'grammar.lino' &&
        sha256 !== meta.files[grammarPath.slice(3)].upstreamSha256
      ) {
        throw new Error(`${language}: grammar differs from the runtime pin`);
      }
      await writeFile(new URL(name, directory), bytes);
      artifacts.push({ name, url: `${base}${path}`, sha256 });
    }
    result.push({
      id,
      language,
      format: 'links',
      revision: meta.revision,
      url: meta.repository,
      source: 'grammar.lino',
      license: 'grammar.LICENSE',
      upstream,
      artifacts,
    });
  }
  return result;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const path = new URL('data/grammars/catalog.json', root);
  const catalog = JSON.parse(await readFile(path));
  const sources = await nativeCatalogSources();
  const ids = new Set(sources.map(({ id }) => id));
  catalog.sources = [
    ...catalog.sources.filter(({ id }) => !ids.has(id)),
    ...sources,
  ];
  await writeFile(path, `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(
    `Pinned ${sources.length} native alternatives; ${catalog.sources.length} sources total`
  );
}
