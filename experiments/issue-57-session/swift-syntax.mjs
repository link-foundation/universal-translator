#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import samples from '../../data/grammars/swift/scanner-samples.json' with { type: 'json' };

// Run only the Swift parser, without type checking, compilation or execution.
function check(name, input, ok) {
  const { status, stderr, error } = spawnSync(
    'swift-frontend',
    ['-parse', '-'],
    {
      input,
      encoding: 'utf8',
    }
  );
  if (error) {
    throw error;
  }
  if (status !== (ok ? 0 : 1)) {
    console.error(name, status, stderr.slice(0, 400));
    process.exitCode = 1;
  }
  console.log(name, status);
}
for (const { feature, source, ok } of samples) {
  check(feature, source, ok);
}
const directory = new URL('../../examples/rosetta/', import.meta.url);
for (const name of readdirSync(directory).sort()) {
  if (/^\d+\.json$/u.test(name)) {
    const { sources } = JSON.parse(readFileSync(new URL(name, directory)));
    if (typeof sources?.swift === 'string') {
      check(name, sources.swift, true);
    }
  }
}
