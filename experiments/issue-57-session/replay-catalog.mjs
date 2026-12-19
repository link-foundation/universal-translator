#!/usr/bin/env node
// Replay the converted grammar catalog on reviewed source code alone.
// The output keeps acceptance, CST fidelity and semantic equivalence distinct.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  reconstructConcrete,
  createGrammarRoundTrip,
} from '../../js/src/grammar/index.js';
import { mergeGrammarSyntax } from '../../js/src/grammar/roundtrip.js';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

const hash = (text) => createHash('sha256').update(text).digest('hex');

export function replaySource(source, descriptors, engine) {
  return prepareReplay(descriptors, engine)(source);
}

export function prepareReplay(descriptors, engine, limits) {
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
  const parsers = descriptors.map((descriptor) => {
    try {
      return {
        id: descriptor.id,
        parse: createGrammarRoundTrip([descriptor], limits),
      };
    } catch (error) {
      return { id: descriptor.id, problem: error.message.slice(0, 180) };
    }
  });
  return (source, token) => replay(source, target, parsers, engine, token);
}

// A rejected scalar may belong to different productions in two grammars.
// Preserve each path from the root to the most specific enclosing rule.
function enclosingRules(source, readings, { unit, start, end }) {
  const bytes = new globalThis.TextEncoder().encode(source);
  if (
    unit !== 'utf8' ||
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= end ||
    end > bytes.length ||
    (bytes[start] & 0xc0) === 0x80 ||
    (bytes[end] & 0xc0) === 0x80
  ) {
    throw new Error('Invalid diagnostic byte range');
  }
  return Object.fromEntries(
    readings.map(({ grammar, productions }) => [
      grammar[0].id,
      productions
        .filter((p) => p.start <= start && end <= p.end)
        .map((p) => p.rule),
    ])
  );
}

function replay(source, target, parsers, engine, token) {
  const readings = [];
  const rejected = {};
  for (const { id, parse, problem } of parsers) {
    if (!parse) {
      rejected[id] = problem;
      continue;
    }
    try {
      const { syntax } = parse(source);
      readings.push(syntax.readings[0]);
    } catch (error) {
      rejected[id] = error.message.slice(0, 180);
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
  if (token) {
    record.enclosingRules = enclosingRules(source, readings, token);
  }
  if (!engine) {
    return record;
  }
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

export async function loadGroups(directory, languages) {
  const catalog = JSON.parse(await readFile(join(directory, 'report.json')));
  const groups = new Map();
  for (const { id, language, edition, revision, status } of catalog.sources) {
    const key = edition ? `${language}@${edition}` : language;
    if (languages && !languages.includes(key)) {
      continue;
    }
    if (status === 'failed') {
      throw new Error(`Conversion failed for ${id}`);
    }
    const source = await readFile(
      join(directory, id, 'executable.lino'),
      'utf8'
    );
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups
      .get(key)
      .push({ id, language, edition, revision, source, format: 'links' });
  }
  return groups;
}

async function replayCatalog(directory, pages, limits, targets) {
  const groups = await loadGroups(directory, targets);
  if (targets?.some((target) => !groups.has(target))) {
    throw new Error('Expected catalog targets with executable grammars');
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
  // Group by language so only one set of compiled grammar pairs stays live.
  const inputs = new Map([...groups.keys()].map((key) => [key, []]));
  for (const { pageid, revision } of tasks) {
    if (pages.length && !pages.includes(String(pageid))) {
      continue;
    }
    const fixture = JSON.parse(await readFile(new URL(`${pageid}.json`, root)));
    if (fixture.revision !== revision) {
      throw new Error(`Stale page ${pageid}`);
    }
    const programs = { ...fixture.sources, javascript: fixture.source };
    for (const [target, rows] of inputs) {
      const source = programs[target];
      if (source === undefined) {
        continue;
      }
      rows.push({ pageid, revision, source });
    }
  }
  for (const [target, descriptors] of groups) {
    const run = prepareReplay(descriptors, engine, limits);
    for (const { pageid, revision, source } of inputs.get(target)) {
      const result = run(source);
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
  // Keep the translator defaults unless explicitly running a bounded probe.
  const limits = {};
  if (pages[0]?.startsWith('--steps=')) {
    const steps = Number(pages.shift().slice('--steps='.length));
    if (!Number.isSafeInteger(steps) || steps < 1 || steps > 4_000_000) {
      throw new Error('Expected 1 to 4000000 steps per parse');
    }
    limits.stepLimit = steps;
  }
  const targets = pages[0]?.startsWith('--targets=')
    ? pages.shift().slice('--targets='.length).split(',')
    : undefined;
  await replayCatalog(directory, pages, limits, targets);
}
