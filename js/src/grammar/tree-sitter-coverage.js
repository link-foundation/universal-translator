import { formatNested, Link } from 'links-notation';
import {
  linkFields,
  parseLinks,
  readRelations,
  relation,
  reference,
} from '../meta/links.js';
import { ontology, reaches } from '../meta/ontology.js';

function productions(grammar) {
  const names = new Set(Object.keys(grammar.rules));
  for (const external of grammar.externals ?? []) {
    if (external.type === 'SYMBOL') {
      names.add(external.name);
    }
  }
  return [...names].sort();
}

function productionRelation(name, language, { id, values }) {
  const term = reference(values);
  if (id === 'means' && ontology().has(term) && !reaches(term, 'relation')) {
    return { concept: term };
  }
  if (id === 'surface' && term === language && reaches(term, 'language')) {
    return { surface: term };
  }
  throw new Error(`Invalid production mapping for ${name}: ${id} ${term}`);
}

/** Read the declared `means` and `surface` relations for a grammar. */
export function readTreeSitterMapping(grammar, source) {
  const [document, ...rest] = readRelations(parseLinks(source));
  if (
    rest.length ||
    document?.id !== 'production-mapping' ||
    document.values[0]?.id !== 'language' ||
    reference(document.values[0].values) !== grammar.name
  ) {
    throw new Error(`Expected a production mapping for ${grammar.name}`);
  }
  return readProductionRelations(grammar, document.values.slice(1));
}

/** Validate production fields in both standalone and composite mappings. */
export function readProductionRelations(grammar, fields) {
  const known = new Set(productions(grammar));
  const mapping = new Map();
  for (const [name, relations] of linkFields(fields)) {
    if (!known.has(name)) {
      throw new Error(`Unknown production ${name}`);
    }
    if (relations.length !== 1) {
      throw new Error(`Expected one relation for production ${name}`);
    }
    mapping.set(name, productionRelation(name, grammar.name, relations[0]));
  }
  return mapping;
}

/** Account for every rule and named external, even without a mapping. */
export function treeSitterCoverage(grammar, mapping) {
  const concepts = [];
  const surface = [];
  const unmapped = [];
  for (const name of productions(grammar)) {
    const relation = mapping.get(name);
    if (relation?.concept) {
      concepts.push({ production: name, concept: relation.concept });
    } else if (relation?.surface) {
      surface.push(name);
    } else {
      unmapped.push(name);
    }
  }
  return { language: grammar.name, concepts, surface, unmapped };
}

/** Format the coverage report in Links Notation. */
export function formatTreeSitterCoverage({
  language,
  concepts,
  surface,
  unmapped,
}) {
  const fields = [relation('language', [new Link(language)])];
  for (const [category, entries] of Object.entries({
    concepts,
    surface,
    unmapped,
  })) {
    const values = [relation('count', [new Link(String(entries.length))])];
    for (const entry of entries) {
      const link =
        typeof entry === 'string'
          ? relation('production', [new Link(entry)])
          : relation('production', [
              new Link(entry.production),
              relation('means', [new Link(entry.concept)]),
            ]);
      values.push(link);
    }
    fields.push(new Link(category, values));
  }
  return `${formatNested([new Link('production-coverage', fields)])}\n`;
}
