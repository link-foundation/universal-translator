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
  sourcePaths(root, /./u, dir)
);
if (number > count || count > files.length) {
  throw new Error('Invalid shard');
}
const translator = createGrammarTranslator();
const summary = {};
let blocked = false;
for (const [index, path] of files.entries()) {
  if (index % count !== number - 1) {
    continue;
  }
  const row = auditSource(
    path,
    readFileSync(new URL(path, root), 'utf8'),
    translator
  );
  console.log(JSON.stringify(row));
  const totals = (summary[row.from] ??= {});
  const key = row.stage ?? row.profile;
  totals[key] = (totals[key] ?? 0) + 1;
  blocked ||= row.status === 'blocked';
}
console.error(JSON.stringify({ shard, summary }));
if (blocked) {
  process.exitCode = 1;
}
