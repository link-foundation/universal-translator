#!/usr/bin/env bash
# Verify agreement between both translators and their native targets.
set -euo pipefail

phase="${1:-all}"
translator=target/debug/universal-translator
# Only the paired translation probes can run without native toolchains.
native=1
if [[ ${UT_TRANSLATION_ONLY:-} == 1 ]]; then
  native=0
fi
case "$phase" in
  all|rosetta|rosetta-core|rosetta-priority|rosetta-priority-[1-9]|rosetta-priority-[123][0-9]|rosetta-priority-4[0-8]|rosetta-vectors|rosetta-algebra|rosetta-text-scalars|rosetta-unixdict|rosetta-words|rosetta-geometry|rosetta-array-methods|rosetta-terminal|rosetta-integer-search|rosetta-prime-sequences|rosetta-number-theory|rosetta-digit-searches|rosetta-divisibility|rosetta-prime-pairs|rosetta-recursive-sorts|rosetta-sorting|rosetta-collections|rosetta-matrices|rosetta-modular|rosetta-decimal|rosetta-prime-patterns|rosetta-numeric-puzzles|rosetta-recurrences|rosetta-constrained|rosetta-representations|rosetta-prime-digits|rosetta-divisor-counts|rosetta-binaries|rosetta-loops|rosetta-countdown|rosetta-cubes|rosetta-newline-omission|rosetta-standard-error|rosetta-post-test|rosetta-loop-control|rosetta-loop-continue|rosetta-loop-break|rosetta-loop-break-native|rosetta-loop-break-jvm|rosetta-arithmetic|rosetta-integer-comparison|rosetta-palindrome|rosetta-file-io|rosetta-native-arrays|rosetta-native-streams|rosetta-native-streams-scripts|rosetta-native-streams-compilers|rosetta-native-zig|rosetta-quarter-square|rosetta-sum-of-squares|controlled|controlled-length|controlled-gcd|controlled-arithmetic|controlled-tasks|controlled-integers|controlled-text|controlled-terminal|controlled-terminal-cursor|controlled-terminal-colour|controlled-sum-of-squares|controlled-loops|controlled-loops-for|controlled-loop-variants|controlled-loop-control|controlled-loop-continue|controlled-loop-break|file-io|file-io-sources|file-io-sources-bytes|file-io-sources-pairs|file-io-streams|file-io-binaries|file-io-binaries-pinned|file-io-binaries-independent|portable|portable-syntax|portable-programs) ;;
  *)
    echo "Usage: $0 [all|rosetta|rosetta-core|rosetta-priority|rosetta-priority-[1-9]|rosetta-priority-[123][0-9]|rosetta-priority-4[0-8]|rosetta-vectors|rosetta-algebra|rosetta-text-scalars|rosetta-unixdict|rosetta-words|rosetta-geometry|rosetta-array-methods|rosetta-terminal|rosetta-integer-search|rosetta-prime-sequences|rosetta-number-theory|rosetta-digit-searches|rosetta-divisibility|rosetta-prime-pairs|rosetta-recursive-sorts|rosetta-sorting|rosetta-collections|rosetta-matrices|rosetta-modular|rosetta-decimal|rosetta-prime-patterns|rosetta-numeric-puzzles|rosetta-recurrences|rosetta-constrained|rosetta-representations|rosetta-prime-digits|rosetta-divisor-counts|rosetta-binaries|rosetta-loops|rosetta-countdown|rosetta-cubes|rosetta-newline-omission|rosetta-standard-error|rosetta-post-test|rosetta-loop-control|rosetta-loop-continue|rosetta-loop-break|rosetta-loop-break-native|rosetta-loop-break-jvm|rosetta-arithmetic|rosetta-integer-comparison|rosetta-palindrome|rosetta-file-io|rosetta-native-arrays|rosetta-native-streams|rosetta-native-streams-scripts|rosetta-native-streams-compilers|rosetta-native-zig|rosetta-quarter-square|rosetta-sum-of-squares|controlled|controlled-length|controlled-gcd|controlled-arithmetic|controlled-tasks|controlled-integers|controlled-text|controlled-terminal|controlled-terminal-cursor|controlled-terminal-colour|controlled-sum-of-squares|controlled-loops|controlled-loops-for|controlled-loop-variants|controlled-loop-control|controlled-loop-continue|controlled-loop-break|file-io|file-io-sources|file-io-sources-bytes|file-io-sources-pairs|file-io-streams|file-io-binaries|file-io-binaries-pinned|file-io-binaries-independent|portable|portable-syntax|portable-programs]" >&2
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
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-100-doors.mjs --native-binaries "$translator"
    bun experiments/issue-57-session/100-doors-array-initializers.mjs "$translator"
    bun experiments/issue-57-session/c-array-storage.mjs docs/case-studies/issue-57/data/2026-12-20/round19-priority-3967-red.json.gz "$translator"
  fi
  bun experiments/issue-57-session/go-variables.mjs "$translator"
  bun experiments/issue-57-session/python-text-slices.mjs "$translator"
  bun experiments/issue-57-session/text-array-arguments.mjs "$translator"
  bun experiments/issue-57-session/linked-streams.mjs "$translator"
  for page in 6667 7361; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" vb,ada,pascal,fortran "$translator"
  done
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 10451 vb "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 722 csharp,csharp@5,vb,kotlin "$translator"
  for page in 9625 10230 10451; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" csharp,csharp@5,kotlin "$translator"
  done
  for page in 402 6667 7361 10451; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" scala,scala@2.9,groovy,dart,d "$translator"
  done
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/ecmascript-stepped-range.mjs "$translator"
  fi
  LUA=lua5.3 bun experiments/issue-57-session/greatest-common-divisor.mjs "$translator"
  if [[ $native == 1 ]]; then
    LUA=lua5.3 bun experiments/issue-57-session/lua-brackets.mjs
    bun experiments/issue-57-session/dart-strings.mjs
    bun experiments/issue-57-session/gnu-assembly.mjs
    bun experiments/issue-57-session/sqlite-integer-output.mjs "$translator"
    bun experiments/issue-57-session/sqlite-recursive-query.mjs "$translator"
  fi
  bash experiments/issue-57-session/probe-core-rosetta.sh "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/ruby-tail-results.mjs "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-collections ]]; then
  for page in 245 1917 10163; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" vb,csharp,csharp@5,kotlin,scala,scala@2.9,groovy,swift "$translator"
  done
fi

# Every native group already checks all direct pairs with both engines.
# Split only the pages that are outside the integer registry.
case "$phase" in
  all|rosetta|rosetta-priority)
    LUA="${LUA:-lua5.4}" bun scripts/check-rosetta.mjs probe-priority "$translator"
    ;;
  rosetta-priority-[1-9]|rosetta-priority-[123][0-9]|rosetta-priority-4[0-8])
    LUA="${LUA:-lua5.4}" bun scripts/check-rosetta.mjs probe-priority "$translator" "${phase##*-}/48"
    ;;
esac

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-terminal ]]; then
  pages=(5908 5909 5994 6076 6077 6078 6439 6452 6803 6812 7349 7396 7753 12043 21840 21846 22292)
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-terminal-programs.mjs --check
  fi
  for page in "${pages[@]}"; do
    bun scripts/check-rosetta.mjs probe "$page" javascript,python,ruby,c,sql,wat,arm64 "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-text-scalars ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/scalar-slice-targets.mjs "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-unixdict ]]; then
  (
    directory=$(mktemp -d)
    trap 'rm -rf "$directory"' EXIT
    unixdict="$directory/unixdict.txt"
    export UT_WORDS_ALPHA="$directory/words_alpha.txt"
    export UT_BNC="$directory/bnc.txt"
    curl -fsSL --retry 3 'https://raw.githubusercontent.com/dwyl/english-words/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words_alpha.txt' -o "$UT_WORDS_ALPHA"
    curl -fsSL --retry 3 'https://ucrel.lancs.ac.uk/bncfreq/lists/1_2_all_freq.txt' -o "$UT_BNC"
    curl -fsSL --retry 3 'https://raw.githubusercontent.com/thundergnat/rc-run/b055b009fc6329aeef77c71b37b4385279d3fc05/rc/resources/unixdict.txt' -o "$unixdict"
    bun experiments/issue-57-session/dictionary.mjs "$translator" "$unixdict" --file unixdict.txt
  )
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-words ]]; then
  (
    words=$(mktemp)
    trap 'rm -f "$words"' EXIT
    curl -fsSL --retry 3 'https://raw.githubusercontent.com/dwyl/english-words/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words.txt' -o "$words"
    bun experiments/issue-57-session/dictionary.mjs "$translator" "$words" --file words.txt
  )
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-integer-search ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-integer-search.mjs --check
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-representations ]]; then
  if [[ $native == 1 ]]; then
    python3 experiments/issue-104/check-calendar.py
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-recurrences ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/check-c-arithmetic.mjs 10496 7029 18712 9408 10451 13386 3859 21012 10580 18610 12448 --rust "$translator"
  fi
fi

case "$phase" in
  all|rosetta|rosetta-vectors|rosetta-algebra|rosetta-text-scalars|rosetta-geometry|rosetta-array-methods|rosetta-integer-search|rosetta-prime-sequences|rosetta-number-theory|rosetta-digit-searches|rosetta-divisibility|rosetta-prime-pairs|rosetta-recursive-sorts|rosetta-sorting|rosetta-collections|rosetta-matrices|rosetta-modular|rosetta-decimal|rosetta-prime-patterns|rosetta-numeric-puzzles|rosetta-recurrences|rosetta-constrained|rosetta-representations|rosetta-prime-digits|rosetta-divisor-counts)
    bun scripts/check-rosetta.mjs probe-integers "$phase" "$translator"
    ;;
esac

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-binaries ]]; then
  if [[ $native == 1 ]]; then
    LUA=lua5.3 bun experiments/issue-57-session/string-length.mjs "$translator"
    bun experiments/issue-57-session/string-length-binaries.mjs "$translator"
    bun experiments/issue-57-session/java-14-native.mjs "$translator"
    bun experiments/issue-57-session/repeat-a-string-binaries.mjs "$translator"
    bun experiments/issue-57-session/java-string-builders.mjs "$translator"
    bun experiments/issue-57-session/machine-text-scalars.mjs "$translator"
    bun experiments/issue-57-session/wasm-dispatch-returns.mjs "$translator"
    bun experiments/issue-57-session/wasm-text-signatures.mjs "$translator"
    WASM_RUST_TRANSLATOR="$translator" bun experiments/issue-16-wasm-binary.mjs
  fi
  bun scripts/check-rosetta.mjs probe 96 python,arabic,english-ace,japanese,minimal-polish "$translator"
  bun scripts/check-rosetta.mjs probe 96 sql "$translator"
  bun scripts/check-rosetta.mjs probe 96 arm64,gas,jvm,llvm,nasm,wat "$translator"
  bun scripts/check-rosetta.mjs probe 19 python,arabic,english-ace,japanese,minimal-polish "$translator"
  bun scripts/check-rosetta.mjs probe 19 arm64,gas,jvm,llvm,nasm,wat "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/arm64-puts.mjs "$translator"
    bun experiments/issue-57-session/nasm-puts.mjs "$translator"
    bun experiments/issue-57-session/jasmin-println.mjs "$translator"
    bun experiments/issue-57-session/machine-stepped-jvm-binary.mjs "$translator"
    bun experiments/issue-57-session/jvm-stack-maps.mjs "$translator"
    bun experiments/issue-57-session/jvm-private-calls.mjs "$translator"
    bun experiments/issue-57-session/jvm-text-host.mjs "$translator"
    bash experiments/issue-57-session/probe-greeting-editions.sh "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-post-test ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-post-test.mjs --check
    bun experiments/issue-57-session/build-list-programs.mjs --check
    bun experiments/issue-57-session/build-digit-sums.mjs --check
    bun experiments/issue-57-session/build-repetitions.mjs --check
    bun experiments/issue-57-session/do-while.mjs "$translator"
  fi
  for page in 1173 5330 8088 8845 2710; do
    bun scripts/check-rosetta.mjs probe "$page" sql,fortran,ada,arm64,gas,nasm,llvm,jvm,cil,wat "$translator"
  done
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-control ]]; then
  bun experiments/issue-57-session/loop-control-probe.mjs "$translator"
  if [[ $native == 1 ]]; then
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
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-continue ]]; then
  bun scripts/check-rosetta.mjs probe 1185 \
    javascript,ada,arm64,bash,c,cil,cpp,csharp,csharp@5,d,dart,fortran,gas,gml,go,groovy,java,java@1.4,javascript@es5,julia,jvm,kotlin,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python,python@2,python@3.12,python@3.13,python@3.5,r,rocq,ruby,rust,scala,scala@2.9,sql,swift,typescript,vb,wat,zig \
    "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-break ]]; then
  if [[ $native == 1 ]]; then
    LUA="${LUA:-lua5.3}" bun experiments/issue-57-session/loops-break-random.mjs "$translator"
    bun experiments/issue-57-session/loops-break-wasm.mjs "$translator"
    bun experiments/issue-57-session/loops-break-jvm.mjs "$translator"
    bun experiments/issue-57-session/loops-break-native-machine.mjs "$translator"
    bun experiments/issue-57-session/loops-break-cil.mjs "$translator"
    bun experiments/issue-57-session/loops-break-c-family.mjs "$translator"
    bun experiments/issue-57-session/loops-break-php.mjs "$translator"
    bun experiments/issue-57-session/loops-break-dotnet.mjs "$translator"
  else
    bun scripts/check-rosetta.mjs probe-text 2206 jvm,wat,nasm,gas,arm64,llvm,cil,c,cpp,objc,php,php@5,csharp,csharp@5,vb "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-break-native ]]; then
  if [[ $native == 1 ]]; then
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
  fi
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 6102,6114,7373,7760,8934,8935,9651,10323,11500 ada,pascal "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/loops-break-zig.mjs "$translator"
    bun experiments/issue-57-session/loops-break-matlab.mjs "$translator"
    bun experiments/issue-57-session/loops-break-lean.mjs "$translator"
    bun experiments/issue-57-session/loops-break-gml.mjs "$translator"
    bun experiments/issue-57-session/loops-break-rocq.mjs "$translator"
    bun experiments/issue-57-session/loops-break-sql.mjs "$translator"
  fi
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe-text 2206 \
    javascript,javascript@es5,lua,lua@5.1,python,python@2,python@3.12,python@3.13,python@3.5,ruby,typescript \
    "$translator"
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loop-break-jvm ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/loops-break-java.mjs "$translator"
    bun experiments/issue-57-session/loops-break-kotlin.mjs "$translator"
    bun experiments/issue-57-session/loops-break-groovy.mjs "$translator"
    bun experiments/issue-57-session/loops-break-scala.mjs "$translator"
  else
    bun scripts/check-rosetta.mjs probe-text 2206 java,java@1.4,kotlin,groovy,scala,scala@2.9 "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-loops ]]; then
  if [[ $native == 1 ]]; then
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
  fi
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 2331 \
    ada,arm64,bash,c,cil,cpp,csharp,csharp@5,d,dart,fortran,gas,gml,go,groovy,java,java@1.4,javascript,javascript@es5,julia,jvm,kotlin,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python,python@2,python@3.12,python@3.13,python@3.5,r,rocq,ruby,rust,scala,scala@2.9,sql,swift,typescript,vb,wat,zig \
    "$translator"
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 564 \
    ada,arm64,bash,cil,csharp,csharp@5,d,dart,gas,gml,groovy,java@1.4,javascript@es5,julia,jvm,lean,llvm,lua,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php@5,python@2,python@3.12,python@3.13,python@3.5,r,rocq,scala,scala@2.9,sql,vb,wat,zig \
    "$translator"
fi

rosetta_controlled_profiles() {
  bun --eval 'import profiles from "./examples/rosetta/priority/controlled-profiles.mjs"; console.log(profiles.join(","));'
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
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-loops-downward.mjs --check
  fi
  check_rosetta_native 1181
fi

check_rosetta_native_and_controlled() {
  local task="$1" profiles
  profiles=$(rosetta_controlled_profiles)
  check_rosetta_native "$task"
  bun scripts/check-rosetta.mjs probe-text "$task" "$profiles" "$translator"
}

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-cubes ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-sum-first-cubes.mjs --check
  fi
  check_rosetta_native_and_controlled 13628
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-newline-omission ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-hello-no-newline.mjs --check
  fi
  check_rosetta_native_and_controlled 7485
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-standard-error ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-standard-error.mjs --check
    bun experiments/issue-57-session/build-standard-error-machine.mjs --check
  fi
  check_rosetta_native_and_controlled 1623
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/standard-error-dialects.mjs "$translator" ada,bash,matlab,gml,sql
    bun experiments/issue-57-session/standard-error.mjs "$translator" fortran,pascal,cil,lean,zig,perl,r,swift,rocq
    bun experiments/issue-57-session/standard-error.mjs "$translator" arm64,gas,llvm,nasm --nul
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-representations ]]; then
  for page in 2221 1658; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" ada,pascal,vb,csharp,csharp@5,kotlin,swift,scala,scala@2.9,groovy,dart,d,lua,lua@5.1,r "$translator"
  done
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/radix-native.mjs ada pascal fortran vb csharp csharp@5 kotlin swift scala scala@2.9 groovy dart d lua lua@5.1 r
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-arithmetic ]]; then
  LUA="${LUA:-lua5.3}" bun scripts/check-rosetta.mjs probe 1331 \
    ada,arm64,bash,cil,csharp,csharp@5,d,dart,fortran,gas,gml,groovy,java@1.4,javascript@es5,julia,jvm,kotlin,lean,llvm,lua@5.1,matlab,nasm,nim,objc,pascal,perl,php,php@5,python@2,python@3.12,python@3.13,python@3.5,r,rocq,scala,scala@2.9,sql,swift,vb,zig \
    "$translator"
  bun scripts/check-rosetta.mjs probe 563 \
    ada,arm64,cil,csharp,csharp@5,d,dart,gas,gml,groovy,java@1.4,julia,jvm,kotlin,lean,llvm,matlab,nasm,nim,objc,pascal,rocq,scala,scala@2.9,sql,swift,vb,zig \
    "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/sqlite-conditional-range.mjs "$translator"
    python3 experiments/issue-57-session/fibonacci-candidates.py --check
    LUA="${LUA:-lua5.3}" bun experiments/issue-57-session/fibonacci.mjs "$translator"
    bun experiments/issue-57-session/integer-comparison-wasm.mjs "$translator"
    bun experiments/issue-57-session/integer-comparison-jvm.mjs "$translator"
  fi
  bun scripts/check-rosetta.mjs probe 8845 javascript,c,java,python,ruby,typescript,wat "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/wasm-pretested-loop.mjs "$translator"
  fi
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-integer-comparison ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-input-programs.mjs --check
  fi
  check_rosetta_native 469
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-palindrome ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/palindrome.mjs "$translator" --binaries-only
    bun experiments/issue-57-session/python2-source-layout.mjs "$translator"
  fi
  check_rosetta_native 1541
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-quarter-square ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-quarter-square.mjs --check
  fi
  check_rosetta_native 22873
fi

if [[ "$phase" == all || "$phase" == rosetta || "$phase" == rosetta-sum-of-squares ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-sum-of-squares.mjs --check
    bun experiments/issue-57-session/r-real-printing.mjs
    bun experiments/issue-57-session/octave-real-printing.mjs
  fi
  check_rosetta_native 780
fi

if [[ "$phase" == all || "$phase" == controlled-arithmetic || "$phase" == controlled-sum-of-squares || "$phase" == controlled-loops || "$phase" == controlled-loops-for || "$phase" == controlled-loop-variants || "$phase" == controlled-loop-control || "$phase" == controlled-loop-continue || "$phase" == controlled-loop-break ]]; then
  profiles=$(rosetta_controlled_profiles)
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-length ]]; then
  bun experiments/issue-57-session/string-length.mjs "$translator" controlled
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-gcd ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-greatest-common-divisor.mjs --check
  fi
  bun experiments/issue-57-session/greatest-common-divisor.mjs "$translator" controlled
fi

if [[ "$phase" == all || "$phase" == controlled || "$phase" == controlled-tasks ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-tasks.mjs --check
    python3 experiments/issue-57-session/test-controlled-python.py
    bun experiments/issue-57-session/build-controlled-priority.mjs --check
    python3 experiments/issue-57-session/build-python-editions.py --check
    bun experiments/issue-57-session/swift-1.mjs --check "$translator"
  fi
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
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5908 5909 5994 6076 6077 6078 6439 6452 6803 6812 7349 7396 7753 12043 21840 21846 22292
elif [[ "$phase" == controlled-terminal ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5908 5994 6077 6439 6803 21846
elif [[ "$phase" == controlled-terminal-cursor ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 5909 6076 6452 6812 7396 22292
elif [[ "$phase" == controlled-terminal-colour ]]; then
  ROSETTA_VERBOSE=1 bun experiments/issue-57-session/audit-contracts.mjs "$translator" 6078 7349 7753 12043 21840
fi

if [[ "$phase" == all || "$phase" == controlled-arithmetic ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
  fi
  bun scripts/check-rosetta.mjs probe 1331 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 563 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 1022 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-sum-of-squares ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-arithmetic.mjs --check
  fi
  bun scripts/check-rosetta.mjs probe-text 780 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loops-for ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-loops-for.mjs --check
  fi
  bun scripts/check-rosetta.mjs probe 1170 "$profiles" "$translator"
  if [[ $native == 1 ]]; then
    PYTHON=python3 bun experiments/issue-57-session/python-stepped-range.mjs --natural
  fi
  bun scripts/check-rosetta.mjs probe 2331 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loops || "$phase" == controlled-loop-variants ]]; then
  bun scripts/check-rosetta.mjs probe-text 1181 "$profiles" "$translator"
  bun scripts/check-rosetta.mjs probe 564 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-continue ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-controlled-loop-control.mjs --check
    bun experiments/issue-57-session/controlled-loop-control.mjs "$translator"
  fi
  bun scripts/check-rosetta.mjs probe-text 1185 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == controlled-loop-control || "$phase" == controlled-loop-break ]]; then
  bun scripts/check-rosetta.mjs probe-text 2206 "$profiles" "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-sources || "$phase" == file-io-sources-bytes ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/build-byte-copies.mjs --check
  fi
  bun experiments/issue-57-session/file-byte-operations.mjs "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-sources || "$phase" == file-io-sources-pairs ]]; then
  ROSETTA_FILE_IO_GROUP=standard LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" sources
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-streams ]]; then
  bun experiments/issue-57-session/linked-streams.mjs "$translator" ada,pascal,fortran
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 245,10163,12142,13766 ada,pascal "$translator"
  bun experiments/issue-57-session/scalar-callbacks.mjs "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917 ada,pascal "$translator"
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/character-input.mjs "$translator"
  fi
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 2257,955,9350,6833,2190,475,476,477,478,479,7456,8068,8307,10192,11404,13823,889,2337,9712,9753,9920,1658,6131 fortran "$translator"
  bun scripts/check-rosetta.mjs probe-text 7796 fortran "$translator"
  bun experiments/issue-57-session/standard-input.mjs "$translator" --stream-only
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == file-io-binaries ]]; then
  ROSETTA_FILE_IO_GROUP=standard LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" binaries
elif [[ "$phase" == file-io-binaries-pinned || "$phase" == file-io-binaries-independent ]]; then
  ROSETTA_FILE_IO_GROUP=standard LUA=lua5.3 bun experiments/issue-57-session/verify-file-input-output.mjs "$translator" "${phase##*-}"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-file-io ]]; then
  bun experiments/issue-57-session/linked-paths.mjs "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 252,326,475,476,477,478,479,7456,7993,8068,8307,10192,10265,11404 r,lua,lua@5.1 "$translator"
  ROSETTA_FILE_IO_GROUP=extended bun experiments/issue-57-session/verify-file-input-output.mjs "$translator"
  if [[ $native == 1 ]]; then
    (
      directory=$(mktemp -d)
      trap 'rm -rf "$directory"' EXIT
      curl -fsSL --retry 3 'https://raw.githubusercontent.com/thundergnat/rc/fdad784144a8a799ab8a9c7cfb421d0b32c45ad4/resouces/mlijobs.zip' -o "$directory/mlijobs.zip"
      echo "f43a3e5e90660b44f8a5613fbcd47441fb309640d5d3d1dcf7cfc343248a936a  $directory/mlijobs.zip" | sha256sum --check
      unzip -p "$directory/mlijobs.zip" mlijobs.txt > "$directory/mlijobs.txt"
      UT_MLIJOBS="$directory/mlijobs.txt" bun experiments/issue-57-session/priority-probes.mjs "$translator" 1404
    )
  fi
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-native-arrays ]]; then
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 245,796,1917,10163,9573,722,8047,7361 dart "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917,4334,6667,7361,9573,10646 julia "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 6760,6783 c "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 10577,18874 c,cpp,java,ada,pascal "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 12998,12999,13005,13007 c,cpp,java,ada,pascal "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 11907 java "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 722,1194,1447,1548,1557,1982,2437,2635,4709,8047,10451,10591 ada,pascal "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 9984,14304,18182 pascal "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 1598,2501,2502,9701,10580,11404,12173,13386,18610 pascal "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 252,326,475,476,477,478,479,7456,7993,8068,8307,10192,10265 pascal "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-text-scalars ]]; then
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 11603,20594 ada,pascal "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-native-streams || "$phase" == rosetta-native-streams-scripts ]]; then
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 245,403,722,796,955,1194,1917,1982,5090,5191,6667,6783,7361,7671,7991,10006,10163,10577,10591,10848,11057,11603,13066,13749,18182,18335,20594 r "$translator"
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 403,722,783,955,1194,1447,1548,1557,1917,1982,2023,2190,2437,2635,3847,4426,4709,6102,6114,6667,6833,7029,7361,7581,8013,8047,9350,9712,9984,10451,10475,10591,11603,11753,12142,12206,13386,14139,14397,20594,21051 lua,lua@5.1 "$translator"
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-native-streams || "$phase" == rosetta-native-streams-compilers ]]; then
  for page in 403 7581; do
    bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" ada,pascal,csharp,csharp@5,vb,swift,kotlin,scala,scala@2.9,groovy "$translator"
  done
  bun experiments/issue-57-session/standard-input.mjs "$translator" lean,rocq,matlab,gml,zig --stream-only
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/character-input.mjs "$translator" lean,rocq
  fi
fi

if [[ "$phase" == all || "$phase" == file-io || "$phase" == rosetta || "$phase" == rosetta-native-zig ]]; then
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/character-input.mjs "$translator" zig
  fi
  bun experiments/issue-57-session/linked-streams.mjs "$translator" zig
  bun experiments/issue-57-session/linked-paths.mjs "$translator" zig
  if [[ $native == 1 ]]; then
    bun experiments/issue-57-session/radix-native.mjs zig
  fi
  bun experiments/issue-57-session/probe-rosetta-targets.mjs 252,326,403,475,476,477,478,479,7581,7993,8307,5090,9701,9984,11404,14304,18182,889,2337,9408,9712,9753,9920,18610,722,1194,1447,1548,1557,1982,2437,2635,4709,8047,9573,10451,10591,11603,11717,20594,6667,7361,1658,2221,245,1917,10163,796,377,1392,6636,7030,7713,8196,8971,9814,10805,11751,11752,11907,12953,14324,18523,18606 zig "$translator"
fi

if [[ "$phase" == all || "$phase" == portable || "$phase" == portable-syntax ]]; then
  if [[ "$phase" != all ]]; then
    bun scripts/update-meta-grammar.mjs --check
  fi
  bun experiments/verify-syntax-exchange.mjs
fi

if [[ "$phase" == all || "$phase" == portable || "$phase" == portable-programs ]]; then
  bun examples/translation/verify-portable-programs.mjs "$translator"
  if [[ $native == 1 ]]; then
    bun examples/translation/verify-exceptions.mjs "$translator"
    bun examples/translation/verify-records.mjs "$translator"
    bun examples/programs/collections/verify-native.mjs "$translator"
    bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=user-input-text,read-a-file-line-by-line,write-entire-file,command-line-arguments --translator="$translator" javascript typescript python ruby rust go wat nasm gas llvm
    bun examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=classes,polymorphism,concurrent-computing,sockets --translator="$translator" javascript python rust
    bun experiments/issue-57-session/file-lines.mjs "$translator"
    bun experiments/verify-host-io.mjs "$translator" wat
    bun examples/translation/dependent-meanings.mjs
  fi
fi
