import { readFile } from 'node:fs/promises';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/index.js';
import { composeRocqGrammar } from '../../scripts/rocq-grammar.mjs';

const source = await readFile(
  'vendor/meta-language-grammar/src/data/native-grammars/rocq.lino',
  'utf8'
);
const example = await readFile(
  'experiments/issue-57-session/rocq-opposite.v',
  'utf8'
);
const workspace = createGrammarWorkspace();
for (const [id, grammar] of [
  ['original', source],
  ['composed', await composeRocqGrammar(source)],
]) {
  workspace.import({ id, language: 'rocq', format: 'links', source: grammar });
  for (const text of [
    example,
    example.replace('- n', 'Z.opp n'),
    'Definition neg (n : Z) := - n.',
    'Definition neg (n : Z) := - .',
  ]) {
    const { ok, syntax, rejection } = workspace.parse(text, { sourceId: id });
    console.log(
      JSON.stringify({
        id,
        text,
        ok,
        rejection,
        reconstructed: reconstructConcrete(syntax) === text,
      })
    );
  }
}
