import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { it } from 'test-anywhere';
import { newlyUnmapped } from '../../scripts/check-grammar-coverage.mjs';
import {
  catalogMappings,
  productionCoverage,
} from '../../scripts/grammar-production-coverage.mjs';
import { naturalCoverage } from '../../scripts/natural-grammar-coverage.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { naturalLanguageIds } from '../src/natural/catalog.js';
import { productionSchema } from '../src/meta/natural-syntax.js';
import { grammarEngine } from '../src/grammar/index.js';
import { readTreeSitterData } from '../src/grammar/tree-sitter-data.js';
import {
  readProductionRelations,
  readTreeSitterMapping,
} from '../src/grammar/tree-sitter-coverage.js';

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

const read = (file) =>
  readFile(new URL(`../../${file}`, import.meta.url), 'utf8');

async function targetRules(target, fields) {
  const aliases = new Map();
  let rules;
  if (target.format === 'links') {
    const source = await read(
      `vendor/meta-language-grammar/src/data/native-grammars/${target.language}.lino`
    );
    const native = grammarEngine.parseGrammarLinks(source);
    rules = Object.fromEntries(native.rules);
    for (const rule of native.rules.values()) {
      for (const original of rule.sourceNames ?? []) {
        if (original.source === 'tree-sitter') {
          aliases.set(original.name, rule.name);
        }
      }
    }
  } else {
    // Pinned JSON rule membership is checked by the full catalog importer.
    rules = Object.fromEntries(fields.map((field) => [field.id, null]));
  }
  return { aliases, rules };
}

it('keeps reviewed ECMAScript and Rust concept associations aligned across sources', async () => {
  const mappings = catalogMappings(
    await read('data/grammars/catalog-mappings.lino')
  );
  for (const language of ['javascript', 'rust']) {
    const directory = `data/grammars/${language}`;
    const { grammar } = readTreeSitterData(
      await read(`${directory}/grammar.lino`),
      await read(`${directory}/node-types.lino`)
    );
    const base = readTreeSitterMapping(
      grammar,
      await read(`${directory}/mapping.lino`)
    );
    const ids =
      language === 'javascript'
        ? ['typescript', 'native-javascript', 'native-typescript']
        : ['native-rust'];
    for (const id of ids) {
      const fields = mappings.get(id);
      const target = catalog.sources.find((source) => source.id === id);
      const { aliases, rules } = await targetRules(target, fields);
      const reviewed = readProductionRelations(
        { name: target.language, rules },
        fields
      );
      for (const [name, relation] of base) {
        // External scanner tokens are absent from the native rule inventory.
        if (
          !relation.concept ||
          (target.format === 'links' &&
            ['html_comment', 'float_literal'].includes(name))
        ) {
          continue;
        }
        const production = aliases.get(name) ?? name;
        assert.deepEqual(
          reviewed.get(production),
          relation,
          `${id}/${production}`
        );
      }
    }
  }
});

it('detects lost classifications and new externals even when the count falls', () => {
  const old = {
    rules: {
      lost: null,
      kept: null,
      deleted: null,
      removed: null,
      obsolete: null,
    },
    externals: [{ type: 'SYMBOL', name: 'old_external' }],
  };
  const current = {
    unmapped: ['kept', 'lost', 'new_external', 'old_external'],
  };
  assert.deepEqual(newlyUnmapped(current, old, [{ id: 'lost', values: [] }]), [
    'lost',
    'new_external',
  ]);
  assert.deepEqual(newlyUnmapped(current, undefined), current.unmapped);
});
