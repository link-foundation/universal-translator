#!/usr/bin/env bash
set -euo pipefail

bun scripts/check-rosetta.mjs probe 19 cil,gml,lean,lua,rocq
bun scripts/check-rosetta.mjs probe 96 cil,gml,lean,lua,rocq
export PATH="$RUNNER_TEMP/rosetta-legacy/bin:$PATH"
bun scripts/check-rosetta.mjs probe 19 java@1.4
bun scripts/check-rosetta.mjs probe 96 java@1.4
bun scripts/check-rosetta.mjs probe-text 10192 java@1.4
bun experiments/issue-57-session/java-14-native.mjs
bun experiments/issue-57-session/string-length.mjs - java@1.4
LUA=lua5.3 bun experiments/issue-57-session/greatest-common-divisor.mjs
bun experiments/issue-57-session/rocq-literal-output.mjs
bun experiments/issue-57-session/opengml-headless.mjs
export LUA=lua5.3
bash scripts/run-with-budget-warning.sh 300 "Rosetta Code file input/output sources" bun experiments/issue-57-session/verify-file-input-output.mjs - sources
ROSETTA_FILE_IO_GROUP=managed bash scripts/run-with-budget-warning.sh 300 "Rosetta Code file input/output managed pinned binaries" bun experiments/issue-57-session/verify-file-input-output.mjs - pinned
ROSETTA_FILE_IO_GROUP=managed bash scripts/run-with-budget-warning.sh 300 "Rosetta Code file input/output managed independent binaries" bun experiments/issue-57-session/verify-file-input-output.mjs - independent
ROSETTA_FILE_IO_GROUP=other bash scripts/run-with-budget-warning.sh 300 "Rosetta Code file input/output other binaries" bun experiments/issue-57-session/verify-file-input-output.mjs - binaries
