#!/usr/bin/env node
// Compare compile-time fixture paths against Cargo's actual package list.
// Run after cargo has populated the local dependency index. No build needed.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';

const listing = execFileSync(
  'cargo',
  ['package', '--list', '--allow-dirty', '--locked', '--offline'],
  { encoding: 'utf8' }
);
const files = new Set(listing.trimEnd().split(/\r?\n/u));
// This crate stores integration tests outside Cargo's default tests directory.
// Packaging the source file does not by itself make cargo test execute it.
const { packages } = JSON.parse(
  execFileSync(
    'cargo',
    ['metadata', '--no-deps', '--format-version', '1', '--offline', '--locked'],
    { encoding: 'utf8' }
  )
);
const targets = new Set(
  packages.flatMap(({ targets: entries }) =>
    entries
      .filter(({ kind }) => kind.includes('test'))
      .map(({ src_path: path }) => path)
  )
);
const unregistered = [];
const fixtures = new Set();
const included = /\binclude_(?:bytes|str)!\(\s*"([^"]+)"\s*,?\s*\)/gu;
for (const path of files) {
  if (!path.startsWith('rust/tests/') || !path.endsWith('.rs')) {
    continue;
  }
  const source = readFileSync(path, 'utf8');
  if (/^rust\/tests\/[^/]+\.rs$/u.test(path) && !targets.has(resolve(path))) {
    unregistered.push(path);
  }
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

if (unregistered.length) {
  console.error('Register these integration tests in Cargo.toml');
  console.error(unregistered.sort().join('\n'));
  process.exitCode = 1;
}
