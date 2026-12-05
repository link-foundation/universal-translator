import { it, expect } from 'test-anywhere';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import { createGrammarWorkspace } from '../src/grammar/index.js';
import { grammarEngine } from '../src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

it('reports unsupported case expansion without generating invalid Links', () => {
  for (const value of ['ß', '[ß]']) {
    const native = importTreeSitterNative({
      name: 'case_fold',
      rules: { start: { type: 'PATTERN', value, flags: 'i' } },
    });
    expect(
      native.report.unsupported.some((note) =>
        note.includes('multi-code-point case mapping')
      )
    ).toBe(true);
    expect(
      grammarEngine
        .parseGrammarLinks(renderTreeSitterNative(native))
        .ruleNames()
    ).toEqual(['start']);
  }
});

it('omits vacuous precedence orders while retaining actual ordering', () => {
  const name = (value) => ({ type: 'STRING', value });
  const native = importTreeSitterNative({
    name: 'precedence',
    precedences: [[], [name('only')], [name('high'), name('low')]],
    rules: { start: { type: 'STRING', value: 'x' } },
  });
  const source = renderTreeSitterNative(native);
  expect(source).toContain('(precedences (name high) (name low))');
  expect(source).not.toContain('(precedences (name only))');
  const workspace = createGrammarWorkspace();
  workspace.import({ id: 'toy', language: 'toy', format: 'links', source });
  expect(workspace.parse('x', { sourceId: 'toy' }).ok).toBe(true);
  expect(workspace.parse('y', { sourceId: 'toy' }).ok).toBe(false);
});

it('reports reserved keyword sets and contexts requiring native lowering', () => {
  const native = importTreeSitterNative({
    name: 'reserved',
    reserved: { global: [{ type: 'STRING', value: 'if' }], property: [] },
    rules: {
      start: {
        type: 'RESERVED',
        context_name: 'property',
        content: { type: 'STRING', value: 'if' },
      },
    },
  });
  expect(native.report.unsupported).toEqual([
    'reserved keyword sets require contextual lowering',
    'start: reserved keyword context',
  ]);
  expect(
    grammarEngine.parseGrammarLinks(renderTreeSitterNative(native)).ruleNames()
  ).toEqual(['start']);
});

it('combines ANTLR parser and lexer artifacts without hiding lowering gaps', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'antlr-catalog-'));
  const files = {
    'parser.g4': 'parser grammar ToyParser; start: WORD EOF;',
    'lexer.g4': "lexer grammar ToyLexer; WORD: 'hello';",
    LICENSE: 'MIT\n',
  };
  const artifacts = Object.entries(files).map(([name, text]) => ({
    name,
    url: `https://example.org/${name}`,
    sha256: createHash('sha256').update(text).digest('hex'),
  }));
  try {
    const report = await importGrammarCatalog(
      {
        sources: [
          {
            id: 'toy',
            language: 'toy',
            format: 'antlr',
            source: 'parser.g4',
            parts: ['parser.g4', 'lexer.g4'],
            license: 'LICENSE',
            artifacts,
          },
        ],
      },
      directory,
      (url) => new globalThis.Response(files[url.pathname.slice(1)])
    );
    expect(report.incomplete).toBe(1);
    expect(report.sources[0].undefinedRules).toEqual([]);
    expect(report.sources[0].lowering.unsupported.length).toBe(1);
    const workspace = createGrammarWorkspace();
    workspace.import({
      id: 'toy',
      language: 'toy',
      format: 'links',
      source: await readFile(join(directory, 'toy/executable.lino'), 'utf8'),
    });
    expect(workspace.parse('hello', { sourceId: 'toy' }).ok).toBe(true);
    expect(workspace.parse('hello!', { sourceId: 'toy' }).ok).toBe(false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('bulk converts pinned sources, preserves generator data and reports failures', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'grammar-catalog-'));
  const grammar = JSON.stringify({
    name: 'toy',
    extras: [],
    conflicts: [['start']],
    rules: { start: { type: 'STRING', value: 'мир' } },
  });
  const files = {
    'grammar.json': grammar,
    'node-types.json': '[]',
    LICENSE: 'MIT\n',
    'bad.g4': 'not a grammar',
    'scanner.json': JSON.stringify({
      name: 'scanner',
      externals: [{ type: 'SYMBOL', name: 'indent' }],
      rules: { start: { type: 'SYMBOL', name: 'indent' } },
    }),
  };
  const artifacts = Object.entries(files).map(([name, text]) => ({
    name,
    url: `https://example.org/${name}`,
    sha256: createHash('sha256').update(text).digest('hex'),
  }));
  const source = {
    id: 'toy',
    language: 'toy',
    format: 'tree-sitter-json',
    source: 'grammar.json',
    nodeTypes: 'node-types.json',
    license: 'LICENSE',
    revision: 'pinned',
    artifacts: artifacts.slice(0, 3),
  };
  let requests = 0;
  const fetchResponse = (url) => {
    requests++;
    return new globalThis.Response(files[url.pathname.slice(1)]);
  };
  try {
    const catalog = {
      sources: [
        { ...source, id: 'bad', format: 'antlr', source: 'bad.g4', artifacts },
        source,
        {
          ...source,
          id: 'scanner',
          source: 'scanner.json',
          artifacts: [...artifacts.slice(0, 3), artifacts.at(-1)],
        },
        {
          ...source,
          id: 'corrupt',
          artifacts: [{ ...artifacts[0], sha256: '0'.repeat(64) }],
        },
      ],
    };
    const report = await importGrammarCatalog(
      catalog,
      directory,
      fetchResponse
    );
    expect(report.converted).toBe(1);
    expect(report.failed).toBe(2);
    expect(report.incomplete).toBe(1);
    expect(report.sources[0].status).toBe('failed');
    expect(report.sources[1].semanticLowering).toBe('unverified');
    expect(report.sources[1].diagnostics.generatorFields).toEqual([
      'conflicts',
    ]);
    expect(report.sources[2].lowering.unsupported).toContain(
      'external indent has no native scanner'
    );
    expect(report.sources[3].error).toContain('SHA-256');
    const workspace = createGrammarWorkspace();
    workspace.import({
      id: 'copy',
      language: 'toy',
      format: 'links',
      source: await readFile(join(directory, 'toy/executable.lino'), 'utf8'),
    });
    expect(workspace.parse('мир', { sourceId: 'copy' }).ok).toBe(true);
    const before = requests;
    await importGrammarCatalog({ sources: [source] }, directory, fetchResponse);
    expect(requests).toBe(before);
    expect(
      JSON.parse(await readFile(join(directory, 'report.json'), 'utf8'))
        .converted
    ).toBe(1);
    const updatedGrammar = grammar.replace('мир', 'hello');
    files['grammar.json'] = updatedGrammar;
    const revised = {
      ...source,
      revision: 'next-pin',
      artifacts: source.artifacts.map((file) =>
        file.name === 'grammar.json'
          ? {
              ...file,
              sha256: createHash('sha256').update(updatedGrammar).digest('hex'),
            }
          : file
      ),
    };
    expect(
      (
        await importGrammarCatalog(
          { sources: [revised] },
          directory,
          fetchResponse
        )
      ).converted
    ).toBe(1);
    expect(requests).toBe(before + 1);
    expect(await readFile(join(directory, 'toy/grammar.json'), 'utf8')).toBe(
      updatedGrammar
    );
    const invalid = {
      ...source,
      artifacts: [{ ...artifacts[0], sha256: '0'.repeat(64) }],
    };
    expect(
      (
        await importGrammarCatalog(
          { sources: [invalid] },
          directory,
          fetchResponse
        )
      ).failed
    ).toBe(1);
    const missing = await readFile(join(directory, 'toy/executable.lino')).then(
      () => false,
      (error) => error.code === 'ENOENT'
    );
    expect(missing).toBe(true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
