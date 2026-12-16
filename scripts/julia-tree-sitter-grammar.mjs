import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

const read = (file) =>
  readFile(
    new URL(`../data/grammars/julia/${file}.lino`, import.meta.url),
    'utf8'
  );

// The C scanner chooses the width from valid_symbols, even when the
// literal has no content. Carry that context in the enclosing alternative
// so a nested interpolation cannot overwrite the outer delimiter.
function splitEndTokens(grammar) {
  for (const [kind, token] of [
    ['string', 'str'],
    ['command', 'cmd'],
  ]) {
    const end = `_end_${token}`;
    for (const prefix of ['', 'prefixed_']) {
      const rule = grammar.rules[`${prefix}${kind}_literal`];
      const choices = prefix ? rule.content.members[2] : rule;
      const branch = choices.members.find(
        (choice) => choice.members[0]?.name === `_delimiter_${token}_3`
      );
      const last = branch?.members.at(-1);
      if (last?.name !== end) {
        throw new Error(`Expected a Julia triple ${kind} ending in ${end}`);
      }
      last.name += '_3';
    }
    grammar.externals.push({ type: 'SYMBOL', name: `${end}_3` });
  }
}

export async function importJuliaTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  splitEndTokens(grammar);
  const [document] = new Parser({ comments: false }).parse(
    await read('scanner'),
    { syntax: false }
  );
  const externals = Object.fromEntries(
    document.values
      .slice(1)
      .map(({ values: [, name, , body] }) => [name.id, body.format()])
  );
  const native = importTreeSitterNative(grammar, { externals });
  const workspace = createGrammarWorkspace();
  const entry = { id: 'julia', language: 'julia', format: 'links' };
  workspace.import({ ...entry, source: renderTreeSitterNative(native) });
  // Neither an unfinished block comment nor a triple-quoted string may
  // fall back to the shorter opener when the long alternative fails.
  workspace.import({
    ...entry,
    id: 'julia-openers',
    source: await read('openers'),
  });
  const composed = workspace.compose(await read('substitutions'), entry);
  return {
    links: grammarEngine.renderGrammarLinks(composed),
    report: native.report,
  };
}
