#!/usr/bin/env node
// Compare compile-time fixture paths against Cargo's actual package list.
// Run after cargo has populated the local dependency index. No build needed.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const listing = execFileSync(
  'cargo',
  ['package', '--list', '--allow-dirty', '--locked', '--offline'],
  { encoding: 'utf8' }
);
const files = new Set(listing.trimEnd().split(/\r?\n/u));
const fixtures = new Set();
const included = /\binclude_(?:bytes|str)!\(\s*"([^"]+)"\s*,?\s*\)/gu;
for (const path of files) {
  if (!path.startsWith('rust/tests/') || !path.endsWith('.rs')) {
    continue;
  }
  const source = readFileSync(path, 'utf8');
  for (const [, name] of source.matchAll(included)) {
    fixtures.add(posix.join(posix.dirname(path), name));
  }
}
const missing = [...fixtures].filter((path) => !files.has(path)).sort();
if (!fixtures.size || missing.length) {
  console.error(
    `Cargo omits ${missing.length} of ${fixtures.size} test fixtures`
  );
  console.error(missing.join('\n'));
  process.exitCode = 1;
} else {
  console.log(
    `Cargo includes all ${fixtures.size} statically referenced test fixtures`
  );
}
