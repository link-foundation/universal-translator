// Inspect production names without rebuilding the large executable grammars.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { catalogInputs } from '../../scripts/grammar-cache.mjs';
import {
  importGrammarCatalog,
  prepareLinks,
} from '../../scripts/import-grammar-catalog.mjs';
import { productionCoverage } from '../../scripts/grammar-production-coverage.mjs';
import { naturalCoverage } from '../../scripts/natural-grammar-coverage.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { grammarEngine } from '../../js/src/grammar/index.js';
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';

async function inspect(entry, directory) {
  const { format, id, source, language, artifacts } = entry;
  let inputs;
  let executable;
  let basis;
  if (format === 'tree-sitter-json') {
    inputs = await catalogInputs(id, [source]);
    basis = 'upstream';
  } else {
    let text;
    if (format === 'links') {
      basis = 'native-composed';
      text = await readFile(
        `vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`,
        'utf8'
      );
      assert.equal(
        createHash('sha256').update(text).digest('hex'),
        artifacts.find((file) => file.name === source).sha256,
        id
      );
      text = (await prepareLinks(entry, text)).source;
    } else if (format === 'composition') {
      basis = 'composed';
      text = await readFile(join(directory, id, 'executable.lino'), 'utf8');
    } else {
      basis = 'checked-in';
      text = await readFile(`data/grammars/${id}/grammar.lino`, 'utf8');
    }
    executable = grammarEngine.parseGrammarLinks(text);
  }
  const { report } = await productionCoverage(entry, inputs, executable);
  assert.ok(report.concepts.length, id);
  assert.deepEqual(report.unmapped, [], id);
  return [
    id,
    basis,
    report.concepts.length,
    report.surface.length,
    report.syntax?.length ?? 0,
    report.unmapped.length,
    '-',
  ];
}

const directory = await mkdtemp(join(tmpdir(), 'grammar-rules-'));
try {
  const sources = catalog.sources.filter(
    (entry) => entry.format === 'composition'
  );
  const result = await importGrammarCatalog({ sources }, directory);
  assert.equal(result.converted, sources.length);
  const rows = [
    ['source', 'basis', 'concepts', 'surface', 'syntax', 'unmapped', 'absent'],
  ];
  for (const entry of catalog.sources) {
    rows.push(await inspect(entry, directory));
  }
  for (const id of naturalLanguageIds()) {
    const { report, absent } = naturalCoverage(id);
    rows.push([
      id,
      'controlled',
      report.concepts.length,
      0,
      0,
      0,
      absent.join(',') || '-',
    ]);
  }
  console.log(rows.map((row) => row.join('\t')).join('\n'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
