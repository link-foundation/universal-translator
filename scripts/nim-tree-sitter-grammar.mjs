import { composeScannerOperations } from './tree-sitter-operations.mjs';

const symbol = (name) => ({ type: 'SYMBOL', name });
const internal = new Set([
  // Initialisation, recovery and parser-state flags have no input spelling.
  '_synchronize',
  '_invalid_layout',
  '_inhibit_layout_end',
  '_inhibit_keyword_termination',
  '_want_export_marker',
  // An empty suite is useful for editor recovery only.
  '_layout_empty',
]);

function specialize(node, words) {
  if (node.members) {
    node.members = node.members.filter((member) => !internal.has(member.name));
    for (const member of node.members) {
      specialize(member, words);
    }
  }
  if (node.content) {
    specialize(node.content, words);
  }
  if (node.type !== 'ALIAS' || node.named || !/^[a-z]+$/u.test(node.value)) {
    return;
  }
  const name = `_nim_${node.value}`;
  if (node.content.type === 'TOKEN') {
    words.set(name, node.content);
  } else if (node.content.name !== '_case_of') {
    throw new Error(`Unexpected Nim keyword ${node.value}`);
  }
  node.content = symbol(name);
}

// Unlike ordinary literal keywords, Nim's aliases are case-sensitive on
// just the first character and may contain interleaved underscores. Use
// the pinned patterns for both keyword recognition and identifier exclusion.
function closeKeywords(rules, names) {
  const identifier = rules.find((rule) => rule.name === 'identifier');
  const alternatives = [];
  for (const rule of rules) {
    if (names.has(rule.name)) {
      rule.body = `(seq ${rule.body} (not (ref _nim_continue)))`;
      alternatives.push(rule.body);
    }
  }
  rules.push({
    name: '_nim_id',
    sourceName: null,
    kind: 'silent',
    body: `(seq (not (choice ordered ${alternatives.join(' ')})) ${identifier.body})`,
  });
  identifier.body = '(token (ref _nim_id))';
}

export function importNimTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { rules, extras } = grammar;
  if (
    extras[1].name !== '_synchronize' ||
    rules.statement_list.members.at(-1).name !== '_layout_empty' ||
    rules._block_statement_list.members[1].members[0].name !==
      '_semi_statement_list' ||
    rules._sigil_operator.type !== 'TOKEN' ||
    rules._prefix_operator.type !== 'TOKEN'
  ) {
    throw new Error('Unexpected Nim layout or operator rules');
  }

  const words = new Map();
  for (const rule of Object.values(rules)) {
    specialize(rule, words);
  }
  if (!words.has('_nim_of')) {
    throw new Error('Missing Nim case keyword');
  }
  Object.assign(rules, Object.fromEntries(words));
  rules._nim_continue = {
    type: 'PATTERN',
    value: '[a-zA-Z0-9_\\U00000080-\\U0010FFFF]',
  };
  grammar.extras = extras.filter(({ name }) => !internal.has(name));
  grammar.externals = grammar.externals.filter(
    ({ name }) => !internal.has(name) && name !== '_case_of'
  );
  for (const name of ['_on_line', '_at_level']) {
    grammar.externals.push(symbol(name));
  }
  const block = rules._block_statement_list.members;
  block[1] = block[1].members[0];
  const guard = (name, rule) => ({
    type: 'SEQ',
    members: [symbol(name), rule],
  });
  rules._line_statement_list = guard('_on_line', rules._line_statement_list);
  rules._statement = guard('_at_level', rules._statement);
  for (const name of [
    '_command_expression',
    '_command_statement',
    '_command_block',
    '_command_complex_expression',
  ]) {
    rules[name].members.splice(1, 0, symbol('_on_line'));
  }

  return composeScannerOperations(
    'nim',
    grammar,
    [
      '_on_line',
      '_at_level',
      '_layout_start',
      '_layout_end',
      '_layout_terminator',
      '_long_string_quote',
      '_block_comment_content',
      '_block_documentation_comment_content',
      'comment_content',
    ],
    (native) => closeKeywords(native, words)
  );
}
