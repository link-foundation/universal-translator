// Reproduce the compact table from the pinned Unicode Character Database.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const source = 'https://www.unicode.org/Public/16.0.0/ucd/CaseFolding.txt';
const sha256 =
  '6f1f9c588eb4a5c718d9e8f93b782685e5c7fec872cf05e8e6878053599e09bb';
const bytes = await readFile(
  process.argv[2] ?? '.cache/CaseFolding-16.0.0.txt'
);
if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
  throw new Error('Review the pinned Unicode case-folding data');
}
const groups = new Map();
for (const line of bytes.toString('utf8').split('\n')) {
  const [from, status, to] = line
    .split('#')[0]
    .split(';')
    .map((s) => s.trim());
  if (!['C', 'S'].includes(status)) {
    continue;
  }
  if (!/^[\dA-F]+$/u.test(to)) {
    throw new Error('Expected a simple scalar mapping');
  }
  const left = Number.parseInt(from, 16);
  const right = Number.parseInt(to, 16);
  const group = new Set([
    left,
    right,
    ...(groups.get(left) ?? []),
    ...(groups.get(right) ?? []),
  ]);
  for (const point of group) {
    groups.set(point, group);
  }
}
const table = [...new Set(groups.values())]
  .map((group) => [...group].sort((a, b) => a - b))
  .sort((a, b) => a[0] - b[0])
  .map((group) => String.fromCodePoint(...group));
await writeFile(
  new URL('../../data/unicode-simple-folding.json', import.meta.url),
  `${JSON.stringify({ unicodeVersion: '16.0.0', source, sha256, license: 'Unicode-3.0', licenseFile: 'UNICODE-LICENSE.txt', copyright: 'Copyright © 2024 Unicode, Inc.', groups: table }, null, 2)}\n`
);
console.log(
  `Wrote ${table.length} equivalence groups covering ${groups.size} scalars`
);
