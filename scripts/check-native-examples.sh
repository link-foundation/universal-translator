#!/usr/bin/env bash
set -euo pipefail

case "${1:-}" in
  sources)
    # The recipe compilers use isolated workspaces. Run them alongside the
    # general examples within the same deadline and propagate either failure.
    bash "$0" recipes &
    recipes=$!
    bash "$0" examples &
    examples=$!
    status=0
    wait "$recipes" || status=$?
    wait "$examples" || status=$?
    exit "$status"
    ;;
  recipes)
    bun experiments/issue-89/native-regressions.mjs
    bun experiments/issue-89/rocq-recipes.mjs --native
    for language in lean rocq bash; do
      bun experiments/issue-89/path-recipes.mjs "$language" --native
    done
    ;;
  examples)
    bun examples/programs/collections/verify-native.mjs --extended-arrays
    bun examples/queries/verify-native.mjs
    bun examples/queries/verify-callbacks.mjs
    bun examples/objpak/verify-native.mjs
    bun examples/printing/verify-native.mjs
    bun examples/printing/verify-reals.mjs --require-all
    bun examples/texts/verify-native.mjs
    bun examples/texts/verify-growing.mjs
    bun examples/arithmetic/verify-native.mjs
    bun examples/arithmetic/verify-rounding.mjs --require-all
    bun examples/runtime-headers/verify-native.mjs
    bun experiments/verify-host-io.mjs
    bun examples/translation/verify-portable-programs.mjs --native-logic
    bun experiments/issue-57-session/native-runner-io.mjs bash php java c cpp go perl r fortran swift
    bun experiments/issue-57-session/string-length.mjs - java,swift,go,dart,lua,php,perl,r,julia
    bun experiments/issue-57-session/native-sql.mjs
    OBJC=gcc bun experiments/issue-16-evaluation-order.mjs
    bun experiments/issue-16-cpp-member-calls.mjs
    bun experiments/issue-16-c-stdio.mjs
    bun experiments/issue-16-rust-print.mjs
    bun experiments/issue-57-session/100-doors-fortran.mjs
    ;;
  binaries)
    bun experiments/issue-16-wasm-binary.mjs
    bun experiments/issue-57-session/string-length-binaries.mjs
    bun experiments/issue-57-session/repeat-a-string-binaries.mjs
    bun experiments/issue-57-session/java-string-builders.mjs
    bun experiments/issue-16-jvm-class.mjs
    bun experiments/issue-57-session/jvm-stack-maps.mjs
    bun experiments/issue-57-session/jvm-private-calls.mjs
    ;;
  managed)
    bun experiments/issue-57-session/native-runner-io.mjs kotlin
    bun experiments/issue-57-session/string-length.mjs - kotlin,csharp,csharp@5,vb,scala,groovy
    bun experiments/issue-57-session/priority-native.mjs scala 796 9573 9984 11717 14304 18182 2437 10451
    bun experiments/issue-57-session/priority-native.mjs vb 796 9984 11717 14304 18182 10743 11801
    bun experiments/issue-57-session/priority-native.mjs groovy 9573 10095 11717 14304 18182 9984
    ;;
  greetings)
    if [[ "$NATIVE_TARGET_GROUP" == 'jvm-dotnet' ]]; then
      bun scripts/check-rosetta.mjs probe-text 19 kotlin,csharp,vb,groovy,scala
      bun scripts/check-rosetta.mjs probe-text 96 kotlin,csharp,vb,groovy,scala
    else
      targets=typescript,ruby,php,c,cpp,go,rust,java,swift,perl,r,bash,fortran,objc,arm64,gas,jvm,llvm,nasm,wat,pascal,ada,d,nim,zig,dart,julia,matlab
      bun scripts/check-rosetta.mjs probe 19 "$targets"
      bun scripts/check-rosetta.mjs probe 96 "$targets"
      bun scripts/check-rosetta.mjs probe-text 1917 ada
      bun scripts/check-rosetta.mjs probe 19 sql
      bun experiments/issue-57-session/sqlite-literal-output.mjs
    fi
    ;;
  regex|regex-compiled)
    if [[ $1 == regex ]]; then
      bun experiments/issue-89/regex-profiles.mjs
    fi
    if [[ ${UT_TRANSLATION_ONLY:-} == 1 ]]; then
      exit 0
    fi
    if ! command -v elixir >/dev/null || ! command -v agda >/dev/null ||
      ! command -v ghc >/dev/null || ! command -v crystal >/dev/null ||
      [[ ! -d ${AGDA_STDLIB:-/usr/share/agda-stdlib} ]]; then
      sudo apt-get update
      sudo apt-get install --no-install-recommends -y elixir agda-bin agda-stdlib ghc libghc-network-dev libghc-random-dev crystal
    fi
    # Use the compiler packaged with Agda. The hosted runner also puts a
    # newer GHC on PATH that deprecates the kind syntax in Agda's own RTE.
    if [[ $(command -v agda) == /usr/bin/agda && -x /usr/bin/ghc ]]; then
      export AGDA_GHC="${AGDA_GHC:-/usr/bin/ghc}"
    fi
    if [[ $1 == regex ]]; then
      bun experiments/issue-89/regex-elixir.mjs
      bun experiments/issue-89/elixir-runtime.mjs
      bun experiments/issue-89/elixir-recipes.mjs --native
    fi
    bun experiments/issue-89/regex-compiled.mjs
    bun scripts/check-rosetta.mjs probe-text 6131 agda
    bun scripts/check-rosetta.mjs probe-text 1917 agda
    bun experiments/issue-89/agda-character-input.mjs
    bun experiments/issue-89/agda-filesystem.mjs
    if [[ $1 == regex ]]; then
      bun experiments/issue-89/path-recipes.mjs agda --native
      bun experiments/issue-89/path-recipes.mjs elixir --native
    fi
    ;;
  sqlite)
    bun examples/queries/sql-bindings.mjs
    bun examples/queries/sql-collections.mjs
    bun examples/queries/sql-frame.mjs
    bun examples/queries/sql-steps.mjs
    bun experiments/issue-99/sql-parts.mjs
    bun experiments/issue-99/sql-controls.mjs
    bun experiments/issue-99/sql-expressions.mjs
    cli=target/debug/universal-translator
    bun experiments/issue-57-session/verify-file-input-output.mjs "$cli"
    bun experiments/issue-57-session/standard-input.mjs "$cli" sql
    bun scripts/check-rosetta.mjs probe-text 377 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 469 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 1541 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 252 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 10265 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 7796 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 13386 sql "$cli"
    bun scripts/check-rosetta.mjs probe-text 20396 sql "$cli"
    ;;
  *)
    echo "Usage: $0 sources|recipes|examples|binaries|managed|greetings|regex|regex-compiled|sqlite" >&2
    exit 2
    ;;
esac
