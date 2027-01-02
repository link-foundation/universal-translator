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
    patterns+=(/rattle/tests/{arrays,alignment,buffer_lists,library,runner,ffi,first_programs,language}/
        /rattle/tests/{config,deep,errors,expansion,files,generate,main,outside,panic,random,rules,unproved}/
        /rattle/third_party/{rust,rust-blog}/tests/language/
        /rattle/third_party/rust/tests/errors/
        /rattle/third_party/comprehensive-rust/tests/first_programs/
        /rattle/third_party/{http,rust-book}/tests/library/
        /rattle/tests/{dialect,programs,prover}/ /rattle/library/ /rattle/examples/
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
    prover="$source_dir/rattle/tests/prover"
    test "$(find "$prover" -type f \( -name '*.rt' -o -name '*.rs' \) | wc -l)" -eq 92
    bun experiments/issue-89/rattle-dialect.mjs "$prover" --include-rs
    # The pinned library tests have two vendor links outside tests/. Stage
    # just those files at their original paths, rejecting a changed target.
    suite="$source_dir/suite"
    mkdir "$suite"
    cp -RP "$source_dir/rattle/tests/"{arrays,alignment,buffer_lists,library,runner} "$suite/"
    stage_vendor() {
        local vendor=$1 file=$2 expected
        expected="$source_dir/rattle/third_party/$vendor/tests/$file"
        test "$(realpath -e "$source_dir/rattle/tests/$file")" = "$expected"
        mkdir -p "$suite/${file%/*}"
        cp --remove-destination "$expected" "$suite/$file"
    }
    stage_vendor http library/hashers/src/main.rt
    stage_vendor rust-book library/threads/dialect/channels.rs
    test "$(find "$suite" -type f \( -name '*.rt' -o -name '*.rs' \) | wc -l)" -eq 402
    bun experiments/issue-89/rattle-dialect.mjs "$suite" --include-rs
    tests="$source_dir/rattle/tests"
    mapfile -t cases < <(cd "$tests" && find ffi first_programs language -type f \( -name '*.rt' -o -name '*.rs' \) | LC_ALL=C sort)
    test "${#cases[@]}" -eq 312
    bun experiments/issue-89/rattle-dialect.mjs "$tests" --include-rs --language "${cases[@]}"
    # The regular-file scan above excludes these three vendor links.
    # Read generators as source without running them or any panic fixtures.
    suite="$source_dir/additional"
    mkdir "$suite"
    cp -RP "$tests/"{config,deep,expansion,files,generate,main,outside,panic,random,rules,unproved} "$suite/"
    stage_vendor comprehensive-rust first_programs/generic_search_tree/src/main.rt
    stage_vendor rust language/families/lending/src/lib.rt
    stage_vendor rust-blog language/families/app/src/main.rt
    test "$(find "$suite" -type f \( -name '*.rt' -o -name '*.rs' \) | wc -l)" -eq 78
    bun experiments/issue-89/rattle-dialect.mjs "$suite" --include-rs
    # A type or proof error can still be a syntactically valid program.
    # Stage all five Rust links alongside the other 281 negative fixtures.
    suite="$source_dir/negative"
    mkdir "$suite"
    cp -RP "$tests/errors" "$suite/"
    for link in bindings/names.rt bodies.rt dialect/reprs.rs guesses.rt patterns.rt; do
        stage_vendor rust "errors/$link"
    done
    bun experiments/issue-89/rattle-dialect.mjs "$suite" --errors --include-rs --pinned
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/library" --library --include-rs
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/examples" --examples --include-rs
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/tests/programs" --programs --include-rs
fi
if [[ $group != library ]]; then
    bun experiments/issue-89/rattle-dialect.mjs "$source_dir/rattle/compiler" --compiler --include-rs --pinned
fi
