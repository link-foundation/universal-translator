#!/usr/bin/env bash
# Reproduce Bun's line and function coverage for a conditional with one arm used.
set -euo pipefail

workdir="$(mktemp -d)"
trap 'rm -rf "$workdir"' EXIT
cd "$workdir"

cat > branch.js <<'JS'
export function label(enabled) {
  return enabled ? 'enabled' : 'disabled';
}
JS
cat > branch.test.js <<'JS'
import { expect, test } from 'bun:test';
import { label } from './branch.js';
test('labels an enabled value', () => expect(label(true)).toBe('enabled'));
JS

bun test --coverage --coverage-reporter=lcov
cat coverage/lcov.info
