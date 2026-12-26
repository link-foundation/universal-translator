import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import catalog from '../data/grammars/catalog.json' with { type: 'json' };
import { linkFields, parseLinks, readRelations } from '../js/src/meta/links.js';
import {
  formatTreeSitterCoverage,
  readProductionRelations,
  readTreeSitterMapping,
  treeSitterCoverage,
} from '../js/src/grammar/tree-sitter-coverage.js';

const data = new URL('../data/grammars/', import.meta.url);
const full = new Set(['javascript', 'python', 'rust']);

export function catalogMappings(text) {
  const [root, ...extra] = readRelations(parseLinks(text));
  if (extra.length || root?.id !== 'catalog-mappings') {
    throw new Error('Expected a catalog-mappings document');
  }
  const fields = linkFields(root.values);
  const sparse = catalog.sources.filter(({ id }) => !full.has(id));
  if (
    fields.size !== sparse.length ||
    sparse.some(({ id }) => !fields.get(id)?.length)
  ) {
    throw new Error('Expected mappings for every remaining catalog source');
  }
  return fields;
}

let mappings;
export async function productionCoverage(entry, inputs, executable) {
  const tree = entry.format === 'tree-sitter-json';
  const grammar = tree
    ? JSON.parse(inputs.get(entry.source))
    : { rules: Object.fromEntries(executable.rules) };
  grammar.name = entry.language;
  let mapping = new Map();
  // Never attach the published mapping to a replacement source with the same ID.
  const known = catalog.sources.find(({ id }) => id === entry.id);
  if (isDeepStrictEqual(entry, known)) {
    if (full.has(entry.id)) {
      mapping = readTreeSitterMapping(
        grammar,
        await readFile(new URL(`${entry.id}/mapping.lino`, data), 'utf8')
      );
    } else {
      mappings ??= catalogMappings(
        await readFile(new URL('catalog-mappings.lino', data), 'utf8')
      );
      mapping = readProductionRelations(grammar, mappings.get(entry.id));
    }
  }
  return {
    basis: tree ? 'source' : 'executable',
    report: treeSitterCoverage(grammar, mapping),
  };
}

export async function writeProductionCoverage(directory, { basis, report }) {
  await writeFile(
    join(directory, 'production-coverage.lino'),
    formatTreeSitterCoverage(report)
  );
  return {
    basis,
    concepts: report.concepts.length,
    surface: report.surface.length,
    unmapped: report.unmapped.length,
  };
}
