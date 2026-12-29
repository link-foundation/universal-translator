#!/usr/bin/env bash
# Run with scripts/with-rattle.sh on a machine with room for the logic checker.
set -euo pipefail
ulimit -c 0
ulimit -s 65536
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Only freestanding crates can be checked without a compiled core library.
# Translate every source file. Verify the result against the original AnTT proof.
for crate in block claims counter even limit metrics model pair relay score status identity; do
  source_dir="examples/rattle/$crate"
  node scripts/rattle-project.mjs translate "$source_dir" "$work/$crate"
  mode=check
  if [[ $crate == identity ]]; then
    mode=verify
  fi
  node scripts/rattle-project.mjs "$mode" "$work/$crate"
done
