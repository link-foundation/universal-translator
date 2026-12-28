#!/usr/bin/env bash
set -euo pipefail

# Schedule expensive files first using measured durations from the case study.
# Reuse each worker’s module cache as in the original serial runner.
workers=(--parallel=4 --no-isolate --timings=scripts/bun-test-timings.json)
# Keep the coverage denominator global on ready-for-review and release runs.
partition="${BUN_TEST_PARTITION:-1/1}"
if [[ "${COLLECT_COVERAGE:-false}" == true ]]; then
  if [[ "$partition" != 1/1 ]]; then
    echo 'Bun coverage requires the entire suite.' >&2
    exit 1
  fi
  coverage_dir="$(mktemp -d)"
  trap 'rm -rf "$coverage_dir"' EXIT
  bun test --timeout 30000 "${workers[@]}" --coverage --coverage-reporter=lcov --coverage-dir="$coverage_dir"
  bun scripts/check-bun-coverage.mjs "$coverage_dir/lcov.info"
else
  workers+=("--shard=$partition")
  bun test --timeout 30000 "${workers[@]}"
fi
