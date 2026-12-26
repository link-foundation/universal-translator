#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { artifact } from './grammar-cache.mjs';
import { compilerKeywords } from './scalar-keywords.mjs';
import { renderNotices } from '../experiments/issue-57-session/notice-bundle.mjs';
import { scalarLanguageIds } from '../js/src/formal/languages.js';
import pins from '../data/grammars/scalar/keyword-sources.json' with { type: 'json' };

const data = new URL('../data/grammars/scalar/', import.meta.url);
const files = new Map();
const notices = new Map();
const check = process.argv.includes('--check');
for (const id of scalarLanguageIds) {
  const directory = join(
    process.env.KEYWORD_CACHE || '.cache/grammar-keywords',
    id
  );
  await mkdir(directory, { recursive: true });
  const { artifacts } = pins[id];
  for (const file of artifacts) {
    const source = await artifact(file, directory, fetch);
    if (file.name === 'lexer') {
      const words = compilerKeywords(id, source);
      files.set(`${id}.keywords`, words);
      console.log(
        `${id} imported ${words.trimEnd().split('\n').length} compiler keywords`
      );
    } else {
      notices.set(`${id}/${file.name}`, source);
    }
  }
}
notices.set(
  'rattle/attribution',
  'Keyword list derived from keyword.rt. Copyright 2026 Anthropic PBC. Apache-2.0.\n'
);
notices.set(
  'elixir/attribution',
  'Keyword list derived from elixir_tokenizer.erl. Copyright 2021 The Elixir Team and 2012 Plataformatec. Apache-2.0.\n'
);
files.set('NOTICE', renderNotices(notices));
for (const [name, text] of files) {
  const file = new URL(name, data);
  if (check) {
    if ((await readFile(file, 'utf8')) !== text) {
      throw new Error(`Regenerate compiler keyword data for ${name}`);
    }
  } else {
    await writeFile(file, text);
  }
}
