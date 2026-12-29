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

# The Rust dialect relies on core for checked arithmetic. Build the same
# interface as //library/core once. These panic fixtures must never be run.
compiler=("${RATTLE:-rattle}")
if [[ -n ${RATTLE_QEMU:-} ]]; then
  compiler=("$RATTLE_QEMU" -s 67108864 -cpu max "${compiler[@]}")
fi
"${compiler[@]}" interface --crate-name core --library-crates core --threads 1 \
  --output "$work/core.interface" "$RATTLE_LIBRARY/core/src/lib.rt"
for name in add divide divide_by_literal from_macro generic index index_by_path index_mut_by_path late_poll multiply range remainder shift signed_add signed_subtract subtract wide_shift wide_shift_back word_shift; do
  mkdir -p "$work/$name/src"
  node bin/universal-translator.js translate rattle rattle \
    "$RATTLE_LIBRARY/../tests/dialect/panics/$name.rt" --all-or-nothing >"$work/$name/src/main.rt"
  node scripts/rattle-project.mjs check "$work/$name" --interface "$work/core.interface"
done
