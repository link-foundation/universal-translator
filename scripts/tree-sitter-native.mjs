import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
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
function readScannerRules(source) {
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
  const entries = new Map();
  for (const { values } of rules) {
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
  return entries;
}

function importTreeSitterWithRules(grammar, source, transform) {
  const entries = readScannerRules(source);
  const externals = Object.create(null);
  for (const { name, body } of entries.values()) {
    externals[name] = body;
  }
  const native = importTreeSitterNative(grammar, { externals });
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
  transform
) {
  const read = (file) =>
    readFile(
      new URL(`../data/grammars/${language}/${file}.lino`, import.meta.url),
      'utf8'
    );
  const native = importTreeSitterWithRules(
    grammar,
    await read('scanner'),
    transform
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
