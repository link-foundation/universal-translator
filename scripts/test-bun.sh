#!/usr/bin/env bash
set -euo pipefail

if [[ "${COLLECT_COVERAGE:-false}" == true ]]; then
  coverage_dir="$(mktemp -d)"
  trap 'rm -rf "$coverage_dir"' EXIT
  bun test --timeout 30000 --coverage --coverage-reporter=lcov --coverage-dir="$coverage_dir"
  bun scripts/check-bun-coverage.mjs "$coverage_dir/lcov.info"
else
  bun test --timeout 30000
fi
