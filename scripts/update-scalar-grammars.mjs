#!/usr/bin/env node
// Regenerate the local compositions without changing upstream source pins.
import { format } from 'prettier';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { scalarLanguageIds } from '../js/src/formal/languages.js';
import pins from '../data/grammars/scalar/keyword-sources.json' with { type: 'json' };
import catalog from '../data/grammars/catalog.json' with { type: 'json' };

const data = new URL('../data/grammars/', import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function profile(language) {
  const parts = [`${language}.ebnf`];
  if (language === 'rattle') {
    parts.push('rattle-clauses.ebnf');
  }
  if (language !== 'agda') {
    parts.push('expressions.ebnf');
  }
  if (['blood', 'kova'].includes(language)) {
    parts.push('braces.ebnf');
  }
  const substitutions = ['agda', 'blood', 'crystal', 'rattle'].includes(
    language
  )
    ? `${language}-bindings.lino`
    : 'bindings.lino';
  const lexicon = ['lexicon.lino'];
  if (language === 'rattle') {
    lexicon.push('rattle-antt.lino');
  }
  if (language === 'crystal') {
    lexicon.push('crystal-integer.lino');
  }
  const reserved = `${language}.keywords`;
  const {
    repository,
    revision,
    artifacts: [lexer],
  } = pins[language];
  const components = [
    {
      id: 'syntax',
      format: 'ebnf',
      parts,
      ...(language === 'rattle' && { parser: pins.rattle.parser }),
    },
    {
      id: 'lexicon',
      format: 'links',
      ...(lexicon.length === 1 ? { source: lexicon[0] } : { parts: lexicon }),
      reserved,
      license: 'NOTICE',
      repository,
      revision,
      lexer,
    },
  ];
  const trivia = [];
  if (language === 'rattle') {
    const source = 'rattle-comments.lino';
    components.push({ id: 'trivia', format: 'links', source });
    trivia.push(source);
  }
  const artifacts = [];
  for (const name of [
    ...parts,
    ...lexicon,
    ...trivia,
    substitutions,
    reserved,
    'NOTICE',
    'LICENSE',
  ]) {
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
