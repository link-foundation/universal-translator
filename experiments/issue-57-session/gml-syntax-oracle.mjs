import { catalogInputs } from '../../scripts/grammar-cache.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import peggy from 'peggy';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import {
  gameMakerSyntax,
  importGameMakerGrammar,
} from '../../scripts/gml-grammar.mjs';
import samples from '../../data/grammars/gml/syntax-samples.json' with { type: 'json' };

const source = (await catalogInputs('gml', ['gml.pegjs'])).get('gml.pegjs');
const { links, syntax } = gameMakerSyntax(source);
// Compile only the grammar after stripping the audited AST actions.
const peg = peggy.generate(syntax);
const workspace = createGrammarWorkspace();
for (const [id, rules] of [
  ['base', links],
  ['extended', (await importGameMakerGrammar(source)).links],
]) {
  workspace.import({ id, language: 'gml', format: 'links', source: rules });
}

const directory = await mkdtemp(join(tmpdir(), 'gml-syntax-'));
try {
  const file = join(directory, 'test.gml');
  for (const [sample, expected] of samples) {
    await writeFile(file, sample);
    const result = spawnSync(
      process.env.OGM ?? 'ogm',
      ['--ast', '--single-thread', file],
      { encoding: 'utf8' }
    );
    if (result.error) {
      throw result.error;
    }
    assert.equal(result.signal, null);
    let original = true;
    try {
      peg.parse(sample);
    } catch (error) {
      if (!(error instanceof peg.SyntaxError)) {
        throw error;
      }
      original = false;
    }
    const parse = (sourceId) => {
      const parsed = workspace.parse(sample, { sourceId });
      assert.equal(reconstructConcrete(parsed.syntax), sample);
      return parsed.ok;
    };
    const base = parse('base');
    const extended = parse('extended');
    console.log(
      JSON.stringify({
        sample,
        expected,
        original,
        base,
        extended,
        openGml: result.status === 0,
      })
    );
    if (base !== original || extended !== expected) {
      process.exitCode = 1;
    }
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
