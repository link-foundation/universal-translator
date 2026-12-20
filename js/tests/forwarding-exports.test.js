import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { parseLinks } from '../src/meta/links.js';
import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
function audit(path, source = readSource(path)) {
  const row = auditSource(path, source, translator);
  assert.equal(row.status, 'blocked');
  return row;
}

describe('unverified forwarding requests', () => {
  it('distinguishes wildcard, namespace, and renamed requests without claiming equivalent exports', () => {
    const js = audit('js/src/common-library.mjs');
    const declaration = audit('js/src/common-library.d.mts');
    assert.equal(js.forwarding, declaration.forwarding);
    assert.match(js.forwarding, /module-export: \*/u);
    const engine = audit('js/src/grammar/engine.js');
    assert.match(
      engine.forwarding,
      /module-export: GRAMMAR_IMPORT_FORMATS grammarImportFormats/u
    );
    for (const path of [
      'js/src/grammar/index.js',
      'js/src/grammar/index.d.ts',
    ]) {
      const row = audit(path);
      const links = parseLinks(row.forwarding);
      assert.equal(links.length, 6);
      assert.equal(links[0].values[0].values[0].id, './engine.js');
      assert.match(
        row.forwarding,
        /module-export: \*namespace\* grammarEngine/u
      );
    }
  });

  it('keeps request order, duplicate exports and renamed bindings separate', () => {
    const source =
      "export { x as y } from './a.js'; export * from './b.js'; export * from './b.js';";
    const requests = (input) => audit('entry.js', input).forwarding;
    assert.equal(parseLinks(requests(source)).length, 3);
    assert.notEqual(requests(source), requests(source.replace('as y', 'as z')));
    assert.notEqual(
      requests(source),
      requests(source.replace('./a.js', './b.js'))
    );
  });
  it('excludes side effects, directives, type-only and local exports from pure forwarding', () => {
    for (const source of [
      "import './setup.js'; export * from './lib.js';",
      "'use client'; export * from './lib.js';",
      "export { type X } from './lib.js';",
      "export type * from './lib.js';",
      "export const x = 1; export * from './lib.js';",
    ]) {
      assert.equal(audit('entry.d.ts', source).forwarding, undefined);
    }
  });
});
