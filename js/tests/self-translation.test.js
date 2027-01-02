import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import {
  derivedModules,
  rustPortPaths,
} from '../../experiments/issue-32/module-paths.mjs';
import { parseModule } from '../../experiments/issue-32/source-obligations.mjs';
import { translateStaticModule } from '../../experiments/issue-32/static-module.mjs';
import {
  translateModule,
  translateSource,
} from '../../experiments/issue-32/translate-source.mjs';
import { reaches, unsupportedReason } from '../src/meta/ontology.js';
import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
const generate = (source) =>
  translateStaticModule(parseModule(source, 'module.js'), translator);

it('compares compiled declaration signatures separately from executable implementations', () => {
  const path = 'js/src/questions/lookup.d.ts';
  const source = readFileSync(
    new URL(`../../${path}`, import.meta.url),
    'utf8'
  );
  const finding = translateSource(source, path, translator);
  assert.equal(finding.status, 'bindings');
  assert.equal(finding.emitted, finding.items);
  assert.match(finding.code, /fn translate_question\(.+\) -> String;/u);
  const ports = new Set(['rust/src/questions.rs']);
  assert.deepEqual(rustPortPaths(path, ports), [...ports]);
});

describe('engine self-translation', () => {
  it('reproduces the registered Rust modules byte for byte', () => {
    assert.ok(reaches('static-text-array-export', 'source-capability'));
    const root = new URL('../../', import.meta.url);
    for (const [source, target] of derivedModules) {
      const text = readFileSync(new URL(source, root), 'utf8');
      const actual = translateModule(
        text,
        parseModule(text, source),
        translator
      );
      assert.equal(actual, readFileSync(new URL(target, root), 'utf8'));
    }
  });

  it('preserves escaped string contents in a Rust module item', () => {
    const source = String.raw`export const WORDS = Object.freeze(['\u0000', 'a"b', '\u{1f680}']);`;
    const expected = String.raw`pub(crate) const WORDS: [&str; 3] = ["\u{0}", "a\"b", "${'\u{1f680}'}"];`;
    assert.equal(generate(source), `${expected}\n`);
  });

  it('refuses module forms that the static emitter would erase', () => {
    const binding = "export const WORDS = Object.freeze(['one']);";
    const unsupported = [
      `#!/usr/bin/env node\n${binding}`,
      `'use strict';\n${binding}`,
      `${binding}\nexport const OTHER = 0;`,
      `${binding} // preserve this comment`,
      "import { value } from './dep.js'; export const WORDS = Object.freeze([value]);",
      "export const WORDS = Object.freeze(['one', ,]);",
      String.raw`export const WORDS = Object.freeze(['\uD800']);`,
    ];
    for (const source of unsupported) {
      assert.equal(generate(source), undefined, source);
    }
  });

  it('reports import and export obligations even when the reader accepts them', () => {
    const source =
      "import './dep.js';\nexport function answer() { return 42; }";
    const finding = translateSource(source, 'module.js', {
      translate: () => 'fn main() {}\n',
      translateFragment: (code, from, to) =>
        translator.translateFragment(code, from, to),
    });
    assert.equal(finding.status, 'fragments');
    assert.equal(finding.emitted, 1);
    assert.deepEqual(finding.failures, [
      {
        line: 1,
        endLine: 1,
        reason: unsupportedReason('module-import', 'rust'),
      },
      {
        line: 2,
        endLine: 2,
        reason: unsupportedReason('module-export', 'rust'),
      },
    ]);
    assert.match(finding.code, /fn answer/u);
  });

  it('records source obligations after the first refusal', () => {
    const source = [
      "import { readFile } from 'node:fs';",
      'export const copy = JSON.parse(readFile());',
      "throw new Error('failed');",
      'export const ready = (copy.prepare(), copy.value === 42);',
    ].join('\n');
    const { gaps, failures, status } = translateSource(
      source,
      'module.js',
      translator
    );
    assert.notEqual(status, 'module');
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'module-host-import').spellings,
      ['node:fs']
    );
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'json-codec').spellings,
      ['JSON.parse']
    );
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'exception').lines,
      ['3']
    );
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'sequence-value').lines,
      ['4']
    );
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'javascript-strict-equality')
        .spellings,
      ['===']
    );
    assert.ok(
      failures.some(
        ({ line, reason }) =>
          line === 3 &&
          reason ===
            `rust does not support exception: ${unsupportedReason('exception', 'rust')}`
      )
    );
  });

  it('keeps tagged templates and their runtime bindings in the audit', () => {
    const { gaps, status } = translateSource(
      'export const pattern = String.raw`[\\d]`;\nconst result = tag`a${x}b`;',
      'patterns.js',
      translator
    );
    assert.notEqual(status, 'module');
    assert.deepEqual(
      gaps.find(({ concept }) => concept === 'tagged-template').lines,
      ['1', '2']
    );
    assert.ok(gaps.some(({ spellings }) => spellings.includes('String.raw')));
  });

  it('inventories TypeScript declaration surfaces without emitting Rust fragments', () => {
    const finding = translateSource(
      'export interface Store<T> extends Parent<T> { value: T | undefined; }',
      'store.d.mts',
      translator
    );
    assert.equal(finding.status, 'declaration');
    assert.equal(finding.emitted, 0);
    assert.equal(finding.code, undefined);
    assert.deepEqual(
      finding.gaps.map(({ concept }) => concept),
      [
        'module-export',
        'typescript-composed-type',
        'typescript-declaration',
        'typescript-generic',
        'typescript-structural-type',
      ]
    );
  });
});
