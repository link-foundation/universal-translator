import { it, expect } from 'test-anywhere';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importAntlrParts } from '../../scripts/antlr-grammar.mjs';
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../src/grammar/index.js';
import { grammarEngine } from '../src/index.js';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import sqlDollarQuoteSamples from '../../data/grammars/sql/dollar-quote-samples.json' with { type: 'json' };
import parserGenerators from '../../data/grammar-parser-generators.json' with { type: 'json' };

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
