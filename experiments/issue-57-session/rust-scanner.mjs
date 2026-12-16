import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { importRustTreeSitterGrammar } from '../../scripts/rust-tree-sitter-grammar.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../scripts/tree-sitter-native.mjs';
import cases from '../../data/grammars/rust/scanner-samples.json' with { type: 'json' };

const [
  file,
  compiler = 'rustc',
  shared = 'vendor/meta-language-grammar/src/data/native-grammars/rust.lino',
] = process.argv.slice(2);
const source = readFileSync(file, 'utf8');
const workspace = createGrammarWorkspace();
const native = importTreeSitterNative(source);
const { links, report } = await importRustTreeSitterGrammar(source);
assert.equal(report.unsupported.length, 0);
const sources = {
  original: renderTreeSitterNative(native),
  shared: readFileSync(shared, 'utf8'),
  rust: links,
};
for (const [id, text] of Object.entries(sources)) {
  workspace.import({ id, language: 'rust', format: 'links', source: text });
}
let failures = 0;
for (const { feature, source: program, ok, hashes = 0 } of cases) {
  const text = program.replaceAll('@', '#'.repeat(hashes));
  const result = spawnSync(
    compiler,
    [
      '--edition',
      '2024',
      '--crate-type',
      'lib',
      '--emit',
      'metadata',
      '-o',
      '-',
      '-',
    ],
    { input: text, encoding: 'utf8' }
  );
  assert.ifError(result.error);
  assert([0, 1].includes(result.status), result.stderr);
  const check = (sourceId) => {
    const parsed = workspace.parse(text, {
      sourceId,
      limits: {
        maxDepth: 128,
        stepLimit: 800_000,
        memoLimit: 35000,
        memoryLimit: 60000,
      },
    });
    assert.equal(reconstructConcrete(parsed.syntax), text);
    if (
      process.env.ROSETTA_VERBOSE &&
      sourceId === 'rust' &&
      parsed.ok !== ok
    ) {
      console.error(JSON.stringify(parsed).slice(0, 600));
    }
    return parsed.ok;
  };
  const observations = {
    feature,
    ok,
    rustc: result.status === 0,
    original: check('original'),
    shared: check('shared'),
    links: check('rust'),
  };
  console.log(JSON.stringify(observations));
  if (ok !== observations.links || ok !== observations.rustc) {
    failures++;
    if (process.env.ROSETTA_VERBOSE) {
      console.error(result.stderr.slice(0, 360));
    }
  }
}
assert.equal(failures, 0);
