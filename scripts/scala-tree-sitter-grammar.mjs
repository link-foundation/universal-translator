import { composeTreeSitterScanner } from './tree-sitter-native.mjs';
import { excludeReservedWords } from '../vendor/meta-language-grammar/tree-sitter-reserved.js';
import { encodeLinksWord } from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

export function importScalaTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const words = grammar.reserved.global.map((rule) => {
    const token = rule.type === 'IMMEDIATE_TOKEN' ? rule.content : rule;
    if (token.type !== 'STRING') {
      throw new Error('Expected Scala keyword');
    }
    return token.value;
  });
  // Control keywords are disambiguated by the scanner in the original.
  words.push('if', 'else', 'then', 'catch');
  delete grammar.reserved;
  // Comments are extras. Tokens inside them must handle their own spaces.
  grammar.rules.using_directive.members[1] = {
    type: 'TOKEN',
    content: { type: 'PATTERN', value: '[ \t]+using[ \t]+' },
  };
  // A return takes a complete expression, including a nested if/else.
  // Left association at level zero would reduce before the alternative.
  grammar.rules.return_expression = grammar.rules.return_expression.content;
  // The grammar already supplies the operator classes and names.
  grammar.externals = grammar.externals.filter(
    ({ name }) => name !== 'error_sentinel' && !grammar.rules[name]
  );
  return composeTreeSitterScanner(
    grammar,
    'scala',
    'comments',
    (native) => {
      // A braced template can also take an indentation stack. Retry with
      // that stack only if the ordinary block cannot reach the closing brace.
      const braced = native.find(
        (rule) => rule.name === '_braced_template_body'
      );
      braced.body = braced.body.replace(
        '(choice unordered (ref _braced_template_body1)',
        '(choice ordered (seq (ref _braced_template_body1) (and (literal %7D)))'
      );
      // A comment opener never starts a division operator.
      const mul = native.find((rule) => rule.name === '_op_left_mul');
      mul.body = `(seq (not (choice ordered (literal %2F%2A) (literal %2F%2F))) ${mul.body})`;
      const word = native.find((rule) => rule.name === grammar.word);
      word.body = excludeReservedWords(word.body, words, encodeLinksWord);
      // Upstream includes the last text segment in the closing token.
      for (const [name, single, multi] of [
        ['string', '_simple_string_middle', 'SC_TEXT'],
        [
          'interpolated_string',
          '_interpolated_string_middle',
          '_interpolated_multiline_string_middle',
        ],
        ['_raw_string', '_raw_string_middle', '_raw_string_multiline_middle'],
      ]) {
        const rule = native.find((rule) => rule.name === name);
        rule.body = rule.body
          .replace('(ref _single_line_string_end)', `(ref ${single}) $&`)
          .replace('(ref _multiline_string_end)', `(ref ${multi}) $&`);
      }
    },
    [
      '_automatic_semicolon',
      '_def_semicolon',
      '_indent',
      '_case_body_indent',
      '_outdent',
      '_comma_outdent',
    ]
  );
}
