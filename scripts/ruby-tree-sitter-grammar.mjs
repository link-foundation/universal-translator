import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

export function importRubyTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  // A line break ends a bare argument list or postfix condition.
  const sameLine = { type: 'SYMBOL', name: '_no_line_break' };
  grammar.rules.command_argument_list.content.members.unshift(sameLine);
  for (const [name, rule] of Object.entries(grammar.rules)) {
    if (name.includes('_modifier')) {
      rule.content.members.splice(1, 0, sameLine);
    }
  }
  // Take the bodies in declaration order at the first line boundary.
  // As extras they can be postponed past ordinary Ruby statements.
  grammar.extras = grammar.extras.filter(({ name }) => name !== 'heredoc_body');
  grammar.rules._terminator.members.push({
    type: 'REPEAT1',
    content: { type: 'SYMBOL', name: 'heredoc_body' },
  });
  const opener = grammar.rules.interpolation.members[0].members;
  opener[0] = { type: 'IMMEDIATE_TOKEN', content: opener[0] };
  return composeTreeSitterScanner(grammar, 'ruby', 'comments', (rules) => {
    // With leading whitespace and an immediate label, << opens a
    // document argument. Preserve a<<B and a << B as shifts.
    const binary = rules.find((rule) => rule.name === 'binary');
    const shift =
      '(capture labeled operator (choice unordered (literal %3C%3C) (literal %3E%3E)))';
    if (!binary.body.includes(shift)) {
      throw new Error('Expected Ruby shift expression');
    }
    binary.body = binary.body.replace(
      shift,
      `(immediateToken (not (ref RB_DOC_ARGUMENT))) ${shift}`
    );
    // A standalone end closes the surrounding block. Keep x.end legal.
    const statement = rules.find((rule) => rule.name === '_statement');
    statement.body = `(seq (token (not (seq (literal end) (not (class plain (category L) (category Nd) (char _) (char %21) (char %3F)))))) ${statement.body})`;
    const program = rules.find((rule) => rule.name === 'program');
    program.body = `(seq ${program.body} (predicate empty (all (equal (depth tags) (integer 0)) (equal (depth pending) (integer 0)))))`;
  });
}
