import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

export function importPerlTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { rules, reserved, word } = grammar;
  if (
    word !== '_identifier' ||
    reserved.none.length ||
    reserved.global.some((t) => t.type !== 'STRING')
  ) {
    throw new Error('Expected Perl word contexts');
  }
  // Global postfix keywords are still legal variable names and hash keys.
  function visit(node) {
    if (!node || typeof node !== 'object') {
      return node;
    }
    if (node.type === 'RESERVED') {
      if (node.context_name !== 'none') {
        throw new Error('Unknown Perl keyword context');
      }
      return node.content.name === word
        ? { type: 'SYMBOL', name: '_pl_name' }
        : node.content;
    }
    for (const key of Object.keys(node)) {
      node[key] = visit(node[key]);
    }
    return node;
  }
  visit(rules);
  rules._pl_name = rules._identifier;
  rules._pl_reserved = { type: 'CHOICE', members: reserved.global };
  delete grammar.reserved;
  // Recovery insertions and unterminated strings are diagnostics, never
  // successful parses. Keep the end marker for implicit semicolons.
  for (const { name } of grammar.externals) {
    if (
      (name.startsWith('_RECOVER_') && name !== '_RECOVER_END') ||
      name === '_ERROR' ||
      name === '_unterminated_quote_open'
    ) {
      rules[name] = { type: 'PATTERN', value: '[^\\s\\S]' };
    }
  }
  grammar.externals = grammar.externals.filter(({ name }) => !rules[name]);
  // The marker consumes the rest of its own line without skipping LF.
  const data = rules.__DATA__.members[0].members[0].members;
  data[1] = { type: 'IMMEDIATE_TOKEN', content: data[1] };
  // An adjacent argument list belongs to the attribute, not a prototype.
  const absent = { type: 'SYMBOL', name: '_no_attribute_value' };
  grammar.externals.push(absent);
  rules.attribute.members[1].members[1] = absent;
  grammar.extras = grammar.extras.filter(
    ({ name }) => name !== 'heredoc_content'
  );
  rules._semicolon = {
    type: 'SEQ',
    members: [
      rules._semicolon,
      { type: 'REPEAT', content: { type: 'SYMBOL', name: 'heredoc_content' } },
    ],
  };
  return composeTreeSitterScanner(grammar, 'perl', 'comments', (native) => {
    const find = (name) => native.find((rule) => rule.name === name);
    const bare = find('_bareword');
    bare.body = `(seq (token (not (choice ordered (ref _pl_reserved) (ref PL_QUOTELIKE)))) ${bare.body})`;
    const shift = '(choice unordered (literal %3C%3C) (literal %3E%3E))';
    const binary = find('binary_expression');
    if (!binary.body.includes(shift)) {
      throw new Error('Expected Perl shifts');
    }
    binary.body = binary.body.replace(
      shift,
      `(seq (immediateToken (not (ref PL_DOC_ARGUMENT))) ${shift})`
    );
    const format = find('format_statement');
    format.body = format.body.replace('(literal %3D)', '(ref PL_FORMAT_BEGIN)');
    const start = find('source_file');
    start.body = `(seq ${start.body} (predicate empty (all (equal (depth tags) (integer 0)) (equal (depth pending) (integer 0)))))`;
  });
}
