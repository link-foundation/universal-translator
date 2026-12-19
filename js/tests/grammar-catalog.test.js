import { composeRocqGrammar } from '../../scripts/rocq-grammar.mjs';
import nasmSamples from '../../data/grammars/nasm/scanner-samples.json' with { type: 'json' };
import { importNasmGrammar } from '../../scripts/nasm-grammar.mjs';
import scalaSamples from '../../data/grammars/scala/scanner-samples.json' with { type: 'json' };
import { importScalaTreeSitterGrammar } from '../../scripts/scala-tree-sitter-grammar.mjs';
import perlSamples from '../../data/grammars/perl/scanner-samples.json' with { type: 'json' };
import { importPerlTreeSitterGrammar } from '../../scripts/perl-tree-sitter-grammar.mjs';
import bashSamples from '../../data/grammars/bash/scanner-samples.json' with { type: 'json' };
import rubySamples from '../../data/grammars/ruby/scanner-samples.json' with { type: 'json' };
import { importBashTreeSitterGrammar } from '../../scripts/bash-tree-sitter-grammar.mjs';
import { importRubyTreeSitterGrammar } from '../../scripts/ruby-tree-sitter-grammar.mjs';
import vbSamples from '../../data/grammars/vb/scanner-samples.json' with { type: 'json' };
import swiftSamples from '../../data/grammars/swift/scanner-samples.json' with { type: 'json' };
import { importVbTreeSitterGrammar } from '../../scripts/vb-tree-sitter-grammar.mjs';
import { importSwiftTreeSitterGrammar } from '../../scripts/swift-tree-sitter-grammar.mjs';
import kotlinSamples from '../../data/grammars/kotlin/scanner-samples.json' with { type: 'json' };
import { importKotlinTreeSitterGrammar } from '../../scripts/kotlin-tree-sitter-grammar.mjs';
import cilWords from '../../data/runtime/cil-words.json' with { type: 'json' };
import { catalogInputs } from '../../scripts/grammar-cache.mjs';
import { cilSamples } from '../../experiments/issue-57-session/cil-samples.mjs';
import { importCilGrammar } from '../../scripts/cil-grammar.mjs';
import nimSamples from '../../data/grammars/nim/scanner-samples.json' with { type: 'json' };
import matlabSamples from '../../data/grammars/matlab/scanner-samples.json' with { type: 'json' };
import { importNimTreeSitterGrammar } from '../../scripts/nim-tree-sitter-grammar.mjs';
import { importMatlabTreeSitterGrammar } from '../../scripts/matlab-tree-sitter-grammar.mjs';
import fortranSamples from '../../data/grammars/fortran/scanner-samples.json' with { type: 'json' };
import { importFortranTreeSitterGrammar } from '../../scripts/fortran-tree-sitter-grammar.mjs';
import assert from 'node:assert/strict';
import { importGameMakerGrammar } from '../../scripts/gml-grammar.mjs';
import { isJasminWord } from '../src/formal/machine.js';
import { jasminSamples } from '../../experiments/issue-57-session/jasmin-samples.mjs';
import { importJasminGrammar } from '../../scripts/jasmin-grammar.mjs';
import phpSamples from '../../data/grammars/php/scanner-samples.json' with { type: 'json' };
import { importPhpTreeSitterGrammar } from '../../scripts/php-tree-sitter-grammar.mjs';
import csharpSamples from '../../data/grammars/csharp/scanner-samples.json' with { type: 'json' };
import rSamples from '../../data/grammars/r/scanner-samples.json' with { type: 'json' };
import { importCSharpTreeSitterGrammar } from '../../scripts/csharp-tree-sitter-grammar.mjs';
import { importRTreeSitterGrammar } from '../../scripts/r-tree-sitter-grammar.mjs';
import { importPythonTreeSitterGrammar } from '../../scripts/python-tree-sitter-grammar.mjs';
import pythonSamples from '../../data/grammars/python/scanner-samples.json' with { type: 'json' };
import { scannerSpans } from '../../experiments/issue-57-session/scanner-spans.mjs';
import { importDTreeSitterGrammar } from '../../scripts/d-tree-sitter-grammar.mjs';
import dSamples from '../../data/grammars/d/scanner-samples.json' with { type: 'json' };
import { importJuliaTreeSitterGrammar } from '../../scripts/julia-tree-sitter-grammar.mjs';
import juliaSamples from '../../data/grammars/julia/scanner-samples.json' with { type: 'json' };
import { it, expect } from 'test-anywhere';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importAntlrParts } from '../../scripts/antlr-grammar.mjs';
import {
  composeEcmaScriptGrammar,
  importEcmaScriptGrammar,
} from '../../scripts/ecmascript-tree-sitter-grammar.mjs';
import ecmaScannerSamples from '../../data/grammars/javascript/scanner-samples.json' with { type: 'json' };
import {
  composeRustGrammar,
  importRustTreeSitterGrammar,
} from '../../scripts/rust-tree-sitter-grammar.mjs';
import { readTreeSitterData } from '../src/grammar/tree-sitter-data.js';
import rustScannerSamples from '../../data/grammars/rust/scanner-samples.json' with { type: 'json' };
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../src/grammar/index.js';
import { grammarEngine } from '../src/index.js';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import { importCppTreeSitterGrammar } from '../../scripts/cpp-tree-sitter-grammar.mjs';
import cppRawStringSamples from '../../data/grammars/cpp/raw-string-samples.json' with { type: 'json' };
import luaBracketSamples from '../../data/grammars/lua/bracket-samples.json' with { type: 'json' };
import dartStringSamples from '../../data/grammars/dart/string-samples.json' with { type: 'json' };
import gnuAssemblySamples from '../../data/grammars/gnu-asm/samples.json' with { type: 'json' };
import gmlSamples from '../../data/grammars/gml/syntax-samples.json' with { type: 'json' };
import goReservedSamples from '../../data/grammars/go/reserved-word-samples.json' with { type: 'json' };
import sqlDollarQuoteSamples from '../../data/grammars/sql/dollar-quote-samples.json' with { type: 'json' };
import parserGenerators from '../../data/grammar-parser-generators.json' with { type: 'json' };
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

it('preserves Unicode White_Space controls and their complement', () => {
  for (const property of ['\\p{White_Space}', '\\P{White_Space}']) {
    const native = importTreeSitterNative({
      name: 'space',
      rules: { start: { type: 'PATTERN', value: property } },
    });
    const workspace = createGrammarWorkspace();
    workspace.import({
      id: 'toy',
      language: 'toy',
      format: 'links',
      source: renderTreeSitterNative(native),
    });
    for (const char of '\t\n\v\f\r \u0085\u00a0\u2028\u2029\u200b\ufeffa') {
      expect(workspace.parse(char, { sourceId: 'toy' }).ok).toBe(
        new RegExp(property, 'u').test(char)
      );
    }
  }
});

it('imports simple case folding without invalid scalar expansions', () => {
  for (const value of ['ß', '[ß]']) {
    const native = importTreeSitterNative({
      name: 'case_fold',
      rules: { start: { type: 'PATTERN', value, flags: 'i' } },
    });
    expect(native.report.unsupported).toEqual([]);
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

it('matches a whole word before rejecting a globally reserved token', () => {
  const native = importTreeSitterNative({
    name: 'reserved',
    word: 'identifier',
    reserved: { global: [{ type: 'STRING', value: 'if' }] },
    rules: {
      start: {
        type: 'SEQ',
        members: [
          { type: 'STRING', value: 'if' },
          { type: 'STRING', value: ' ' },
          { type: 'SYMBOL', name: 'identifier' },
          {
            type: 'CHOICE',
            members: [{ type: 'BLANK' }, { type: 'STRING', value: 'f' }],
          },
        ],
      },
      identifier: { type: 'PATTERN', value: '[a-z][a-z0-9]*' },
    },
  });
  expect(native.report.unsupported).toEqual([]);
  const workspace = createGrammarWorkspace();
  const source = renderTreeSitterNative(native);
  workspace.import({ id: 'toy', language: 'toy', format: 'links', source });
  for (const [sample, ok] of [
    ['if if0', true],
    ['if iffy', true],
    ['if if', false],
  ]) {
    expect(workspace.parse(sample, { sourceId: 'toy' }).ok).toBe(ok);
  }
});

it('round-trips the pinned Go identifier and its reserved keywords in Links', async () => {
  const source = await readFile(
    new URL('../../data/grammars/go/grammar.lino', import.meta.url),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const options = { sourceId: 'go' };
  const { grammar } = workspace.import({
    id: 'go',
    language: 'go',
    format: 'links',
    source,
  });
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );
  for (const { feature, source: sample, ok } of goReservedSamples) {
    const result = workspace.parse(sample, options);
    expect([feature, result.ok]).toEqual([feature, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
  }
});

for (const id of ['gas', 'arm64']) {
  it(`round-trips GNU assembler directives and ${id} operands in Links`, async () => {
    const source = await readFile(
      new URL(`../../data/grammars/gnu-asm/${id}.lino`, import.meta.url),
      'utf8'
    );
    const workspace = createGrammarWorkspace();
    const options = { sourceId: id };
    const { grammar } = workspace.import({
      id,
      language: id,
      format: 'links',
      source,
    });
    const output = workspace.export('links', options);
    expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
      grammar.normalized()
    );
    for (const { feature, source: sample, ok } of gnuAssemblySamples.filter(
      ({ target }) => target === id
    )) {
      const result = workspace.parse(sample, options);
      expect([feature, result.ok]).toEqual([feature, ok]);
      expect(reconstructConcrete(result.syntax)).toBe(sample);
    }
  });
}

it('round-trips the Dart template and nested comment scanners in Links', async () => {
  const source = await readFile(
    new URL('../../data/grammars/dart/grammar.lino', import.meta.url),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const options = {
    sourceId: 'dart',
    limits: { maxDepth: 128, stepLimit: 160_000 },
  };
  const { grammar } = workspace.import({
    id: 'dart',
    language: 'dart',
    format: 'links',
    source,
  });
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );
  for (const { feature, source: sample, ok } of dartStringSamples) {
    const result = workspace.parse(sample, options);
    expect([feature, result.ok]).toEqual([feature, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
  }
});

it('round-trips Lua long brackets and preserves string contents in Links', async () => {
  const source = await readFile(
    new URL('../../data/grammars/lua/grammar.lino', import.meta.url),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const options = {
    sourceId: 'lua',
    limits: { maxDepth: 128, stepLimit: 160_000 },
  };
  const { grammar } = workspace.import({
    id: 'lua',
    language: 'lua',
    format: 'links',
    source,
  });
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );
  for (const {
    feature,
    source: sample,
    contents,
    level = 0,
  } of luaBracketSamples) {
    const text = sample.replaceAll('@', '='.repeat(level));
    const strings = (node) =>
      node?.kind === 'string_content'
        ? [Buffer.from(text).subarray(node.start, node.end).toString()]
        : (node?.children ?? []).flatMap(strings);
    const result = workspace.parse(text, options);
    expect([feature, result.ok]).toEqual([feature, contents !== null]);
    expect(reconstructConcrete(result.syntax)).toBe(text);
    if (contents !== null) {
      expect([feature, strings(result.tree)]).toEqual([feature, contents]);
    }
  }
});

async function checkCatalogFixture(workspace, language, page) {
  const fixture = new URL(
    `../../examples/rosetta/${page}.json`,
    import.meta.url
  );
  const text = JSON.parse(await readFile(fixture, 'utf8')).sources[language];
  const full = workspace.parse(text, {
    sourceId: language,
    limits: { stepLimit: 4_000_000 },
  });
  expect(full.rejection).toBe(null);
  expect(full.ok).toBe(true);
  expect(reconstructConcrete(full.syntax)).toBe(text);
}

it('round-trips pinned C++ raw strings and their delimiters in Links', async () => {
  const source = await readFile(
    new URL('../../data/grammars/cpp/grammar.lino', import.meta.url),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const options = {
    sourceId: 'cpp',
    limits: {
      maxDepth: 128,
      stepLimit: 800_000,
      memoLimit: 35_000,
      memoryLimit: 60_000,
    },
  };
  const { grammar } = workspace.import({
    id: 'cpp',
    language: 'cpp',
    format: 'links',
    source,
  });
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );
  if (process.env.VERIFY_GRAMMAR_SOURCES) {
    const inputs = await catalogInputs('cpp', ['grammar.json']);
    const { links, report } = importCppTreeSitterGrammar(
      inputs.get('grammar.json')
    );
    expect(report).toEqual({ approximations: [], unsupported: [] });
    expect(grammarEngine.parseGrammarLinks(links).normalized()).toEqual(
      grammar.normalized()
    );
  }
  const rawContents = (node) =>
    node?.kind === 'raw_string_content'
      ? [node.text]
      : (node?.children ?? []).flatMap(rawContents);
  await checkCatalogFixture(workspace, 'cpp', 13476);
  for (const { feature, source: sample, contents } of cppRawStringSamples) {
    const result = workspace.parse(sample, options);
    expect([feature, result.ok]).toEqual([feature, contents !== null]);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
    if (contents !== null) {
      expect([feature, rawContents(result.tree)]).toEqual([feature, contents]);
    }
  }
});

it('reads SQL recursive queries and SQLite shell prefixes within the memo budget', async () => {
  const workspace = createGrammarWorkspace();
  const read = (file) =>
    readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  workspace.import({
    id: 'sql',
    language: 'sql',
    format: 'links',
    source: await read('data/grammars/sql/grammar.lino'),
  });
  const options = { sourceId: 'sql', limits: { stepLimit: 4_000_000 } };
  for (const [source, ok] of [
    ['VALUES (1), (2);', true],
    ['VALUES ();', false],
    ['VALUES (1), ();', false],
    ['WITH t(n) AS (VALUES (1)) SELECT n FROM t;', true],
    ['SELECT 1 WHERE 1 < 2;', true],
    ['SELECT a + 1 AS x, t.b FROM t WHERE a = 1 AND b > 0;', true],
    ['SELECT a fromage FROM t;', true],
    ['.output stderr\nSELECT 1;', true],
    ['.print "hello"\r\n', true],
    ['.separator "|" ""\nSELECT 1;', true],
    [' .output stderr\nSELECT 1;', false],
    ['.print "hello" SELECT 1;', false],
    ['.print "unfinished', false],
    ['.unknown syntax', false],
    [JSON.parse(await read('examples/rosetta/13343.json')).sources.sql, true],
  ]) {
    const result = workspace.parse(source, options);
    expect([source.slice(0, 60), result.ok]).toEqual([source.slice(0, 60), ok]);
    expect(reconstructConcrete(result.syntax)).toBe(source);
  }
});

it('round-trips SQL dollar-quoted values and procedural bodies in Links', async () => {
  const source = await readFile(
    new URL('../../data/grammars/sql/grammar.lino', import.meta.url),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const options = {
    sourceId: 'sql',
    limits: {
      maxDepth: 128,
      stepLimit: 800_000,
      memoLimit: 35_000,
      memoryLimit: 60_000,
    },
  };
  const { grammar } = workspace.import({
    id: 'sql',
    language: 'sql',
    format: 'links',
    source,
  });
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );

  function payloads(node, bytes) {
    if (node?.kind === 'literal') {
      const token = node.children.find((child) => !child.trivia)?.text;
      if (token?.startsWith('$')) {
        const tagLength = token.indexOf('$', 1) + 1;
        return [token.slice(tagLength, -tagLength)];
      }
    }
    if (node?.kind === 'function_body' || node?.kind === 'procedure_body') {
      const tags = node.children.filter(({ kind }) => kind === 'dollar_quote');
      if (tags.length === 2) {
        const closing = tags[1].children.find((child) => !child.trivia);
        return [bytes.subarray(tags[0].end, closing.start).toString('utf8')];
      }
    }
    return (node?.children ?? []).flatMap((child) => payloads(child, bytes));
  }

  for (const { feature, source: sample, contents } of sqlDollarQuoteSamples) {
    const result = workspace.parse(sample, options);
    expect([feature, result.ok]).toEqual([feature, contents !== null]);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
    if (contents !== null) {
      expect([feature, payloads(result.tree, Buffer.from(sample))]).toEqual([
        feature,
        contents,
      ]);
    }
  }
});

it('combines ANTLR parser and lexer artifacts without hiding lowering gaps', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'antlr-catalog-'));
  const files = {
    'parser.g4': 'parser grammar ToyParser; helper: WORD; start: helper EOF;',
    'lexer.g4': "lexer grammar ToyLexer; WORD: 'hello';",
    LICENSE: 'MIT\n',
  };
  const artifacts = Object.entries(files).map(([name, text]) => ({
    name,
    url: `https://example.org/${name}`,
    sha256: createHash('sha256').update(text).digest('hex'),
  }));
  try {
    const source = {
      id: 'toy',
      language: 'toy',
      format: 'antlr',
      source: 'parser.g4',
      parts: ['parser.g4', 'lexer.g4'],
      startRule: 'start',
      license: 'LICENSE',
      artifacts,
    };
    const report = await importGrammarCatalog(
      {
        sources: [
          source,
          { ...source, id: 'missing-start', startRule: 'missing' },
        ],
      },
      directory,
      (url) => new globalThis.Response(files[url.pathname.slice(1)])
    );
    expect(report.incomplete).toBe(1);
    expect(report.failed).toBe(1);
    expect(report.sources[1].error).toBe('Unknown catalog start rule missing');
    const licenses = report.sources[0].licenses;
    expect(
      await readFile(join(directory, 'toy', licenses.sourceGrammar), 'utf8')
    ).toBe(files.LICENSE);
    expect(
      await readFile(
        join(directory, 'toy', licenses.originalContributions),
        'utf8'
      )
    ).toBe(await readFile(new URL('../../LICENSE', import.meta.url), 'utf8'));
    expect(report.sources[0].startRule).toBe('start');
    expect(report.sources[0].undefinedRules).toEqual([]);
    expect(report.sources[0].lowering.unsupported.length).toBe(1);
    const workspace = createGrammarWorkspace();
    const imported = workspace.import({
      id: 'toy',
      language: 'toy',
      format: 'links',
      source: await readFile(join(directory, 'toy/executable.lino'), 'utf8'),
    });
    expect(imported.grammar.startRule().name).toBe('start');
    expect(workspace.parse('hello', { sourceId: 'toy' }).ok).toBe(true);
    expect(workspace.parse('hello!', { sourceId: 'toy' }).ok).toBe(false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('links the named ANTLR token vocabulary and preserves skipped trivia', async () => {
  const descriptor = { id: 'toy', language: 'toy', format: 'antlr' };
  const parser =
    'parser grammar P; options { tokenVocab = L; } start: WORD EOF;';
  const lexer = "lexer grammar L; WORD: '{->}'; WS: [ ]+ -> skip;";
  const { report, links, diagnostics } = await importAntlrParts(descriptor, [
    parser,
    lexer,
  ]);
  expect(report.unsupported).toEqual([]);
  expect(diagnostics.productions).toBe(3);
  const workspace = createGrammarWorkspace();
  workspace.import({ ...descriptor, format: 'links', source: links });
  const sample = '  {->} ';
  const result = workspace.parse(sample, { sourceId: 'toy' });
  expect(result.ok).toBe(true);
  expect(reconstructConcrete(result.syntax)).toBe(sample);
  for (const [source, reason] of [
    [lexer.replace('grammar L', 'grammar Other'), 'unresolved tokenVocab L'],
    [lexer.replace('skip', 'more'), 'WS: unsupported lexer command'],
    [lexer.replace('[ ]+', '[ ]+?'), 'WS: non-greedy quantifier'],
    [lexer.replace('[ ]+', '{ok()}? [ ]+'), 'WS: semantic predicate'],
    [lexer.replace('[ ]+', '[ ]+ {run();}'), 'WS: action'],
    [
      `${lexer} mode B; TEXT: .;`,
      'L: unsupported directive or rule prelude mode',
    ],
    [`${lexer} WORD: 'oops';`, 'duplicate rule WORD'],
  ]) {
    const incomplete = await importAntlrParts(descriptor, [parser, source]);
    expect(incomplete.report.unsupported).toContain(reason);
  }
});

it('round-trips the pinned ANTLR WebAssembly module rule in Links', async () => {
  const [entry] = catalog.sources.filter(({ id }) => id === 'wat');
  const [source, samples, comments, strings] = await Promise.all(
    [
      'grammar.lino',
      'syntax-samples.json',
      'comment-samples.json',
      'string-samples.json',
    ].map((name) =>
      readFile(
        new URL(`../../data/grammars/wat/${name}`, import.meta.url),
        'utf8'
      )
    )
  );
  const workspace = createGrammarWorkspace();
  const options = { sourceId: entry.id };
  const { grammar } = workspace.import({ ...entry, format: 'links', source });
  expect(grammar.startRule().name).toBe(entry.startRule);
  expect(grammar.rule('WAT_COMMENT').sourceNames).toEqual([
    { source: 'wat-comments', name: 'WAT_COMMENT' },
  ]);
  expect(grammar.rule('COMMENT').channel).toBe('skip');
  expect(grammar.rule('FXX').sourceNames.map((alias) => alias.name)).toEqual([
    'FXX',
    'MFXX',
  ]);
  const output = workspace.export('links', options);
  expect(grammarEngine.parseGrammarLinks(output).normalized()).toEqual(
    grammar.normalized()
  );
  for (const [sample, accepted] of [
    ...JSON.parse(samples),
    ...JSON.parse(comments).map(({ source, ok }) => [source, ok]),
    ...JSON.parse(strings).map(({ source, ok }) => [source, ok]),
  ]) {
    const result = workspace.parse(sample, options);
    expect(result.ok).toBe(accepted);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
  }
});

it('preserves Bison and CUP productions while reporting unported semantics', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'parser-generator-catalog-'));
  const fixtures = [
    {
      format: 'bison',
      text: `%token <label> WORD "word"
  EXTRA
%left LOW
%start start
%%
other : %empty ;
start : start '!' | "word" EXTRA | 'x' { const char *s = "}"; /* { */ } %prec LOW ;
%%`,
      terminals: ['WORD', 'EXTRA', 'LOW'],
      action: '{ const char *s = "}"; /* { */ }',
    },
    {
      format: 'java-cup',
      text: `terminal java.lang.String WORD;
terminal LOW;
non terminal other, start;
start with start;
other ::= ;
start ::= WORD:label {: Object value = ":}"; /* :} */ :} %prec LOW | ;`,
      terminals: ['WORD', 'LOW'],
      action: '{: Object value = ":}"; /* :} */ :}',
    },
  ];
  try {
    const sources = fixtures.map(({ format, text }) => ({
      id: format,
      language: 'toy',
      format,
      source: format,
      license: 'LICENSE',
      artifacts: [
        [format, text],
        ['LICENSE', 'MIT\n'],
      ].map(([name, body]) => ({
        name,
        url: `https://example.org/${name}`,
        sha256: createHash('sha256').update(body).digest('hex'),
      })),
    }));
    const files = Object.fromEntries(
      fixtures.map(({ format, text }) => [`/${format}`, text])
    );
    const report = await importGrammarCatalog(
      { sources },
      directory,
      (url) => new globalThis.Response(files[url.pathname] ?? 'MIT\n')
    );
    expect(report.incomplete).toBe(2);
    expect(report.failed).toBe(0);
    for (const [index, fixture] of fixtures.entries()) {
      const { format, text, action, terminals } = fixture;
      const result = report.sources[index];
      expect(result.semanticLowering).toBe('unverified');
      expect(result.undefinedRules).toEqual([]);
      expect(result.externalTokens).toEqual(terminals);
      expect(result.diagnostics.precedences.length).toBe(1);
      expect(result.diagnostics.precedences[0].precedence).toBe('LOW');
      expect(result.diagnostics.actions.length).toBe(1);
      const { offset, end } = result.diagnostics.actions[0];
      expect(text.slice(offset, end)).toBe(action);
      const links = await readFile(
        join(directory, format, 'executable.lino'),
        'utf8'
      );
      expect(grammarEngine.parseGrammarLinks(links).startRule().name).toBe(
        'start'
      );
      const shared = parserGenerators.find((item) => item.format === format);
      expect(links).toBe(shared.links);
      const workspace = createGrammarWorkspace();
      workspace.import({
        id: format,
        language: 'toy',
        format: 'links',
        source: links,
      });
      const options = { sourceId: format, maxDepth: 32, stepLimit: 10_000 };
      expect(workspace.parse(shared.accept, options).ok).toBe(true);
      expect(workspace.parse(shared.reject, options).ok).toBe(false);
      expect(await readFile(join(directory, format, format), 'utf8')).toBe(
        text
      );
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('imports ordered PEG.js syntax without evaluating embedded JavaScript', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'pegjs-catalog-'));
  const grammar = `{ throw Error("unused"); }
start = name:Word "!" { throw Error("unused"); } / ![a-z] .
Word "word" = $([A-Z] [a-f]i+)`;
  const files = { 'grammar.pegjs': grammar, LICENSE: 'MIT\n' };
  const artifacts = Object.entries(files).map(([name, body]) => ({
    name,
    url: `https://example.org/${name}`,
    sha256: createHash('sha256').update(body).digest('hex'),
  }));
  try {
    const report = await importGrammarCatalog(
      {
        sources: [
          {
            id: 'toy',
            language: 'toy',
            format: 'pegjs',
            source: 'grammar.pegjs',
            license: 'LICENSE',
            artifacts,
          },
        ],
      },
      directory,
      (url) => new globalThis.Response(files[url.pathname.slice(1)])
    );
    expect(report.incomplete).toBe(1);
    const [result] = report.sources;
    expect(result.undefinedRules).toEqual([]);
    expect(result.diagnostics.actions.map(({ rule }) => rule)).toEqual([
      null,
      'start',
    ]);
    for (const { offset, end } of result.diagnostics.actions) {
      expect(grammar.slice(offset, end).trim()).toBe('throw Error("unused");');
    }
    const source = await readFile(
      join(directory, 'toy/executable.lino'),
      'utf8'
    );
    expect(source).toContain('    choice ordered\n');
    expect(source).toContain('        capture labeled name\n');
    const workspace = createGrammarWorkspace();
    workspace.import({ id: 'toy', language: 'toy', format: 'links', source });
    for (const [sample, accepted] of [
      ['AaF!', true],
      ['Az!', false],
      ['?', true],
    ]) {
      expect(workspace.parse(sample, { sourceId: 'toy' }).ok).toBe(accepted);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('round-trips real GameMaker syntax from the licensed catalog grammar', async () => {
  const [entry] = catalog.sources.filter(({ id }) => id === 'gml');
  expect(entry.format).toBe('pegjs');
  expect(entry.license).toBe('LICENSE');
  const source = await readFile(
    new URL('../../data/grammars/gml/grammar.lino', import.meta.url),
    'utf8'
  );
  if (process.env.VERIFY_GRAMMAR_SOURCES) {
    const upstream = (await catalogInputs('gml', [entry.source])).get(
      entry.source
    );
    const converted = await importGameMakerGrammar(upstream);
    expect(converted.links).toBe(source);
    expect(converted.diagnostics.actions.length).toBe(82);
    expect(converted.lowering).toEqual({ unsupported: [], approximations: [] });
    await assert.rejects(
      importGameMakerGrammar(
        upstream.replace('return program;', 'throw Error();')
      ),
      /Review GML/u
    );
  }
  const workspace = createGrammarWorkspace();
  const options = { sourceId: entry.id };
  const grammar = workspace.import({
    ...entry,
    format: 'links',
    source,
  }).grammar;
  expect(grammar.undefinedNonterminals()).toEqual([]);
  expect(workspace.export('links', options)).toBe(source);
  for (const [sample, accepted] of gmlSamples) {
    const result = workspace.parse(sample, options);
    expect(result.ok).toBe(accepted);
    expect(reconstructConcrete(result.syntax)).toBe(sample);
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
  let retried = false;
  const fetchResponse = (url) => {
    requests++;
    if (url.pathname === '/grammar.json' && !retried) {
      retried = true;
      return new globalThis.Response('Busy', { status: 503 });
    }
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
    expect(retried).toBe(true);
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

function checkRustIdentifiers(workspace, sourceId) {
  const expression =
    'fn main(){ let flag: bool = true; let value = i32::MAX; }';
  const typed = workspace.parse(expression, {
    sourceId,
    limits: { stepLimit: 10_100 },
  });
  expect(typed.ok).toBe(true);
  expect(reconstructConcrete(typed.syntax)).toBe(expression);
  const primitives = (node) =>
    node.kind === 'primitive_type'
      ? [expression.slice(node.start, node.end)]
      : (node.children ?? []).flatMap(primitives);
  expect(primitives(typed.tree)).toEqual(['bool']);
}

it('binds Rust scanner operations and preserves raw text and documentation spans', async () => {
  const read = (file) =>
    readFile(
      new URL(`../../data/grammars/rust/${file}.lino`, import.meta.url),
      'utf8'
    );
  const input = readTreeSitterData(
    await read('grammar'),
    await read('node-types')
  );
  const { links, report } = await importRustTreeSitterGrammar(
    JSON.stringify(input.grammar)
  );
  expect(report).toEqual({ approximations: [], unsupported: [] });
  const workspace = createGrammarWorkspace();
  const options = {
    sourceId: 'rust',
    limits: {
      maxDepth: 128,
      stepLimit: 800_000,
      memoLimit: 35000,
      memoryLimit: 60000,
    },
  };
  const { grammar } = workspace.import({
    id: 'rust',
    language: 'rust',
    format: 'links',
    source: links,
  });
  expect(
    grammarEngine
      .parseGrammarLinks(workspace.export('links', options))
      .normalized()
  ).toEqual(grammar.normalized());
  checkRustIdentifiers(workspace, options.sourceId);
  for (const {
    feature,
    source,
    ok,
    hashes = 0,
    ...expected
  } of rustScannerSamples) {
    const text = source.replaceAll('@', '#'.repeat(hashes));
    const result = workspace.parse(text, options);
    expect([feature, result.ok]).toEqual([feature, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(text);
    for (const [kind, contents] of Object.entries(expected)) {
      const spans = (node) =>
        node?.kind === kind
          ? [Buffer.from(text).subarray(node.start, node.end).toString()]
          : (node?.children ?? []).flatMap(spans);
      expect([feature, spans(result.tree)]).toEqual([feature, contents]);
    }
  }
});

it('reads Rocq unary minus, tuple binders and consecutive lets', async () => {
  const read = (file) =>
    readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
  const source = await read(
    'vendor/meta-language-grammar/src/data/native-grammars/rocq.lino'
  );
  const workspace = createGrammarWorkspace();
  workspace.import({
    id: 'rocq',
    language: 'rocq',
    format: 'links',
    source: await composeRocqGrammar(source),
  });
  const samples = [
    [await read('experiments/issue-57-session/rocq-opposite.v'), true],
    ['Definition neg (n : Z) := - .', false],
    ['Definition diff (n m : Z) := n - m.', true],
    ['Definition lt (n m : Z) := n < - m.', true],
    ['Definition pair (n : Z) := let x := n in let y := (n, x) in y.', true],
    ['Definition f := let x := 1 in let y := 2 in .', false],
    ['Definition cast (n : Z) := (- n : Z).', true],
    ['Definition broken (n : Z) := (- n : ).', false],
    ['Definition mix (n : Z) := (n, - n, (n, n)).', true],
  ];
  for (const page of [1122, 13343]) {
    const fixture = JSON.parse(await read(`examples/rosetta/${page}.json`));
    samples.push([fixture.sources.rocq, true, page]);
  }
  for (const [text, ok, page] of samples) {
    const result = workspace.parse(text, {
      sourceId: 'rocq',
      limits: { stepLimit: 4_000_000 },
    });
    expect(result.ok).toEqual(
      ok,
      JSON.stringify({ sample: page ?? text, ok, rejection: result.rejection })
    );
    expect(reconstructConcrete(result.syntax)).toBe(text);
  }
});

it('applies the same raw delimiter bound to the shared Rust grammar', async () => {
  const source = await readFile(
    new URL(
      '../../vendor/meta-language-grammar/src/data/native-grammars/rust.lino',
      import.meta.url
    ),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  workspace.import({
    id: 'native-rust',
    language: 'rust',
    format: 'links',
    source: await composeRustGrammar(source),
  });
  checkRustIdentifiers(workspace, 'native-rust');
  for (const {
    feature,
    source: program,
    ok,
    hashes = 0,
  } of rustScannerSamples) {
    const text = program.replaceAll('@', '#'.repeat(hashes));
    const result = workspace.parse(text, {
      sourceId: 'native-rust',
      limits: {
        maxDepth: 128,
        stepLimit: 800_000,
        memoLimit: 35000,
        memoryLimit: 60000,
      },
    });
    expect([feature, result.ok]).toEqual([feature, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(text);
  }
});

for (const variant of [
  'javascript',
  'native-javascript',
  'native-typescript',
]) {
  it(`uses context-specific property words and scanner tokens in ${variant}`, async () => {
    const language = variant.replace(/^native-/u, '');
    const read = (path) =>
      readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
    let source;
    if (variant === language) {
      const input = readTreeSitterData(
        await read('data/grammars/javascript/grammar.lino'),
        await read('data/grammars/javascript/node-types.lino')
      );
      const { links, report } = await importEcmaScriptGrammar(
        JSON.stringify(input.grammar),
        language
      );
      expect(report).toEqual({ approximations: [], unsupported: [] });
      source = links;
    } else {
      source = await composeEcmaScriptGrammar(
        await read(
          `vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`
        )
      );
    }
    const workspace = createGrammarWorkspace();
    workspace.import({ id: variant, language, format: 'links', source });
    const options = {
      sourceId: variant,
      limits: {
        maxDepth: 128,
        stepLimit: 800_000,
        memoLimit: 35_000,
        memoryLimit: 60_000,
      },
    };
    const contextual =
      'const get = (set) => set; const f = async () => get(1);';
    const call = workspace.parse(contextual, {
      ...options,
      limits: { ...options.limits, stepLimit: 26_000 },
    });
    expect(call.ok).toBe(true);
    expect(reconstructConcrete(call.syntax)).toBe(contextual);
    const mixed = 'const getter = a + b * c - d % e / f >>> g !== h && i <= j;';
    const operators = workspace.parse(mixed, {
      ...options,
      limits: {
        ...options.limits,
        stepLimit: language === 'javascript' ? 58_000 : 76_000,
      },
    });
    expect(operators.ok).toBe(true);
    expect(reconstructConcrete(operators.syntax)).toBe(mixed);
    for (const {
      feature,
      source: text,
      ok,
      language: only,
    } of ecmaScannerSamples) {
      if (
        only &&
        only !== language &&
        !(language === 'javascript' && only === 'jsx')
      ) {
        continue;
      }
      const result = workspace.parse(text, options);
      expect([feature, result.ok]).toEqual([feature, ok]);
      expect(reconstructConcrete(result.syntax)).toBe(text);
      if (feature === 'reserved object property') {
        const keys = (node) =>
          node?.kind === 'property_identifier'
            ? [Buffer.from(text).subarray(node.start, node.end).toString()]
            : (node?.children ?? []).flatMap(keys);
        expect(keys(result.tree)).toEqual(['class', 'return', 'default']);
      }
    }
  });
}

for (const [language, importer, samples, description] of [
  [
    'nasm',
    importNasmGrammar,
    nasmSamples,
    'NASM local macros, ELF sections and scaled addresses',
  ],
  [
    'scala',
    importScalaTreeSitterGrammar,
    scalaSamples,
    'Scala indentation, comments and string boundaries',
  ],
  [
    'perl',
    importPerlTreeSitterGrammar,
    perlSamples,
    'Perl heredocs, quote operators and contexts',
  ],
  [
    'bash',
    importBashTreeSitterGrammar,
    bashSamples,
    'Bash assignments, expansions and heredocs',
  ],
  [
    'ruby',
    importRubyTreeSitterGrammar,
    rubySamples,
    'Ruby delimiters, heredocs and operators',
  ],
  [
    'vb',
    importVbTreeSitterGrammar,
    vbSamples,
    'Visual Basic statements, XML and interpolation',
  ],
  [
    'swift',
    importSwiftTreeSitterGrammar,
    swiftSamples,
    'Swift operators, nested comments and raw interpolation',
  ],
  [
    'kotlin',
    importKotlinTreeSitterGrammar,
    kotlinSamples,
    'Kotlin comments, statement separators and string interpolation',
  ],
  [
    'nim',
    importNimTreeSitterGrammar,
    nimSamples,
    'Nim indentation, comments, operators and style-insensitive keywords',
  ],
  [
    'matlab',
    importMatlabTreeSitterGrammar,
    matlabSamples,
    'MATLAB matrix, command and transpose syntax',
  ],
  [
    'fortran',
    importFortranTreeSitterGrammar,
    fortranSamples,
    'Fortran statement boundaries, literals and labelled DO loops',
  ],
  [
    'php',
    importPhpTreeSitterGrammar,
    phpSamples,
    'PHP tags, names, interpolation, heredoc and nowdoc delimiters',
  ],
  [
    'csharp',
    importCSharpTreeSitterGrammar,
    csharpSamples,
    'C# raw and interpolated strings, lambda parameters and directives',
  ],
  [
    'r',
    importRTreeSitterGrammar,
    rSamples,
    'R layout, brackets and raw strings',
  ],
  [
    'python',
    importPythonTreeSitterGrammar,
    pythonSamples,
    'Python indentation, quotes and f-string contexts',
  ],
  [
    'julia',
    importJuliaTreeSitterGrammar,
    juliaSamples,
    'Julia comment boundaries, interpolation and immediate delimiters',
  ],
  [
    'd',
    importDTreeSitterGrammar,
    dSamples,
    'D numbers, operators, strings, comments and directives',
  ],
]) {
  it(`preserves ${description}`, async () => {
    const read = (file) =>
      readFile(
        new URL(
          `../../data/grammars/${language}/${file}.lino`,
          import.meta.url
        ),
        'utf8'
      );
    const { grammar } = readTreeSitterData(
      await read('grammar'),
      await read('node-types')
    );
    const { links, report } = await importer(JSON.stringify(grammar));
    expect(report).toEqual({ approximations: [], unsupported: [] });
    const workspace = createGrammarWorkspace();
    const options = {
      sourceId: language,
      limits: {
        maxDepth: 128,
        stepLimit: 800_000,
        memoLimit: 35000,
        memoryLimit: 60000,
      },
    };
    const entry = workspace.import({
      id: language,
      language,
      format: 'links',
      source: links,
    });
    const restored = grammarEngine.parseGrammarLinks(
      workspace.export('links', options)
    );
    expect(restored.normalized()).toEqual(entry.grammar.normalized());
    // MATLAB binary alternatives and Perl attributes exhausted memo cells.
    // Scala indentation and NASM register alternatives exceeded the step limit.
    // Comment prefixes in the ASCII letters belong to the quoted text.
    const page = {
      matlab: 780,
      perl: 560,
      scala: 13343,
      nasm: 780,
      csharp: 13476,
      julia: 13476,
      php: 6452,
      r: 6452,
    }[language];
    if (page) {
      await checkCatalogFixture(workspace, language, page);
    }
    for (const { feature, source, ok, spans = [] } of samples) {
      const result = workspace.parse(source, options);
      expect([feature, result.ok]).toEqual([feature, ok]);
      expect(reconstructConcrete(result.syntax)).toBe(source);
      if (ok) {
        expect([feature, scannerSpans(language, result.tree, source)]).toEqual([
          feature,
          spans,
        ]);
      }
    }
  });
}

it('binds Jasmin CUP terminals and preserves concrete source through Links', async () => {
  const links = await readFile(
    new URL('../../data/grammars/jvm/grammar.lino', import.meta.url),
    'utf8'
  );
  if (process.env.VERIFY_GRAMMAR_SOURCES) {
    const descriptor = catalog.sources.find(({ id }) => id === 'jvm');
    const files = await catalogInputs('jvm', [
      descriptor.source,
      'ReservedWords.java',
      'InsnInfo.java',
    ]);

    for (const source of [
      files.get('ReservedWords.java'),
      files.get('InsnInfo.java'),
    ]) {
      for (const [, word] of source.matchAll(
        /(?:reserved_words\.put|addInfo)\("(\w+)"/gu
      )) {
        expect([word, isJasminWord(word)]).toEqual([word, true]);
      }
    }
    const { links: converted, diagnostics } = await importJasminGrammar(
      files.get(descriptor.source),
      files
    );
    expect(diagnostics.actions.length).toBe(116);
    expect(converted).toBe(links);
  }
  const workspace = createGrammarWorkspace();
  const entry = workspace.import({
    id: 'jasmin',
    language: 'jvm',
    format: 'links',
    source: links,
  });
  expect(entry.grammar.undefinedNonterminals()).toEqual([]);
  expect(entry.grammar.externalTokens()).toEqual([]);
  const options = { sourceId: 'jasmin', limits: { stepLimit: 800_000 } };
  const restored = grammarEngine.parseGrammarLinks(
    workspace.export('links', options)
  );
  expect(restored.normalized()).toEqual(entry.grammar.normalized());
  for (const { source, ok } of jasminSamples()) {
    const result = workspace.parse(source, options);
    expect([source, result.ok]).toEqual([source, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(source);
  }
});

it('binds ILAsm Bison terminals and shares the pinned vocabulary with CIL emitters', async () => {
  const links = await readFile(
    new URL('../../data/grammars/cil/grammar.lino', import.meta.url),
    'utf8'
  );
  if (process.env.VERIFY_GRAMMAR_SOURCES) {
    const descriptor = catalog.sources.find(({ id }) => id === 'cil');
    const { cilInputs, reservedNames } =
      await import('../../experiments/issue-57-session/cil-words.mjs');

    expect(reservedNames).toEqual(cilWords);
    const { links: converted, diagnostics } = await importCilGrammar(
      cilInputs.get(descriptor.source),
      cilInputs
    );
    expect(diagnostics.actions.length).toBe(786);
    expect(converted).toBe(links);
  }
  const workspace = createGrammarWorkspace();
  const entry = workspace.import({
    id: 'cil',
    language: 'cil',
    format: 'links',
    source: links,
  });
  expect(entry.grammar.undefinedNonterminals()).toEqual([]);
  expect(entry.grammar.externalTokens()).toEqual([]);
  const options = { sourceId: 'cil', limits: { stepLimit: 800_000 } };
  const restored = grammarEngine.parseGrammarLinks(
    workspace.export('links', options)
  );
  expect(restored.normalized()).toEqual(entry.grammar.normalized());
  for (const { source, ok } of cilSamples()) {
    const result = workspace.parse(source, options);
    expect([source, result.ok]).toEqual([source, ok]);
    expect(reconstructConcrete(result.syntax)).toBe(source);
  }
});
