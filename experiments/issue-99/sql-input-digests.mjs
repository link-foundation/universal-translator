// Refresh just the reviewed pages without keeping the full corpus in RAM.
// node experiments/issue-99/sql-input-digests.mjs [--write] 6683 7117 14165 20589
import assert from 'node:assert/strict';
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachSupplement,
  supplementFile,
} from '../../examples/rosetta/priority/supplemental.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
const args = process.argv.slice(2);
const pages = new Set(args.filter((arg) => arg !== '--write').map(Number));
assert(
  pages.size > 0 && [...pages].every((id) => profiles.sql.reviewed.includes(id))
);
const records = [];
const fixtures = new Map();
for await (const line of createInterface({
  input: createReadStream(controlledFile),
})) {
  const pageid = Number(/^\{"pageid":(\d+),/u.exec(line)?.[1]);
  if (pages.has(pageid)) {
    const {
      revision,
      sources: { python },
    } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    records.push(line);
    fixtures.set(pageid, { revision, sources: { python } });
  }
}
assert.equal(records.length, pages.size);
const rendered = attachSupplement(fixtures, records, [], undefined, pages);
const original = readFileSync(supplementFile, 'utf8');
let updated = original;
for (const line of rendered.trimEnd().split('\n')) {
  const pageid = Number(line.split('  ')[1]);
  assert(pages.has(pageid));
  const pattern = new RegExp(`^[0-9a-f]{64}  ${pageid}$`, 'mu');
  assert.match(original, pattern);
  updated = updated.replace(pattern, line);
}
if (args.includes('--write')) {
  writeFileSync(supplementFile, updated);
} else {
  assert(original === updated, 'Stale supplemental digests');
}
console.log('Reviewed SQL digests', ...pages);
