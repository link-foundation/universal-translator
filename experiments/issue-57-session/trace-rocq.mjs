import { readFileSync } from 'node:fs';
import { Executor } from '../../vendor/meta-language-grammar/src/grammar-runtime/executor.js';
import { createGrammarWorkspace } from '../../js/src/index.js';
import { composeRocqGrammar } from '../../scripts/rocq-grammar.mjs';
const source = readFileSync(
  'vendor/meta-language-grammar/src/data/native-grammars/rocq.lino',
  'utf8'
);
const links = await composeRocqGrammar(source);
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'rocq',
  language: 'rocq',
  format: 'links',
  source: links,
});
const original = Executor.prototype.ruleBody;
let deepest = 0;
Executor.prototype.ruleBody = function (...args) {
  if (this.depth > deepest) {
    deepest = this.depth;
    if (deepest === this.maxDepth) {
      console.error(
        this.callStack
          .map(({ position, rule }) => `${position} ${rule.name}`)
          .join('\n')
      );
    }
  }
  return original.apply(this, args);
};
for (const id of process.argv.slice(2)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected page number');
  }
  deepest = 0;
  const { sources } = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const { ok, rejection } = workspace.parse(sources.rocq, {
    sourceId: 'rocq',
    limits: { stepLimit: 4000000 },
  });
  console.log(JSON.stringify({ id, ok, deepest, rejection }));
}
