import { composeScannerOperations } from './tree-sitter-operations.mjs';

const literal = (value) => ({ type: 'STRING', value });
const seq = (...members) => ({ type: 'SEQ', members });
const repeat = (content) => ({ type: 'REPEAT', content });

// Tree-sitter commits to the lambda token before it knows the full parse.
// With longest matching we can check the same condition structurally. Require
// a ref, readonly, in or out modifier in at least one implicit parameter,
// and leave whitespace, comments, identifier rules and => to the grammar.
function modifiedParameters(rule) {
  const [open, list, close] = rule.members;
  const [parameter, more] = list.members;
  const [modified, name] = parameter.members;
  const modifiers = modified.members[0].content;
  const choices = modifiers.content.members;
  if (
    open.name !== '_lambda_paren_open' ||
    choices.map(({ value }) => value).join(' ') !== 'scoped ref out in readonly'
  ) {
    throw new Error('Expected C# modified lambda parameters');
  }
  const comma = literal(',');
  const soft = { ...modifiers, content: choices[0] };
  const hard = {
    ...modifiers,
    content: { type: 'CHOICE', members: choices.slice(1) },
  };
  return seq(
    literal('('),
    repeat(seq(repeat(soft), name, comma)),
    repeat(soft),
    hard,
    repeat(modifiers),
    name,
    more,
    close
  );
}

export function importCSharpTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { rules } = grammar;
  // At a statement boundary a modifier can start a local function or
  // name the variable being assigned. Prefer the modifier in a tie.
  const identifiers = rules._reserved_identifier;
  for (const word of ['partial', 'required', 'async']) {
    if (
      identifiers.type !== 'CHOICE' ||
      identifiers.members.some(({ value }) => value === word) ||
      !rules.modifier.content.members.some(({ value }) => value === word)
    ) {
      throw new Error(`Unexpected C# contextual modifier ${word}`);
    }
    identifiers.members.push({
      type: 'PREC_DYNAMIC',
      value: -1,
      content: {
        type: 'ALIAS',
        named: true,
        value: '_identifier_token',
        content: literal(word),
      },
    });
  }
  const branch = rules.preproc_if_in_else.content.members;
  const optionalElse = branch[3];
  if (
    branch[0]?.content?.name !== '_preproc_else_if_start' ||
    optionalElse.members[0]?.members[0]?.value !== 'else'
  ) {
    throw new Error('Expected C# conditional else directive');
  }
  // The C scanner looks past the directive for "else". Make the branch
  // mandatory here so the grammar checks that lookahead on the same path.
  branch[3] = optionalElse.members[0];
  rules._implicit_parameter_list_with_modifiers = modifiedParameters(
    rules._implicit_parameter_list_with_modifiers
  );
  rules._optional_semi = {
    type: 'CHOICE',
    members: [literal(';'), { type: 'BLANK' }],
  };
  grammar.externals = grammar.externals.filter(
    ({ name }) => name !== '_lambda_paren_open' && name !== '_optional_semi'
  );
  return composeScannerOperations('csharp', grammar, [
    'raw_string_content',
    'raw_string_end',
    'interpolation_start_quote',
    'interpolation_end_quote',
    'interpolation_string_content',
    'interpolation_open_brace',
  ]);
}
