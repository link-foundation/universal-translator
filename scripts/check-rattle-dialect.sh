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
case "${1:-all}" in
    all|library|compiler) group=${1:-all} ;;
    *) echo "Expected all, library or compiler" >&2; exit 1 ;;
esac
patterns=()
if [[ $group != compiler ]]; then
    patterns+=(/rattle/tests/{dialect,programs}/ /rattle/library/ /rattle/examples/
        /rattle/third_party/{verus,nomicon}/tests/programs/
        /rattle/third_party/{rust,downcast-rs}/tests/dialect/
        /rattle/third_party/{embree,pbrt,libdeflate,zstd,image-webp,fdeflate,zlib,zlib-ng}/examples/)
fi
if [[ $group != library ]]; then
    patterns+=('/rattle/compiler/**/*.rt' '/rattle/compiler/**/*.rs'
        '/rattle/third_party/*/compiler/**/*.rt' '/rattle/third_party/*/compiler/**/*.rs')
fi
git -C "$source_dir" sparse-checkout set --no-cone "${patterns[@]}"
git -C "$source_dir" remote add origin "$repository.git"
git -C "$source_dir" fetch -q --filter=blob:none --depth=1 origin "$revision"
git -C "$source_dir" checkout -q --detach "$revision"
if [[ $group != compiler ]]; then
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/tests/dialect" --include-rs
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/library" --library --include-rs
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/examples" --examples --include-rs
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/tests/programs" --programs --include-rs
fi
if [[ $group != library ]]; then
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/compiler" --compiler --include-rs --pinned
fi
