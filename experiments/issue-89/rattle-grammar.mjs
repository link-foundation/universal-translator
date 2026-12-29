// Compare the composed grammar and the strict reader on complete source files.
// bun --smol experiments/issue-89/rattle-grammar.mjs examples/rattle/*/src/lib.rt
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import {
  createGrammarWorkspace,
  createTranslator,
} from '../../js/src/index.js';

const sources = catalog.sources.filter(
  ({ scope, language }) => scope === 'scalar-subset' && language === 'rattle'
);
const directory = await mkdtemp(join(tmpdir(), 'rattle-grammar-'));
try {
  const report = await importGrammarCatalog({ sources }, directory, () => {
    throw new Error('Unexpected network access');
  });
  const [{ id, language, status, error }] = report.sources;
  if (status !== 'converted') {
    throw new Error(error);
  }
  const source = await readFile(join(directory, id, 'executable.lino'), 'utf8');
  const workspace = createGrammarWorkspace();
  workspace.import({ id, language, format: 'links', source });
  const translator = createTranslator();
  for (const path of process.argv.slice(2)) {
    const text = await readFile(path, 'utf8');
    const result = workspace.parse(text, { sourceId: id });
    let translation = 'ok';
    try {
      const output = translator.translate(text, language, language);
      if (!workspace.parse(output, { sourceId: id }).ok) {
        translation = 'output grammar failed';
      }
    } catch (failure) {
      translation = failure.message;
    }
    console.log(
      path,
      result.ok ? 'ok' : JSON.stringify(result.rejection).slice(0, 240),
      translation
    );
    if (!result.ok || translation !== 'ok') {
      process.exitCode = 1;
    }
  }
} finally {
  await rm(directory, { recursive: true, force: true });
}
