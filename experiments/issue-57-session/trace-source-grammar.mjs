// Count evaluator steps by innermost active grammar rule for a single
// implementation file or an independent Rosetta fixture.
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { Executor } from '../../vendor/meta-language-grammar/src/grammar-runtime/executor.js';
import { loadGroups, prepareReplay } from './replay-catalog.mjs';

const [directory, path, profile] = process.argv.slice(2);
const language = profile ?? (path?.endsWith('.rs') ? 'rust' : 'javascript');
const groups = await loadGroups(directory, [language]);
const source = readFileSync(path, 'utf8');
const fixture = profile ? JSON.parse(source) : null;
const text = fixture
  ? profile === 'javascript'
    ? fixture.source
    : fixture.sources[profile]
  : source;
if (!groups.has(language) || typeof text !== 'string') {
  throw new Error(
    `Expected an independent fixture and grammar for ${language}`
  );
}
const { step } = Executor.prototype;
const counts = new Map();
const passes = [];
let cells = 0;
let highest = 0;
Executor.prototype.step = function () {
  if (!this.budget.steps) {
    passes.push(this.budget);
  }
  const frame = this.callStack.at(-1);
  const name = frame?.rule.name ?? '<start>';
  counts.set(name, (counts.get(name) ?? 0) + 1);
  highest = Math.max(highest, frame?.position ?? 0);
  cells = Math.max(cells, this.budget.memory.cells);
  step.call(this);
};
try {
  for (const descriptor of groups.get(language)) {
    counts.clear();
    passes.length = 0;
    highest = 0;
    cells = 0;
    const run = prepareReplay([descriptor], undefined, {
      stepLimit: profile ? 4_000_000 : 1_000_000,
    });
    const result = run(text);
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    console.log(
      JSON.stringify({
        path,
        id: descriptor.id,
        bytes: Buffer.byteLength(text),
        highest,
        cells,
        steps: sorted.reduce((sum, [, n]) => sum + n, 0),
        passes: passes.map(({ steps }) => steps),
        ...result,
        rules: sorted,
      })
    );
  }
} finally {
  Executor.prototype.step = step;
}
