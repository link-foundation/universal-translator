import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createGrammarWorkspace, grammarEngine } from '../../js/src/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const root = new URL('../../', import.meta.url);
const load = (source) =>
  import(
    `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
  );
const baselineSource = execFileSync(
  'git',
  [
    'show',
    '1b8763bbd46b37de2b5de19971990dcf1c6e7b8c:js/src/grammar/workspace.js',
  ],
  { encoding: 'utf8' }
);
const baseline = await load(
  baselineSource.replaceAll(
    /from '(\.\/[^']+)'/gu,
    (_, path) =>
      `from '${new URL(path, new URL('js/src/grammar/', root)).href}'`
  )
);
const raw = await readFile(
  new URL(
    // The pinned, unpatched upstream source is reproduction input.
    // eslint-disable-next-line local/no-changelog-comments
    'docs/case-studies/issue-57/data/2026-12-05-continuation/tree-sitter-native.js',
    root
  ),
  'utf8'
);
const upstream = await load(
  raw.replaceAll(
    /from '(\.\.?\/[^']+)'/gu,
    (_, path) =>
      `from '${new URL(path, new URL('vendor/meta-language-grammar/src/grammar-importers/', root)).href}'`
  )
);
const fixture = await readFile(
  new URL('data/grammar-links.lino', root),
  'utf8'
);
const descriptor = {
  id: 'toy',
  language: 'toy',
  format: 'links',
  source: fixture,
};
const grammar = {
  name: 'case_fold',
  rules: { start: { type: 'PATTERN', value: 'ß', flags: 'i' } },
};
const singleton = {
  name: 'singleton',
  precedences: [[{ type: 'STRING', value: 'only' }]],
  rules: { start: { type: 'STRING', value: 'x' } },
};
const observe = (action) => {
  try {
    return action();
  } catch (error) {
    return { error: error.message };
  }
};
const before = {
  workspace: observe(() =>
    baseline.createGrammarWorkspace().import(descriptor)
  ),
  caseFold: observe(() =>
    grammarEngine.parseGrammarLinks(
      upstream.renderTreeSitterNative(upstream.importTreeSitterNative(grammar))
    )
  ),
  precedence: observe(() =>
    grammarEngine.parseGrammarLinks(
      upstream.renderTreeSitterNative(
        upstream.importTreeSitterNative(singleton)
      )
    )
  ),
};
const workspace = createGrammarWorkspace();
workspace.import(descriptor);
const native = importTreeSitterNative(grammar);
const after = {
  workspace: workspace.parse('hello мир', { sourceId: 'toy' }).ok,
  caseFold: {
    report: native.report,
    valid: Boolean(
      grammarEngine.parseGrammarLinks(renderTreeSitterNative(native))
    ),
  },
  precedence: Boolean(
    grammarEngine.parseGrammarLinks(
      renderTreeSitterNative(importTreeSitterNative(singleton))
    )
  ),
};
console.log(
  JSON.stringify(
    { baseline: '1b8763bbd46b37de2b5de19971990dcf1c6e7b8c', before, after },
    null,
    2
  )
);
if (
  !before.workspace.error ||
  !before.caseFold.error ||
  !before.precedence.error ||
  !after.workspace ||
  !after.caseFold.valid ||
  !after.precedence ||
  !native.report.unsupported.length
) {
  process.exitCode = 1;
}
