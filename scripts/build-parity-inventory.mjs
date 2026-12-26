// Refresh deliberately after reviewing both ports and their shared tests.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatManifest, parseManifest } from '../bin/parity.js';
import { isShard, shardInventory } from './parity/shards.mjs';
import { fingerprint, inspectSync } from '../bin/sync.js';
import { buildInventory, trees } from './parity/inventory.mjs';

const root = new URL('../', import.meta.url);
const modules = buildInventory(root);
const outputs = shardInventory(modules);
const inventory = [...outputs].map(([path, source]) => ({
  path,
  sha256: fingerprint(source),
}));
const manifest = {
  version: 1,
  engines: ['javascript', 'rust'],
  trees,
  inventory,
};
outputs.set('parity.lino', formatManifest(manifest));
const check = process.argv.includes('--check');
if (process.argv.slice(2).some((arg) => arg !== '--check')) {
  throw new Error('Usage: node scripts/build-parity-inventory.mjs [--check]');
}
if (!check) {
  mkdirSync(new URL('data/parity/', root), { recursive: true });
}
for (const [path, source] of outputs) {
  const url = new URL(path, root);
  if (check) {
    if (!existsSync(url) || readFileSync(url, 'utf8') !== source) {
      throw new Error(
        `${path} is stale; review changes, run shared tests, then node scripts/build-parity-inventory.mjs`
      );
    }
  } else {
    writeFileSync(url, source);
  }
}
const obsolete = readdirSync(new URL('data/parity/', root)).filter(
  (name) =>
    (name.endsWith('.jsonl') || isShard(`data/parity/${name}`)) &&
    !outputs.has(`data/parity/${name}`)
);
if (obsolete.length) {
  throw new Error(`Remove obsolete inventory shards: ${obsolete.join(', ')}`);
}
const saved = parseManifest(readFileSync(new URL('parity.lino', root), 'utf8'));
const report = inspectSync(fileURLToPath(root), saved);
if (!report.clean) {
  throw new Error(JSON.stringify(report.drift));
}
console.log(
  `${check ? 'Checked' : 'Wrote'} ${modules.length} parity entries (${report.gaps.length} known engine gaps)`
);
