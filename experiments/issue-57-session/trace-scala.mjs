import { readFileSync } from 'node:fs';
import { Executor } from '../../vendor/meta-language-grammar/src/grammar-runtime/executor.js';
import { createGrammarWorkspace } from '../../js/src/index.js';
import { importScalaTreeSitterGrammar } from '../../scripts/scala-tree-sitter-grammar.mjs';
import { readTreeSitterData } from '../../js/src/grammar/tree-sitter-data.js';
const read = (file) =>
  readFileSync(
    new URL(`../../data/grammars/scala/${file}.lino`, import.meta.url),
    'utf8'
  );
const { grammar } = readTreeSitterData(read('grammar'), read('node-types'));
const { links } = await importScalaTreeSitterGrammar(JSON.stringify(grammar));
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'scala',
  language: 'scala',
  format: 'links',
  source: links,
});
const original = Executor.prototype.ruleBody;
const steps = new Map();
const step = Executor.prototype.step;
Executor.prototype.step = function () {
  const key = this.callStack.at(-1)?.rule.name;
  steps.set(key, (steps.get(key) ?? 0) + 1);
  return step.call(this);
};
const counts = new Map();
let farthest = 0;
Executor.prototype.ruleBody = function (...args) {
  const [{ name }, position] = args;
  if (
    process.env.ROSETTA_VERBOSE &&
    name === 'infix_expression' &&
    position < 76
  ) {
    console.error(
      position,
      JSON.stringify(args[2]).slice(0, 100),
      this.callStack
        .slice(-4)
        .map((c) => c.rule.name)
        .join('/')
    );
  }
  farthest = Math.max(farthest, position);
  counts.set(name, (counts.get(name) ?? 0) + 1);
  return original.apply(this, args);
};
for (const id of process.argv.slice(2)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected page number');
  }
  counts.clear();
  steps.clear();
  farthest = 0;
  const { sources } = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const { ok, rejection } = workspace.parse(sources.scala, {
    sourceId: 'scala',
    limits: { stepLimit: 4000000 },
  });
  console.log(
    JSON.stringify({
      id,
      ok,
      farthest,
      total: sources.scala.length,
      steps: [...steps].sort((a, b) => b[1] - a[1]).slice(0, 14),
      counts: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12),
      rejection,
    })
  );
}
