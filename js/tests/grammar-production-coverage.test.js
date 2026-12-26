import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { it } from 'test-anywhere';
import {
  catalogMappings,
  productionCoverage,
} from '../../scripts/grammar-production-coverage.mjs';
import { naturalCoverage } from '../../scripts/natural-grammar-coverage.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { naturalLanguageIds } from '../src/natural/catalog.js';
import { productionSchema } from '../src/meta/natural-syntax.js';
import { readProductionRelations } from '../src/grammar/tree-sitter-coverage.js';

it('validates every additional production relation and rejects unknown rules or ontology terms', async () => {
  const text = await readFile(
    new URL('../../data/grammars/catalog-mappings.lino', import.meta.url),
    'utf8'
  );
  const mappings = catalogMappings(text);
  for (const [id, fields] of mappings) {
    const rules = Object.fromEntries(
      fields.map(({ id: name }) => [name, null])
    );
    const mapping = readProductionRelations({ name: id, rules }, fields);
    assert.equal(mapping.size, fields.length);
  }
  assert.throws(
    () => catalogMappings(text.replace('  sql\n', '  unknown\n')),
    /every remaining/u
  );
  const fields = mappings.get('sql');
  assert.throws(
    () => readProductionRelations({ name: 'sql', rules: {} }, fields),
    /Unknown production/u
  );
  const invalid = catalogMappings(
    text.replace('means Name', 'means unknown-term')
  );
  assert.throws(
    () =>
      readProductionRelations(
        { name: 'sql', rules: { identifier: null } },
        invalid.get('sql')
      ),
    /Invalid production mapping/u
  );
});

it('includes unique named externals and withholds published mappings from custom sources', async () => {
  const sql = catalog.sources.find(({ id }) => id === 'sql');
  const inputs = new Map([
    [
      sql.source,
      JSON.stringify({
        rules: { identifier: null, comment: null, while_statement: null },
        externals: [
          { type: 'SYMBOL', name: 'comment' },
          { type: 'SYMBOL', name: 'extra' },
        ],
      }),
    ],
  ]);
  const { report, basis } = await productionCoverage(sql, inputs);
  assert.equal(basis, 'source');
  assert.deepEqual(report.unmapped, ['extra']);
  assert.equal(report.concepts.length, 3);
  const other = await productionCoverage(
    { ...sql, revision: 'custom' },
    inputs
  );
  assert.deepEqual(other.report.unmapped, [
    'comment',
    'extra',
    'identifier',
    'while_statement',
  ]);
});

it('accounts for every compiled controlled-language form and identifies optional omissions', () => {
  for (const id of naturalLanguageIds()) {
    const { report, absent } = naturalCoverage(id);
    assert.equal(report.concepts.length + absent.length, productionSchema.size);
    for (const form of absent) {
      assert.equal(productionSchema.get(form).required, false);
    }
    for (const { production, concept } of report.concepts) {
      assert.equal(concept, productionSchema.get(production).meaning);
    }
  }
  assert.throws(
    () => naturalCoverage('incomplete', { compiled: {} }),
    /lacks required production/u
  );
});
