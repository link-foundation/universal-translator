import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

// A single token can contain hundreds of Unicode operator alternatives.
// Match the single scalars as a class and keep longer spellings such as
// !== and <--> in the same longest-match choice. Escape even ^ and \.
function groupOperators(rules) {
  for (const kind of ['comparison', 'arrow', 'times', 'plus', 'power']) {
    const token = rules[`_${kind}_operator`];
    const operators = token.content.members[1];
    if (
      token.type !== 'TOKEN' ||
      operators.type !== 'CHOICE' ||
      !operators.members.every(({ type }) => type === 'STRING')
    ) {
      throw new Error(`Unexpected Julia ${kind} operators`);
    }
    const singles = new Set();
    operators.members = operators.members.filter(({ value }) => {
      if ([...value].length !== 1) {
        return true;
      }
      singles.add(`\\u{${value.codePointAt(0).toString(16)}}`);
      return false;
    });
    operators.members.push({
      type: 'PATTERN',
      value: `[${[...singles].join('')}]`,
    });
  }
}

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
  groupOperators(grammar.rules);
  // Neither an unfinished block comment nor a triple-quoted string may
  // fall back to the shorter opener when the long alternative fails.
  return composeTreeSitterScanner(grammar, 'julia', 'openers');
}
