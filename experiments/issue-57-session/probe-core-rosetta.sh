#!/usr/bin/env bash
set -euo pipefail

translator=${1:?Pass the path to the Rust translator}
export LUA=${LUA:-lua5.3}

bun experiments/issue-57-session/go-switch.mjs "$translator"
bun experiments/issue-57-session/sqlite-while-output.mjs "$translator"
bun experiments/issue-57-session/sqlite-for-output.mjs "$translator"
bun experiments/issue-57-session/lua-stepped-range.mjs "$translator"
bun scripts/check-rosetta.mjs probe 19 pascal,ada,d,nim "$translator"
bun scripts/check-rosetta.mjs probe 96 pascal,ada,d,nim "$translator"
bun scripts/check-rosetta.mjs probe 563 \
  javascript,javascript@es5,typescript,bash,c,cpp,fortran,go,java,lua,lua@5.1,perl,php,php@5,python,python@2,python@3.5,python@3.12,python@3.13,r,ruby,rust,wat \
  "$translator"
bun scripts/check-rosetta.mjs probe 1331 \
  javascript,c,cpp,go,java,lua,python,ruby,rust,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 1172 \
  javascript,bash,c,cpp,fortran,go,java,lua,perl,php,python,ruby,rust,sql,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 1170 \
  javascript,bash,c,cpp,go,java,lua,perl,php,python,r,ruby,rust,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 1170 \
  arm64,cil,dart,gas,gml,jvm,kotlin,lean,llvm,nasm,rocq,sql,zig "$translator"
bun scripts/check-rosetta.mjs probe 1173 \
  javascript,c,cpp,go,java,lua,lua@5.1,perl,php,python,r,ruby,rust,typescript "$translator"
bun scripts/check-rosetta.mjs probe 2331 lua,lua@5.1,javascript,c,go,java,python,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 5330 \
  javascript,c,go,java,lua,python,ruby,rust,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 8088 \
  javascript,c,go,java,lua,python,ruby,rust,typescript,wat "$translator"
bun scripts/check-rosetta.mjs probe 780 \
  javascript,cpp,go,java,lua,python,ruby,rust,typescript,wat "$translator"
