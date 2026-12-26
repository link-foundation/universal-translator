import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import * as facade from '../../js/src/common-library.mjs';
import * as library from '../../common-library/common-library.mjs';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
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
    assert.match(js.forwarding, /module-export \*/u);
    const engine = audit('js/src/grammar/engine.js');
    assert.match(
      engine.forwarding,
      /module-export GRAMMAR_IMPORT_FORMATS grammarImportFormats/u
    );
    for (const path of [
      'js/src/grammar/index.js',
      'js/src/grammar/index.d.ts',
    ]) {
      const row = audit(path);
      const links = readModules(row.forwarding);
      assert.equal(links.length, 6);
      assert.equal(links[0].values[0].values[0].id, './engine.js');
      assert.match(
        row.forwarding,
        /module-export \*namespace\* grammarEngine/u
      );
    }
  });

  it('keeps request order, duplicate exports and renamed bindings separate', () => {
    const source =
      "export { x as y } from './a.js'; export * from './b.js'; export * from './b.js';";
    const requests = (input) => audit('entry.js', input).forwarding;
    assert.equal(readModules(requests(source)).length, 3);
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

describe('verified sibling reexports', () => {
  it('records the real runtime origins without treating stack and queue aliases as equivalent Rust exports', () => {
    const row = audit('js/src/common-library.mjs');
    const [tree] = readModules(row.bindings);
    const origins = tree.values.filter(({ id }) => id === 'module-reexport');
    assert.deepEqual(
      origins.map(({ values }) => values[0].id).sort(),
      Object.keys(library).sort()
    );
    for (const { values } of origins) {
      const [name, path, local, kind] = values.map(({ id }) => id);
      assert.equal(path, 'common-library/common-library.mjs');
      assert.equal(local, name);
      assert.equal(kind, 'local');
      assert.equal(facade[name], library[local]);
    }
    assert.equal(facade.stackPush, facade.queueEnqueue);
    assert.equal(facade.stackSize, facade.queueSize);
    const stack = facade.stackCreate();
    facade.queueEnqueue(stack, 5);
    assert.equal(facade.stackPop(stack), 5);
    assert.equal(audit('js/src/common-library.d.mts').bindings, undefined);
    assert.equal(
      audit('js/src/common-library.mjs', "export * from './unknown.js';")
        .bindings,
      undefined
    );
  });

  it('resolves all three forms via the real registered dependency in both directions', () => {
    const owner = 'js/src/meta/questions.js';
    const target = 'rust/src/meta/question_keys.rs';
    for (const [js, rs] of [
      ['*', '*'],
      ['{ ASPECTS }', 'ASPECTS'],
      ['{ ASPECTS as myFields }', 'ASPECTS as MY_FIELDS'],
    ]) {
      const source = `export ${js} from './question-aspects.js';\n`;
      const output = `pub(crate) use super::questions::${rs};\n`;
      const result = translateTextModule(source, 'javascript', owner);
      assert.equal(result.output, output);
      assert.match(result.meta, /symbol ASPECTS/u);
      const returned = translateTextModule(output, 'rust', target);
      assert.equal(returned.output, source);
      assert.equal(returned.meta, result.meta);
      for (const [file, input] of [
        [owner, source],
        [target, output],
      ]) {
        const row = auditSource(file, input, translator);
        assert.equal(row.status, 'roundtrip');
        assert.equal(row.profile, 'module-reexport');
      }
    }
  });

  const modules = new Map([
    ['app/api.js', 'lib/public_api.rs'],
    ['app/kind-list.js', 'lib/kinds.rs'],
    ['app/messages.js', 'lib/labels.rs'],
  ]);
  const files = new Map([
    [
      'app/kind-list.js',
      `export const KINDS = Object.freeze(['hot', 'cold']);\n`,
    ],
    ['lib/kinds.rs', 'pub(crate) const KINDS: [&str; 2] = ["hot", "cold"];\n'],
    ['app/messages.js', `export const MESSAGES = Object.freeze(['hi']);\n`],
    ['lib/labels.rs', 'pub(crate) const MESSAGES: [&str; 1] = ["hi"];\n'],
  ]);
  const js =
    "export * from './kind-list.js';\n\nexport { MESSAGES as labels } from './messages.js';\n";
  const rs =
    'pub(crate) use super::kinds::*;\n\npub(crate) use super::labels::MESSAGES as LABELS;\n';
  const forward = (input, load = (file) => files.get(file), pairs = modules) =>
    translateTextModule(input, 'javascript', 'app/api.js', load, pairs);
  const reverse = (input, load = (file) => files.get(file)) =>
    translateTextModule(input, 'rust', 'lib/public_api.rs', load, modules);

  it('handles differently named sibling pairs and ordered independent dependencies', () => {
    const result = forward(js);
    assert.equal(result.output, rs);
    const returned = reverse(rs);
    assert.equal(returned.output, js);
    assert.equal(result.meta, returned.meta);
    assert.equal(readModules(result.meta)[0].values.length, 2);
  });
  it('rejects wrong aliases, stale values, extra names, side effects, repeated dependencies and ambiguous pairs', () => {
    for (const [changedPath, value] of [
      ['app/kind-list.js', "export const KINDS = ['hot', 'cold'];\n"],
      ['app/messages.js', "export const OTHER = Object.freeze(['hi']);\n"],
      ['app/messages.js', `${files.get('app/messages.js')}console.log(1);\n`],
      ['lib/kinds.rs', files.get('lib/kinds.rs').replace('hot', 'warm')],
      [
        'lib/kinds.rs',
        `${files.get('lib/kinds.rs')}pub(crate) const EXTRA: bool = true;\n`,
      ],
      [
        'lib/labels.rs',
        files.get('lib/labels.rs').replace('MESSAGES', 'OTHER'),
      ],
    ]) {
      const load = (file) => (file === changedPath ? value : files.get(file));
      assert.equal(forward(js, load), undefined);
      assert.equal(reverse(rs, load), undefined);
    }
    assert.equal(forward(js.replace('MESSAGES', 'KINDS')), undefined);
    assert.equal(reverse(rs.replace('MESSAGES', 'KINDS')), undefined);
    assert.equal(forward(js.replace('./messages.js', './other.js')), undefined);
    assert.equal(
      forward(
        js
          .replace('MESSAGES', 'KINDS')
          .replace('./messages.js', './kind-list.js')
      ),
      undefined
    );
    assert.equal(
      forward(
        js,
        undefined,
        new Map([...modules, ['app/other.js', 'lib/kinds.rs']])
      ),
      undefined
    );
    assert.throws(
      () => forward(js.replace('as labels', 'as kinds')),
      /Duplicate/u
    );
  });
});
