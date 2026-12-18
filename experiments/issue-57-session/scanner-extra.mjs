import { createGrammarWorkspace } from '../../js/src/index.js';

for (const extra of [false, true]) {
  const workspace = createGrammarWorkspace();
  const source = `grammar-document:
  grammar
    start file
    matching longest
    settling tokens precedence dynamic ambiguity
${extra ? '  extra (ref opening)\n' : ''}  scanner test
    tokens opening closing
    operations
      if (valid opening) (then (consume (literal a)) (push seen (integer 1)) (emit opening))
      if (equal (top seen) (integer 1)) (then (consume (literal b)) (emit closing))
  rule file normal
    seq ${extra ? '' : '(ref opening) '}(literal x) (ref closing)
`;
  workspace.import({ id: 'test', language: 'test', format: 'links', source });
  for (const input of ['axb', 'xb']) {
    const { ok, rejection } = workspace.parse(input, { sourceId: 'test' });
    console.log(JSON.stringify({ extra, input, ok, rejection }));
  }
}
