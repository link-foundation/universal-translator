import { composeScannerOperations } from './tree-sitter-operations.mjs';

// Tree-sitter uses the presence of these markers in valid_symbols to
// identify a parser context. They carry no characters in the input.
const hints = new Set([
  '_by_delegation_hint',
  '_primary_constructor_hint',
  '_comment_continuation_hint',
  '_try_clause_hint',
  '_backing_field_hint',
  '_expression_end_hint',
  '_delegate_start_hint',
  '_delegate_end_hint',
  '_call_lambda_hint',
]);

function removeHints(node) {
  if (node.type === 'SYMBOL' && hints.has(node.name)) {
    return { type: 'BLANK' };
  }
  if (node.members) {
    node.members = node.members.map(removeHints);
  }
  if (node.content) {
    node.content = removeHints(node.content);
  }
  return node;
}

export function importKotlinTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const input = ({ name }) => !hints.has(name);
  if (
    !Array.from(hints).every((hint) =>
      grammar.externals.some(({ name }) => name === hint)
    )
  ) {
    throw new Error('Unexpected Kotlin context markers');
  }
  // Prefer the recursive external scanner over the flat lexer fallback.
  delete grammar.rules.multiline_comment;
  grammar.extras = grammar.extras.filter(input);
  grammar.externals = grammar.externals.filter(input);
  for (const rule of Object.values(grammar.rules)) {
    removeHints(rule);
  }
  // Kotlin admits spread in a value argument, already covered by
  // value_argument. It cannot start a separate arithmetic statement.
  for (const name of ['_expression_no_trailing_lambda', '_unary_expression']) {
    const rule = grammar.rules[name];
    rule.members = rule.members.filter(
      (member) => member.name !== 'spread_expression'
    );
  }
  // A line break may follow an arithmetic operator but cannot precede
  // it. Otherwise the next statement's unary sign can become an infix.
  const sameLine = { type: 'SYMBOL', name: '_same_line' };
  grammar.externals.push(sameLine);
  for (const name of ['additive_expression', 'multiplicative_expression']) {
    const { members } = grammar.rules[name].content;
    if (members[1].name !== `_${name.replace('expression', 'operator')}`) {
      throw new Error('Unexpected Kotlin arithmetic operands');
    }
    members.splice(1, 0, sameLine);
  }
  return composeScannerOperations('kotlin', grammar, [
    '_automatic_semicolon',
    '_same_line',
    'string_content',
    '_string_end',
    '_interpolation_expression_start',
    '_interpolation_identifier_start',
  ]);
}
