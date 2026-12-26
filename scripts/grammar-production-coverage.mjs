import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import catalog from '../data/grammars/catalog.json' with { type: 'json' };
import { Link, formatNested } from 'links-notation';
import {
  linkFields,
  parseLinks,
  readRelations,
  references,
  relation,
} from '../js/src/meta/links.js';
import {
  formatTreeSitterCoverage,
  readProductionRelations,
  readTreeSitterMapping,
  treeSitterCoverage,
} from '../js/src/grammar/tree-sitter-coverage.js';

const data = new URL('../data/grammars/', import.meta.url);
const full = new Set(['javascript', 'python', 'rust']);

// A group names a reviewed set of productions in one pinned source.
// Expand before validation to catch overlaps with individual declarations.
export function expandGroups(fields, groups) {
  if (!groups) {
    return fields;
  }
  if (groups.id !== 'production-groups') {
    throw new Error('Expected production-groups');
  }
  for (const [id, rows] of linkFields(groups.values)) {
    const target = fields.get(id);
    if (!target || !rows.length) {
      throw new Error(`Unknown or empty production group ${id}`);
    }
    const language = catalog.sources.find((entry) => entry.id === id)?.language;
    for (const { id: term, values } of rows) {
      if (!term || !values.length) {
        throw new Error(`Empty production relation in ${id}`);
      }
      const meaning =
        term === 'surface'
          ? new Link('surface', [new Link(language)])
          : term.startsWith('syntax-')
            ? new Link('syntax', [new Link(term.slice(7))])
            : new Link('means', [new Link(term)]);
      for (const name of references(values)) {
        target.push(new Link(name, [meaning]));
      }
    }
    linkFields(target);
  }
  return fields;
}

export function catalogMappings(text, ...documents) {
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
  for (const grouped of documents) {
    const [groups, ...others] = readRelations(parseLinks(grouped));
    if (!groups || others.length) {
      throw new Error('Expected one production-groups document');
    }
    expandGroups(fields, groups);
  }
  return fields;
}

function published(entry) {
  return isDeepStrictEqual(
    entry,
    catalog.sources.find(({ id }) => id === entry.id)
  );
}

// Custom imports are useful during review and retain their partial reports.
// Published entries must account for the actual conversion output on every run.
export function validateCatalogCoverage(entry, report) {
  if (report.unmapped.length && published(entry)) {
    throw new Error(
      `${entry.id} has unclassified grammar productions: ${report.unmapped.join(', ')}`
    );
  }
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
  if (published(entry)) {
    if (full.has(entry.id)) {
      mapping = readTreeSitterMapping(
        grammar,
        await readFile(new URL(`${entry.id}/mapping.lino`, data), 'utf8')
      );
    } else {
      mappings ??= catalogMappings(
        await readFile(new URL('catalog-mappings.lino', data), 'utf8'),
        await readFile(new URL('catalog/mapping.lino', data), 'utf8'),
        await readFile(new URL('syntax/mapping.lino', data), 'utf8')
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
  const fields = [relation('language', [new Link(report.language)])];
  for (const { production, concept } of report.concepts) {
    fields.push(relation(production, [relation('means', [new Link(concept)])]));
  }
  for (const { production, syntaxRole } of report.syntax ?? []) {
    fields.push(
      relation(production, [relation('syntax', [new Link(syntaxRole)])])
    );
  }
  for (const production of report.surface) {
    fields.push(
      relation(production, [relation('surface', [new Link(report.language)])])
    );
  }
  await writeFile(
    join(directory, 'production-mapping.lino'),
    `${formatNested([new Link('production-mapping', fields)])}\n`
  );
  await writeFile(
    join(directory, 'production-coverage.lino'),
    formatTreeSitterCoverage(report)
  );
  return {
    basis,
    concepts: report.concepts.length,
    surface: report.surface.length,
    syntax: report.syntax?.length ?? 0,
    unmapped: report.unmapped.length,
  };
}
