#!/usr/bin/env bash
set -euo pipefail

# Schedule expensive files first using measured durations from the case study.
# Reuse each worker’s module cache as in the original serial runner.
workers=(--parallel=2 --no-isolate --timings=scripts/bun-test-timings.json)
if [[ "${COLLECT_COVERAGE:-false}" == true ]]; then
  coverage_dir="$(mktemp -d)"
  trap 'rm -rf "$coverage_dir"' EXIT
  bun test --timeout 30000 "${workers[@]}" --coverage --coverage-reporter=lcov --coverage-dir="$coverage_dir"
  bun scripts/check-bun-coverage.mjs "$coverage_dir/lcov.info"
else
  bun test --timeout 30000 "${workers[@]}"
fi
