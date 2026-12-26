import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'test-anywhere';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import functions from '../../examples/scalar/functions.mjs';
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import { parseProgram } from '../src/formal/parser.js';
import { meaningDifference } from '../src/meta/tree.js';
import {
  languageSyntax,
  languages,
  scalarLanguageIds,
} from '../src/formal/languages.js';
import { machineTargetIds } from '../src/formal/machine-targets.js';
import {
  createGrammarWorkspace,
  createTranslator,
  reconstructConcrete,
} from '../src/index.js';

const profiles = catalog.sources.filter(
  ({ scope }) => scope === 'scalar-subset'
);
const digest = (text) => createHash('sha256').update(text).digest('hex');

it('pins grammar inputs for every programming, query and machine profile', () => {
  assert.deepEqual(catalog.unresolved, []);
  const ids = catalog.sources.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(
    new Set(catalog.sources.map(({ language }) => language)),
    new Set([...Object.keys(languages), ...machineTargetIds])
  );
  for (const entry of catalog.sources) {
    const names = new Set(entry.artifacts.map(({ name }) => name));
    assert.equal(names.size, entry.artifacts.length, entry.id);
    assert.ok(names.has(entry.license), entry.id);
    for (const file of entry.artifacts) {
      assert.match(file.sha256, /^[a-f0-9]{64}$/u);
      if (!file.bundled) {
        assert.equal(new URL(file.url).protocol, 'https:');
      }
    }
    if (entry.scope === 'scalar-subset') {
      const { components, substitutions, artifacts } = entry;
      assert.equal(
        entry.revision,
        digest(JSON.stringify({ components, substitutions, artifacts })),
        entry.id
      );
    } else {
      assert.match(entry.revision, /^[a-f0-9]{40}$/u);
      for (const part of entry.parts ?? [entry.source]) {
        const input = entry.artifacts.find(({ name }) => name === part);
        assert.ok(input, entry.id);
        assert.ok(
          new URL(input.url).pathname.split('/').includes(entry.revision),
          entry.id
        );
      }
      if (entry.format === 'tree-sitter-json') {
        assert.ok(names.has(entry.nodeTypes), entry.id);
      }
    }
  }
});

async function withDirectory(check) {
  const directory = await mkdtemp(join(tmpdir(), 'composition-'));
  try {
    await check(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

it('converts every scalar grammar offline and replays handwritten and generated programs', async () => {
  assert.deepEqual(
    profiles.map(({ language }) => language),
    scalarLanguageIds
  );
  const translator = createTranslator();
  await withDirectory(async (directory) => {
    const report = await importGrammarCatalog(
      { sources: profiles },
      directory,
      () => assert.fail('Unexpected network access')
    );
    for (const result of report.sources) {
      const { id, language } = result;
      assert.equal(result.status, 'converted', result.error);
      assert.equal(result.scope, 'scalar-subset');
      assert.equal(result.semanticLowering, 'unverified');
      assert.deepEqual(result.diagnostics.components, ['lexicon', 'syntax']);
      assert.deepEqual(result.undefinedRules, []);
      const source = await readFile(
        join(directory, id, 'executable.lino'),
        'utf8'
      );
      const workspace = createGrammarWorkspace();
      const { grammar } = workspace.import({
        id,
        language,
        format: 'links',
        source,
      });
      assert.equal(grammar.rule('identifier').concept, 'grammar.identifier');
      assert.deepEqual(grammar.rule('name').sourceNames, [
        { source: 'syntax', name: 'name' },
      ]);
      const decorated = createTranslator({
        decorate: {
          parse: workspace.decorateParser(
            {
              [language]: (_, context) =>
                parseProgram(context.source, languageSyntax(language)),
            },
            { sourceId: id }
          ),
        },
      });
      const examples = [
        functions[language],
        ...[
          'print("שלום")\n',
          'print(True)\n',
          'def square(n):\n    return n * n\n\nvalue = 3\nprint(square(square(value)))\n',
        ].map((input) => translator.translate(input, 'python', language)),
      ];
      for (const program of examples) {
        const parsed = workspace.parse(program, { sourceId: id });
        assert.ok(parsed.ok, `${language}: ${program}`);
        assert.equal(reconstructConcrete(parsed.syntax), program);
        assert.equal(
          meaningDifference(
            translator.toMeta(program, language),
            decorated.toMeta(program, language)
          ),
          undefined
        );
      }
      for (const malformed of [
        '',
        functions[language].replace('a + b', 'a + )'),
        `${functions[language]}}`,
      ]) {
        const parsed = workspace.parse(malformed, { sourceId: id });
        assert.equal(parsed.ok, false, language);
        assert.equal(reconstructConcrete(parsed.syntax), malformed);
      }
    }
    assert.equal(report.converted, scalarLanguageIds.length);
  });
});

it('merges pinned EBNF and BNF, keeps aliases, and fails closed on a changed contract', async () => {
  const files = {
    'base.ebnf': 'start = name, suffix ; name = "a" ; suffix = "!" ;',
    'extra.bnf': '<name> ::= "b"\n<end> ::= "!"\n',
    'overrides.lino':
      'grammar-substitutions:\n  start base start\n  replace base name patch name\n',
    LICENSE: 'Unlicense',
  };
  const source = {
    id: 'sample',
    language: 'sample',
    format: 'composition',
    license: 'LICENSE',
    components: [
      { id: 'base', format: 'ebnf', source: 'base.ebnf' },
      { id: 'patch', format: 'bnf', source: 'extra.bnf' },
    ],
    requiredEquivalences: [['base:suffix', 'patch:end']],
    substitutions: 'overrides.lino',
    artifacts: Object.entries(files).map(([name, text]) => ({
      name,
      url: `https://example.org/${name}`,
      sha256: digest(text),
    })),
  };
  const fetchFile = (url) =>
    new globalThis.Response(files[url.pathname.slice(1)]);
  await withDirectory(async (directory) => {
    const run = (entry) =>
      importGrammarCatalog({ sources: [entry] }, directory, fetchFile);
    const {
      sources: [result],
    } = await run(source);
    assert.equal(result.status, 'converted', result.error);
    assert.deepEqual(
      result.diagnostics.shared.map(({ members }) => members),
      source.requiredEquivalences
    );
    const path = join(directory, source.id, 'executable.lino');
    const workspace = createGrammarWorkspace();
    workspace.import({
      ...source,
      format: 'links',
      source: await readFile(path, 'utf8'),
    });
    assert.ok(workspace.parse('b!', { sourceId: source.id }).ok);
    assert.equal(workspace.parse('a!', { sourceId: source.id }).ok, false);
    for (const patch of [
      { requiredEquivalences: [['base:name', 'patch:name']] },
      {
        components: [
          source.components[0],
          { ...source.components[1], edition: 'next' },
        ],
      },
      { components: [source.components[0], source.components[0]] },
      { artifacts: [...source.artifacts, source.artifacts[0]] },
      { substitutions: 'missing.lino' },
      {
        artifacts: [
          { ...source.artifacts[0], name: 'executable.lino' },
          ...source.artifacts,
        ],
      },
    ]) {
      const report = await run({ ...source, ...patch });
      assert.equal(report.failed, 1);
      await assert.rejects(readFile(path), { code: 'ENOENT' });
    }
  });
});
