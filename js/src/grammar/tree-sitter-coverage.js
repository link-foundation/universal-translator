import syntaxRoles from '../../../data/grammars/syntax-roles.json' with { type: 'json' };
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
  if (id === 'syntax' && syntaxRoles.includes(term)) {
    return { syntaxRole: term };
  }
  if (id === 'surface' && term === language && reaches(term, 'language')) {
    return { surface: term };
  }
  throw new Error(`Invalid production mapping for ${name}: ${id} ${term}`);
}

/** Read the declared concept, syntax and surface relations for a grammar. */
export function readTreeSitterMapping(grammar, source) {
  const [document, ...rest] = readRelations(parseLinks(source));
  // The same upstream ASM generator serves two catalog profiles.
  const aliases = { c_sharp: ['csharp'], vbnet: ['vb'], asm: ['gas', 'arm64'] };
  const language =
    document?.values[0]?.id === 'language'
      ? reference(document.values[0].values)
      : undefined;
  if (
    rest.length ||
    document?.id !== 'production-mapping' ||
    !language ||
    (language !== grammar.name && !aliases[grammar.name]?.includes(language))
  ) {
    throw new Error(`Expected a production mapping for ${grammar.name}`);
  }
  return readProductionRelations(
    { ...grammar, name: language },
    document.values.slice(1)
  );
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
  const syntax = [];
  const unmapped = [];
  for (const name of productions(grammar)) {
    const relation = mapping.get(name);
    if (relation?.concept) {
      concepts.push({ production: name, concept: relation.concept });
    } else if (relation?.syntaxRole) {
      syntax.push({ production: name, syntaxRole: relation.syntaxRole });
    } else if (relation?.surface) {
      surface.push(name);
    } else {
      unmapped.push(name);
    }
  }
  return {
    language: grammar.name,
    concepts,
    surface,
    ...(syntax.length ? { syntax } : {}),
    unmapped,
  };
}

/** Format the coverage report in Links Notation. */
export function formatTreeSitterCoverage({
  language,
  concepts,
  surface,
  syntax,
  unmapped,
}) {
  const fields = [relation('language', [new Link(language)])];
  for (const [category, entries] of Object.entries({
    concepts,
    surface,
    ...(syntax ? { syntax } : {}),
    unmapped,
  })) {
    const values = [relation('count', [new Link(String(entries.length))])];
    for (const entry of entries) {
      const link =
        typeof entry === 'string'
          ? relation('production', [new Link(entry)])
          : relation('production', [
              new Link(entry.production),
              relation(entry.syntaxRole ? 'syntax' : 'means', [
                new Link(entry.syntaxRole ?? entry.concept),
              ]),
            ]);
      values.push(link);
    }
    fields.push(new Link(category, values));
  }
  return `${formatNested([new Link('production-coverage', fields)])}\n`;
}
