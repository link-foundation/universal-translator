import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

const symbol = (name) => ({ type: 'SYMBOL', name });
const seq = (...members) => ({ type: 'SEQ', members });
const choice = (...members) => ({ type: 'CHOICE', members });

export function importFortranTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { extras, externals, rules } = grammar;
  const [begin, eos, body, end] = rules.do_loop.members;
  if (
    extras[0].value !== '\\s|\\\\\\r?\\n' ||
    extras.at(-1).value !== '&' ||
    externals[0].value !== '&' ||
    begin.name !== '_do_stmt' ||
    end.name !== '_end_do_loop' ||
    rules._do_stmt.members[0].members[1].content.name !== 'do_stmt_label' ||
    rules._end_do_loop.members[0].name !== 'end_do_label_loop_statement'
  ) {
    throw new Error('Unexpected Fortran layout or DO statement rules');
  }

  // Free-form lines end statements. Only skip a newline after a splice.
  extras[0].value = extras[0].value.replace('\\s', '[ \\t\\r\\f\\v]');
  extras[extras.length - 1] = externals[0] = symbol('_continuation');
  externals.push(symbol('_blank_lines'));
  const blanks = choice(symbol('_blank_lines'), { type: 'BLANK' });
  rules.translation_unit = seq(blanks, rules.translation_unit);
  const separators = rules._end_of_statement.members;
  separators[0] = seq(separators[0], blanks);

  // The upstream scanner remembers whether each DO has a numeric label.
  // Pair the alternatives so a plain END DO cannot bypass label matching.
  rules.do_loop = choice(
    ...rules._do_stmt.members.map((start, index) =>
      seq(start, eos, body, rules._end_do_loop.members[index])
    )
  );
  // Legacy compilers also accept Hollerith constants outside FORMAT.
  rules._expression.members.push(symbol('hollerith_constant'));
  return composeTreeSitterScanner(grammar, 'fortran', 'comments');
}
