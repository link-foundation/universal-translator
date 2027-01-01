# Rattle checks for issues [104](https://github.com/link-foundation/universal-translator/issues/104) and [88](https://github.com/link-foundation/universal-translator/issues/88)

The [previous audit](../../../../99/pulls/102/rattle-audit.md) covered Rattle's compiler,
libraries, dialect, programs and examples. This pass tests additional source trees
from the [same upstream revision](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests).
All counts below are local JavaScript results. A stable translation means the
reader accepts the emitted file and emits the same result again.

| Corpus | Earlier run | After changes |
| --- | --- | --- |
| [Prover](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/tests/prover) | [88/92](prover-before.txt.gz) | [92/92](prover-after.txt.gz) |
| Arrays, alignment, buffer lists, library and runner, including two vendor links | | [402/402](suite.txt.gz) |
| Exploratory scan of the same five trees plus FFI, first programs and language, regular files only | [671/712](more.txt.gz) | [678/712](more-after.txt.gz) |
| JavaScript Rattle test suite | | [438/438](tests.txt.gz) |

The exploratory scan overlaps the 402-file check. It includes deliberate errors
and unsupported constructs, including constants with slice patterns and some
lending futures. The [per-file log](more-after.txt.gz) records the remaining
34 failures. The automated check covers the two complete suites above.

## What changed

1. Four prover sources exposed assumptions about declaration scope and names.
   Both readers now keep ghost imports inside modules and associated item lists,
   retain repeated macro invocations and recognize local function qualifiers.
   A lower-case record constructor such as `closure { byte }` can share a name
   with its function. The parser still treats the braces after an `if`
   condition as a block.
2. The additional library and array tests exposed lost constant defaults,
   shifts mistaken for generic delimiters, and discarded arithmetic results
   emitted as named, typed locals. Both readers preserve the constant
   expressions, operator tokens and wildcard bindings.
3. The [native log](native.txt) records the pinned prebuilt compiler digest
   and revision. Under QEMU, the translated Even constructor, the lower-case
   record test and upstream `levels/block` all passed interface and MIR checks.
   Replacing the constructor's byte with `true` made MIR reject it.
   The other five translated upstream packages need core or standard library
   artifacts. The hosted check builds them. The complete Stack example comes
   from `programs/by_hand/slots`, including its specification and proof trees.

The local run used no Rust build or compiled dependencies. It establishes
neither Rust test results nor theorem acceptance. The hosted compiler script
requests proof checking for Even and the upstream labeled block. The other
five additions use interface and MIR checks only. No example program runs.

## Reproduction

From the repository root, use the pinned checkout and the tested Rust CLI
for both readers. The library group stages the two vendor links at their
original paths. The compiler check uses the prebuilt Rattle binary on Linux
x86-64 and needs memory for AnTT and the dependency interfaces.

```sh
node --test --test-concurrency=1 js/tests/rattle-*.test.js
UT_RUST=/path/to/universal-translator bash scripts/check-rattle-dialect.sh library
bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh
```

For the exploratory scan, set `tests` to the pinned checkout's `rattle/tests`
directory and leave `UT_RUST` unset for the JavaScript-only run.

```sh
mapfile -t paths < <(cd "$tests" && find arrays alignment buffer_lists ffi first_programs language library runner -type f \( -name '*.rs' -o -name '*.rt' \))
node experiments/issue-89/rattle-dialect.mjs "$tests" --include-rs "${paths[@]}"
```
