#!/usr/bin/env bash
# This check translates source text only. No upstream build or program runs.
set -euo pipefail
: "${UT_RUST:?Expected the tested Rust executable}"
manifest=data/grammars/scalar/keyword-sources.json
revision=$(jq -er '.rattle.revision' "$manifest")
repository=$(jq -er '.rattle.repository' "$manifest")
source_dir=$(mktemp -d)
trap 'rm -rf "$source_dir"' EXIT
git init -q "$source_dir"
git -C "$source_dir" sparse-checkout set rattle/tests/{dialect,programs} rattle/library rattle/examples \
    rattle/compiler/syntax rattle/third_party/{rust,rust-analyzer}/compiler/syntax \
    rattle/third_party/{verus,nomicon}/tests/programs \
    rattle/third_party/{rust,downcast-rs}/tests/dialect \
    rattle/third_party/{embree,pbrt,libdeflate,zstd,image-webp,fdeflate,zlib,zlib-ng}/examples
git -C "$source_dir" remote add origin "$repository.git"
git -C "$source_dir" fetch -q --filter=blob:none --depth=1 origin "$revision"
git -C "$source_dir" checkout -q --detach "$revision"
bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/tests/dialect" --include-rs
bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/library" --library --include-rs
bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/examples" --examples --include-rs
bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/tests/programs" --programs --include-rs
bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/compiler/syntax" --syntax --include-rs
