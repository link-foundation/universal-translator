#!/usr/bin/env bash
# Run with scripts/with-rattle.sh on a machine with room for the logic checker.
set -euo pipefail
ulimit -c 0
ulimit -s 65536
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Only freestanding libraries can be checked without a compiled core library.
# Replace just the source. Verify the result against the original AnTT proof.
for crate in block claims counter even limit model score identity; do
  source_dir="examples/rattle/$crate"
  cp -R "$source_dir" "$work/$crate"
  node bin/universal-translator.js translate rattle rattle "$source_dir/src/lib.rt" \
    --all-or-nothing >"$work/$crate/src/lib.rt"
  mode=check
  if [[ $crate == identity ]]; then
    mode=verify
  fi
  node scripts/rattle-project.mjs "$mode" "$work/$crate"
done
