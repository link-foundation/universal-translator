import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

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

export function importJuliaTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  splitEndTokens(grammar);
  // Neither an unfinished block comment nor a triple-quoted string may
  // fall back to the shorter opener when the long alternative fails.
  return composeTreeSitterScanner(grammar, 'julia', 'openers');
}
