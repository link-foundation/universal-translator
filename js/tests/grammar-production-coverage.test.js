import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'test-anywhere';
import {
  newlyUnmapped,
  lostConcepts,
} from '../../scripts/check-grammar-coverage.mjs';
import {
  catalogMappings,
  productionCoverage,
  validateCatalogCoverage,
  writeProductionCoverage,
} from '../../scripts/grammar-production-coverage.mjs';
import { prepareLinks } from '../../scripts/import-grammar-catalog.mjs';
import { naturalCoverage } from '../../scripts/natural-grammar-coverage.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { naturalLanguageIds } from '../src/natural/catalog.js';
import { productionSchema } from '../src/meta/natural-syntax.js';
import { grammarEngine, createGrammarWorkspace } from '../src/grammar/index.js';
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
  const grouped = await read('data/grammars/catalog/mapping.lino');
  const mappings = catalogMappings(
    text,
    grouped,
    await read('data/grammars/syntax/mapping.lino')
  );
  assert.throws(
    () =>
      catalogMappings(text, grouped.replace('Block block', 'Block identifier')),
    /unique field/u
  );
  assert.throws(
    () => catalogMappings(text, grouped.replace('  sql\n', '  bogus\n')),
    /Unknown or empty/u
  );
  for (const [id, fields] of mappings) {
    const rules = Object.fromEntries(
      fields.map(({ id: name }) => [name, null])
    );
    const { language } = catalog.sources.find((entry) => entry.id === id);
    const mapping = readProductionRelations({ name: language, rules }, fields);
    assert.equal(mapping.size, fields.length);
    // Fortran assignment(=) names the overloaded operator in an interface.
    if (id === 'fortran') {
      assert.deepEqual(mapping.get('assignment'), { syntaxRole: 'operator' });
    }
    if (id === 'ruby') {
      assert.deepEqual(mapping.get('assignment'), { concept: 'Assignment' });
    }
    if (id === 'llvm') {
      assert.deepEqual(mapping.get('instruction_phi'), {
        syntaxRole: 'instruction',
      });
    }
    if (id === 'lean') {
      assert.deepEqual(mapping.get('tactic_rewrite'), { syntaxRole: 'proof' });
    }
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
  const fields = catalogMappings(
    await read('data/grammars/catalog-mappings.lino'),
    await read('data/grammars/catalog/mapping.lino'),
    await read('data/grammars/syntax/mapping.lino')
  ).get('sql');
  const rules = Object.fromEntries(fields.map(({ id }) => [id, null]));
  const inputs = new Map([
    [
      sql.source,
      JSON.stringify({
        rules,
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
  assert.throws(
    () => validateCatalogCoverage(sql, report),
    /unclassified grammar productions: extra/u
  );
  validateCatalogCoverage({ ...sql, revision: 'custom' }, report);
  assert.equal(
    report.concepts.length + report.surface.length + report.syntax.length,
    fields.length
  );
  assert.ok(
    report.syntax.some(
      ({ production, syntaxRole }) =>
        production === 'insert' && syntaxRole === 'database-write'
    )
  );
  assert.deepEqual(lostConcepts(report, fields), []);
  assert.deepEqual(
    lostConcepts(
      {
        surface: ['identifier'],
        syntax: [{ production: 'between_expression', syntaxRole: 'operator' }],
      },
      fields
    ),
    ['identifier', 'between_expression']
  );
  assert.ok(
    report.concepts.some(
      ({ production, concept }) =>
        production === 'between_expression' && concept === 'SqlBetween'
    )
  );
  const other = await productionCoverage(
    { ...sql, revision: 'custom' },
    inputs
  );
  assert.deepEqual(
    other.report.unmapped,
    [...Object.keys(rules), 'extra'].sort()
  );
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
    const native = grammarEngine.parseGrammarLinks(
      (await prepareLinks(target, source)).source
    );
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
    await read('data/grammars/catalog-mappings.lino'),
    await read('data/grammars/catalog/mapping.lino'),
    await read('data/grammars/syntax/mapping.lino')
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

it('outputs reusable Links mappings with canonical languages for upstream parser names', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'grammar-mapping-'));
  try {
    for (const [name, language] of [
      ['c_sharp', 'csharp'],
      ['vbnet', 'vb'],
      ['asm', 'gas'],
      ['asm', 'arm64'],
      ['typescript', 'typescript'],
    ]) {
      const grammar = {
        name,
        rules: { identifier: null, layout: null, pragma: null, unknown: null },
      };
      const report = {
        language,
        concepts: [{ production: 'identifier', concept: 'Name' }],
        surface: ['layout'],
        syntax: [{ production: 'pragma', syntaxRole: 'directive' }],
        unmapped: ['unknown'],
      };
      await writeProductionCoverage(dir, { basis: 'source', report });
      const text = await readFile(join(dir, 'production-mapping.lino'), 'utf8');
      const mapping = readTreeSitterMapping(grammar, text);
      assert.deepEqual(mapping.get('identifier'), { concept: 'Name' });
      assert.deepEqual(mapping.get('layout'), { surface: language });
      assert.equal(mapping.has('unknown'), false);
      assert.deepEqual(mapping.get('pragma'), { syntaxRole: 'directive' });
      assert.throws(
        () =>
          readTreeSitterMapping(
            grammar,
            text.replace('directive', 'unknown-role')
          ),
        /Invalid production mapping/u
      );
      assert.throws(
        () => readTreeSitterMapping({ ...grammar, name: 'ruby' }, text),
        /Expected a production mapping/u
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('attaches syntax roles to concrete workspace spans independently of concepts', () => {
  const workspace = createGrammarWorkspace();
  workspace.import({
    id: 'sample',
    language: 'lua',
    format: 'ebnf',
    source: 'start = name ; name = "x" ;',
  });
  const mapping =
    'production-mapping:\n  language lua\n  start\n    syntax routine\n  name\n    means Name\n';
  const { syntax } = workspace.parse('x', { sourceId: 'sample', mapping });
  assert.ok(
    syntax.productions.some(
      (node) =>
        node.syntaxRole === 'routine' &&
        node.start === 0 &&
        node.end === 1 &&
        !node.concept
    )
  );
});

it('maps every executable production after native Links corrections', async () => {
  for (const entry of catalog.sources.filter(
    ({ format }) => format === 'links'
  )) {
    const text = await read(
      `vendor/meta-language-grammar/src/data/native-grammars/${entry.language}.lino`
    );
    const composed = await prepareLinks(entry, text);
    const grammar = grammarEngine.parseGrammarLinks(composed.source);
    const { report } = await productionCoverage(entry, undefined, grammar);
    assert.deepEqual(report.unmapped, [], entry.id);
    if (entry.id === 'rocq') {
      const added = new Map([...grammar.rules, ['new_operator', null]]);
      const changed = await productionCoverage(entry, undefined, {
        rules: added,
      });
      assert.throws(
        () => validateCatalogCoverage(entry, changed.report),
        /new_operator/u
      );
      assert.ok(
        report.concepts.some(
          ({ production, concept }) =>
            production === 'unary_minus' && concept === 'Unary'
        )
      );
    }
    if (entry.id === 'native-rust') {
      assert.ok(
        report.syntax.some(
          ({ production, syntaxRole }) =>
            production === 'RUST_RAW_END' && syntaxRole === 'delimiter'
        )
      );
    }
  }
});

it('migrates C includes using pinned preprocessing roles while keeping comments and UTF-8 intact', async () => {
  const entry = catalog.sources.find(({ id }) => id === 'native-c');
  const source = await read(
    'vendor/meta-language-grammar/src/data/native-grammars/c.lino'
  );
  const workspace = createGrammarWorkspace();
  const { grammar } = workspace.import({
    id: entry.id,
    language: 'c',
    format: 'links',
    source,
  });
  const coverage = await productionCoverage(entry, undefined, grammar);
  const dir = await mkdtemp(join(tmpdir(), 'include-migration-'));
  try {
    await writeProductionCoverage(dir, coverage);
    const mapping = await readFile(
      join(dir, 'production-mapping.lino'),
      'utf8'
    );
    const from = '#include "v1.h"\n';
    const to = '#include "public/v2.h"\n';
    const comment = `// π ${from}`;
    const program = `${from + comment + from}int x;\n`;
    const edit = {
      sourceId: entry.id,
      mapping,
      role: 'preprocessing',
      from,
      to,
    };
    assert.equal(
      workspace.rewriteSyntax(program, edit),
      `${to + comment + to}int x;\n`
    );
    assert.throws(
      () => workspace.rewriteSyntax(program, { ...edit, to: to + to }),
      /boundary/u
    );
    assert.throws(
      () => workspace.rewriteSyntax(program, { ...edit, role: 'string' }),
      /No matching/u
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

it('checks operator edits against a composed SQL fragment and rejects overlapping roles', () => {
  const workspace = createGrammarWorkspace();
  workspace.import({
    id: 'base',
    language: 'sql',
    format: 'ebnf',
    source: 'start = "x", comparison, "1" ; comparison = "!=" ;',
  });
  workspace.import({
    id: 'dialect',
    language: 'sql',
    format: 'ebnf',
    source: 'comparison = "!=" | "<>" ;',
  });
  const merged = workspace.compose(
    'grammar-substitutions:\n  start base start\n  replace base comparison dialect comparison\n',
    { language: 'sql' }
  );
  workspace.import({
    id: 'merged',
    language: 'sql',
    format: 'links',
    source: grammarEngine.renderGrammarLinks(merged),
  });
  const mapping =
    'production-mapping:\n  language sql\n  comparison\n    syntax operator\n';
  const edit = {
    mapping,
    sourceId: 'merged',
    role: 'operator',
    from: '!=',
    to: '<>',
  };
  assert.equal(workspace.rewriteSyntax('x!=1', edit), 'x<>1');
  assert.throws(
    () => workspace.rewriteSyntax('x!=1', { ...edit, sourceId: 'base' }),
    /complete parse/u
  );
  workspace.update('base', {
    source: 'start = comparison ; comparison = "!=" | "<>" ;',
  });
  assert.throws(
    () =>
      workspace.rewriteSyntax('!=', {
        ...edit,
        sourceId: 'base',
        mapping: `${mapping}  start\n    syntax operator\n`,
      }),
    /overlapping/u
  );
});
