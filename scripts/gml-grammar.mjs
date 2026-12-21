import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { importPegjsGrammar } from './pegjs-grammar.mjs';

const read = (file) =>
  readFile(
    new URL(`../data/grammars/gml/${file}.lino`, import.meta.url),
    'utf8'
  );

// This review is specific to the pinned grammar. It has no semantic
// predicates. Its initializer and actions construct AST values only.
// Refuse to apply that assumption to even a one-byte change in upstream code.
export function gameMakerSyntax(source) {
  if (
    createHash('sha256').update(source).digest('hex') !==
    'd66f8908616b2f7e99ddd1d6ed83c76e6b57c0577a721b22115d472c4b64f890'
  ) {
    throw new Error('Review GML action and Unicode boundaries before updating');
  }
  const { diagnostics, links } = importPegjsGrammar(source);
  let syntax = source;
  for (const { offset, end } of [...diagnostics.actions].sort(
    (a, b) => b.offset - a.offset
  )) {
    if (source[offset - 1] !== '{' || source[end] !== '}') {
      throw new Error('Unexpected PEG.js action boundary');
    }
    syntax = syntax.slice(0, offset - 1) + syntax.slice(end + 1);
  }
  const stripped = importPegjsGrammar(syntax);
  if (stripped.lowering.unsupported.length || stripped.links !== links) {
    throw new Error('Removing GameMaker AST actions changed recognition');
  }
  return { syntax, links, diagnostics };
}

export async function importGameMakerGrammar(source) {
  const { links, diagnostics } = gameMakerSyntax(source);
  const workspace = createGrammarWorkspace();
  const entry = { id: 'gml', language: 'gml', format: 'links' };
  workspace.import({ ...entry, source: links });
  workspace.import({ ...entry, id: 'modern', source: await read('modern') });
  const result = workspace.compose(await read('substitutions'), entry);
  // Identifier ranges exclude surrogates. Wildcards occur only in !.
  // and delimiter-guarded runs in strings, comments and #define. A
  // supplementary character consumes two PEG.js units in the same run
  // because neither half can be a delimiter. The input is valid Unicode.
  return {
    diagnostics,
    links: grammarEngine.renderGrammarLinks(result),
    lowering: { approximations: [], unsupported: [] },
  };
}
