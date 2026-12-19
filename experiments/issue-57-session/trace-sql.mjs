import { readFileSync } from 'node:fs';
import { Executor } from '../../vendor/meta-language-grammar/src/grammar-runtime/executor.js';
import { createGrammarWorkspace } from '../../js/src/index.js';
import { importSqlTreeSitterGrammar } from '../../scripts/sql-tree-sitter-grammar.mjs';
const { links } = importSqlTreeSitterGrammar(
  readFileSync(process.argv[2], 'utf8')
);
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'sql',
  language: 'sql',
  format: 'links',
  source: links,
});
const original = Executor.prototype.ruleBody;
const steps = new Map();
const step = Executor.prototype.evaluate;
Executor.prototype.evaluate = function (...args) {
  const key = `${this.callStack.at(-1)?.rule.name}/${args[0].name ?? args[0].kind}`;
  if (
    process.env.ROSETTA_VERBOSE &&
    key === 'term/seq' &&
    steps.get(key) % 50000 === 0
  ) {
    console.error(args[1], JSON.stringify(args[0]).slice(0, 200));
  }

  steps.set(key, (steps.get(key) ?? 0) + 1);
  return step.apply(this, args);
};
const counts = new Map();
let farthest = 0;
Executor.prototype.ruleBody = function (...args) {
  const [{ name }, position] = args;
  if (
    process.env.ROSETTA_VERBOSE &&
    name === 'binary_expression' &&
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
for (const id of process.argv.slice(3)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected page number');
  }
  counts.clear();
  steps.clear();
  farthest = 0;
  const { sources } = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const { ok, rejection } = workspace.parse(sources.sql, {
    sourceId: 'sql',
    limits: { stepLimit: 4000000 },
  });
  console.log(
    JSON.stringify({
      id,
      ok,
      farthest,
      total: sources.sql.length,
      steps: [...steps].sort((a, b) => b[1] - a[1]).slice(0, 14),
      counts: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12),
      rejection,
    })
  );
}
