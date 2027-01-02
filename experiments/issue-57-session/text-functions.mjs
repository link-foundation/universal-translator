// Compile both sides of each public text operation from the same Links
// rules. The only value crossing between grammars is a neutral module.
import { readModules, formatModules, readLayouts } from './module-links.mjs';
import { readFileSync } from 'node:fs';
import { Link } from 'links-notation';
import { Grammar, createGrammarParser } from '../../js/src/grammar/engine.js';
import { GrammarBuilder as G } from '../../vendor/meta-language-grammar/src/grammar.js';
import { reaches } from '../../js/src/meta/ontology.js';
import { grammarConcrete } from '../../js/src/grammar/concrete.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { linkFields, reference, references } from '../../js/src/meta/links.js';

import {
  annotationOperations,
  annotationPeer,
  bindAnnotations,
} from './annotation-modules.mjs';
import { translateMapModule } from './map-exports.mjs';
import { translateRankingModule } from './ranking-exports.mjs';
import { translateTableModule } from './table-exports.mjs';
import { translateSpanModule } from './span-exports.mjs';
import { translateEmbeddedText } from './embedded-text.mjs';
import { translateAssetModule } from './asset-exports.mjs';
import { translateTextExports } from './text-exports.mjs';
import { translateRecordExports } from './record-exports.mjs';
import { derivedModules } from '../issue-32/module-paths.mjs';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { staticResolver, reexports } from './static-reexports.mjs';
import { readSource } from './module-bindings.mjs';
import {
  frequencyOperations,
  bindFrequencies,
  validFrequencyAsset,
} from './frequency-tables.mjs';

const scans = new Set(['delimited-scan', 'suffix-search']);
const lineOperations = new Set([
  'signed-minimum-export',
  'selected-positions',
  'length-prefixed-lines',
  'strip-matched-prefix',
]);
const orderFields = new Set([
  'suffix-search',
  ...annotationOperations,
  ...frequencyOperations,
  ...lineOperations,
  ...reexports,
]);
const literal = (key) =>
  [
    'character',
    'prefix',
    'wide',
    'small',
    'asset',
    'fraction',
    'inexact',
  ].includes(key);
const document = readFileSync(
  new URL('./text-functions.lino', import.meta.url),
  'utf8'
);
const sections = linkFields(readLayouts(document));
const concepts = linkFields(sections.get('text-functions'));
const steps = linkFields(sections.get('scan-steps'));
const conventions = { javascript: 'camel', rust: 'snake' };
const commentPrefix = (language, concept) =>
  language === 'javascript'
    ? '// '
    : concept === 'delimited-scan' || concept === 'tree-rewrite-import'
      ? '//! '
      : '/// ';
const separator = (language) =>
  language === 'javascript' ? '\n    } else if ' : '\n        } else if ';
const slot = (token) => /^[$][a-z]+$/u.test(token);
const newline = G.literal('\n');
const name = G.seq(
  G.charRange('a', 'z'),
  G.repeat0(
    G.choice(
      G.charRange('a', 'z'),
      G.charRange('A', 'Z'),
      G.charRange('0', '9'),
      G.literal('_')
    )
  )
);

function compile(language) {
  const layouts = new Map();
  const rules = new Map();
  rules.set('documentation', {
    expression: G.repeat1(G.seq(G.not(newline), G.any())),
  });
  // JavaScript adds one UTF-16 code unit to the split position. Only
  // a single BMP scalar has that width on every well-formed input.
  rules.set('character', { expression: G.any() });
  const symbol = G.seq(
    G.charRange('A', 'Z'),
    G.repeat0(
      G.choice(G.charRange('A', 'Z'), G.charRange('0', '9'), G.literal('_'))
    )
  );
  rules.set('alias', { expression: language === 'javascript' ? name : symbol });
  rules.set('symbol', { expression: symbol });
  rules.set('rust', { expression: name });
  rules.set('javascript', {
    expression: G.repeat1(
      G.choice(G.charRange('a', 'z'), G.charRange('0', '9'), G.literal('-'))
    ),
  });
  rules.set('asset', rules.get('javascript'));
  rules.set('prefix', {
    expression: G.repeat1(G.choice(G.charRange('a', 'z'), G.literal('-'))),
  });
  for (const key of ['wide', 'small']) {
    rules.set(key, {
      expression: G.repeat1(
        G.choice(G.charRange('a', 'z'), G.charRange('0', '9'), G.literal('.'))
      ),
    });
  }
  const step = G.choice(...Array.from(steps.keys(), (key) => G.ref(key)));
  const transitions = G.seq(
    step,
    G.repeat0(G.seq(G.literal(separator(language)), step))
  );
  for (const [concept, variants] of [...steps, ...concepts]) {
    if (
      steps.has(concept)
        ? !reaches(concept, 'scan-step')
        : !reaches(concept, 'text-function-export') &&
          !reaches(concept, 'module-reexport') &&
          !(
            (scans.has(concept) ||
              lineOperations.has(concept) ||
              annotationOperations.has(concept) ||
              frequencyOperations.has(concept)) &&
            reaches(concept, 'source-capability')
          )
    ) {
      throw new Error(`Unrecognized text operation: ${concept}`);
    }
    const lines = linkFields(variants).get(language);
    const layout = lines.flatMap(({ id, values }) => [
      ...(id === null ? references(values) : id === 'blank-line' ? [] : [id]),
      '\n',
    ]);
    if (steps.has(concept)) {
      layout.pop();
    }
    layouts.set(concept, layout);
    const parts = layout.map((token) => {
      if (!slot(token)) {
        return G.literal(token);
      }
      const field = token.slice(1);
      if (field === 'steps') {
        return transitions;
      }
      if (!rules.has(field)) {
        rules.set(field, { expression: name });
      }
      return G.ref(field);
    });
    const comment = G.seq(
      G.literal(commentPrefix(language, concept)),
      G.ref('documentation'),
      newline
    );
    rules.set(concept, {
      concept,
      expression: steps.has(concept)
        ? G.seq(...parts)
        : G.seq(G.repeat0(comment), ...parts),
    });
  }
  const item = G.choice(...Array.from(concepts.keys(), (key) => G.ref(key)));
  rules.set('module', {
    expression: G.seq(item, G.repeat0(G.seq(newline, item))),
  });
  return { parser: createGrammarParser(new Grammar('module', rules)), layouts };
}

const languages = new Map(
  Object.keys(conventions).map((id) => [id, compile(id)])
);
const asBytes = new globalThis.TextEncoder();
const decode = new globalThis.TextDecoder('utf-8', {
  fatal: true,
  ignoreBOM: true,
});

function binding(text, language, prefix = '') {
  const value = neutralName(text);
  if (
    spellName(value, conventions[language]) !== text ||
    ['at', 'undefined'].includes(value) ||
    !Object.values(conventions).every((style) => {
      const word = spellName(value, style);
      return portableRecordName(prefix + word) && neutralName(word) === value;
    })
  ) {
    throw new Error('Ambiguous or reserved text binding');
  }
  return value;
}

function readFunction(item, bytes, language, exported, resolver) {
  const fields = new Map();
  const docs = [];
  const order = [];
  const children = item.children.flatMap((child) => {
    if (child.type === 'node' && steps.has(child.kind)) {
      order.push(child.kind);
      return child.children;
    }
    return [child];
  });
  for (const child of children) {
    if (child.type !== 'node') {
      continue;
    }
    const key = child.kind;
    const value = decode.decode(bytes.subarray(child.start, child.end));
    if (key === 'documentation') {
      docs.push(new Link(value));
      continue;
    }
    const canonical = canonicalField(key, value, language);
    if (fields.has(key) && fields.get(key) !== canonical) {
      throw new Error('Inconsistent text binding');
    }
    fields.set(key, canonical);
  }
  if (reexports.has(item.kind) && !resolver.resolve(fields)) {
    return undefined;
  }
  registerExport(item.kind, fields, exported);
  if (item.kind === 'delimited-scan') {
    validateScanner(fields, order);
  }
  if (item.kind === 'suffix-search') {
    validateSearch(fields);
  }
  return new Link(item.kind, [
    new Link('documentation', docs),
    ...(order.length
      ? [
          new Link(
            'steps',
            order.map((key) => new Link(key))
          ),
        ]
      : []),
    // Predicate arguments precede their uses in Rust. Keep field order
    // independent of the order of captures in the two grammars.
    ...Array.from(
      orderFields.has(item.kind) ? [...fields].sort() : fields,
      ([key, value]) => new Link(key, [new Link(value)])
    ),
  ]);
}

function canonicalField(key, text, language) {
  if (key === 'character' && !/^[^'\\\p{Cc}\u2028\u2029]$/u.test(text)) {
    throw new Error('Unsafe literal in text function');
  }
  if (key === 'character' && text.length !== 1) {
    throw new Error('Expected a one-unit delimiter');
  }

  if (literal(key) || ['javascript', 'rust', 'symbol'].includes(key)) {
    return text;
  }
  // The selected variable can be a Rust keyword in JavaScript. The
  // Rust layout always gives it a prefix. Check the original JS syntax
  // separately so reserved words cannot sneak back into that language.
  if (key === 'record') {
    return binding(text, language, 'selected_');
  }
  const alias = key === 'alias' && language === 'rust';
  return binding(alias ? text.toLowerCase() : text, language);
}

function renderField(key, value, language) {
  if (literal(key) || ['javascript', 'rust', 'symbol'].includes(key)) {
    return value;
  }
  const word = spellName(value, conventions[language]);
  return key === 'alias' && language === 'rust' ? word.toUpperCase() : word;
}

function emit(meta, language) {
  const functions = linkFields(readModules(meta)).get('module');
  return functions
    .map(({ id, values }) => {
      const fields = linkFields(values);
      const docs = references(fields.get('documentation')).map(
        (line) => `${commentPrefix(language, id) + line}\n`
      );
      const render = (rule) =>
        languages
          .get(language)
          .layouts.get(rule)
          .map((token) => {
            if (!slot(token)) {
              return token;
            }
            const field = token.slice(1);
            if (field === 'steps') {
              return references(fields.get('steps'))
                .map(render)
                .join(separator(language));
            }
            const value = reference(fields.get(field));
            return renderField(field, value, language);
          })
          .join('');
      return docs.join('') + render(id);
    })
    .join('\n');
}

function read(source, language, path, modules, load) {
  const outcome = languages.get(language).parser.parseTree(source);
  if (!outcome.ok) {
    return undefined;
  }
  const syntax = grammarConcrete(source, language, outcome, 'text-functions');
  const bytes = asBytes.encode(source);
  const exported = new Set();
  const resolver = staticResolver(path, language, modules, load);
  const items = syntax.tree.children.filter(({ type }) => type === 'node');
  const collect = () =>
    items.map((item) =>
      readFunction(item, bytes, language, exported, resolver)
    );
  const functions = items.some(({ kind }) => annotationOperations.has(kind))
    ? bindAnnotations(collect, path, language, load)
    : items.some(({ kind }) => frequencyOperations.has(kind))
      ? bindFrequencies(collect, language)
      : collect();
  if (!functions || functions.includes(undefined)) {
    return undefined;
  }
  // Inner Rust documentation is legal only before the first item.
  if (functions.slice(1).some(({ id }) => id === 'delimited-scan')) {
    return undefined;
  }
  if (functions.some(({ id }) => lineOperations.has(id))) {
    validateLines(functions);
  }
  const meta = formatModules([new Link('module', functions)]);
  if (
    functions.some(({ id }) => reexports.has(id)) &&
    !resolver.matches(emit(meta, 'javascript'))
  ) {
    return undefined;
  }
  if (emit(meta, language) !== source) {
    throw new Error('Text module does not reconstruct exactly');
  }
  return meta;
}

function moduleSource(source, language) {
  return (
    languages.has(language) &&
    source.isWellFormed() &&
    !/[\r\u2028\u2029]/u.test(source) &&
    /^(?:import |#\[path = |use std::collections::HashMap;|#\[derive\(|\/\/|pub fn |pub const |fn |function |pub\(crate\) |export function |export const |export default |export \* |export \{ )/u.test(
      source
    )
  );
}

function specializedModule(source, language, path, load) {
  return (
    translateMapModule(source, language, path, load) ??
    translateSpanModule(source, language) ??
    translateTableModule(source, language) ??
    translateRankingModule(source, language)
  );
}

function translateConstants(source, language, path, load) {
  return (
    translateEmbeddedText(source, language, path, load) ??
    translateAssetModule(source, language, path, load) ??
    translateTextExports(source, language, path, load) ??
    translateRecordExports(source, language)
  );
}

export function translateTextModule(
  source,
  language,
  path,
  load = readSource,
  modules = derivedModules
) {
  const specialized = specializedModule(source, language, path, load);
  if (specialized) {
    return specialized;
  }
  if (!moduleSource(source, language)) {
    return undefined;
  }
  const constants = translateConstants(source, language, path, load);
  if (constants) {
    return constants;
  }
  const meta = read(source, language, path, modules, load);
  if (!meta) {
    return undefined;
  }
  const items = linkFields(readModules(meta)).get('module');
  if (
    items[0].id === 'frequency-tables' &&
    !validFrequencyAsset(items[0], path, language, load)
  ) {
    return undefined;
  }
  if (
    items.some(
      ({ id }) =>
        id === 'suffix-search' ||
        annotationOperations.has(id) ||
        lineOperations.has(id)
    )
  ) {
    parseModule(emit(meta, 'javascript'), 'module.js');
  }
  const target =
    items[0].id === 'tree-rewrite-import'
      ? annotationPeer(path, language)
      : language === 'javascript'
        ? modules.get(path)
        : [...modules].find(([, rust]) => rust === path)?.[0];
  const output = checkedOutput(source, meta, language, target, modules, load);
  return { meta, output, profile: moduleProfile(items) };
}

function checkedOutput(source, meta, language, target, modules, load) {
  const other = language === 'rust' ? 'javascript' : 'rust';
  const output = emit(meta, other);
  const returned = read(output, other, target, modules, load);
  if (returned !== meta || emit(returned, language) !== source) {
    if (process.env.UT_TRACE_MODULES === '1') {
      console.error({ meta, returned, output });
    }
    throw new Error('Text function changed during round trip');
  }
  return output;
}

function moduleProfile(items) {
  if (items[0].id === 'tree-rewrite-import') {
    return 'annotate-numbers';
  }
  if (items[0].id === 'frequency-tables') {
    return items[0].id;
  }
  if (items.every(({ id }) => reexports.has(id))) {
    return 'module-reexport';
  }
  if (lineOperations.has(items[0].id)) {
    return 'length-prefixed-lines';
  }
  return scans.has(items[0].id) ? items[0].id : 'text-function-export';
}

function registerExport(kind, fields, exported) {
  const id =
    kind === 'tree-rewrite-import'
      ? 'rewrite'
      : reexports.has(kind) ||
          kind === 'signed-minimum-export' ||
          kind === 'frequency-tables'
        ? (fields.get('alias') ?? neutralName(fields.get('symbol')))
        : fields.get('name');
  if (
    exported.has(id) ||
    (fields.has('first') && fields.get('first') === fields.get('second'))
  ) {
    throw new Error('Duplicate text binding');
  }
  exported.add(id);
}

function validateScanner(fields, order) {
  const names = ['mark', 'matches', 'offset', 'end'];
  for (const [key, value] of fields) {
    if (!literal(key)) {
      names.push(value);
    }
  }
  if (new Set(names).size !== names.length) {
    throw new Error('Colliding scanner binding');
  }
  if (order.length !== steps.size || new Set(order).size !== steps.size) {
    throw new Error('Expected each scanner transition exactly once');
  }
}

function validateSearch(fields) {
  // Rust lifts the two property tests into function parameters. A local
  // binding must not shadow either projection or the closure parameter.
  const bindings = ['items', 'index', 'record', 'count', 'skip', 'accept'].map(
    (field) => fields.get(field)
  );
  bindings.push('item', `selected-${fields.get('record')}`);
  if (new Set(bindings).size !== bindings.length) {
    throw new Error('Colliding suffix search binding');
  }
}

// Resolve calls and the marker by binding, independent of declaration
// order. The private selector must have a caller. The JS options record
// maps to a Rust tuple in destructuring order, with absent fields as None.
function validateLines(functions) {
  const members = functions.map(({ id, values }) => {
    if (!lineOperations.has(id)) {
      throw new Error('Unsupported declaration in line module');
    }
    const fields = linkFields(values);
    fields.delete('documentation');
    const get = (key) => reference(fields.get(key));
    return {
      id,
      fields,
      get,
      name: get(id === 'signed-minimum-export' ? 'alias' : 'name'),
    };
  });
  const globals = new Map(members.map(({ name, id }) => [name, id]));
  const requireKind = (name, kind) => {
    if (globals.get(name) !== kind) {
      throw new Error('Unresolved line dependency');
    }
  };
  const callers = new Set();
  for (const { id, fields, get } of members) {
    const used = new Set([...globals.keys(), 'output']);
    if (fields.has('record')) {
      const record = `selected-${get('record')}`;
      if (used.has(record)) {
        throw new Error('Colliding line binding');
      }
      used.add(record);
    }
    for (const key of fields.keys()) {
      if (literal(key) || ['name', 'select', 'alias', 'build'].includes(key)) {
        continue;
      }
      const value = get(key);
      if (used.has(value)) {
        throw new Error('Colliding line binding');
      }
      used.add(value);
    }
    if (id === 'length-prefixed-lines') {
      requireKind(get('select'), 'selected-positions');
      requireKind(get('alias'), 'signed-minimum-export');
      callers.add(get('select'));
    }
    if (id === 'strip-matched-prefix') {
      requireKind(get('build'), 'length-prefixed-lines');
    }
  }
  if (
    !callers.size ||
    members.some(
      ({ id, name }) => id === 'selected-positions' && !callers.has(name)
    )
  ) {
    throw new Error('Incomplete line module');
  }
}
