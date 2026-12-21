import { readFile } from 'node:fs/promises';
import { grammarEngine } from '../js/src/index.js';
import { readTreeSitterData } from '../js/src/grammar/tree-sitter-data.js';
import { GrammarBuilder as build } from '../vendor/meta-language-grammar/src/grammar.js';
import { mapReferences } from '../vendor/meta-language-grammar/src/grammar-rename.js';
import {
  importTreeSitterNative,
  nativeScanners,
  renderTreeSitterNative,
  shareContextualIdentifier,
  shareLiteralChoices,
} from './tree-sitter-native.mjs';

const tokens = new Map([
  ['_automatic_semicolon', 'automatic_semicolon'],
  ['_template_chars', 'template_characters'],
  ['_ternary_qmark', 'ternary_question_mark'],
  ['regex_pattern', 'regular_expression_pattern'],
  [
    '_function_signature_automatic_semicolon',
    'function_signature_automatic_semicolon',
  ],
  ['__error_recovery', 'error_recovery'],
]);

// The JavaScript grammar changes the keyword set for member names and
// object keys. Only direct uses of the word token in those alternatives
// see the empty set. A computed key still parses a normal expression.
function propertyContext(grammar) {
  const { reserved, word, rules } = grammar;
  const property = 'word_characters';
  if (
    !Array.isArray(reserved?.properties) ||
    reserved.properties.length !== 0 ||
    !Array.isArray(reserved.global) ||
    Object.keys(reserved).length !== 2 ||
    rules[word]?.type !== 'TOKEN' ||
    Object.hasOwn(rules, property)
  ) {
    throw new Error('The pinned JavaScript word contexts changed');
  }
  function visit(value, propertyName = false) {
    if (!value || typeof value !== 'object') {
      return value;
    }
    if (value.type === 'RESERVED' && value.context_name === 'properties') {
      return visit(value.content, true);
    }
    if (propertyName && value.type === 'SYMBOL' && value.name === word) {
      return { ...value, name: property };
    }
    for (const key of Object.keys(value)) {
      value[key] = visit(value[key], propertyName);
    }
    return value;
  }
  visit(rules);
  // The importer emits the unrestricted word token for keyword lookahead.
  delete reserved.properties;
}

async function withScanners(grammar, language) {
  if (language === 'javascript') {
    propertyContext(grammar);
  }
  const immediate = ['_automatic_semicolon', '_template_chars', 'jsx_text'];
  if (language === 'typescript') {
    immediate.push('_function_signature_automatic_semicolon');
  }
  return importTreeSitterNative(grammar, {
    scanners: await nativeScanners(language),
    nameOf: (name) => tokens.get(name) ?? name,
    immediate,
  });
}

export async function importEcmaScriptGrammar(source, language) {
  const native = await withScanners(JSON.parse(source), language);
  const sourceLinks = renderTreeSitterNative(native);
  return {
    links: await composeEcmaScriptGrammar(sourceLinks),
    report: native.report,
  };
}

// Apply the same lexical condition to the older native grammars and
// TypeScript. Keep the token body and source aliases from each language.
async function reservedCondition() {
  const read = (file) =>
    readFile(
      new URL(`../data/grammars/javascript/${file}.lino`, import.meta.url),
      'utf8'
    );
  const { grammar } = readTreeSitterData(
    await read('grammar'),
    await read('node-types')
  );
  const native = await withScanners(grammar, 'javascript');
  const reference = grammarEngine.parseGrammarLinks(
    renderTreeSitterNative(native)
  );
  const guard = reference.rule('identifier').expression;
  if (guard.kind !== 'predicate') {
    throw new Error('Missing JavaScript keyword condition');
  }
  return guard.condition;
}

function propertyAliases(expression, exportName = false) {
  if (
    exportName &&
    expression.kind === 'ref' &&
    expression.name === 'identifier'
  ) {
    return {
      kind: 'alias',
      name: 'identifier',
      item: { kind: 'ref', name: 'word_characters' },
    };
  }
  if (
    expression.kind === 'alias' &&
    expression.name === 'property_identifier'
  ) {
    return mapReferences(expression, (name) =>
      name === 'identifier' ? 'word_characters' : name
    );
  }
  if (expression.items) {
    return {
      ...expression,
      items: expression.items.map((item) => propertyAliases(item, exportName)),
    };
  }
  if (expression.item) {
    return {
      ...expression,
      item: propertyAliases(expression.item, exportName),
    };
  }
  return expression;
}

// A WithClause belongs to a re-export's FromClause, never to a local
// export. Imports already have a separate slot for the same clause.
function moduleAttributes(grammar) {
  const attributes = grammar.rule('import_attribute');
  const statement = grammar.rule('export_statement');
  const from = grammar.rules.has('_from_clause')
    ? '_from_clause'
    : 'from_clause';
  const name = 'export_from_clause';
  const [keyword, object] = attributes.expression.items;
  if (
    object.name !== 'object' ||
    !grammar.rules.has(from) ||
    grammar.rules.has(name)
  ) {
    throw new Error('The pinned ECMAScript module rules changed');
  }
  // Keep the original keyword boundary and TypeScript's assert token.
  // Attribute values are string literals, not arbitrary object expressions.
  const string = build.ref('string');
  const entry = build.seq(
    build.choice(build.ref('word_characters'), string),
    build.literal(':'),
    string
  );
  const comma = build.literal(',');
  const entries = build.seq(
    entry,
    build.repeat0(build.seq(comma, entry)),
    build.optional(comma)
  );
  grammar.rules.set(attributes.name, {
    ...attributes,
    expression: build.seq(
      keyword,
      build.literal('{'),
      build.optional(entries),
      build.literal('}')
    ),
  });
  grammar.rules.set(name, {
    name,
    kind: 'silent',
    expression: build.seq(
      build.ref(from),
      build.optional(build.ref(attributes.name))
    ),
  });
  grammar.rules.set(statement.name, {
    ...statement,
    expression: mapReferences(statement.expression, (ref) =>
      ref === from ? name : ref
    ),
  });
}

export async function composeEcmaScriptGrammar(source) {
  const grammar = grammarEngine.parseGrammarLinks(source);
  const identifier = grammar.rule('identifier');
  if (
    identifier?.kind !== 'token' ||
    grammar.rule('word_characters')?.kind !== 'token'
  ) {
    throw new Error('The pinned ECMAScript identifier tokens changed');
  }
  if (identifier.expression.kind !== 'predicate') {
    const condition = await reservedCondition();
    const expression = {
      kind: 'predicate',
      item: { kind: 'token', item: identifier.expression },
      condition,
    };
    grammar.rules.set(
      'identifier',
      Object.freeze({ ...identifier, expression })
    );
  }
  for (const [name, rule] of grammar.rules) {
    const expression = propertyAliases(
      rule.expression,
      ['module_export_name', '_module_export_name'].includes(name)
    );
    if (expression !== rule.expression) {
      grammar.rules.set(name, Object.freeze({ ...rule, expression }));
    }
  }
  moduleAttributes(grammar);
  shareContextualIdentifier(grammar);
  const binary = grammar.rule('binary_expression');
  grammar.rules.set(binary.name, {
    ...binary,
    expression: shareLiteralChoices(binary.expression, 1),
  });
  return grammarEngine.renderGrammarLinks(grammar);
}
