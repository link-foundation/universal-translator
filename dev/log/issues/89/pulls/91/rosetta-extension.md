# Independent Rosetta inputs for issues 83 and 89

The controlled recipes preserve the structure extracted from the independent
Python solution. The new fixture writers infer types across calls and visit
the recipe terms recursively. Neither translator, the JavaScript reference
nor the saved output supplies the program. The supplemental digest covers the
Python source, task revision and generated sources together.

## Bash

I checked 146 additional inputs out of the 401 typed priority pages. Each
passed native Bash execution, the JavaScript reader's ontology comparison
and execution of the resulting JavaScript against every pinned run. These
are still priority drafts. Adding one source leaves other missing profiles
and binaries visible to the inventory.

The compiler distinguishes numeric expressions, quoted text, ordinary words
and packed integer vectors. A function returns a scalar through REPLY.
Page 7921 showed why the native check matters. The translation reproduced
the requested multiple return values but the original shell program lost
the second array element. The compiler now copies every element
of REPLY before a subsequent call can overwrite the result.
Other exclusions include overlapping uses of REPLY, unresolved types,
unsupported input operations and programs exceeding the screening time
budget. The retained set ran again without that screening limit.

Reproduce the checks with the [priority input instructions](../../../../../../examples/rosetta/priority.md#additional-typed-inputs).

## LLVM

The machine input builder expands counted ranges with private bounds and
reconstructs nested blocks. It walks expressions and statements recursively,
including short-circuit branches. The LLVM emitter generates a local address
for each binding, SSA values for expressions and basic blocks for branches
and loops. Vectors carry a length word, with allocation and initialization
in [vector.ll](../../../../../../examples/rosetta/priority/vector.ll).
The programs use the existing native host ABI for text and file operations.

Of 401 typed pages, 377 passed native execution and JavaScript readback.
The remaining 24 need floating-point operations, radix conversion or
filesystem operations beyond this emitter's subset. On page 2330, annotating
integer flags as booleans changed comparisons against zero during readback.
The emitter now preserves the integer representation.

## ARM64

The AArch64 emitter uses the same nested blocks as LLVM, with its own
stack layout, branch selection and procedure calls. It passes up to
eight arguments in registers and keeps operands in sixteen-byte stack slots
across calls. Local integer slots preserve flags across branches, including
the comparison in page 2330. The runtime allocates length-prefixed vectors
and provides integer and newline output.

## x86-64

AArch64, GNU assembler (AT&T syntax) and NASM (Intel syntax) share
[recursive stack evaluation](../../../../../../examples/rosetta/priority/recipe-stack.mjs).
The x86-64 emitter uses six System V integer argument registers. Literal
values outside the signed 32-bit immediate range go through a 64-bit
register. Runtime helpers align the stack before external calls, including
calls nested inside expressions. All 377 AArch64 source digests stayed
unchanged during the refactor.

For the local x86-64 checks, I assembled the AT&T inputs with Clang's
integrated assembler and the Intel inputs with NASM. I linked both with
LLD against Ubuntu's x86-64 glibc and ran the resulting ELF programs under
emulation. The documented checks use GCC on x86-64 Linux.

## Paired checks

The second reader is the hosted Rust binary at fdaa5c598, run with its
x86-64 loader on this ARM host. The paired check compares each input's
ontology with each translator's JavaScript result and runs both results
and the original source against all the pinned observations.
All 146 Bash inputs passed, as did 377 inputs each for LLVM, ARM64, GAS
and NASM. These 1,654 new inputs cover 377 distinct priority drafts.
Bash contributes 146 pinned runs and each machine profile contributes
558. I used the checked batch interface for the three assembly profiles'
Rust readbacks. Identical JavaScript outputs for the same observation
shared a run in the x86-64 checks. Each assembly source ran separately.
The ARM64 binaries ran directly on AArch64 Linux.
The 149 existing WebAssembly entries retained their original digests after
moving the nested block logic into a shared helper.

## Short-circuit file tests in binary WebAssembly

Page 7993 checks a path in the second half of a condition. To reproduce,
run `ROSETTA_VERBOSE=1 bun experiments/issue-89/wasm-stack-candidates.mjs 7993`.
Both binary readers inserted a store and load between branches to the same
exit. They then rejected the first branch with a missing jump to the end
of `wasm_dispatch16`. A path test can stay in the condition when the next
instructions compare it with zero and branch on the result. The readers
still check for live operands.

The manifest includes this regression among 18 added pages, each checked
as LLVM, ARM64, GAS, NASM, Jasmin, CIL, WAT and assembled WebAssembly.
The 39 observations passed for each profile with the JavaScript reader.
The Rust binary from 40fba91ba reproduced the failure on page 7993.
The paired CI test in `js/tests/rosetta-wasm.test.js` checks the rebuilt
Rust reader when `WASM_RUST_TRANSLATOR` points to the CLI.

## Wide integers in typed sources

Run `bun --smol experiments/issue-89/typed-candidates.mjs 8804 9408 9653 9856 10467 11743 12738 13455` without the wide option to reproduce the range and overflow failures. In C the generator in 8804 overflowed before taking the remainder, so a negative value could reach the array index. Four Java fixtures exceeded the literal range. With `--wide`, the source digest binds the new types, array elements and literal suffixes together. Java and Kotlin narrow only at array positions. The recipe validator still rejects integers outside the exact arithmetic range. The default stays narrow.

The eight additions passed native C, C++, Java and Swift execution, JavaScript readback of the typed sources, and both binary readers for JVM and WebAssembly. The two missing Bash inputs (12738 and 13455) passed Bash execution and both readers. All eight pages passed the JavaScript check of generated and independent sources in 131 textual profiles. The local Rust checks used the earlier 40fba91ba CLI. The updated Kotlin, Groovy and D readers require the rebuilt Rust job. Run `bun test js/tests/rosetta-typed.test.js` for the type, range and manifest regressions.

## Bash string comparisons and array values

Run `bun --smol experiments/issue-89/bash-probe.mjs 7713`. The state-name
puzzle previously reached the 120-second limit after printing only the
first result. Its nested loops started a subshell for each comparison.
The Bash helper now leaves its integer result in `REPLY`. Under the C
locale UTF-8 byte order gives scalar order, except when file input uses
the reserved byte for NUL. That case still compares one byte at a time.

Both the native script and its JavaScript readback passed the pinned runs
without a timeout change. JavaScript also read all 225 changed independent
Bash inputs. The state-name contract still lacks a SQL input. Five other
pages (2023, 3859, 7029, 7671 and 8170) passed their native Bash runs,
JavaScript execution after translation and both readers. Each still needs
other profiles.

Run `bun --smol experiments/issue-89/bash-recipes.mjs` for the separate
array regression. A vector constructed from two computed values used to
translate to JavaScript containing undefined `REPLY_4` and `REPLY_6`.
Both readers now restore the calls in each element. The JavaScript tests
in `bash-real.test.js` and the Rust tests in `scalar_selections` check
the array and loop forms. The reader also checks the complete body of
the older comparison helper before interpreting it as a scalar operation.
