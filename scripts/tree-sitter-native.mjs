import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import { GrammarBuilder as build } from '../vendor/meta-language-grammar/src/grammar.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative as render,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { nestGrammarLinks } from '../js/src/grammar/links.js';

export { importTreeSitterNative };

export function renderTreeSitterNative(native, options) {
  return nestGrammarLinks(render(native, options));
}

// Factor only adjacent alternatives whose entire shape, including rank,
// associativity, fields and word boundaries, agrees except for one literal.
// Retain the order of every spelling, even when one prefixes another.
export function shareLiteralChoices(choice, index) {
  if (choice.kind !== 'choice' || choice.ordered) {
    throw new Error('Expected unordered alternatives');
  }
  const groups = [];
  for (const option of choice.items) {
    const sequence = option.item;
    const field = sequence?.kind === 'seq' && sequence.items[index];
    const literal = field?.kind === 'capture' ? field.item : field;
    if (literal?.kind !== 'literal') {
      groups.push({ option });
      continue;
    }
    const replace = (value) => {
      const items = [...sequence.items];
      items[index] = field === literal ? value : { ...field, item: value };
      return { ...option, item: { ...sequence, items } };
    };
    const key = JSON.stringify(replace(null));
    if (groups.at(-1)?.key === key) {
      groups.at(-1).values.push(literal);
    } else {
      groups.push({ key, replace, values: [literal] });
    }
  }
  return build.choice(
    ...groups.map(
      ({ option, replace, values }) =>
        option ?? replace(build.choice(...values))
    )
  );
}

// Recursive expression rules retry the same list of contextual words at
// each position. The executor memoizes calls to named rules. Put the whole
// alias inside the silent rule so it still produces a single token. Other
// aliases, in particular Rust's primitive_type, have their own lexical rank.
export function shareContextualIdentifier(grammar) {
  const name = 'contextual_identifier';
  const groups = new Map();
  function visit(expression, replace) {
    if (
      expression.kind === 'alias' &&
      expression.name === 'identifier' &&
      expression.item.kind === 'choice'
    ) {
      return replace(expression);
    }
    if (expression.items) {
      return {
        ...expression,
        items: expression.items.map((item) => visit(item, replace)),
      };
    }
    if (expression.item) {
      return { ...expression, item: visit(expression.item, replace) };
    }
    return expression;
  }
  for (const { expression } of grammar.rules.values()) {
    visit(expression, (alias) => {
      const key = JSON.stringify(alias);
      if (!groups.has(key)) {
        groups.set(key, new Set());
      }
      groups.get(key).add(alias);
      return alias;
    });
  }
  const repeated = [...groups.values()].filter((group) => group.size > 1);
  if (repeated.length !== 1 || grammar.rules.has(name)) {
    throw new Error('The pinned contextual identifier choices changed');
  }
  const [aliases] = repeated;
  for (const [key, rule] of grammar.rules) {
    const expression = visit(rule.expression, (alias) =>
      aliases.has(alias) ? { kind: 'ref', name } : alias
    );
    grammar.rules.set(key, { ...rule, expression });
  }
  const [alias] = aliases;
  const expression = { ...alias, item: shareLiteralChoices(alias.item, 0) };
  grammar.rules.set(name, { name, kind: 'silent', expression });
}

export async function nativeScanners(language) {
  const text = await readFile(
    new URL(
      `../vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`,
      import.meta.url
    ),
    'utf8'
  );
  return new Parser({ comments: false })
    .parse(text, { syntax: false })
    .filter(({ values }) => values[0]?.id === 'scanner')
    .map((link) => link.format())
    .join('\n');
}

// Read ordinary grammar rules for external tokens. Keep helper rules and
// their actions in the same grammar so imports can be replayed from Links
// alone. A token without a rule retains the native importer's diagnostic.
function scannerDocument(source) {
  const [document, ...rest] = new Parser({ comments: false }).parse(source, {
    syntax: false,
  });
  const [header, ...rules] = document?.values ?? [];
  if (
    !header ||
    rest.length ||
    document.id !== 'grammar-document' ||
    header.values[0]?.id !== 'grammar'
  ) {
    throw new Error('Expected one grammar-document with scanner rules');
  }
  return rules;
}

function readScannerRules(source) {
  const entries = new Map();
  const scanners = [];
  for (const link of scannerDocument(source)) {
    const { values } = link;
    if (values[0]?.id === 'scanner') {
      scanners.push(link.format());
      continue;
    }
    const [tag, name, kind, body, ...fields] = values;
    if (tag?.id !== 'rule' || !name?.id || !body || entries.has(name.id)) {
      throw new Error('Expected distinct scanner rules');
    }
    entries.set(name.id, {
      name: name.id,
      kind: kind.id,
      body: body.format(),
      fields: fields.map((link) => link.format()),
    });
  }
  return { entries, scanners: scanners.join('\n') };
}

function importTreeSitterWithRules(grammar, source, transform, immediate) {
  const { entries, scanners } = readScannerRules(source);
  const externals = Object.create(null);
  for (const { name, body } of entries.values()) {
    externals[name] = body;
  }
  const native = importTreeSitterNative(grammar, {
    externals,
    scanners,
    immediate,
  });
  const names = new Map(native.rules.map((rule) => [rule.name, rule]));
  for (const rule of entries.values()) {
    const original = names.get(rule.name);
    if (!original) {
      native.rules.push({ ...rule, sourceName: null });
    } else if (!original.external || rule.kind !== original.kind) {
      throw new Error(`Conflicting scanner rule ${rule.name}`);
    }
  }
  transform?.(native.rules);
  return {
    links: renderTreeSitterNative(native, {
      annotate: ({ name }) => entries.get(name)?.fields ?? [],
    }),
    report: native.report,
  };
}

export async function composeTreeSitterScanner(
  grammar,
  language,
  overlay,
  transform,
  immediate
) {
  const read = (file) =>
    readFile(
      new URL(`../data/grammars/${language}/${file}.lino`, import.meta.url),
      'utf8'
    );
  const native = importTreeSitterWithRules(
    grammar,
    await read('scanner'),
    transform,
    immediate
  );
  const workspace = createGrammarWorkspace();
  const entry = { id: language, language, format: 'links' };
  workspace.import({ ...entry, source: native.links });
  workspace.import({
    ...entry,
    id: `${language}-${overlay}`,
    source: await read(overlay),
  });
  const composed = workspace.compose(await read('substitutions'), entry);
  return {
    links: grammarEngine.renderGrammarLinks(composed),
    report: native.report,
  };
}
