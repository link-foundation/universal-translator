#!/usr/bin/env bash
# Run a command with the pinned Linux compilers, or source this file
# from the regex driver to share the tools across multiple commands.
set -euo pipefail
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT

# shellcheck source=/dev/null
source scripts/fetch-compiler.sh

# The hosted readback runner uses Linux x86-64. Local runs can use the
# same releases from PATH, including their native ARM64 packages.
if ! command -v kova >/dev/null; then
  fetch_compiler kova \
    https://github.com/kovalang-org/kova/releases/download/v0.3.1/kova-linux-x86_64.tar.gz \
    6c6460e8d416ff32346eb1fe9d3af710deddbc7452307764edbd103a412cd146 \
    --strip-components=1
fi
if ! command -v blood >/dev/null; then
  fetch_compiler blood \
    https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz \
    0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84 \
    blood std-store
fi
# shellcheck source=/dev/null
source scripts/with-rattle.sh

# Use the compiler whose package database contains the installed Agda,
# network and random libraries, even when another GHC is first on PATH.
if [[ $(command -v agda) == /usr/bin/agda && -x /usr/bin/ghc ]]; then
  export AGDA_GHC="${AGDA_GHC:-/usr/bin/ghc}"
fi

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  "$@"
fi
