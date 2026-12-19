// Convert pinned grammar documents with the public grammar APIs. Check meaning
// and layout before replacing a file, or use --check to verify without writing.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { grammarEngine } from '../../js/src/index.js';
import {
  importTreeSitterData,
  readTreeSitterData,
} from '../../js/src/grammar/tree-sitter-data.js';

const read = (file) => readFile(file, 'utf8');
async function update(file, next) {
  if ((await read(file)) !== next) {
    if (process.argv.includes('--check')) {
      throw new Error(`Stale grammar ${file}`);
    }
    await writeFile(file, next);
  }
  console.log(`Checked ${file}`);
}

function convert(source) {
  const grammar = grammarEngine.parseGrammarLinks(source);
  const nested = grammarEngine.renderGrammarLinks(grammar);
  const copy = grammarEngine.parseGrammarLinks(nested);
  assert.deepEqual(copy.normalized(), grammar.normalized());
  assert.equal(grammarEngine.renderGrammarLinks(copy), nested);
  return nested;
}

for (const file of [
  'data/grammar-links.lino',
  ...['go', 'cpp', 'dart', 'lua', 'gml', 'wat', 'sql', 'cil', 'jvm'].map(
    (language) => `data/grammars/${language}/grammar.lino`
  ),
  'data/grammars/rocq/prefix.lino',
  'data/grammars/rust/scanner.lino',
  'data/grammars/python/scanner.lino',
  'data/grammars/csharp/scanner.lino',
  'data/grammars/php/scanner.lino',
  'data/grammars/php/tags.lino',
  'data/grammars/scala/scanner.lino',
  'data/grammars/perl/scanner.lino',
  'data/grammars/bash/scanner.lino',
  'data/grammars/ruby/scanner.lino',
  'data/grammars/scala/comments.lino',
  'data/grammars/perl/comments.lino',
  'data/grammars/bash/comments.lino',
  'data/grammars/ruby/comments.lino',
  'data/grammars/r/scanner.lino',
  'data/grammars/d/scanner.lino',
  'data/grammars/d/comments.lino',
  'data/grammars/julia/scanner.lino',
  'data/grammars/julia/openers.lino',
  'data/grammars/wat/comments.lino',
  'data/grammars/wat/strings.lino',
  'data/grammars/gnu-asm/arm64.lino',
  'data/grammars/gnu-asm/gas.lino',
]) {
  await update(file, convert(await read(file)));
}

const generators = 'data/grammar-parser-generators.json';
const cases = JSON.parse(await read(generators));
for (const entry of cases) {
  entry.links = convert(entry.links);
}
await update(generators, `${JSON.stringify(cases, null, 2)}\n`);

for (const language of [
  'javascript',
  'rust',
  'python',
  'julia',
  'nasm',
  'scala',
  'perl',
  'bash',
  'ruby',
  'vb',
  'swift',
  'kotlin',
  'nim',
  'd',
  'r',
  'csharp',
  'php',
]) {
  const grammar = `data/grammars/${language}/grammar.lino`;
  const nodes = `data/grammars/${language}/node-types.lino`;
  const before = readTreeSitterData(await read(grammar), await read(nodes));
  const next = importTreeSitterData(
    JSON.stringify(before.grammar),
    JSON.stringify(before.nodeTypes)
  );
  assert.deepEqual(readTreeSitterData(next.grammar, next.nodeTypes), before);
  await update(grammar, next.grammar);
  await update(nodes, next.nodeTypes);
}
