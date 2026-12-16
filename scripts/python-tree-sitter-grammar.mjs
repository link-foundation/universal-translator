import { composeScannerOperations } from './tree-sitter-operations.mjs';

export function importPythonTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  // The upstream parser accepts an empty block for editor recovery. A
  // complete program must contain a statement after the colon.
  const suite = grammar.rules._suite.members;
  const match = grammar.rules._match_block.members;
  if (
    suite.at(-1)?.content?.name !== '_newline' ||
    match.at(-1)?.name !== '_newline'
  ) {
    throw new Error('Expected Python recovery suites');
  }
  suite.pop();
  match.pop();
  // Layout tokens look ahead without swallowing the newline. Enforce
  // the block level before every sibling, including match alternatives.
  function guarded(name, statement) {
    return { type: 'SEQ', members: [{ type: 'SYMBOL', name }, statement] };
  }
  for (const name of ['_on_line', '_at_level']) {
    grammar.externals.push({ type: 'SYMBOL', name });
  }
  suite[0] = guarded('_on_line', suite[0]);
  grammar.rules._statement = guarded('_at_level', grammar.rules._statement);
  const alternatives = match[0].members[1];
  alternatives.content = guarded('_at_level', alternatives.content);
  alternatives.type = 'REPEAT1';
  grammar.rules.block.members[0].type = 'REPEAT1';
  return composeScannerOperations('python', grammar, [
    '_on_line',
    '_at_level',
    '_newline',
    '_indent',
    '_dedent',
    '_string_content',
    'escape_interpolation',
    'string_end',
  ]);
}
