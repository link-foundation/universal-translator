// Refresh just the selected integer contracts without loading all fixtures.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import {
  attachSupplement,
  supplementFile,
} from '../../examples/rosetta/priority/supplemental.mjs';

const args = process.argv.slice(2);
const ids = new Set(args.filter((x) => x !== '--write').map(Number));
const fixtures = new Map();
for (const { pageid } of tasks) {
  if (ids.has(pageid)) {
    fixtures.set(
      pageid,
      JSON.parse(readFileSync(`examples/rosetta/${pageid}.json`, 'utf8'))
    );
  }
}
assert(ids.size && fixtures.size === ids.size);
const rendered = attachSupplement(fixtures, [], tasks, undefined, ids);
const original = readFileSync(supplementFile, 'utf8');
let updated = original;
for (const line of rendered.trimEnd().split('\n').reverse()) {
  const pageid = Number(line.split('  ')[1]);
  const index = tasks.findIndex((t) => t.pageid === pageid);
  const next = tasks[index + 1]?.pageid ?? 1172;
  updated = updated.replace(
    new RegExp(`^[0-9a-f]{64}  ${pageid}\\n`, 'mu'),
    ''
  );
  const before = new RegExp(`^[0-9a-f]{64}  ${next}$`, 'mu');
  assert.match(updated, before);
  updated = updated.replace(before, `${line}\n$&`);
}
if (args.includes('--write')) {
  writeFileSync(supplementFile, updated);
} else {
  assert(updated === original, 'Stale integer input digests');
}
console.log('Checked supplemental inputs for', ...ids);
