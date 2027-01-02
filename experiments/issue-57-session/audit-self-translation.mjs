import { readFileSync } from 'node:fs';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { sourcePaths } from '../issue-32/module-paths.mjs';
import { auditSource } from './source-roundtrip.mjs';

const root = new URL('../../', import.meta.url);
const shard = process.argv[2] ?? '1/1';
if (!/^[1-9]\d*\/[1-9]\d*$/u.test(shard)) {
  throw new Error('Expected shard number/count');
}
const [number, count] = shard.split('/').map(Number);
const files = ['js/src', 'rust/src'].flatMap((dir) =>
  // The two JSON strings are chunks of one compiled Wasm dependency.
  // Its public entry points are exercised by rust-python.test.js.
  sourcePaths(root, /./u, dir).filter(
    (path) => !/^js\/src\/rust-python-[01]\.json$/u.test(path)
  )
);
if (number > count || count > files.length) {
  throw new Error('Invalid shard');
}
const translator = createGrammarTranslator();
const directory = process.argv[3];
const syntax = new Map();
if (directory) {
  const { loadGroups, prepareReplay } = await import('./replay-catalog.mjs');
  const languages = ['javascript', 'rust'];
  const groups = await loadGroups(directory, languages);
  for (const language of languages) {
    const descriptors = groups.get(language);
    if (!descriptors?.length) {
      throw new Error(`Missing grammar group for ${language}`);
    }
    syntax.set(
      language,
      prepareReplay(descriptors, undefined, { stepLimit: 1_000_000 })
    );
  }
}
const summary = {};
const results = {};
let blocked = false;
for (const [index, path] of files.entries()) {
  if (index % count !== number - 1) {
    continue;
  }
  const source = readFileSync(new URL(path, root), 'utf8');
  const row = auditSource(path, source, translator);
  const parse = syntax.get(row.from);
  if (parse) {
    row.syntax = parse(source, row.sourceToken);
    blocked ||= Object.keys(row.syntax.rejected).length > 0;
  }
  console.log(JSON.stringify(row));
  const totals = (summary[row.from] ??= {});
  const counts = (results[row.from] ??= { roundtrip: 0, blocked: 0 });
  counts[row.status]++;
  const key = row.stage ?? row.profile;
  totals[key] = (totals[key] ?? 0) + 1;
  blocked ||= row.status === 'blocked';
}
console.error(JSON.stringify({ shard, results, summary }));
if (blocked) {
  process.exitCode = 1;
}
