// Controlled natural languages, described as data in data/natural/*.lino.
//
// Each file describes one controlled version of a natural language (or one
// profile of it, such as Attempto Controlled English): the sentence for
// every meta statement, the phrase for every operator, and a lexicon that
// translates the words of program names. The writer and the reader both use
// these tables, so a sentence the writer produces is exactly a sentence the
// reader accepts.

import { parseLinks, readRelations } from '../meta/links.js';
import { tokenize } from './tokens.js';
import { naturalSources } from './sources.js';
import { derivedQueryTemplates, queryKeys } from '../meta/queries.js';
import { collectionTemplates } from '../meta/collection-phrases.js';
import { grammarProductions } from './grammar.js';
import {
  compileDefinitions,
  recursiveDefinitions,
  definitionTokens,
} from './definitions.js';
import {
  deriveSyntax,
  technicalSyntax,
  productionSchema,
} from '../meta/natural-syntax.js';

// Every statement and expression form a language must describe.
export const templateKeys = [...productionSchema]
  .filter(([, spec]) => spec.required)
  .map(([key]) => key);

// Templates a language may leave out: a loop over an array is then written
// as the counting loop it lowers to, and increase and decrease (everyday
// wordings of an assignment that adds to or subtracts from the variable) are
// written as the assignment.
export const optionalTemplateKeys = [...productionSchema]
  .filter(([, spec]) => !spec.required)
  .map(([key]) => key);

// Everyday wordings a profile with its own rules does not inherit: a
// controlled standard keeps to its vocabulary, and the assignment still says
// what they say.
const everydayTemplateKeys = ['increase', 'decrease'];

// These words introduce complete phrases and can also appear in program names.
const contextualTemplate = (key) =>
  [
    'documentation',
    'for-stepped',
    'break-loop',
    'continue-loop',
    'print-error',
    'print-error-line',
  ].includes(key) || /^(question|answer)-/u.test(key);

// Restricted standards can invoke the same operations without adding words to
// their vocabulary. Quoted operation names are technical data, like program
// names, and the surrounding instruction comes from the standard itself.
function reflectionTemplates(base, description, templates) {
  const constrained = [
    'vocabulary',
    'primes',
    'forbidden-words',
    'sentence-starts',
  ].some((key) => description.rules[key]?.length);
  if (!constrained) {
    return;
  }
  for (const key of queryKeys) {
    delete templates[key];
  }
  const [open, close] = description.quotes ?? base.quotes ?? ['"', '"'];
  const instruction =
    description.templates.evaluate?.[0] ?? templates.evaluate[0];
  const operation = (name, slot) =>
    technicalSyntax({ quotes: [open, close] }, name, [slot]);
  for (const aspect of ['type', 'documentation', 'source', 'details']) {
    const answer = operation(aspect, 'subject');
    templates[`answer-${aspect}`] = [answer];
    templates[`question-${aspect}`] = [
      instruction.replace('{expression}', answer),
    ];
  }
  templates.documentation = [
    instruction.replace('{expression}', operation('__doc__', 'value')),
  ];
}

function inheritedTemplates(base, description) {
  const templates = { ...base.templates };
  if (Object.keys(description.rules ?? {}).length > 0) {
    for (const key of everydayTemplateKeys) {
      delete templates[key];
    }
  }
  reflectionTemplates(base, description, templates);
  return { ...templates, ...description.templates };
}

const scalarFields = [
  'id',
  'label',
  'native-label',
  'extends',
  'profile',
  'family',
  'sentence-end',
  'block-end',
  'list-separator',
  'list-and',
  'name-joiner',
  'true',
  'false',
  'note',
  'speakers',
  'source',
];

const plain = (values) => values.map(({ id }) => id);

// Read one .lino description into a plain object.
function readDescription(source) {
  const [root] = readRelations(parseLinks(source));
  if (root?.id !== 'natural') {
    throw new Error('A natural language description starts with "natural:"');
  }
  const description = { templateFields: [], words: {}, rules: {} };
  for (const { id, values } of root.values) {
    if (id === 'note' && values[0]?.values.length) {
      description.note = compileDefinitions(
        [{ id: 'productions', values: [{ id: 'note', values }] }],
        ['note']
      ).projections.get('note')[0];
    } else if (scalarFields.includes(id)) {
      description[id] = plain(values).join(' ');
    } else if (id === 'quotes') {
      description.quotes = plain(values);
    } else if (['templates', 'grammar', 'definitions'].includes(id)) {
      description.templateFields.push({ id, values });
    } else if (id === 'words') {
      for (const entry of values) {
        description.words[entry.id] = plain(entry.values).join(' ');
      }
    } else if (id === 'rules') {
      for (const entry of values) {
        description.rules[entry.id] = plain(entry.values);
      }
    } else {
      throw new Error(`Unknown natural language field "${id}"`);
    }
  }
  return description;
}

function resolveTemplateFields({ templateFields, ...description }, base) {
  const grammarBindings = new Map(base?.grammarBindings);
  let definitionBindings = base?.definitionBindings;
  const definitionRoots = new Map(base?.definitionRoots);
  const templates = {};
  for (const { id, values } of templateFields) {
    if (id === 'templates') {
      for (const entry of values) {
        templates[entry.id] = plain(entry.values);
        definitionRoots.delete(entry.id);
      }
    } else if (id === 'definitions') {
      definitionBindings = compileDefinitions(
        values,
        [...templateKeys, ...optionalTemplateKeys],
        definitionBindings
      );
      for (const [key, variants] of definitionBindings.projections) {
        grammarBindings.set(key, { variants, depth: 1 });
      }
      for (const [key, root] of definitionBindings.roots) {
        templates[key] = definitionBindings.projections.get(key);
        definitionRoots.set(key, root);
      }
    } else {
      const productions = grammarProductions(
        values,
        [...templateKeys, ...optionalTemplateKeys],
        grammarBindings
      );
      Object.assign(templates, productions);
      for (const key of Object.keys(productions)) {
        definitionRoots.delete(key);
      }
    }
  }
  return {
    ...description,
    grammarBindings,
    definitionBindings,
    definitionRoots,
    templates,
  };
}

// The files of data/natural that describe no language: the semantic primes,
// the everyday vocabulary and the grammar of free translation.
const sharedFiles = new Set([
  'semantic-primes.lino',
  'vocabulary.lino',
  'grammar.lino',
]);

function readAll() {
  const descriptions = {};
  for (const [file, source] of Object.entries(naturalSources)) {
    if (sharedFiles.has(file)) {
      continue;
    }
    const description = readDescription(source);
    if (`${description.id}.lino` !== file) {
      throw new Error(`${file} describes "${description.id}"`);
    }
    descriptions[description.id] = description;
  }
  return descriptions;
}

// A profile inherits everything it does not state from the language it
// extends; its own rules replace the inherited rules.
function resolve(descriptions, id, seen = new Set()) {
  const description = descriptions[id];
  if (!description) {
    throw new Error(`No natural language "${id}"`);
  }
  if (!description.extends) {
    return resolveTemplateFields(description);
  }
  if (seen.has(id)) {
    throw new Error(`Natural language "${id}" extends itself`);
  }
  seen.add(id);
  const base = resolve(descriptions, description.extends, seen);
  const local = resolveTemplateFields(description, base);
  return {
    ...base,
    ...local,
    templates: inheritedTemplates(base, local),
    words: { ...base.words, ...local.words },
    rules: local.rules,
    base: base.base ?? base.id,
  };
}

// Reuse each profile's evaluation sentence for a quoted technical operation.
function evaluationTemplates(language) {
  const fallback = {};
  for (const [key, { evaluate, captures }] of productionSchema) {
    if (evaluate && !language.templates[key]) {
      const operation = technicalSyntax(language, evaluate, [
        ...captures.keys(),
      ]);
      fallback[key] = language.templates.evaluate.map((sentence) =>
        sentence.replace('{expression}', () => operation)
      );
    }
  }
  return fallback;
}

// Templates become token lists once, with {slot} tokens for the holes.
function compile(description) {
  const missing = templateKeys.filter((key) => !description.templates[key]);
  if (missing.length) {
    throw new Error(`${description.id} has no ${missing.join(', ')} template`);
  }
  const language = {
    ...description,
    // Derived operation forms are accepted on input. Keep counting-loop
    // output for profiles without a dedicated traversal sentence.
    explicitForEach:
      description.explicitForEach ??
      Object.hasOwn(description.templates, 'for-each'),
    sentenceEnd: description['sentence-end'] ?? '.',
    blockEnd: description['block-end'] ?? ':',
    listSeparator: description['list-separator'] ?? ',',
    listAnd: description['list-and'],
    nameJoiner: description['name-joiner'] ?? '-',
    quotes: description.quotes ?? ['"', '"'],
  };
  delete language.grammarBindings;
  language.templates = {
    'real-divide': [deriveSyntax('infix-real-divide', {})],
    power: [deriveSyntax('infix-power', {})],
    ...collectionTemplates(language),
    ...derivedQueryTemplates(language),
    ...evaluationTemplates(language),
    ...description.templates,
  };
  if (!language.templates['for-stepped']) {
    // Keep the profile's loop wording and use the shared quoted operation
    // for the counting range, including its exclusive bound and stride.
    const bounds = /\{start\}[^{}]*\{last\}/u;
    const range = technicalSyntax(language, 'range', ['start', 'end', 'step']);
    language.templates['for-stepped'] = language.templates.for
      .filter((text) => bounds.test(text))
      .map((text) => text.replace(bounds, () => range));
  }
  language.compiled = Object.fromEntries(
    Object.entries(language.templates).map(([key, texts]) => [
      key,
      texts.map((text) => tokenize(text, language, { templates: true })),
    ])
  );
  for (const key of optionalTemplateKeys) {
    language.compiled[key] ??= [];
  }
  language.recursiveDefinitions = new WeakMap();
  language.definitionTokens = [];
  const recursiveReserved = [];
  for (const [key, definition] of recursiveDefinitions(
    description.definitionBindings,
    description.definitionRoots,
    language
  )) {
    // A profile may replace an inherited definition through the legacy API.
    if (definition.canonical === language.templates[key]?.[0]) {
      language.recursiveDefinitions.set(language.compiled[key][0], definition);
      const tokens = definitionTokens(definition);
      language.definitionTokens.push(...tokens);
      if (!contextualTemplate(key)) {
        recursiveReserved.push(...tokens);
      }
    }
  }
  // Core syntax words are reserved. Reflection phrases use contextual words
  // so adding a question does not change the spelling of existing names.
  language.reserved = new Set(
    [
      ...Object.entries(language.compiled)
        .filter(([key]) => !contextualTemplate(key))
        .map(([, variants]) => variants)
        .flat(2)
        .filter((token) => token.type === 'word')
        .map((token) => token.folded),
      ...recursiveReserved
        .filter((token) => token.type === 'word')
        .map((token) => token.folded),
      language.true,
      language.false,
      language.listAnd,
    ]
      .filter(Boolean)
      .map((word) => word.toLocaleLowerCase())
  );
  language.lexicon = description.words;
  language.reverseLexicon = new Map(
    Object.entries(description.words).map(([neutral, word]) => [
      word.toLocaleLowerCase(),
      neutral,
    ])
  );
  return language;
}

let catalog;
let descriptions;
// Sources of the standards registered at run time, by id.
const ownSources = new Map();

function load() {
  if (!catalog) {
    descriptions = readAll();
    catalog = new Map(
      Object.keys(descriptions).map((id) => [
        id,
        compile(resolve(descriptions, id)),
      ])
    );
  }
  return catalog;
}

// Add a natural language standard of one's own, written like the files in
// data/natural: usually a profile that extends the closest language and
// changes some of its templates and words. Returns its id.
export function registerNaturalLanguage(source) {
  load();
  const description = readDescription(source);
  const { id } = description;
  if (!/^[\p{Ll}\p{N}][\p{Ll}\p{N}-]*$/u.test(id ?? '')) {
    throw new Error(`"${id}" is not a natural language id`);
  }
  if (descriptions[id] && !ownSources.has(id)) {
    throw new Error(`"${id}" is a built-in natural language`);
  }
  if (description.extends === id) {
    throw new Error(`Natural language "${id}" extends itself`);
  }
  const candidateDescriptions = { ...descriptions, [id]: description };
  const affected = new Set([id]);
  for (const parent of affected) {
    for (const candidate of Object.values(candidateDescriptions)) {
      if (candidate.extends === parent) {
        affected.add(candidate.id);
      }
    }
  }
  // Validate the whole change before making it visible to any profile.
  const compiled = [...affected].map((profile) => [
    profile,
    compile(resolve(candidateDescriptions, profile)),
  ]);
  descriptions[id] = description;
  for (const [profile, language] of compiled) {
    catalog.set(profile, language);
  }
  ownSources.set(id, source);
  return id;
}

// Remove a standard added with registerNaturalLanguage.
export function unregisterNaturalLanguage(id) {
  load();
  if (!ownSources.has(id)) {
    throw new Error(`"${id}" is not a natural language of one's own`);
  }
  if (Object.values(descriptions).some((other) => other.extends === id)) {
    throw new Error(`Another natural language extends "${id}"`);
  }
  ownSources.delete(id);
  delete descriptions[id];
  catalog.delete(id);
}

// The Links Notation description of a natural language, to read or to start
// a standard of one's own from.
export function naturalLanguageSource(id) {
  load();
  if (ownSources.has(id)) {
    return ownSources.get(id);
  }
  const source = naturalSources[`${id}.lino`];
  if (!source) {
    throw new Error(`No natural language "${id}"`);
  }
  return source;
}

export const isOwnNaturalLanguage = (id) => ownSources.has(id);

export function naturalLanguage(id) {
  const language = load().get(id);
  if (!language) {
    throw new Error(`No controlled natural language "${id}"`);
  }
  return language;
}

export const isNaturalLanguage = (id) => load().has(id);

export const naturalLanguageIds = () => [...load().keys()];

// A language that also reads the given template variants (key -> list of
// templates). The written form of every key stays the language's own.
export function withTemplates(id, templates = {}) {
  const language = naturalLanguage(id);
  const merged = { ...language.templates };
  for (const [key, variants] of Object.entries(templates)) {
    if (!templateKeys.includes(key) && !optionalTemplateKeys.includes(key)) {
      throw new Error(`No template "${key}" in natural languages`);
    }
    const list = Array.isArray(variants) ? variants : [variants];
    const known = merged[key] ?? [];
    merged[key] = [...known, ...list.filter((text) => !known.includes(text))];
  }
  return compile({ ...language, templates: merged });
}
