import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), 'utf8');

export async function nativeScanners(language) {
  const text = await read(
    `vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`
  );
  return new Parser({ comments: false })
    .parse(text, { syntax: false })
    .filter(({ values }) => values[0]?.id === 'scanner')
    .map((link) => link.format())
    .join('\n');
}

export async function importRustTreeSitterGrammar(source) {
  const names = JSON.parse(source).externals.map(({ name }) => name);
  // The pinned meta-language scanners target the same Tree-sitter revision.
  // Align their token names and preserve the original whitespace boundaries.
  const native = importTreeSitterNative(source, {
    scanners: await nativeScanners('rust'),
    nameOf: (name) =>
      names.includes(name)
        ? name.replace(/^_/u, '').replace('_doc_', '_documentation_')
        : name,
    immediate: names.filter(
      (name) =>
        ![
          'float_literal',
          '_error_sentinel',
          '_raw_string_literal_start',
        ].includes(name)
    ),
  });
  const links = await composeRustGrammar(renderTreeSitterNative(native));
  return { links, report: native.report };
}

export async function composeRustGrammar(source) {
  const workspace = createGrammarWorkspace();
  const entry = { id: 'rust', language: 'rust', format: 'links' };
  workspace.import({ ...entry, source });
  // Rust permits fewer than 256 hashes. The original C scanner wraps its
  // uint8_t counter and the shared raw_strings scanner has no width bound.
  workspace.import({
    ...entry,
    id: 'rust-scanner',
    source: await read('data/grammars/rust/scanner.lino'),
  });
  const grammar = workspace.compose(
    await read('data/grammars/rust/substitutions.lino'),
    entry
  );
  return grammarEngine.renderGrammarLinks(grammar);
}
