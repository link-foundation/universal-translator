#!/usr/bin/env bash
# Exercise the same TypeScript source with both translators and real compilers.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT

fetch_compiler() {
  local name=$1 url=$2 digest=$3
  shift 3
  local archive="$root/$name.tar.gz"
  curl --fail --location --silent --show-error --retry 3 --retry-all-errors "$url" -o "$archive"
  printf '%s  %s\n' "$digest" "$archive" | sha256sum --check
  mkdir "$root/$name"
  tar -xzf "$archive" -C "$root/$name" "$@"
  export PATH="$root/$name:$PATH"
}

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
env -u UT_RUST bun experiments/issue-89/regex-compiled.mjs kova blood
bun experiments/issue-89/regex-compiled.mjs kova blood
bun experiments/issue-89/blood-recipes.mjs --native
