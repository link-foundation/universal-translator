import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import {
  importTreeSitterNative,
  renderTreeSitterNative as render,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';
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
