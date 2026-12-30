#!/usr/bin/env node
// Compare only data from the base revision. Never load its JavaScript.
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import catalog from '../data/grammars/catalog.json' with { type: 'json' };
import { artifact, safeName } from './grammar-cache.mjs';
import {
  expandGroups,
  productionCoverage,
} from './grammar-production-coverage.mjs';
import { linkFields, parseLinks, readRelations } from '../js/src/meta/links.js';
import { treeSitterCoverage } from '../js/src/grammar/tree-sitter-coverage.js';

async function optionalDocument(path) {
  try {
    const [document, ...extra] = readRelations(
      parseLinks(await readFile(path, 'utf8'))
    );
    if (!document || extra.length) {
      throw new Error(`Expected one mapping document in ${path}`);
    }
    return document;
  } catch (error) {
    if (error.code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
}

async function baseMappings(directory) {
  const standalone = await optionalDocument(
    join(directory, 'catalog-mappings.lino')
  );
  const mappings = linkFields(standalone?.values ?? []);
  // The earlier catalog predates the combined document. The independently
  // maintained language mappings were already available in that revision.
  for (const id of ['javascript', 'python', 'rust']) {
    const document = await optionalDocument(
      join(directory, id, 'mapping.lino')
    );
    if (document) {
      mappings.set(id, document.values.slice(1));
    }
  }
  expandGroups(
    mappings,
    await optionalDocument(join(directory, 'catalog', 'mapping.lino'))
  );
  return expandGroups(
    mappings,
    await optionalDocument(join(directory, 'syntax', 'mapping.lino'))
  );
}

export function newlyUnmapped(current, previous, fields) {
  // A removed production cannot compensate for a new one. Preserve all
  // pre-existing gaps even when the overall count happens to decrease.
  const known = new Set(
    previous ? treeSitterCoverage(previous, new Map()).unmapped : []
  );
  for (const name of linkFields(fields ?? []).keys()) {
    known.delete(name);
  }
  return current.unmapped.filter((name) => !known.has(name));
}

// A named syntax role cannot stand in for an existing ontology association.
export function lostConcepts(current, fields) {
  const previous = linkFields(fields ?? []);
  return [
    ...current.surface,
    ...(current.syntax ?? []).map(({ production }) => production),
  ].filter((name) => previous.get(name)?.[0]?.id === 'means');
}

const sourceFile = (entry) =>
  entry.artifacts.find((file) => file.name === entry.source);

async function verifiedInput(entry, cache) {
  if (!safeName(entry.id)) {
    throw new Error('Unsafe grammar id');
  }
  const directory = join(cache, entry.id);
  await mkdir(directory, { recursive: true });
  return artifact(sourceFile(entry), directory, fetch);
}

export async function checkCoverage(base, cache) {
  const prior = JSON.parse(await readFile(join(base, 'catalog.json'), 'utf8'));
  const mappings = await baseMappings(base);
  const failures = [];
  for (const entry of catalog.sources) {
    if (entry.format !== 'tree-sitter-json') {
      continue;
    }
    const before = prior.sources.find(
      (old) =>
        old.id === entry.id &&
        old.format === entry.format &&
        old.language === entry.language
    );
    const current = await verifiedInput(entry, cache);
    let previous;
    if (before) {
      previous = JSON.parse(
        sourceFile(before).sha256 === sourceFile(entry).sha256
          ? current
          : await verifiedInput(before, join(cache, 'base-sources'))
      );
    }
    const { report } = await productionCoverage(
      entry,
      new Map([[entry.source, current]])
    );
    const added = newlyUnmapped(report, previous, mappings.get(entry.id));
    if (before) {
      const lost = lostConcepts(report, mappings.get(entry.id));
      if (lost.length) {
        failures.push(`${entry.id} lost concepts: ${lost.join(', ')}`);
      }
    }
    if (added.length) {
      failures.push(`${entry.id}: ${added.join(', ')}`);
    }
  }
  if (failures.length) {
    throw new Error(
      `Review new unmapped grammar productions or lost concepts\n${failures.join('\n')}`
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const [base, cache] = process.argv.slice(2);
  if (!base || !cache) {
    throw new Error(
      'Expected base data/grammars and current catalog cache directories'
    );
  }
  await checkCoverage(base, cache);
  console.log('No new unmapped Tree-sitter productions');
}
