import { composeTreeSitterScanner } from './tree-sitter-native.mjs';
export function importBashTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  // Newline is already a pattern in _terminator. The recovery marker
  // carries no input outside of Tree-sitter's error recovery.
  grammar.externals = grammar.externals.filter(
    ({ name, type, value }) =>
      !(type === 'PATTERN' && value === '\\n') && name !== '__error_recovery'
  );
  grammar.rules.heredoc_redirect.members[1] = {
    type: 'SYMBOL',
    name: '_arrow',
  };
  grammar.externals.push({ type: 'SYMBOL', name: '_arrow' });
  const { rules } = grammar;
  // Keep $# together. An ordinary hash at the same offset opens a comment.
  for (const node of rules._special_variable_name.content.members) {
    if (node.value === '#') {
      Object.assign(node, { type: 'IMMEDIATE_TOKEN', content: { ...node } });
    }
  }
  // Bash permits unbraced variables following a numeric radix.
  rules.number.members[1].members[1].members.push({
    type: 'SYMBOL',
    name: 'simple_expansion',
  });
  rules._arithmetic_literal.content.members.push({
    type: 'SYMBOL',
    name: 'command_substitution',
  });
  const args = rules.command.content.members[2].members[0];
  grammar.externals.push({ type: 'SYMBOL', name: '_same_line' });
  const values = rules.variable_assignment.members[2].content.members;
  grammar.externals.push({ type: 'SYMBOL', name: '_adjacent' });
  values.forEach((value, i) => {
    if (value.name !== '_empty_value') {
      values[i] = {
        type: 'SEQ',
        members: [{ type: 'SYMBOL', name: '_adjacent' }, value],
      };
    }
  });
  const sameLine = { type: 'SYMBOL', name: '_same_line' };
  const prefix = rules.command.content.members[0];
  prefix.content = { type: 'SEQ', members: [prefix.content, sameLine] };
  for (const rep of [
    rules.variable_assignments.members[1],
    rules.declaration_command.content.members[1],
    args,
  ]) {
    rep.content = { type: 'SEQ', members: [sameLine, rep.content] };
  }
  rules.variable_assignment.members[1].members =
    rules.variable_assignment.members[1].members.map((content) => ({
      type: 'IMMEDIATE_TOKEN',
      content,
    }));
  grammar.externals.push({ type: 'SYMBOL', name: '_not_descriptor' });
  args.content.members.splice(1, 0, {
    type: 'SYMBOL',
    name: '_not_descriptor',
  });
  return composeTreeSitterScanner(grammar, 'bash', 'comments', (native) => {
    const name = native.find((rule) => rule.name === 'command_name');
    name.body = `(seq (token (not (ref SH_PREFIX))) ${name.body})`;
  });
}
