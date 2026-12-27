import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'test-anywhere';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
const js = 'console.log(3);\n';
const rs = 'fn main() {\n    println!("{}", 3);\n}\n';

describe('whole file self-translation audit', () => {
  it('locates the reported reader line in the original UTF-8 bytes only', () => {
    // A valid JavaScript XOR still fails at the caret in the formal reader.
    const source = '// café 🐚\r\nconst test = 1 ^ 2;\r\n';
    const report = auditSource('module.js', source, translator);
    assert.equal(report.stage, 'read-source');
    const encoder = new globalThis.TextEncoder();
    assert.deepEqual(report.sourceLine, {
      line: 2,
      unit: 'utf8',
      start: encoder.encode('// café 🐚\r\n').length,
      end: encoder.encode(source.slice(0, -2)).length,
    });
    const caret = encoder.encode(source.slice(0, source.indexOf('^'))).length;
    assert.deepEqual(report.sourceToken, {
      unit: 'utf8',
      start: caret,
      end: caret + 1,
    });
    const broken = auditSource('app.js', js, {
      ...translator,
      fromMeta: () => 'fn main() { ^ }',
    });
    assert.equal(broken.stage, 'read-target');
    assert.equal(broken.sourceLine, undefined);
    assert.equal(broken.sourceToken, undefined);
  });
  it('reports the entire rejected scalar and checks its source before attaching a range', () => {
    const source = 'let x = 💡;\n';
    const report = auditSource('module.rs', source, translator);
    assert.equal(report.reason, 'Unexpected character "💡" (line 1)');
    assert.deepEqual(report.sourceToken, { unit: 'utf8', start: 8, end: 12 });
    const rewritten = auditSource('module.rs', source, {
      toMeta: () => translator.toMeta('let y = 💡;', 'rust'),
    });
    assert.equal(rewritten.sourceToken, undefined);
  });
  it('reads both complete programs and registered engine modules independently', () => {
    for (const [path, source] of [
      ['print.js', js],
      ['print.rs', rs],
    ]) {
      const row = auditSource(path, source, translator);
      assert.equal(row.status, 'roundtrip');
      assert.equal(row.profile, 'program');
    }
    const helper = 'js/src/formal/machine-reader-wasm-control.js';
    const input = readFileSync(
      new URL(`../../${helper}`, import.meta.url),
      'utf8'
    );
    assert.equal(
      auditSource(helper, input, translator).profile,
      'suffix-search'
    );
    for (const path of [
      'js/src/translation/comment-syntax.js',
      'rust/src/formal/comment_syntax.rs',
    ]) {
      const source = readFileSync(
        new URL(`../../${path}`, import.meta.url),
        'utf8'
      );
      assert.equal(
        auditSource(path, source, translator).profile,
        'delimited-scan'
      );
    }
    for (const path of [
      'js/src/meta/language-id.js',
      'rust/src/meta/language_id.rs',
      'js/src/meta/questions.js',
      'rust/src/meta/question_keys.rs',
    ]) {
      const source = readFileSync(
        new URL(`../../${path}`, import.meta.url),
        'utf8'
      );
      assert.equal(
        auditSource(path, source, translator).profile,
        'text-function-export'
      );
    }
    for (const path of [
      'js/src/meta/question-aspects.js',
      'rust/src/meta/questions.rs',
    ]) {
      const source = readFileSync(
        new URL(`../../${path}`, import.meta.url),
        'utf8'
      );
      assert.equal(
        auditSource(path, source, translator).profile,
        'static-text-array'
      );
    }
  });
  it('records declaration surfaces and import obligations without translating fragments', () => {
    const api = auditSource('api.d.ts', 'export interface A {}', translator);
    assert.equal(api.stage, 'declaration');
    const mixed = auditSource(
      'app.js',
      `import './side-effect.js';\n${js}`,
      translator
    );
    assert.equal(mixed.status, 'blocked');
    assert.deepEqual(
      mixed.obligations.find(({ concept }) => concept === 'module-import')
        .lines,
      ['1']
    );
    const imported = auditSource('main.rs', `use foo::bar;\n${rs}`, translator);
    assert.equal(imported.reason, 'Unverified import bindings');
  });
  it('rejects empty or identical output, changed effects, and loss of source text', () => {
    for (const [output, reason] of [
      ['', 'Empty translation'],
      [js, 'Identity translation'],
      [rs.replace('3', '4'), 'Target effect differs'],
    ]) {
      const row = auditSource('app.js', js, {
        ...translator,
        fromMeta: () => output,
      });
      assert.equal(row.status, 'blocked');
      assert.equal(row.reason, reason);
    }
    assert.equal(
      auditSource('app.js', js.trim(), translator).stage,
      'source-fidelity'
    );
  });
  it('checks reverse emission independently of a successful forward translation', () => {
    const row = auditSource('app.js', js, {
      ...translator,
      fromMeta: (_meta, to) => (to === 'rust' ? rs : js.replace('3', '4')),
    });
    assert.equal(row.status, 'blocked');
    assert.equal(row.stage, 'read-return');
    assert.equal(row.reason, 'Returned effect differs');
  });
});
