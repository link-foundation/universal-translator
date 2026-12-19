// Compare every scanner sample, including rejections, with the old grammar.
// Run against two catalog imports on either side of a grammar change.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGrammarWorkspace } from '../../js/src/grammar/index.js';
import ecma from '../../data/grammars/javascript/scanner-samples.json' with { type: 'json' };
import rust from '../../data/grammars/rust/scanner-samples.json' with { type: 'json' };

const folders = process.argv.slice(2);
assert.equal(
  folders.length,
  2,
  'Expected previous and current catalog directories'
);
const limits = {
  stepLimit: 800_000,
  maxDepth: 128,
  memoryLimit: 60_000,
  memoLimit: 35_000,
};
for (const language of ['javascript', 'typescript', 'rust']) {
  const cases =
    language === 'rust'
      ? [
          ...rust,
          {
            feature: 'primitive alias',
            source: 'fn main(){ let flag: bool = true; let value = i32::MAX; }',
          },
          {
            feature: 'primitive name prefixes',
            source: 'fn main(){ let bool2 = u128::MAX; let str_len = 2; }',
          },
        ]
      : [
          ...ecma,
          {
            feature: 'contextual alias',
            source: 'const get = (set) => set; const f = async () => get(1);',
          },
          {
            feature: 'operator precedence and longest match',
            source:
              'const getter = a + b * c - d % e / f >>> g !== h && i <= j;',
          },
          {
            feature: 'shift and equality',
            source: 'const typed = a << b >> c === d || e != f && g >= h;',
          },
          { feature: 'missing operand', source: 'const value = a >>> ;' },
        ];
  for (const id of [language, `native-${language}`]) {
    const versions = folders.map((directory) => {
      const workspace = createGrammarWorkspace();
      const source = readFileSync(
        join(directory, id, 'executable.lino'),
        'utf8'
      );
      workspace.import({ id, language, format: 'links', source });
      return (text) => workspace.parse(text, { sourceId: id, limits });
    });
    let count = 0;
    for (const { feature, source, hashes = 0, language: only } of cases) {
      if (
        only &&
        only !== language &&
        !(language === 'javascript' && only === 'jsx')
      ) {
        continue;
      }
      const text =
        language === 'rust'
          ? source.replaceAll('@', '#'.repeat(hashes))
          : source;
      const [before, after] = versions.map((parse) => parse(text));
      assert.equal(after.ok, before.ok, feature);
      assert.deepEqual(after.tree, before.tree, feature);
      count++;
    }
    console.log(JSON.stringify({ id, count }));
  }
}
