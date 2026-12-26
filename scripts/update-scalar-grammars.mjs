#!/usr/bin/env node
// Regenerate the local compositions without changing upstream source pins.
import { format } from 'prettier';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { scalarLanguageIds } from '../js/src/formal/languages.js';
import catalog from '../data/grammars/catalog.json' with { type: 'json' };

const data = new URL('../data/grammars/', import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function profile(language) {
  const parts = [`${language}.ebnf`];
  if (language !== 'agda') {
    parts.push('expressions.ebnf');
  }
  const substitutions =
    language === 'agda' ? 'agda-bindings.lino' : 'bindings.lino';
  const components = [
    { id: 'syntax', format: 'ebnf', parts },
    { id: 'lexicon', format: 'links', source: 'lexicon.lino' },
  ];
  const artifacts = [];
  for (const name of [...parts, 'lexicon.lino', substitutions, 'LICENSE']) {
    const file = name === 'LICENSE' ? name : `scalar/${name}`;
    const sha256 = digest(await readFile(new URL(file, data)));
    artifacts.push({ name, bundled: true, sha256 });
  }
  return {
    id: language,
    language,
    format: 'composition',
    scope: 'scalar-subset',
    revision: digest(JSON.stringify({ components, substitutions, artifacts })),
    components,
    substitutions,
    license: 'LICENSE',
    artifacts,
  };
}

catalog.sources = catalog.sources.filter(
  (source) => source.scope !== 'scalar-subset'
);
for (const language of scalarLanguageIds) {
  catalog.sources.push(await profile(language));
}
await writeFile(
  new URL('catalog.json', data),
  await format(JSON.stringify(catalog), { parser: 'json' })
);
