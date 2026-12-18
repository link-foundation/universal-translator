#!/usr/bin/env bash
# Verify agreement between both translators and their native targets.
set -euo pipefail

phase="${1:-all}"
translator=target/debug/universal-translator
case "$phase" in
  all|rosetta|rosetta-core|rosetta-terminal|rosetta-integer-search|rosetta-prime-sequences|rosetta-number-theory|rosetta-digit-searches|rosetta-divisibility|rosetta-prime-pairs|rosetta-recursive-sorts|rosetta-sorting|rosetta-collections|rosetta-matrices|rosetta-modular|rosetta-decimal|rosetta-prime-patterns|rosetta-numeric-puzzles|rosetta-recurrences|rosetta-constrained|rosetta-representations|rosetta-prime-digits|rosetta-divisor-counts|rosetta-binaries|rosetta-loops|rosetta-countdown|rosetta-cubes|rosetta-newline-omission|rosetta-standard-error|rosetta-post-test|rosetta-loop-control|rosetta-loop-continue|rosetta-loop-break|rosetta-loop-break-jvm|rosetta-arithmetic|rosetta-integer-comparison|rosetta-palindrome|rosetta-file-io|rosetta-quarter-square|rosetta-sum-of-squares|controlled|controlled-length|controlled-gcd|controlled-arithmetic|controlled-tasks|controlled-integers|controlled-text|controlled-terminal|controlled-terminal-cursor|controlled-terminal-colour|controlled-sum-of-squares|controlled-loops|controlled-loops-for|controlled-loop-variants|controlled-loop-control|controlled-loop-continue|controlled-loop-break|file-io|file-io-sources|file-io-binaries|portable) ;;
  *)
    echo "Usage: $0 [all|rosetta|rosetta-core|rosetta-terminal|rosetta-integer-search|rosetta-prime-sequences|rosetta-number-theory|rosetta-digit-searches|rosetta-divisibility|rosetta-prime-pairs|rosetta-recursive-sorts|rosetta-sorting|rosetta-collections|rosetta-matrices|rosetta-modular|rosetta-decimal|rosetta-prime-patterns|rosetta-numeric-puzzles|rosetta-recurrences|rosetta-constrained|rosetta-representations|rosetta-prime-digits|rosetta-divisor-counts|rosetta-binaries|rosetta-loops|rosetta-countdown|rosetta-cubes|rosetta-newline-omission|rosetta-standard-error|rosetta-post-test|rosetta-loop-control|rosetta-loop-continue|rosetta-loop-break|rosetta-loop-break-jvm|rosetta-arithmetic|rosetta-integer-comparison|rosetta-palindrome|rosetta-file-io|rosetta-quarter-square|rosetta-sum-of-squares|controlled|controlled-length|controlled-gcd|controlled-arithmetic|controlled-tasks|controlled-integers|controlled-text|controlled-terminal|controlled-terminal-cursor|controlled-terminal-colour|controlled-sum-of-squares|controlled-loops|controlled-loops-for|controlled-loop-variants|controlled-loop-control|controlled-loop-continue|controlled-loop-break|file-io|file-io-sources|file-io-binaries|portable]" >&2
    exit 2
    ;;
esac

if [[ "$phase" == all ]]; then
  bun scripts/update-meta-grammar.mjs --check
  cargo build --locked --bin universal-translator
elif [[ ! -x "$translator" ]]; then
  echo "Build $translator before running a translation group." >&2
  exit 2
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-core ]]; then
  bun experiments/issue-57-100-doors.mjs --native-binaries "$translator"
  bun experiments/issue-57-session/100-doors-array-initializers.mjs "$translator"
  bun experiments/issue-57-session/ecmascript-stepped-range.mjs "$translator"
  LUA=lua5.3 bun experiments/issue-57-session/greatest-common-divisor.mjs "$translator"
  LUA=lua5.3 bun experiments/issue-57-session/lua-brackets.mjs
  bun experiments/issue-57-session/dart-strings.mjs
  bun experiments/issue-57-session/gnu-assembly.mjs
  bun experiments/issue-57-session/sqlite-integer-output.mjs "$translator"
  bun experiments/issue-57-session/sqlite-recursive-query.mjs "$translator"
  bash experiments/issue-57-session/probe-core-rosetta.sh "$translator"
  bun experiments/issue-57-session/ruby-tail-results.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-terminal ]]; then
  pages=(5908 5909 5994 6076 6077 6078 7753)
  bun experiments/issue-57-session/build-terminal-programs.mjs --check
  for page in "${pages[@]}"; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,ruby,c,sql,wat,arm64 "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-integer-search ]]; then
  bun experiments/issue-57-session/build-integer-search.mjs --check
  for page in 12044 13317 13490 13942 14003 14023 14067 14085 14119; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-prime-sequences ]]; then
  for page in 10303 13479 13496 13518 13522 13524 13545; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-number-theory ]]; then
  for page in 13318 13714 13720 13833 13839 14054 14124; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-digit-searches ]]; then
  for page in 11653 2555 9375 9566 9919 9927 14087 14126 14396 18190 18191; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-divisibility ]]; then
  for page in 13428 13504 13526 13533 13548 13567 13572 13596 13656 13718; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-prime-pairs ]]; then
  for page in 13502 13570 13586 13587 13591 13622 13693 13751 13780 13782; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-recursive-sorts ]]; then
  for page in 560 1204 5347 6938 10211 10480; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-sorting ]]; then
  for page in 121 321 625 1212 1473 1481 1995 2090 3159 4434 5616 6623 12876; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-collections ]]; then
  for page in 148 515 612 748 9691 11446 13431 13446 13447 13485 13948 13603 13729 14056 14097 14125; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-matrices ]]; then
  for page in 1305 1311 10032 11027 13765 13974 14166 14170 14172; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-modular ]]; then
  for page in 13787 13854 13952 14140; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-decimal ]]; then
  for page in 13806 13965 14026 18177; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-prime-patterns ]]; then
  for page in 13722 13734 13748 13996; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-numeric-puzzles ]]; then
  for page in 1341 2407 11638 11641 12659 13424 13963 13972; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-recurrences ]]; then
  for page in 10798 12024 1357 2034 6685 6828 8848 9502 10091; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-constrained ]]; then
  for page in 774 6224 11548 13343 13559 14189 14197 14210 18188 18579; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-representations ]]; then
  for page in 11427 13499 13667 13689 13695; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-prime-digits ]]; then
  for page in 12380 13057 13280 13541 13594 18503 20695; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-divisor-counts ]]; then
  for page in 10462 10466 13315 12167 12307 12308 12315 13316; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,arm64,gas,nasm,llvm,jvm,cil,sql "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-binaries ]]; then
  LUA=lua5.3 bun experiments/issue-57-session/string-length.mjs "$translator"
  bun experiments/issue-57-session/string-length-binaries.mjs "$translator"
  bun experiments/issue-57-session/java-14-native.mjs "$translator"
  bun experiments/issue-57-session/repeat-a-string-binaries.mjs "$translator"
  bun experiments/issue-57-session/java-string-builders.mjs "$translator"
  bun experiments/issue-57-session/machine-text-scalars.mjs "$translator"
  bun experiments/issue-57-session/wasm-dispatch-returns.mjs "$translator"
  bun experiments/issue-57-session/wasm-text-signatures.mjs "$translator"
  WASM_RUST_TRANSLATOR="$translator" bun experiments/issue-16-wasm-binary.mjs
  bun scripts/check-rosetta.mjs probe 96 python,arabic,english-ace,japanese,minimal-polish "$translator"
  bun scripts/check-rosetta.mjs probe 96 sql "$translator"
  bun scripts/check-rosetta.mjs probe 96 arm64,gas,jvm,llvm,nasm,wat "$translator"
  bun scripts/check-rosetta.mjs probe 19 python,arabic,english-ace,japanese,minimal-polish "$translator"
  bun scripts/check-rosetta.mjs probe 19 arm64,gas,jvm,llvm,nasm,wat "$translator"
  bun experiments/issue-57-session/arm64-puts.mjs "$translator"
  bun experiments/issue-57-session/nasm-puts.mjs "$translator"
  bun experiments/issue-57-session/jasmin-println.mjs "$translator"
  bun experiments/issue-57-session/machine-stepped-jvm-binary.mjs "$translator"
  bun experiments/issue-57-session/jvm-stack-maps.mjs "$translator"
  bun experiments/issue-57-session/jvm-private-calls.mjs "$translator"
  bun experiments/issue-57-session/jvm-text-host.mjs "$translator"
  bash experiments/issue-57-session/probe-greeting-editions.sh "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-post-test ]]; then
  bun experiments/issue-57-session/build-post-test.mjs --check
  bun experiments/issue-57-session/build-list-programs.mjs --check
  bun experiments/issue-57-session/build-digit-sums.mjs --check
  bun experiments/issue-57-session/build-repetitions.mjs --check
  bun experiments/issue-57-session/do-while.mjs "$translator"
  for page in 1173 5330 8088 8845 2710; do
    bun scripts/check-rosetta.mjs probe "$page" sql,fortran,ada,arm64,gas,nasm,llvm,jvm,cil,wat "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-control ]]; then
  bun experiments/issue-57-session/loop-control-probe.mjs "$translator"
  bun experiments/issue-57-session/fortran-pascal-loop-control.mjs "$translator"
  bun experiments/issue-57-session/script-loop-transfers.mjs "$translator"
  bun experiments/issue-57-session/zig-loop-transfers.mjs "$translator"
  bun experiments/issue-57-session/vb-loop-transfers.mjs "$translator"
  bun experiments/issue-57-session/conditional-loop-restart.mjs "$translator"
  bun experiments/issue-57-session/gml-loop-transfers.mjs "$translator"
  bun experiments/issue-57-session/sqlite-periodic-lines.mjs "$translator"
  bun experiments/issue-57-session/wasm-loop-continue.mjs "$translator"
  bun experiments/issue-57-session/scala-loop-exits.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-continue ]]; then
  bun scripts/check-rosetta.mjs probe 1185 \
    javascript,ada,arm64,bash,c,cil,cpp,csharp,csharp@5,d,dart,fortran,gas,gml,go,groovy,java,java@1.4,javascript@es5,julia,jvm,kotlin,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python,python@2,python@3.12,python@3.13,python@3.5,r,rocq,ruby,rust,scala,scala@2.9,sql,swift,typescript,vb,wat,zig \
    "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-break ]]; then
  LUA="${LUA:-lua5.3}" bun experiments/issue-57-session/loops-break-random.mjs "$translator"
  bun experiments/issue-57-session/loops-break-wasm.mjs "$translator"
  bun experiments/issue-57-session/loops-break-jvm.mjs "$translator"
  bun experiments/issue-57-session/loops-break-native-machine.mjs "$translator"
  bun experiments/issue-57-session/loops-break-cil.mjs "$translator"
  bun experiments/issue-57-session/loops-break-c-family.mjs "$translator"
  bun experiments/issue-57-session/loops-break-php.mjs "$translator"
  bun experiments/issue-57-session/loops-break-dotnet.mjs "$translator"
  bun experiments/issue-57-session/loops-break-go.mjs "$translator"
  bun experiments/issue-57-session/loops-break-perl-r.mjs "$translator"
  bun experiments/issue-57-session/loops-break-julia.mjs "$translator"
  bun experiments/issue-57-session/loops-break-dart.mjs "$translator"
  bun experiments/issue-57-session/loops-break-swift.mjs "$translator"
  bun experiments/issue-57-session/loops-break-nim-d.mjs "$translator"
  bun experiments/issue-57-session/loops-break-bash.mjs "$translator"
  bun experiments/issue-57-session/loops-break-rust.mjs "$translator"
  bun experiments/issue-57-session/loops-break-fortran.mjs "$translator"
  bun experiments/issue-57-session/loops-break-pascal.mjs "$translator"
  bun experiments/issue-57-session/loops-break-ada.mjs "$translator"
  bun experiments/issue-57-session/loops-break-zig.mjs "$translator"
  bun experiments/issue-57-session/loops-break-matlab.mjs "$translator"
  bun experiments/issue-57-session/loops-break-lean.mjs "$translator"
  bun experiments/issue-57-session/loops-break-gml.mjs "$translator"
  bun experiments/issue-57-session/loops-break-rocq.mjs "$translator"
  bun experiments/issue-57-session/loops-break-sql.mjs "$translator"
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe-text 2206 \
    javascript,javascript@es5,lua,lua@5.1,python,python@2,python@3.12,python@3.13,python@3.5,ruby,typescript \
    "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-break-jvm ]]; then
  bun experiments/issue-57-session/loops-break-java.mjs "$translator"
  bun experiments/issue-57-session/loops-break-kotlin.mjs "$translator"
  bun experiments/issue-57-session/loops-break-groovy.mjs "$translator"
  bun experiments/issue-57-session/loops-break-scala.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loops ]]; then
  bun experiments/issue-57-session/100-doors-fortran.mjs "$translator"
  bun experiments/issue-57-session/fortran-stepped-do.mjs "$translator"
  bun experiments/issue-57-session/julia-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/kotlin-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/scala-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/swift-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/ruby-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/rust-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/matlab-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/r-stepped-range.mjs "$translator"
  bun experiments/issue-57-session/sqlite-indexed-array.mjs "$translator"
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 2331 \
    ada,arm64,bash,c,cil,cpp,csharp,csharp@5,d,dart,fortran,gas,gml,go,groovy,java,java@1.4,javascript,javascript@es5,julia,jvm,kotlin,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python,python@2,python@3.12,python@3.13,python@3.5,r,rocq,ruby,rust,scala,scala@2.9,sql,swift,typescript,vb,wat,zig \
    "$translator"
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 564 \
    ada,arm64,bash,cil,csharp,csharp@5,d,dart,gas,gml,groovy,java@1.4,javascript@es5,julia,jvm,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php@5,python@2,python@3.12,python@3.13,python@3.5,r,rocq,scala,scala@2.9,sql,vb,wat,zig \
    "$translator"
fi

rosetta_controlled_profiles() {
  bun --eval 'import { naturalLanguageIds } from "./js/src/natural/catalog.js"; console.log(naturalLanguageIds().join(","));'
}

check_rosetta_native() {
  local task="$1" targets
  targets=$(ROSETTA_TASK="$task" bun --eval '
    import { nativeProbeTargets } from "./experiments/issue-57-session/native-probe-targets.mjs";
    const contract = await Bun.file("examples/rosetta/" + process.env.ROSETTA_TASK + ".json").json();
    console.log(["javascript", ...nativeProbeTargets(contract)].join(","));
  ')
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe "$task" "$targets" "$translator"
}

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-countdown ]]; then
  bun experiments/issue-57-session/build-loops-downward.mjs --check
  check_rosetta_native 1181
fi

check_rosetta_native_and_controlled() {
  local task="$1" profiles
  profiles=$(rosetta_controlled_profiles)
  check_rosetta_native "$task"
  bun scripts/check-rosetta.mjs probe-text "$task" "$profiles" "$translator"
}

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-cubes ]]; then
  bun experiments/issue-57-session/build-sum-first-cubes.mjs --check
  check_rosetta_native_and_controlled 13628
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-newline-omission ]]; then
  bun experiments/issue-57-session/build-hello-no-newline.mjs --check
  check_rosetta_native_and_controlled 7485
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-standard-error ]]; then
  bun experiments/issue-57-session/build-controlled-standard-error.mjs --check
  bun experiments/issue-57-session/build-standard-error-machine.mjs --check
  check_rosetta_native_and_controlled 1623
  bun experiments/issue-57-session/standard-error-dialects.mjs "$translator" ada,bash,matlab,gml,sql
  bun experiments/issue-57-session/standard-error.mjs "$translator" fortran,pascal,cil,lean,zig,perl,r,swift,rocq
  bun experiments/issue-57-session/standard-error.mjs "$translator" arm64,gas,llvm,nasm --nul
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-arithmetic ]]; then
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 1331 \
    ada,arm64,bash,cil,csharp,csharp@5,d,dart,fortran,gas,gml,groovy,java@1.4,javascript@es5,julia,jvm,kotlin,lean,llvm,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python@2,python@3.12,python@3.13,python@3.5,r,rocq,scala,scala@2.9,sql,swift,vb,zig \
    "$translator"
  bun scripts/check-rosetta.mjs probe 563 \
    ada,arm64,cil,csharp,csharp@5,d,dart,gas,gml,groovy,java@1.4,julia,jvm,kotlin,lean,llvm,matlab,nasm,nim,objc,pascal,rocq,scala,scala@2.9,sql,swift,vb,zig \
    "$translator"
  bun experiments/issue-57-session/sqlite-conditional-range.mjs "$translator"
  python3 experiments/issue-57-session/fibonacci-candidates.py --check
  LUA="${LUA:-lua5.3}" bun experiments/issue-57-session/fibonacci.mjs "$translator"
  bun experiments/issue-57-session/integer-comparison-wasm.mjs "$translator"
  bun experiments/issue-57-session/integer-comparison-jvm.mjs "$translator"
  bun scripts/check-rosetta.mjs probe 8845 javascript,c,java,python,ruby,typescript,wat "$translator"
  bun experiments/issue-57-session/wasm-pretested-loop.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-integer-comparison ]]; then
  bun experiments/issue-57-session/build-input-programs.mjs --check
  check_rosetta_native 469
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-palindrome ]]; then
  bun experiments/issue-57-session/palindrome.mjs "$translator" --binaries-only
  bun experiments/issue-57-session/python2-source-layout.mjs "$translator"
  check_rosetta_native 1541
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-quarter-square ]]; then
  bun experiments/issue-57-session/build-quarter-square.mjs --check
  check_rosetta_native 22873
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-sum-of-squares ]]; then
  bun experiments/issue-57-session/build-sum-of-squares.mjs --check
  bun experiments/issue-57-session/r-real-printing.mjs
  bun experiments/issue-57-session/octave-real-printing.mjs
  check_rosetta_native 780
fi

if [[ "$phase" == all || "$phase" == controlled-arithmetic || "$phase" == controlled-sum-of-squares || "$phase" == controlled-loops || "$phase" == controlled-loops-for || "$phase" == controlled-loop-variants || "$phase" == controlled-loop-control || "$phase" == controlled-loop-continue || "$phase" == controlled-loop-break ]]; then
  profiles=$(rosetta_controlled_profiles)
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-length ]]; then
  bun experiments/issue-57-session/string-length.mjs "$translator" controlled
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-gcd ]]; then
  bun experiments/issue-57-session/build-controlled-greatest-common-divisor.mjs --check
  bun experiments/issue-57-session/greatest-common-divisor.mjs "$translator" controlled
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-tasks ]]; then
  bun experiments/issue-57-session/build-controlled-tasks.mjs --check
  bun experiments/issue-57-session/swift-1.mjs --check "$translator"
  bun experiments/issue-57-session/verify-controlled-tasks.mjs "$translator" 1173 1175 5330
fi
if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-integers ]]; then
  bun experiments/issue-57-session/verify-controlled-tasks.mjs "$translator" 8088 8845 22873
fi
if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-text ]]; then
  bun experiments/issue-57-session/verify-controlled-tasks.mjs "$translator" 2710 1541 469
fi

# Check all 123 profiles and both binary inputs. Only the native terminal
# executions above require the complete set of native toolchains.
if [[ "$phase" == all || "$phase" == rosetta ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5908 5909 5994 6076 6077 6078 7753
elif [[ "$phase" == controlled-terminal ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5908 5994 6077
elif [[ "$phase" == controlled-terminal-cursor ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5909 6076
elif [[ "$phase" == controlled-terminal-colour ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 6078 7753
fi

if [[ "$phase" == all || "$phase" == controlled-arithmetic ]]; then
  bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
  bun scripts/check-rosetta.mjs probe 1331 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 563 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 1022 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-sum-of-squares ]]; then
  bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
  bun scripts/check-rosetta.mjs probe-text 780 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loops-for ]]; then
  bun experiments/issue-57-session/build-controlled-loops-for.mjs --check
  bun scripts/check-rosetta.mjs probe 1170 "$profiles" "$translator"
  PYTHON=python3 bun experiments/issue-57-session/python-stepped-range.mjs --natural
  bun scripts/check-rosetta.mjs probe 2331 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loop-variants ]]; then
  bun scripts/check-rosetta.mjs probe-text 1181 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 564 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-continue ]]; then
  bun experiments/issue-57-session/build-controlled-loop-control.mjs --check
  bun experiments/issue-57-session/controlled-loop-control.mjs "$translator"
  bun scripts/check-rosetta.mjs probe-text 1185 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-break ]]; then
  bun scripts/check-rosetta.mjs probe-text 2206 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-sources ]]; then
  bun experiments/issue-57-session/build-byte-copies.mjs --check
  bun experiments/issue-57-session/file-byte-operations.mjs "$translator"
  ROSETTA_FILE_IO_GROUP=standard LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" sources
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-binaries ]]; then
  bun experiments/issue-57-session/standard-input.mjs "$translator" --stream-only
  ROSETTA_FILE_IO_GROUP=standard LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" binaries
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-file-io ]]; then
  bun experiments/issue-57-session/standard-input.mjs "$translator" lean,rocq,matlab,gml,zig --stream-only
  ROSETTA_FILE_IO_GROUP=extended bun experiments/issue-57-session/verify-file-input-output.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == portable ]]; then
  if [[ "$phase" == portable ]]; then
    bun scripts/update-meta-grammar.mjs --check
  fi
  bun experiments/verify-syntax-exchange.mjs
  bun examples/translation/verify-portable-programs.mjs "$translator"
  bun examples/translation/verify-exceptions.mjs "$translator"
  bun examples/translation/verify-records.mjs "$translator"
  bun examples/programs/collections/verify-native.mjs "$translator"
  bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=user-input-text,read-a-file-line-by-line,write-entire-file,command-line-arguments --translator="$translator" javascript typescript python ruby rust wat nasm gas llvm
  bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=classes,polymorphism,concurrent-computing,sockets --translator="$translator" javascript python rust
  bun experiments/verify-host-io.mjs "$translator" wat
  bun examples/translation/dependent-meanings.mjs
fi
