import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { readNotices } from '../../experiments/issue-57-session/notice-bundle.mjs';
import { scannerSource } from '../../scripts/grammar-cache.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, it } from 'test-anywhere';
// The debug entry has its own runtime instance. Other tests may initialize the
// default entry with the vendored runtime that indexes source in UTF-8 bytes.
import { Language, Parser } from 'web-tree-sitter/debug';
import {
  createTreeSitterSyntax,
  formatTreeSitterCoverage,
  importTreeSitterData,
  readTreeSitterData,
  readTreeSitterMapping,
  treeSitterCoverage,
} from '@link-foundation/universal-translator/grammar';

const directory = new URL('../../data/grammars/', import.meta.url);
const read = (file) => readFileSync(new URL(file, directory), 'utf8');
const notices = readNotices(read('NOTICE'));
const pins = JSON.parse(read('sources.json'));
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const load = (language) => {
  const grammar = read(`${language}/grammar.lino`);
  const nodeTypes = read(`${language}/node-types.lino`);
  return { grammar, nodeTypes };
};

const examples = {
  javascript: {
    root: 'program',
    surface: 'parenthesized_expression',
    source: '\ufeff// комментарий\r\nconst π = (`😀 \\${raw}`);\r\n',
    malformed: 'function f( {',
    comment: '// Привет 😀',
    regression: '\t// Привет 😀\r\n\r\nconst x = `a\n b`; // fin\r\n',
  },
  python: {
    root: 'module',
    surface: 'parenthesized_expression',
    source: '# комментарий\r\ndef π(x):\r\n    return (f"😀 {x}")\r\n',
    malformed: 'def f(:\n    pass\n',
    comment: '# π',
    regression:
      '# π\r\ncells = [[0] * 4 for _ in range(3)]\r\nprint(cells[1][2])\r\n',
  },
  rust: {
    root: 'source_file',
    surface: 'parenthesized_expression',
    source: '// комментарий\r\nfn main() { let π = (r#"😀"#); }\r\n',
    malformed: 'fn main() { let x = ;',
    comment: '/* 😀 outer /* inner */ tail */',
    regression:
      'fn main() {\r\n  /* 😀 outer /* inner */ tail */\r\n  println!("ok");\r\n}\r\n',
  },
};

describe('full Tree-sitter grammar data', () => {
  for (const [language, example] of Object.entries(examples)) {
    it(`round-trips both pinned ${language} JSON documents through Links Notation`, async () => {
      const lino = load(language);
      const { grammar, nodeTypes } = readTreeSitterData(
        lino.grammar,
        lino.nodeTypes
      );
      const grammarJson = JSON.stringify(grammar);
      const nodeTypesJson = JSON.stringify(nodeTypes);
      assert.equal(sha256(grammarJson), pins[language].grammarSha256);
      assert.equal(sha256(nodeTypesJson), pins[language].nodeTypesSha256);
      if (process.env.VERIFY_GRAMMAR_SOURCES) {
        assert.equal(
          sha256(await scannerSource(language)),
          pins[language].scannerSha256
        );
      }
      assert.equal(
        sha256(notices.get(`${language}/LICENSE`)),
        pins[language].licenseSha256
      );
      assert.equal(Object.keys(grammar.rules)[0], example.root);
      assert.deepEqual(importTreeSitterData(grammarJson, nodeTypesJson), lino);
    });

    it(`reports each ${language} production once`, () => {
      const lino = load(language);
      const { grammar } = readTreeSitterData(lino.grammar, lino.nodeTypes);
      const source = read(`${language}/mapping.lino`);
      assert.doesNotMatch(source, /^ +\(/mu);
      const mapping = readTreeSitterMapping(grammar, source);
      const coverage = treeSitterCoverage(grammar, mapping);
      const categorized = [
        ...coverage.concepts.map(({ production }) => production),
        ...coverage.surface,
        ...coverage.unmapped,
      ].sort();
      const expected = new Set(Object.keys(grammar.rules));
      for (const { type, name } of grammar.externals) {
        if (type === 'SYMBOL') {
          expected.add(name);
        }
      }
      assert.deepEqual(categorized, [...expected].sort());
      assert.deepEqual(mapping.get(example.root), { concept: 'SourceProgram' });
      assert.ok(coverage.surface.length > 0);
      assert.deepEqual(coverage.unmapped, []);
      const report = read(`${language}/coverage.lino`);
      assert.doesNotMatch(report, /^ +\(/mu);
      assert.equal(formatTreeSitterCoverage(coverage), report);
    });
  }

  it('reports newly imported productions without a declared relation', () => {
    const grammar = {
      name: 'javascript',
      rules: { program: {}, lexical_declaration: {}, new_rule: {} },
    };
    const mapping = readTreeSitterMapping(
      grammar,
      'production-mapping:\n  (language: javascript)\n  (program: (means: SourceProgram))\n  (lexical_declaration: (surface: javascript))\n'
    );
    assert.deepEqual(treeSitterCoverage(grammar, mapping), {
      language: 'javascript',
      concepts: [{ production: 'program', concept: 'SourceProgram' }],
      surface: ['lexical_declaration'],
      unmapped: ['new_rule'],
    });
  });

  it('distinguishes scalar and collection types and preserves escaped terminals', () => {
    const grammar = {
      name: 'test',
      rules: { start: { type: 'STRING', value: '\'" \0\r\n🚀' } },
      extensions: ['null', null, [], {}, '', 'true', true, '5', 5],
    };
    const nodeTypes = [
      { type: 'start', named: true },
      { type: grammar.rules.start.value, named: false },
    ];
    const lino = importTreeSitterData(
      JSON.stringify(grammar),
      JSON.stringify(nodeTypes)
    );
    assert.deepEqual(readTreeSitterData(lino.grammar, lino.nodeTypes), {
      grammar,
      nodeTypes,
    });
  });

  it('rejects stale, ambiguous, and invalid ontology mappings', () => {
    const grammar = { name: 'javascript', rules: { program: {} } };
    const mapping = (body) =>
      `production-mapping:\n  (language: javascript)\n${body}`;
    assert.throws(
      () =>
        readTreeSitterMapping(
          grammar,
          mapping('  (root: (means: SourceProgram))')
        ),
      /Unknown production root/u
    );
    assert.throws(
      () =>
        readTreeSitterMapping(
          grammar,
          mapping('  (program: (means: MissingTerm))')
        ),
      /Invalid production mapping/u
    );
    assert.throws(
      () =>
        readTreeSitterMapping(
          grammar,
          mapping('  (program: (surface: python))')
        ),
      /Invalid production mapping/u
    );
    assert.throws(
      () =>
        readTreeSitterMapping(
          grammar,
          mapping('  (program: (means: SourceProgram) (surface: javascript))')
        ),
      /Expected one relation/u
    );
    assert.throws(
      () =>
        readTreeSitterMapping(
          grammar,
          mapping(
            '  (program: (surface: javascript))\n  (program: (means: SourceProgram))'
          )
        ),
      /unique field name/u
    );
  });
});

const generated = process.env.TREE_SITTER_GENERATED_DIR;
const vendoredPython = new URL(
  '../../vendor/meta-language-grammar/src/vendor/grammars/python.wasm.gz',
  import.meta.url
);

describe('Tree-sitter concrete reader and writer', () => {
  it('round-trips Unicode, scanner tokens and recovered source', async () => {
    await Parser.init();
    const parser = new Parser();
    try {
      for (const language of generated ? Object.keys(examples) : ['python']) {
        const wasm = generated
          ? readFileSync(join(generated, language, `${language}.wasm`))
          : gunzipSync(readFileSync(vendoredPython));
        parser.setLanguage(await Language.load(wasm));
        const lino = load(language);
        const { grammar } = readTreeSitterData(lino.grammar, lino.nodeTypes);
        const mapping = readTreeSitterMapping(
          grammar,
          read(`${language}/mapping.lino`)
        );
        const syntax = createTreeSitterSyntax(grammar, parser, mapping);
        const { root, source, surface, malformed } = examples[language];
        const concrete = syntax.read(source);
        assert.deepEqual(concrete.errors, []);
        assert.equal(concrete.end, Buffer.byteLength(source));
        assert.equal(concrete.productions[0].rule, root);
        assert.equal(concrete.productions[0].concept, 'SourceProgram');
        assert.ok(
          concrete.productions.some(
            (production) =>
              production.rule === surface && production.surface === language
          )
        );
        assert.equal(syntax.write(concrete), source);
        // Match the handwritten reader's byte and comment boundaries in
        // concrete-syntax.test.js, even when the scanner splits delimiters.
        const { regression, comment } = examples[language];
        const record = syntax.read(regression);
        assert.deepEqual(record.errors, []);
        assert.equal(syntax.write(record), regression);
        const start = Buffer.byteLength(
          regression.slice(0, regression.indexOf(comment))
        );
        const end = start + Buffer.byteLength(comment);
        assert.deepEqual(
          record.children.find((child) => child.start === start),
          {
            kind: 'Trivia',
            type: 'comment',
            text: comment,
            start,
            end,
          }
        );
        assert.ok(
          record.productions.some(
            (item) =>
              item.concept === 'Comment' &&
              item.start === start &&
              item.end === end
          )
        );
        const invalid = syntax.read(malformed);
        assert.ok(invalid.errors.length > 0);
        assert.equal(syntax.write(invalid), malformed);
        assert.equal(syntax.write(syntax.read('')), '');
      }
    } finally {
      parser.delete();
    }
  });
});

describe('Tree-sitter companion protocol', () => {
  it('validates mappings and preserves document order and recovered text over JSON', () => {
    const grammar =
      '{"name":"python","rules":{"module":{"type":"BLANK"},"expression":{"type":"BLANK"}}}';
    const nodeTypes = '[{"type":"module","named":true}]';
    const documents = request('import', { grammar, nodeTypes });
    assert.deepEqual(request('export', documents), { grammar, nodeTypes });
    const mapping =
      'production-mapping:\n  (language python)\n  (module (means SourceProgram))\n';
    const coverage = request('coverage', { ...documents, mapping });
    assert.deepEqual(coverage.unmapped, ['expression']);
    assert.equal(coverage.links, formatTreeSitterCoverage(coverage));
    const source = examples.python.source + examples.python.malformed;
    const syntax = request('read', {
      ...documents,
      mapping,
      parserPath: fileURLToPath(vendoredPython),
      source,
    });
    assert.equal(syntax.end, Buffer.byteLength(source));
    assert.ok(syntax.errors.length);
    assert.equal(syntax.productions[0].concept, 'SourceProgram');
    assert.equal(request('write', { syntax }), source);
  });
});

function request(operation, fields) {
  return JSON.parse(
    execFileSync('node', ['js/src/live/bridge.js', 'tree-sitter'], {
      input: JSON.stringify({ operation, ...fields }),
      encoding: 'utf8',
    })
  );
}
