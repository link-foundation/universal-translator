// Curate exact upstream artifacts without executing grammar.js or install hooks.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { languages } from '../../js/src/formal/languages.js';
import { machineTargets } from '../../js/src/formal/machine-targets.js';
import { nativeCatalogSources } from './native-catalog.mjs';

const root = new URL('./', import.meta.url);
const destination = new URL(
  '../../data/grammars/catalog.json',
  import.meta.url
);
const cache = new URL('../../.cache/issue-57-grammars/', root);
const registryRevision = 'd3b72927d068ca6d30a7e2abf2eea660a14414a9';
const registryUrl = `https://raw.githubusercontent.com/nvim-treesitter/nvim-treesitter/${registryRevision}/lua/nvim-treesitter/parsers.lua`;
const registry = await (await fetch(registryUrl)).text();
await mkdir(cache, { recursive: true });
await writeFile(new URL('parsers.lua', cache), registry);
const parsers = new Map(
  [...registry.matchAll(/^ {2}(\w+) = \{\n([\s\S]*?)^ {2}\},/gmu)].map(
    ([, name, body]) => [
      name,
      Object.fromEntries(
        [...body.matchAll(/(url|revision|location) = '([^']+)'/gu)].map(
          ([, key, value]) => [key, value]
        )
      ),
    ]
  )
);
const antlrRevision = '87a918f83e312505db4dd3576a0c1569537ab239';
const meta = JSON.parse(
  await readFile(
    new URL('../../vendor/meta-language-grammar/SOURCE.json', root),
    'utf8'
  )
);
const native = JSON.parse(
  await readFile(new URL('native/sources.json', destination))
);
const aliases = { csharp: 'c_sharp', gas: 'asm', arm64: 'asm' };
parsers.set('vb', {
  url: 'https://github.com/govindbanura/tree-sitter-vbnet',
  revision: '538b7087bf80e86004531b392fe1186379c0a2b5',
});
parsers.set('cil', {
  url: 'https://github.com/AFatNiBBa/tree-sitter-cil',
  revision: '1253cc43e38b8147de9a279084a2e20f68cbaa45',
});
const sources = [];
const unresolved = [];

async function download(id, name, url, optional = false) {
  const response = await fetch(url);
  if (!response.ok) {
    if (!optional) {
      unresolved.push({ id, artifact: name, url, status: response.status });
    }
    return null;
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 16 * 1024 * 1024) {
    throw new Error(`Oversized artifact ${url}`);
  }
  await writeFile(new URL(`${id}/${name}`, cache), bytes);
  return {
    name,
    url,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

for (const language of [
  ...Object.keys(languages),
  ...Object.keys(machineTargets),
]) {
  let descriptor;
  const parser = parsers.get(aliases[language] ?? language);
  if (parser) {
    const repository = parser.url.replace(/\.git$/u, '');
    let revision = parser.revision;
    if (!/^[a-f0-9]{40}$/u.test(revision)) {
      const ownerRepo = repository.replace('https://github.com/', '');
      const response = await fetch(
        `https://api.github.com/repos/${ownerRepo}/commits/${revision}`
      );
      if (!response.ok) {
        throw new Error(`Cannot resolve ${ownerRepo}@${revision}`);
      }
      revision = (await response.json()).sha;
    }
    const base = `${repository.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/${revision}/`;
    const location = parser.location ? `${parser.location}/` : '';
    descriptor = {
      id: language,
      language,
      format: 'tree-sitter-json',
      revision,
      url: repository,
      source: 'grammar.json',
      nodeTypes: 'node-types.json',
      paths: {
        'grammar.json': `${base}${location}src/grammar.json`,
        'node-types.json': `${base}${location}src/node-types.json`,
        ...(language === 'typescript'
          ? { 'scanner.h': `${base}common/scanner.h` }
          : {}),
      },
      licenseBase: base,
      scanner: `${base}${location}src/scanner.c`,
    };
  } else if (['lean', 'rocq'].includes(language)) {
    const base = `https://raw.githubusercontent.com/link-foundation/meta-language/${meta.revision}/`;
    descriptor = {
      id: language,
      language,
      format: 'links',
      revision: meta.revision,
      url: meta.repository,
      source: 'grammar.lino',
      paths: {
        'grammar.lino': `${base}js/src/data/native-grammars/${language}.lino`,
        'grammar.LICENSE': `${base}parity/grammars/sources/${native.sources.find((source) => source.language === language).licenseFile}`,
        NOTICE: `${base}js/src/vendor/grammars/NOTICE.md`,
      },
      licenseBase: base,
    };
  } else if (language === 'gml') {
    const revision = '59278a5f4ead338506b91f209e8debd3c70b7ebb';
    const repository = 'ThomasHickman/gml-pegjs';
    const base = `https://raw.githubusercontent.com/${repository}/${revision}/`;
    descriptor = {
      id: language,
      language,
      format: 'pegjs',
      revision,
      url: `https://github.com/${repository}`,
      source: 'gml.pegjs',
      paths: {
        'gml.pegjs': `${base}gml.pegjs`,
        'PEGJS-LICENSE':
          'https://raw.githubusercontent.com/pegjs/pegjs/0c39f1cf86d73c85a1f832e6cfddf4176f9e58bc/LICENSE',
      },
      licenseBase: base,
    };
  } else if (language === 'wat') {
    const base = `https://raw.githubusercontent.com/antlr/grammars-v4/${antlrRevision}/`;
    const paths = {
      'grammar.g4': `${base}wat/WatParser.g4`,
      'lexer.g4': `${base}wat/WatLexer.g4`,
    };
    descriptor = {
      id: language,
      language,
      format: 'antlr',
      revision: antlrRevision,
      url: 'https://github.com/antlr/grammars-v4',
      source: 'grammar.g4',
      parts: Object.keys(paths),
      startRule: 'module',
      paths,
      licenseBase: base,
    };
  } else {
    unresolved.push({
      id: language,
      reason:
        'No matching grammar in pinned registries; binary containers and language editions require independent readers.',
    });
    continue;
  }
  await mkdir(new URL(`${language}/`, cache), { recursive: true });
  const artifacts = [];
  for (const [name, url] of Object.entries(descriptor.paths)) {
    const artifact = await download(language, name, url);
    if (artifact) {
      artifacts.push(artifact);
    }
  }
  if (descriptor.scanner) {
    const scanner = await download(
      language,
      'scanner.c',
      descriptor.scanner,
      true
    );
    if (scanner) {
      artifacts.push(scanner);
    }
  }
  let license;
  for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING']) {
    const artifact = await download(
      language,
      name,
      `${descriptor.licenseBase}${name}`,
      true
    );
    if (artifact) {
      license = name;
      artifacts.push(artifact);
      break;
    }
  }
  if (descriptor.format === 'links') {
    license = 'grammar.LICENSE';
  }
  // The ANTLR source files carry individual license notices.
  if (
    !license &&
    descriptor.format === 'antlr' &&
    artifacts.some(({ name }) => name === descriptor.source)
  ) {
    license = descriptor.source;
  }
  if (!license) {
    unresolved.push({
      id: language,
      reason: 'No license artifact at standard upstream paths.',
    });
  }
  const entry = Object.fromEntries(
    Object.entries(descriptor).filter(
      ([key]) => !['paths', 'licenseBase', 'scanner'].includes(key)
    )
  );
  sources.push({ ...entry, license, artifacts });
  console.log(`${language}: ${artifacts.length} artifacts`);
}
sources.push(...(await nativeCatalogSources()));
await writeFile(
  destination,
  `${JSON.stringify({ registry: { url: registryUrl, revision: registryRevision, sha256: createHash('sha256').update(registry).digest('hex') }, sources, unresolved }, null, 2)}\n`
);
