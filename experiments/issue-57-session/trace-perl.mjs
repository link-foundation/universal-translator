import { readFileSync } from 'node:fs';
import { Executor } from '../../vendor/meta-language-grammar/src/grammar-runtime/executor.js';
import { createGrammarWorkspace } from '../../js/src/index.js';
import { importPerlTreeSitterGrammar } from '../../scripts/perl-tree-sitter-grammar.mjs';
import { readTreeSitterData } from '../../js/src/grammar/tree-sitter-data.js';
const read = (file) =>
  readFileSync(
    new URL(`../../data/grammars/perl/${file}.lino`, import.meta.url),
    'utf8'
  );
const { grammar } = readTreeSitterData(read('grammar'), read('node-types'));
const { links } = await importPerlTreeSitterGrammar(JSON.stringify(grammar));
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'perl',
  language: 'perl',
  format: 'links',
  source: links,
});
const original = Executor.prototype.ruleBody;
const retain = Executor.prototype.retain;
Executor.prototype.retain = function (n) {
  if (
    process.env.ROSETTA_VERBOSE &&
    n > 50 &&
    this.budget.memory.cells < 4000
  ) {
    console.error(
      'retain',
      n,
      this.callStack.slice(-4).map((e) => e.rule.name)
    );
  }
  return retain.call(this, n);
};
const counts = new Map();
let farthest = 0;
Executor.prototype.ruleBody = function (...args) {
  const [{ name }, position] = args;
  farthest = Math.max(farthest, position);
  counts.set(name, (counts.get(name) ?? 0) + 1);
  const before = this.budget.memory.cells;
  if (
    process.env.ROSETTA_VERBOSE &&
    name === 'PL_ATTR' &&
    this.budget.memory.cells < 4000
  ) {
    console.error(
      'attr',
      position,
      this.callStack.slice(-7).map((e) => e.rule.name)
    );
  }
  const result = original.apply(this, args);
  if (
    process.env.ROSETTA_VERBOSE &&
    ((this.budget.memory.cells - before > 500 && position < 41) ||
      (name === 'PL_ATTR' && position === 0))
  ) {
    console.error(
      name,
      position,
      result.length,
      this.budget.memory.cells - before,
      this.callStack.slice(-4).map((e) => e.rule.name)
    );
  }
  return result;
};
for (const id of process.argv.slice(2)) {
  if (!/^\d+$/u.test(id)) {
    throw new Error('Expected page number');
  }
  counts.clear();
  farthest = 0;
  const { sources } = JSON.parse(
    readFileSync(`examples/rosetta/${id}.json`, 'utf8')
  );
  const { ok, rejection } = workspace.parse(sources.perl, {
    sourceId: 'perl',
    limits: { stepLimit: 4000000 },
  });
  console.log(
    JSON.stringify({
      id,
      ok,
      farthest,
      total: sources.perl.length,
      counts: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 12),
      rejection,
    })
  );
}
