// Run from the repository root, passing a commit before the parity migration.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { formatManifest, parseManifest, parseShard } from '../../bin/parity.js';
import { shardInventory } from '../../scripts/parity/shards.mjs';
import { fingerprint } from '../../bin/sync.js';

const ref = process.argv[2] ?? 'origin/main';
const original = (path) =>
  execFileSync('git', ['show', `${ref}:${path}`], {
    encoding: 'utf8',
    maxBuffer: 10_000_000,
  });
const named = execFileSync(
  'git',
  ['ls-tree', '--name-only', ref, 'parity.lino'],
  { encoding: 'utf8' }
).trim();
const manifest = named
  ? parseManifest(original(named))
  : JSON.parse(original('parity.json'));
assert.deepEqual(parseManifest(formatManifest(manifest)), manifest);
const modules = manifest.inventory.flatMap(({ path, sha256 }) => {
  const source = original(path);
  assert.equal(fingerprint(source), sha256);
  if (path.endsWith('.lino')) {
    return parseShard(source);
  }
  return source
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
});
const shards = shardInventory(modules);
const converted = [...shards.values()].flatMap((source) => parseShard(source));
assert.deepEqual(converted, modules);
console.log(
  `Round-tripped all ${converted.length} modules in ${shards.size} shards from ${ref}`
);
