import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

const read = (language, file) =>
  readFile(
    new URL(`../data/grammars/${language}/${file}.lino`, import.meta.url),
    'utf8'
  );

export async function composeScannerOperations(
  language,
  grammar,
  immediate,
  transform
) {
  const overlay = await read(language, 'scanner');
  const [document] = new Parser({ comments: false }).parse(overlay, {
    syntax: false,
  });
  const scanners = document.values
    .filter(({ values }) => values[0]?.id === 'scanner')
    .map((link) => link.format())
    .join('\n');
  const native = importTreeSitterNative(grammar, {
    scanners,
    immediate,
  });
  transform?.(native.rules);
  const workspace = createGrammarWorkspace();
  const entry = { id: language, language, format: 'links' };
  workspace.import({ ...entry, source: renderTreeSitterNative(native) });
  workspace.import({ ...entry, id: `${language}-scanner`, source: overlay });
  const composed = workspace.compose(
    await read(language, 'substitutions'),
    entry
  );
  return {
    links: grammarEngine.renderGrammarLinks(composed),
    report: native.report,
  };
}
