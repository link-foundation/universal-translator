#!/usr/bin/env bash
set -euo pipefail

translator=${1:?Pass the path to the Rust translator}
bun scripts/check-rosetta.mjs probe 19 \
  python@2,python@3.5,python@3.12,python@3.13,lua@5.1,javascript@es5,php@5,csharp@5,scala@2.9,java@1.4 \
  "$translator"
bun scripts/check-rosetta.mjs probe 96 java@1.4 "$translator"
LUA=lua5.3 bun scripts/check-rosetta.mjs probe 19 lua "$translator"
LUA=lua5.3 bun scripts/check-rosetta.mjs probe 96 lua "$translator"
