#!/usr/bin/env bash
# Verify agreement between both translators and their native targets.
set -euo pipefail

bun scripts/update-meta-grammar.mjs --check
cargo build --locked --bin universal-translator
bun experiments/verify-syntax-exchange.mjs
bun experiments/issue-57-100-doors.mjs --native-binaries target/debug/universal-translator
bun experiments/issue-57-session/100-doors-array-initializers.mjs target/debug/universal-translator
bun experiments/issue-57-session/ecmascript-stepped-range.mjs target/debug/universal-translator
bun experiments/issue-57-session/greatest-common-divisor.mjs target/debug/universal-translator
bash experiments/issue-57-session/probe-core-rosetta.sh target/debug/universal-translator
LUA=lua5.3 bun experiments/issue-57-session/string-length.mjs target/debug/universal-translator
bun experiments/issue-57-session/string-length.mjs target/debug/universal-translator controlled
bun experiments/issue-57-session/string-length-binaries.mjs target/debug/universal-translator
bun experiments/issue-57-session/java-14-native.mjs target/debug/universal-translator
bun experiments/issue-57-session/repeat-a-string-binaries.mjs target/debug/universal-translator
bun experiments/issue-57-session/java-string-builders.mjs target/debug/universal-translator
bun experiments/issue-57-session/file-byte-operations.mjs target/debug/universal-translator
WASM_RUST_TRANSLATOR=target/debug/universal-translator bun experiments/issue-16-wasm-binary.mjs
bun experiments/issue-57-session/100-doors-fortran.mjs target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 96 python,arabic,english-ace,japanese,minimal-polish target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 96 sql target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 96 arm64,gas,jvm,llvm,nasm,wat target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 19 python,arabic,english-ace,japanese,minimal-polish target/debug/universal-translator
bun scripts/check-rosetta.mjs probe 19 arm64,gas,jvm,llvm,nasm,wat target/debug/universal-translator
bun experiments/issue-57-session/arm64-puts.mjs target/debug/universal-translator
bun experiments/issue-57-session/nasm-puts.mjs target/debug/universal-translator
bun experiments/issue-57-session/jasmin-println.mjs target/debug/universal-translator
bun experiments/issue-57-session/jvm-stack-maps.mjs target/debug/universal-translator
bun experiments/issue-57-session/jvm-private-calls.mjs target/debug/universal-translator
bash experiments/issue-57-session/probe-greeting-editions.sh target/debug/universal-translator
LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs target/debug/universal-translator
bun examples/translation/verify-portable-programs.mjs target/debug/universal-translator
bun examples/translation/verify-exceptions.mjs target/debug/universal-translator
bun examples/translation/verify-records.mjs target/debug/universal-translator
bun examples/programs/collections/verify-native.mjs target/debug/universal-translator
bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=user-input-text,read-a-file-line-by-line,write-entire-file,command-line-arguments --translator=target/debug/universal-translator javascript typescript python ruby rust wat nasm gas llvm
bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=classes,polymorphism,concurrent-computing,sockets --translator=target/debug/universal-translator javascript python rust
bun experiments/verify-host-io.mjs target/debug/universal-translator wat
bun examples/translation/dependent-meanings.mjs
