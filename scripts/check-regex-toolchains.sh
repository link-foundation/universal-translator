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
# Rattle's release includes the compiler but ships its standard library
# separately in the matching source tree.
revision=b49407d26f132d3c2dc5433d9f2c59a73d01c19c
if ! command -v rattle >/dev/null; then
  fetch_compiler rattle \
    https://github.com/ever-guild/rattle/releases/download/1.0.0-alpha.2/rattle-linux-x86_64.tar.gz \
    e84624f1c7c96c7ae5a88005d7ac1bafe347cfb222509585bbe29c629bef814c \
    rattle REVISION
  test "$(cat "$root/rattle/REVISION")" = "$revision"
fi
if [[ -z ${RATTLE_LIBRARY:-} ]]; then
  source_dir="$root/rattle-source"
  git init -q "$source_dir"
  git -C "$source_dir" sparse-checkout set rattle/library
  git -C "$source_dir" remote add origin https://github.com/ever-guild/rattle.git
  git -C "$source_dir" fetch -q --filter=blob:none --depth=1 origin "$revision"
  git -C "$source_dir" checkout -q --detach "$revision"
  export RATTLE_LIBRARY="$source_dir/rattle/library"
fi
status=0
bash scripts/check-native-examples.sh regex-compiled || status=1
env -u UT_RUST bun experiments/issue-89/regex-compiled.mjs kova blood rattle || status=1
bun experiments/issue-89/regex-compiled.mjs kova blood rattle || status=1
bun experiments/issue-89/blood-recipes.mjs --native || status=1
for profile in blood kova rattle; do
  env -u UT_RUST bun experiments/issue-89/path-recipes.mjs "$profile" --native || status=1
  bun experiments/issue-89/path-recipes.mjs "$profile" --native || status=1
done
exit "$status"
