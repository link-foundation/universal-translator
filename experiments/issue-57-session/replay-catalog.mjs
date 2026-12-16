#!/usr/bin/env node
// Replay the converted grammar catalog on reviewed source code alone.
// The output keeps acceptance, CST fidelity and semantic equivalence distinct.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  reconstructConcrete,
  roundTripGrammars,
} from '../../js/src/grammar/index.js';
import { mergeGrammarSyntax } from '../../js/src/grammar/roundtrip.js';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

const limits = {
  maxDepth: 160,
  stepLimit: 120000,
  memoLimit: 20000,
  memoryLimit: 50000,
};
const hash = (text) => createHash('sha256').update(text).digest('hex');

export function replaySource(source, descriptors, engine) {
  const versions = new Set(
    descriptors.map(({ language, edition = '' }) =>
      JSON.stringify([language, edition])
    )
  );
  if (
    versions.size !== 1 ||
    new Set(descriptors.map(({ id }) => id)).size !== descriptors.length
  ) {
    throw new Error('Expected distinct grammars for one language and edition');
  }
  const { language, edition } = descriptors[0];
  const target = edition ? `${language}@${edition}` : language;
  const readings = [];
  const rejected = {};
  for (const descriptor of descriptors) {
    try {
      const { syntax } = roundTripGrammars([descriptor], source, limits);
      readings.push(syntax.readings[0]);
    } catch (error) {
      rejected[descriptor.id] = error.message.slice(0, 180);
    }
  }
  const record = {
    target,
    sha256: hash(source),
    accepted: readings.map((reading) => reading.grammar[0].id),
    rejected,
  };
  if (!readings.length) {
    return record;
  }
  const syntax = mergeGrammarSyntax(readings);
  const recovered = reconstructConcrete(syntax);
  if (recovered !== source) {
    throw new Error('Merged grammar lost source bytes');
  }
  record.fragments = syntax.children.length;
  try {
    const javascript = engine.translate(recovered, target, 'javascript');
    engine.assertMeaning(source, javascript, target, 'javascript');
    record.equivalent = true;
  } catch (error) {
    record.equivalent = false;
    record.diagnostic = error.message.slice(0, 180);
  }
  return record;
}

async function replayCatalog(directory, pages) {
  const catalog = JSON.parse(await readFile(join(directory, 'report.json')));
  const groups = new Map();
  for (const { id, language, edition, revision, status } of catalog.sources) {
    if (status === 'failed') {
      throw new Error(`Conversion failed for ${id}`);
    }
    const source = await readFile(
      join(directory, id, 'executable.lino'),
      'utf8'
    );
    const key = edition ? `${language}@${edition}` : language;
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups
      .get(key)
      .push({ id, language, edition, revision, source, format: 'links' });
  }
  const engine = javascriptEngine();
  const root = new URL('../../examples/rosetta/', import.meta.url);
  const files = new Set(await readdir(root));
  const tasks = (await readCatalog()).filter(({ pageid }) =>
    files.has(`${pageid}.json`)
  );
  if (pages.some((id) => !tasks.some((task) => String(task.pageid) === id))) {
    throw new Error('Expected pinned page IDs with checked-in fixtures');
  }
  for (const { pageid, revision } of tasks) {
    if (pages.length && !pages.includes(String(pageid))) {
      continue;
    }
    const fixture = JSON.parse(await readFile(new URL(`${pageid}.json`, root)));
    if (fixture.revision !== revision) {
      throw new Error(`Stale page ${pageid}`);
    }
    const programs = { ...fixture.sources, javascript: fixture.source };
    for (const [target, descriptors] of groups) {
      const source = programs[target];
      if (source === undefined) {
        continue;
      }
      const result = replaySource(source, descriptors, engine);
      console.log(JSON.stringify({ pageid, revision, ...result }));
      if (!result.equivalent || result.accepted.length !== descriptors.length) {
        process.exitCode = 1;
      }
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [directory, ...pages] = process.argv.slice(2);
  if (!directory) {
    throw new Error('Specify the imported catalog directory');
  }
  await replayCatalog(directory, pages);
}
