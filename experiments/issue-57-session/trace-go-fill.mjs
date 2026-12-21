// Check evaluation order against native Go, including a zero-length slice.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const source = `function first(xs) { return xs[0]; }
function count(xs) { return xs.length; }
function size(n) { console.log(11); return n; }
function sample() { console.log(22); return 0.5; }
function label() { console.log(33); return "filled"; }
console.log(first(new Array(size(2)).fill(sample())));
const empty = new Array(size(0)).fill(label());
console.log(count(empty));
const words = new Array(size(3)).fill(label());
console.log(words[2]);`;
const translator = createGrammarTranslator();
const program = translator.toMeta(source, 'javascript');
const go = translator.fromMeta(program, 'go');
console.log(go);
assert.equal(
  meaningDifference(program, translator.toMeta(go, 'go')),
  undefined
);
const dir = mkdtempSync(join(tmpdir(), 'ut-go-fill-'));
try {
  const file = join(dir, 'main.go');
  writeFileSync(file, go);
  const stdout = execFileSync('go', ['run', file], { encoding: 'utf8' });
  console.log(stdout);
  assert.equal(stdout, '11\n22\n0.5\n11\n33\n0\n11\n33\nfilled\n');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
