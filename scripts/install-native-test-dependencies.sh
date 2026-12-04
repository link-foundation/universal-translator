#!/usr/bin/env bash
# Install the locked runtime packages and materialize the grammar once.
set -euo pipefail

npm_options=(--omit=dev --ignore-scripts --no-audit --no-fund)
grammar_options=()
if [[ "${CI_INSTALL_VERBOSE:-0}" == 1 ]]; then
  npm_options+=(--loglevel=verbose --timing)
  grammar_options+=(--trace)
fi

npm ci "${npm_options[@]}"
node scripts/update-meta-grammar.mjs "${grammar_options[@]}"
