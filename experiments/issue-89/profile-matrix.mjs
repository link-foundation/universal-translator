import { readFileSync } from 'node:fs';
import { createTranslator, scalarLanguageIds } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
import { referencePrograms } from '../../examples/programs/native-programs.mjs';

const t = createTranslator();
const programs = [
  ...referencePrograms().map(({ task, language, path }) => ({
    task,
    language,
    source: readFileSync(path, 'utf8'),
  })),
  ...[
    [
      'branch',
      'if (1 < 2) { console.log("yes"); } else { console.log("no"); }',
    ],
    [
      'nested',
      'let x = 0; while (x < 5) { if (x === 2) { console.log(x); } x = x + 1; }',
    ],
    [
      'return',
      'function f(x) { if (x < 1) { return 0; } else { return 1; } } console.log(f(2));',
    ],
    ['array', 'let nums = [1, 2]; console.log(nums[0]);'],
    ['float', 'console.log(3.25);'],
    ['binding', 'let x = 42; console.log(x);'],
  ].map(([task, source]) => ({ task, source, language: 'javascript' })),
];
const columns = process.argv.slice(2);
const ids = columns.length ? columns : scalarLanguageIds;
console.log(['task', ...ids].join('\t'));
for (const { task, source, language } of programs) {
  const meta = t.toMeta(source, language);
  console.log(
    [
      task,
      ...ids.map((id) => {
        try {
          const code = t.fromMeta(meta, id, { from: language });
          const diff = meaningDifference(meta, t.toMeta(code, id));
          if (diff && process.env.TRACE) {
            console.error({ task, id, diff, code });
          }
          return diff ? 'diff' : 'pass';
        } catch (error) {
          if (process.env.TRACE) {
            console.error(task, id, error.message);
          }
          return /does not support (\S+):/u.exec(error.message)?.[1] ?? 'error';
        }
      }),
    ].join('\t')
  );
}
