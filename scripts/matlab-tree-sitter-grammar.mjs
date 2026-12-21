import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

// Factor alternatives with identical operands and binding power. Each
// left-recursive operand otherwise regenerates the same seeds per operator.
function factorOperators(rule) {
  const groups = new Map();
  for (const alternative of rule.members) {
    const [left, operator, right] = alternative.content.members;
    if (
      operator.type !== 'STRING' ||
      alternative.content.members.length !== 3
    ) {
      throw new Error('Unexpected MATLAB operator');
    }
    const key = JSON.stringify([
      alternative.type,
      alternative.value,
      left,
      right,
    ]);
    if (!groups.has(key)) {
      const operators = { type: 'CHOICE', members: [] };
      alternative.content.members[1] = operators;
      groups.set(key, alternative);
    }
    groups.get(key).content.members[1].members.push(operator);
  }
  rule.members = [...groups.values()];
}

export function importMatlabTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { extras, rules, externals } = grammar;
  if (
    extras[0].value !== '\\s' ||
    extras[1].name !== 'comment' ||
    extras[2].name !== 'line_continuation' ||
    externals.at(-1).name !== 'error_sentinel' ||
    JSON.stringify([rules, extras]).includes('"error_sentinel"') ||
    rules.catch_clause.content.members[1].members[1].type !== 'BLANK' ||
    rules._end_of_line.members[1].value !== '\n'
  ) {
    throw new Error('Unexpected MATLAB line or scanner rules');
  }

  // Physical line breaks separate statements and matrix rows. Only an
  // explicit ellipsis may consume one as trivia. The sentinel requests
  // recovery from the Tree-sitter driver and has no source spelling.
  extras[0].value = '[ \\t\\f\\v]';
  externals.pop();
  factorOperators(rules.binary_operator);
  factorOperators(rules._index_binary_operator);

  // An identifier on the CATCH line binds the exception. Do not let a
  // command of the same name capture it as the first statement instead.
  const absent = { type: 'SYMBOL', name: '_no_catch_identifier' };
  rules.catch_clause.content.members[1].members[1] = absent;
  externals.push(absent);
  return composeTreeSitterScanner(grammar, 'matlab', 'layout');
}
