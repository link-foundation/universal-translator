// Refresh deliberately after reviewing both ports and their shared tests.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { fingerprint, inspectSync } from '../bin/sync.js';
import { buildInventory, trees } from './parity/inventory.mjs';

const root = new URL('../', import.meta.url);
const modules = buildInventory(root);
const outputs = new Map();
const inventory = [];
for (let start = 0; start < modules.length; start += 1000) {
  const path = `data/parity/inventory-${start / 1000 + 1}.jsonl`;
  const source = `${modules
    .slice(start, start + 1000)
    .map((entry) => JSON.stringify(entry))
    .join('\n')}\n`;
  outputs.set(path, source);
  inventory.push({ path, sha256: fingerprint(source) });
}
const manifest = {
  version: 1,
  engines: ['javascript', 'rust'],
  trees,
  inventory,
};
outputs.set(
  'parity.json',
  await format(JSON.stringify(manifest), { parser: 'json' })
);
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
  (name) => name.endsWith('.jsonl') && !outputs.has(`data/parity/${name}`)
);
if (obsolete.length) {
  throw new Error(`Remove obsolete inventory shards: ${obsolete.join(', ')}`);
}
const report = inspectSync(fileURLToPath(root), manifest);
if (!report.clean) {
  throw new Error(JSON.stringify(report.drift));
}
console.log(
  `${check ? 'Checked' : 'Wrote'} ${modules.length} parity entries (${report.gaps.length} known engine gaps)`
);
