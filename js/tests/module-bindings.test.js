import { readFileSync } from 'node:fs';
import { parseLinks } from '../src/meta/links.js';
import { readLayouts } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import {
  linkModules,
  bindingLinks,
} from '../../experiments/issue-57-session/module-bindings.mjs';
import { sourcePaths } from '../../experiments/issue-32/module-paths.mjs';

function graph(files, entries = ['entry.js']) {
  return linkModules(entries, (path) => {
    assert.ok(Object.hasOwn(files, path), `Missing ${path}`);
    return files[path];
  });
}

describe('static module binding resolution', () => {
  it('distinguishes a live alias from the snapshot of a default expression', () => {
    const files = {
      'entry.js':
        "export { alias as forwarded, snapshot } from './middle.js'; export * as all from './other.js';",
      'middle.js':
        "export { value as alias } from './other.js'; import current from './other.js'; export { current as snapshot };",
      'other.js': 'export let value = 2; export default value; value = 4;',
    };
    const plan = graph(files);
    const entries = plan.get('entry.js').exports;
    assert.deepEqual(entries.get('forwarded'), {
      path: 'other.js',
      name: 'value',
      external: false,
    });
    assert.equal(entries.get('snapshot').name, '*default*');
    assert.equal(entries.get('all').name, null);
    assert.match(
      bindingLinks(plan),
      /module-reexport forwarded other.js value local/u
    );
  });

  it('separates default declarations and parenthesized expressions', () => {
    const plan = graph({
      'entry.js':
        "export { default as fn } from './fn.js'; export { default as expr } from './expr.js';",
      'fn.js': 'export default function f() {}',
      'expr.js': 'export default (function f() {});',
    });
    const row = plan.get('entry.js');
    assert.equal(row.exports.get('fn').name, 'f');
    assert.equal(row.exports.get('expr').name, '*default*');
    assert.throws(
      () => graph({ 'entry.js': "import 'entry.js';" }),
      /disambiguate/u
    );
  });

  it('resolves cyclic star exports and diamonds but excludes defaults and conflicting names', () => {
    const files = {
      'entry.js': "export * from './a.js'; export * from './b.js';",
      'a.js': "export const both = 1; export * from './extra.js';",
      'b.js': "export const both = 2; export * from './extra.js';",
      'extra.js':
        "export * from './entry.js'; export const shared = true; export default 2;",
    };
    const entry = graph(files).get('entry.js');
    assert.deepEqual(entry.ambiguous, ['both']);
    assert.deepEqual([...entry.exports.keys()], ['shared']);
    assert.equal(entry.exports.get('shared').path, 'extra.js');
    files['use.js'] = "import { both } from './entry.js';";
    assert.throws(() => graph(files, ['use.js']), /ambiguous export both/u);
    files['entry.js'] += "export { both } from './b.js';";
    assert.equal(
      graph(files, ['use.js']).get('use.js').imports.get('both').path,
      'b.js'
    );
  });

  it('fails closed on unresolved names, bare cycles, unsupported paths and missing asset attributes', () => {
    for (const [source, error] of [
      ["export { v } from './entry.js';", /unresolved export v/u],
      ["import { a } from './empty.js';", /unresolved export a/u],
      [
        "import { default as v } from './empty.js';",
        /unresolved export default/u,
      ],
      ["import '../outside.js';", /Unsupported module/u],
      ["import './value.json';", /attributes/u],
      ["import './empty.js' with { type: 'json' };", /attributes/u],
      ["export * from 'package';", /external star export/u],
    ]) {
      assert.throws(() => graph({ 'entry.js': source, 'empty.js': '' }), error);
    }
  });

  it('tracks asset names, evaluation order, destructuring and host obligations without evaluation', () => {
    const plan = graph({
      'entry.js':
        "import './effect.js'; export { default as value } from './data.json' with { type: 'json' }; export { readFile as read } from 'node:fs'; export const { a: [first,, ...rest] } = neverRun();",
      'effect.js': "throw Error('must not evaluate');",
      'data.json': '42',
    });
    const row = plan.get('entry.js');
    assert.deepEqual(
      row.requests.map(({ target }) => target),
      ['effect.js', 'data.json', 'node:fs']
    );
    assert.deepEqual(
      [...row.exports.keys()],
      ['value', 'read', 'first', 'rest']
    );
    assert.equal(row.exports.get('value').path, 'data.json');
    assert.equal(row.exports.get('read').external, true);
    assert.match(bindingLinks(plan), /module-asset-import/u);
  });

  it('links every engine entry and agrees with real public namespaces', async () => {
    const root = new URL('../../', import.meta.url);
    const entries = sourcePaths(root, /\.m?js$/u, 'js/src');
    const plan = linkModules(entries);
    // Load the public entry point first to initialize circular imports.
    await import('../src/index.js');
    for (const path of entries) {
      const loaded = await import(new URL(path, root).href);
      assert.deepEqual(
        [...plan.get(path).exports.keys()].sort(),
        Object.keys(loaded).sort()
      );
    }
    const names = plan.get('js/src/meta/questions.js').exports;
    assert.deepEqual(names.get('questionAspects'), {
      path: 'js/src/meta/question-aspects.js',
      name: 'ASPECTS',
      external: false,
    });
    assert.ok(bindingLinks(plan).includes('module-reexport questionAspects'));
  });
});

it('preserves every line and capture tuple when language variants are references', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/text-functions.lino',
      import.meta.url
    ),
    'utf8'
  );
  const previous = source.replace(/^ {4}(javascript|rust)$/gmu, '    $1:');
  assert.notEqual(source, previous);
  assert.deepEqual(readLayouts(source), parseLinks(previous));
  for (const section of parseLinks(source)) {
    for (const rule of section.values) {
      assert.deepEqual(
        rule.values.map((link) => link.id),
        [null, null]
      );
      assert.deepEqual(
        rule.values.map((link) => link.values[0].id),
        ['javascript', 'rust']
      );
    }
  }
});

it('serializes multiple modules and repeated exports without declaring field IDs', () => {
  const modules = graph({
    'entry.js': "export * from './second.js';",
    'second.js': 'export const a = 1, b = 2;',
  });
  const document = bindingLinks(modules);
  const [root] = parseLinks(document);
  assert.equal(root.id, 'module-graph');
  assert.equal(root.values.length, 2);
  for (const row of root.values) {
    assert.equal(row.id, null);
    assert.equal(row.values[0].id, 'module');
    for (const field of row.values.slice(1)) {
      assert.equal(field.id, null);
    }
  }
});
