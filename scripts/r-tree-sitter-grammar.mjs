import { composeScannerOperations } from './tree-sitter-operations.mjs';

const symbol = (name) => ({ type: 'SYMBOL', name });
const seq = (...members) => ({ type: 'SEQ', members });
const repeat = (content) => ({ type: 'REPEAT', content });
const optional = (content) => ({
  type: 'CHOICE',
  members: [content, { type: 'BLANK' }],
});

// Upstream permits adjacent expressions for incremental recovery. In a
// complete program require a newline or semicolon between expressions.
function expressions(list) {
  const field = list.content.type === 'FIELD' ? list.content : undefined;
  const choice = field?.content ?? list.content;
  const [value, semi, newline] = choice.members;
  if (
    list.type !== 'REPEAT' ||
    choice.members.map((item) => item.name).join(' ') !==
      '_expression _semicolon _newline'
  ) {
    throw new Error('Expected R statement list');
  }
  const item = field ? { ...field, content: value } : value;
  if (field) {
    // Inside braces R allows empty statements even between semicolons.
    const divider = { type: 'CHOICE', members: [semi, newline] };
    const gaps = repeat(divider);
    return seq(
      gaps,
      optional(seq(item, repeat(seq(divider, gaps, item)), gaps))
    );
  }
  const lines = repeat(newline);
  const separator = {
    type: 'CHOICE',
    members: [seq(semi, lines), seq(newline, lines)],
  };
  return seq(
    lines,
    optional(seq(item, repeat(seq(separator, item)), optional(separator)))
  );
}

export function importRTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { program, braced_expression: block } = grammar.rules;
  if (
    grammar.externals.at(-1)?.name !== '_error_sentinel' ||
    JSON.stringify([grammar.extras, grammar.rules]).includes(
      '"_error_sentinel"'
    ) ||
    grammar.extras[1].value !== '\\s'
  ) {
    throw new Error('Unexpected R recovery or whitespace rules');
  }
  // The final upstream token detects error recovery. Only allow implicit
  // newlines inside parentheses and subset brackets, including nested calls.
  grammar.externals.pop();
  grammar.externals.push(symbol('_ignored_newline'), symbol('_before_else'));
  // An R subscript may have trivia or comments between its two closing
  // brackets. Pop the scope only when both brackets have been consumed.
  grammar.rules._close_bracket2 = seq(
    { type: 'STRING', value: ']' },
    grammar.rules._close_bracket2
  );
  grammar.rules._else = seq(
    repeat(symbol('_before_else')),
    grammar.rules._else
  );
  grammar.extras[1].value = '[ \\t\\r\\f\\v]';
  grammar.extras.push(symbol('_ignored_newline'));
  // Inside quotes a hash starts literal text, even when an extra comment
  // would match a longer span. Keep escape sequences as separate tokens.
  for (const quote of ['single', 'double']) {
    const parts =
      grammar.rules[`_${quote}_quoted_string_content`].content.members;
    if (parts[0].type !== 'PATTERN' || parts[1].name !== 'escape_sequence') {
      throw new Error('Expected R quoted text and escapes');
    }
    parts[0] = {
      type: 'IMMEDIATE_TOKEN',
      content: { type: 'PREC', value: 1, content: parts[0] },
    };
  }
  program.members[1] = expressions(program.members[1]);
  block.content.members[1] = expressions(block.content.members[1]);
  return composeScannerOperations('r', grammar, [
    '_raw_string_content',
    '_raw_string_close',
  ]);
}
