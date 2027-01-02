// The question grammar is a graph of ontology-typed productions. Both
// directions visit the same terminals, including repeated identifier slots.
import {
  linkFields,
  parseLinks,
  readRelations,
  reference,
  references,
} from '../meta/links.js';
import { ontology, reaches } from '../meta/ontology.js';
import { validateDocument } from './identities.js';
import { questionSource } from './source.js';

const maxDepth = 8;
const identifier = /^[a-zA-Z][a-zA-Z0-9]{0,63}$/u;
export function validPath(path) {
  const parts = path?.split('.');
  return (
    parts?.length >= 2 &&
    parts.length <= maxDepth &&
    parts.every(
      (part) =>
        identifier.test(part) && !['constructor', 'prototype'].includes(part)
    )
  );
}

const slots = new Set(['model', 'field', 'binding', 'title', 'details']);

function definitions(groups) {
  const entries = new Map();
  for (const [kind, children] of linkFields(groups)) {
    if (!reaches(kind, 'node')) {
      throw new Error(`Unresolved question concept ${kind}`);
    }
    for (const [id, parts] of linkFields(children)) {
      if (entries.has(id) || !parts.length) {
        throw new Error(`Duplicate or empty question definition ${id}`);
      }
      entries.set(id, { kind, parts });
    }
  }
  const graph = new Map();
  const active = new Set();
  function part({ id, values }) {
    if (!values.length) {
      return resolve(id);
    }
    const value = reference(values);
    if (id === 'repeat') {
      const step = [...terminals(resolve(value))];
      if (
        step.some((item) => item.step || (item.slot && item.slot !== 'model'))
      ) {
        throw new Error(`Invalid question path step ${value}`);
      }
      return { step };
    }
    if (id === 'literal') {
      return { literal: value };
    }
    if (id === 'break' && value === 'line') {
      return { literal: '\n' };
    }
    if (id === 'slot' && slots.has(value)) {
      return { slot: value };
    }
    throw new Error(`Unknown question terminal ${id} ${value}`);
  }
  function resolve(id) {
    if (!graph.has(id)) {
      if (active.has(id) || !entries.has(id)) {
        throw new Error(`Cyclic or unresolved question reference ${id}`);
      }
      active.add(id);
      const { kind, parts } = entries.get(id);
      const children = parts.map(part);
      graph.set(id, { kind, id, children });
      active.delete(id);
    }
    return graph.get(id);
  }
  // Validate even disconnected definitions and forward references.
  for (const id of entries.keys()) {
    resolve(id);
  }
  return resolve;
}

function* terminals(expression) {
  if (expression.children) {
    for (const child of expression.children) {
      yield* terminals(child);
    }
  } else {
    yield expression;
  }
}

// Expand a named step once per intermediate field. A repeated model
// slot refers to that step's identifier. The same index must match in
// the function name, parameter types, and all reads in the body.
function* atDepth(expression, depth) {
  for (const part of terminals(expression)) {
    if (part.step) {
      for (let index = 1; index < depth - 1; index++) {
        for (const item of part.step) {
          yield item.slot ? { slot: index } : item;
        }
      }
    } else {
      yield part;
    }
  }
}

export function render(expression, path = '', extra = {}) {
  const names = path.split('.');
  const values = { ...names, model: names[0], field: names.at(-1), ...extra };
  let result = '';
  for (const { literal, slot } of atDepth(expression, names.length)) {
    const value = literal ?? values[slot];
    if (value === undefined) {
      throw new Error(`Missing question slot ${slot}`);
    }
    result += value;
  }
  return result;
}

function recognizeDepth(expression, source, prefix, depth) {
  const fields = {};
  let offset = 0;
  for (const { literal, slot } of atDepth(expression, depth)) {
    if (literal !== undefined) {
      if (!source.startsWith(literal, offset)) {
        return undefined;
      }
      offset += literal.length;
    } else {
      const value = /^[a-zA-Z0-9]+/u.exec(source.slice(offset))?.[0];
      if (!value || (fields[slot] && fields[slot] !== value)) {
        return undefined;
      }
      fields[slot] = value;
      offset += value.length;
    }
  }
  if (!prefix && offset !== source.length) {
    return undefined;
  }
  const names = [fields.model];
  for (let index = 1; index < depth - 1; index++) {
    names.push(fields[index]);
  }
  const path = [...names, fields.field].join('.');
  return validPath(path) ? path : undefined;
}

export function recognize(expression, source, prefix) {
  if (expression) {
    // A prefix match must include the entire selector, even in languages
    // where the summary ends immediately after the last field.
    for (let index = 2; index <= maxDepth; index++) {
      const depth = prefix ? maxDepth + 2 - index : index;
      const path = recognizeDepth(expression, source, prefix, depth);
      if (path) {
        return path;
      }
    }
  }
  return undefined;
}

function mapFields(values, transform) {
  return Object.fromEntries(
    [...linkFields(values)].map(([key, children]) => [
      key,
      transform(children, key),
    ])
  );
}

// A finite lexical grammar. Choices union the spellings, sequences take
// their ordered product. Each name must already denote a word or variant.
function readings(fields, resolve, knownPath) {
  const variants = new Map();
  const spellings = (id) => variants.get(id) ?? [render(resolve(id))];
  for (const [id, rules] of linkFields(fields.get('variants'))) {
    const [rule] = rules;
    if (rules.length !== 1 || !reaches(rule.id, 'syntax-expression')) {
      throw new Error(`Invalid syntax rule ${id}`);
    }
    const terms = references(rule.values).map(spellings);
    if (rule.id === 'syntax-choice') {
      variants.set(id, terms.flat());
    } else if (rule.id === 'syntax-sequence') {
      variants.set(
        id,
        terms.reduce(
          (prefixes, suffixes) =>
            prefixes.flatMap((a) => suffixes.map((b) => a + b)),
          ['']
        )
      );
    } else {
      throw new Error(`Unexpected question syntax ${rule.id}`);
    }
  }
  const paths = new Map();
  for (const [path, ids] of linkFields(fields.get('readings'))) {
    knownPath(path);
    const variant = reference(ids);
    if (!variants.has(variant)) {
      throw new Error(`Unknown variant ${variant}`);
    }
    for (const phrase of variants.get(variant)) {
      const key = phrase.toLowerCase();
      if (paths.has(key) && paths.get(key) !== path) {
        throw new Error(`Ambiguous question ${phrase}`);
      }
      paths.set(key, path);
    }
  }
  return paths;
}

function checkSlots(expression, kind, expected) {
  const used = new Set([...terminals(expression)].map((part) => part.slot));
  used.delete(undefined);
  if (
    expression.kind !== kind ||
    used.size !== expected.length ||
    !expected.every((slot) => used.has(slot))
  ) {
    throw new Error(`Invalid ${kind} or slots for ${expression.id}`);
  }
  return expression;
}

// Check keys as references too. A typo in an otherwise well-formed
// production must not silently drop a language or an API.
function checkTargets(fields) {
  const members = (set) =>
    ontology()
      .get(set)
      .keys.find(({ key }) => key === 'members').values;
  const queries = new Set(members('question-queries'));
  for (const section of [
    'queries',
    'aliases',
    'natural',
    'interfaces',
    'services',
    'model',
  ]) {
    const targets = linkFields(fields.get(section));
    const expected =
      section === 'model'
        ? members('binding-languages').filter((id) => !queries.has(id))
        : members(`question-${section}`);
    const missing = expected.filter((id) => !targets.has(id));
    const unknown = [...targets.keys()].filter((id) => !expected.includes(id));
    if (missing.length || unknown.length) {
      throw new Error(
        `Invalid question ${section}: missing [${missing}], unknown [${unknown}]`
      );
    }
  }
}

function localizedPhrases(fields, resolve, natural, phrases, bindings) {
  for (const [language, ids] of linkFields(fields.get('localized'))) {
    if (!Object.hasOwn(natural, language) || language === 'english') {
      throw new Error(`Unknown question language ${language}`);
    }
    for (const key of references(ids)) {
      if (!key.startsWith(`${language}.`) || Object.hasOwn(phrases, key)) {
        throw new Error(`Invalid localized question ${key}`);
      }
      phrases[key] = resolve(key);
    }
  }
  for (const language of Object.keys(natural)) {
    if (language === 'english') {
      continue;
    }
    const rule = (role) => {
      const key = `${language}.${role}`;
      if (!Object.hasOwn(phrases, key)) {
        throw new Error(`Missing localized question ${key}`);
      }
      return phrases[key];
    };
    checkSlots(rule('machine.cpu'), 'Question', []);
    checkSlots(rule('machine.gpu'), 'Question', []);
    checkSlots(rule('question'), 'Question', ['model', 'field']);
    checkSlots(rule('query'), 'Sentence', ['binding']);
    for (const role of ['model', 'web', 'program']) {
      checkSlots(rule(role), 'Sentence', []);
    }
    if (Object.hasOwn(phrases, `${language}.native`)) {
      checkSlots(rule('native'), 'Sentence', ['binding']);
    } else {
      for (const { details } of bindings) {
        checkSlots(rule(details), 'Sentence', []);
      }
    }
  }
}

function nativeSources(phrases, bindings) {
  for (const item of bindings) {
    const key = `source.${item.details}`;
    item.sources = Object.fromEntries(
      Object.keys(item.code).map((id) => {
        const rule = phrases[`${key}.${id}`] ?? phrases[key];
        if (!rule) {
          throw new Error(`Missing question source ${key} for ${id}`);
        }
        checkSlots(rule, rule.kind, []);
        return [id, render(rule)];
      })
    );
  }
}

export function compileQuestions(source) {
  const [document, ...rest] = parseLinks(source);
  if (document?.id !== 'questions' || rest.length) {
    throw new Error('Expected one questions document');
  }
  validateDocument(document);
  const fields = linkFields(readRelations(document.values));
  checkTargets(fields);
  const resolve = definitions(fields.get('definitions'));
  const production = (values, kind, expected = []) =>
    checkSlots(resolve(reference(values)), kind, expected);
  const table = (values, kind) =>
    mapFields(values, (ids) => production(ids, kind, ['model', 'field']));
  const names = mapFields(fields.get('names'), (ids, path) => {
    if (!validPath(path)) {
      throw new Error(`Invalid question path ${path}`);
    }
    return render(production(ids, 'Question'));
  });
  const queries = table(fields.get('queries'), 'Query');
  const nestedQueries = table(fields.get('nested-queries'), 'Query');
  if (Object.keys(nestedQueries).join() !== 'sql') {
    throw new Error('Invalid question nested queries');
  }
  const model = table(fields.get('model'), 'Function');
  const aliases = mapFields(fields.get('aliases'), (ids) => {
    const target = reference(ids);
    if (!Object.hasOwn(queries, target)) {
      throw new Error(`Unknown query dialect ${target}`);
    }
    return target;
  });
  const knownPath = (path) => {
    if (!Object.hasOwn(names, path)) {
      throw new Error(`Unresolved question path ${path}`);
    }
    return path;
  };
  const interfaces = new Map();
  const native = linkFields(fields.get('bindings'));
  for (const [api, ids] of linkFields(fields.get('interfaces'))) {
    for (const id of references(ids)) {
      if (interfaces.has(id) || !native.has(id)) {
        throw new Error(`Unknown or duplicate interface binding ${id}`);
      }
      interfaces.set(id, api);
    }
  }
  if (interfaces.size !== native.size) {
    throw new Error('Missing question interface');
  }
  const assigned = new Set();
  const bindings = (key) =>
    mapFields(fields.get(key), (values, name) => {
      const entry = linkFields(values);
      const path =
        key === 'services'
          ? undefined
          : knownPath(reference(entry.get('path')));
      const code = table(entry.get('targets'), 'Function');
      for (const id of Object.keys(code)) {
        if (!Object.hasOwn(model, id)) {
          throw new Error(`Unresolved question target ${id}`);
        }
        if (path) {
          const pair = `${path}/${id}`;
          if (assigned.has(pair)) {
            throw new Error(`Ambiguous question binding ${pair}`);
          }
          assigned.add(pair);
        }
      }
      const description = render(
        production(entry.get('description'), 'Sentence')
      );
      return key === 'services'
        ? { code, description }
        : {
            code,
            description,
            path,
            api: interfaces.get(name),
            details: reference(entry.get('description')),
          };
    });
  const words = (key) =>
    mapFields(fields.get(key), (ids, path) => {
      knownPath(path);
      return references(ids).map((id) => render(resolve(id)));
    });
  const phrases = mapFields(fields.get('phrases'), (ids) =>
    resolve(reference(ids))
  );
  const natural = table(fields.get('natural'), 'Sentence');
  const nativeBindings = Object.values(bindings('bindings'));
  nativeSources(phrases, nativeBindings);
  localizedPhrases(fields, resolve, natural, phrases, nativeBindings);
  checkSlots(phrases.prefix, 'Word', []);
  checkSlots(phrases.summary, 'Sentence', ['title', 'details']);
  checkSlots(phrases.question, 'Question', ['model', 'field']);
  checkSlots(phrases.query, 'Sentence', ['model', 'field', 'binding']);
  checkSlots(phrases.model, 'Sentence', ['model', 'field']);
  return {
    aliases,
    queries,
    nestedQueries,
    model,
    names,
    phrases,
    natural,
    bindings: nativeBindings,
    services: bindings('services'),
    signals: words('signals'),
    readings: readings(fields, resolve, knownPath),
  };
}

export const catalog = compileQuestions(questionSource);
