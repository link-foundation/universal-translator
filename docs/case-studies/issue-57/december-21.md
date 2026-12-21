# December 21 execution and CI investigation

## Inventory and job size

[Draft 50694631818](data/2026-12-21/draft-50694631818.log.gz) reported 1,161 incomplete contracts across 123 textual profiles at lines 485–487 before cancellation. In [run 50697283892](data/2026-12-21/pipeline-50697283892.log.gz), commit a4d0fd24 reduced the gap to 1,160 at line 778. At 00:08 UTC, line 19165 reported 61 tasks in group 1. This was the only failure among 5,146 tests. Line 21109 reports both the test and inventory failures.

Nine jobs could hold 540 tasks at 60 per job. Each additional noninteger page takes native compiler time in the two engines, including the return translations. The [local failure](data/2026-12-21/batch94-shard-before.log.gz) on the next five pages reproduced the same error. With 549 pages the new matrix assigns [45 or 46 pages to each of twelve jobs](data/2026-12-21/batch94-shard-count.log.gz). It retains the 1,380 second command budget and the 60 task safety check. Compare the flattened job assignments against the complete noninteger list for duplicates and omissions. Check the [assignment](data/2026-12-21/batch94-shard-after.log.gz) and [workflow tests](data/2026-12-21/batch94-shard-tests.log.gz) after any matrix change. Hosted durations remain to be measured.

## Reproducing the path, scope and overflow failures

1. On the parent of e9e7ab25 run the fixture path test from that commit with `bun test js/tests/io.test.js -t 'spaces inside'`. [Page 4709 failed at line 12](data/2026-12-21/batch94-idx-unit.log.gz) before launching a program. The path validator rejected the file named `first text`. Permit internal spaces within a component. Reject surrounding whitespace, empty components, separators within names and parent traversal. [All 25 I/O tests](data/2026-12-21/batch94-path-test.log.gz) passed.
2. On the parent of b227cf68 run its new test with `bun test js/tests/lexical-counters.test.js -t 'expires a Go'`. A Go branch introduces `k` with `:=`. A later `for k := 1` uses an update of two and lowers to a while loop. Both declaration passes dropped inferred bindings at block exit but retained explicit declarations. The [first translation](data/2026-12-21/batch94-scope-before.log.gz) writes to an expired variable. The [native run](data/2026-12-21/batch94-blum-native.log.gz) reports an ontology mismatch at line 7 and Rust E0425 at line 9. Both engines now remove newly introduced block locals while preserving earlier reads, outer bindings and function-scoped names. [14 JavaScript tests](data/2026-12-21/batch94-scope-test.log.gz) passed. The corresponding Rust test is in `rust/tests/lexical_counters.rs`.
3. Separately, removing the i64 annotation from the independent Rust count on page 18669 reproduces the multiplication overflow at lines 3–4 of the same native log. The frequency times 100,000 exceeds the inferred i32 range. The integer calculation now uses i64. An [independent smallest-factor sieve](data/2026-12-21/batch94-oracle.log.gz) checks the first 50 values, the 26,828th, four six-digit ranks and final digit frequencies. The 400,000th term is 8,802,377.

## Direct translation and execution

| Page  | Behavior and input conventions                                                                                                                                            | Native sources and directions                            | Additional targets                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| 7373  | Both games, all ordered weapon pairs, repeated guesses, invalid choices and EOF. Sample earlier choices with one initial ticket per weapon and reject out-of-range draws. | [17 checks](data/2026-12-21/batch94-rps-native.log.gz)   | [7 targets](data/2026-12-21/batch94-rps-more.log.gz)   |
| 4709  | Construct postings once for file arguments. Intersect successive search terms, including duplicates.                                                                      | [17 checks](data/2026-12-21/batch94-idx2-native.log.gz)  | [7 targets](data/2026-12-21/batch94-idx2-more.log.gz)  |
| 10591 | Execute a self-modifying greeting and byte echo. Check EOF independently of 0, 128 and 255.                                                                               | [17 checks](data/2026-12-21/batch94-sub-native.log.gz)   | [7 targets](data/2026-12-21/batch94-sub-more.log.gz)   |
| 7993  | Create and append tab-separated books using single-line fields without tabs. Order by date and break ties by insertion order. Query each category.                        | [17 checks](data/2026-12-21/batch94-rows2-native.log.gz) | [7 targets](data/2026-12-21/batch94-rows2-more.log.gz) |
| 18669 | Enumerate distinct prime pairs congruent to three modulo four. Compute percentages to three decimal places.                                                               | [17 checks](data/2026-12-21/batch94-blum2-native.log.gz) | [7 targets](data/2026-12-21/batch94-blum2-more.log.gz) |

```sh
bun experiments/issue-57-session/build-priority.mjs --check 7373 4709 10591 7993 18669
node --max-old-space-size=64 experiments/issue-57-session/blum-integers.mjs --check
bun experiments/issue-57-session/priority-probes.mjs - 7373 4709 10591 7993 18669
for page in 7373 4709 10591 7993 18669; do
  bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" c,cpp,java,perl,ruby,php,typescript
done
```

These results cover the JavaScript engine. The Rust engine and ES5 runtime require hosted checks. The [inventory](data/2026-12-21/batch94-final-inventory.log.gz) shows 1,137 inputs per priority language. Of 1,793 tasks, 633 have all inputs, 504 have partial inputs and 656 have none. The complete native matrix remains blocked. [The requirements and roadmap](december-20.md) still apply.

## Shared UTF-8 streams and files

The [earlier hosted checks](data/2026-12-21/manual-50683155892.log.gz)
at 654e8781 ended at 00:15 UTC. Lines 58438, 93665, 100695, 123507,
125846, 133344 and 135660 show seven priority jobs failing after 355 to
675 seconds. These were the [array, radix, closure and arithmetic failures](december-20-files.md#quotient-tables-expression-trees-and-sqlite-bounds)
and the binary input failure. None reached the 1,380 second limit.
Line 179440 records 1,163 incomplete contracts. The [next completed manual
run](data/2026-12-21/manual-50692576133.log.gz) reported 1,161 at line 29445. Lines 10817, 11671 and 19410–19413 reproduce the [four missing
C translations](december-20-files.md#missing-c-examples-and-parity).
The managed file check crossed its 210 second warning threshold at
line 4358 and finished successfully.

The writers offered line and byte operations in nine additional profiles.
The registry, readers and test runner each used separate lists. Character
input and UTF-8 text files stopped at emission. Apply the standard input
tests from 0d2d0284 to its parent and run
`bun test js/tests/standard-input.test.js` to see [28 failures](data/2026-12-21/batch95-red.log.gz).
The stream flag now identifies the same operations for both translators
and the library loader. File operations with distinct semantics still
require separate bindings. The [twelve missing translations](data/2026-12-21/batch95-drift.log.gz)
now have checked examples. [197 focused tests](data/2026-12-21/batch95-tests.log.gz)
passed in Bun.

Run the following on each revision to compare the first failed stage by
page and target. The probe returns nonzero for any remaining gap.
It checks both directions through the JavaScript engine. The inputs come
from the same 504 priority tasks in each run.

```sh
bun experiments/issue-57-session/priority-readback.mjs csharp csharp@5 kotlin scala scala@2.9 vb groovy swift swift@1
bun experiments/issue-57-session/linked-streams.mjs - csharp,csharp@5,vb,kotlin,swift
```

| Profile                                   | [Before](data/2026-12-21/batch95-original.jsonl.gz) | [After](data/2026-12-21/batch95-after.jsonl.gz) |
| ----------------------------------------- | --------------------------------------------------: | ----------------------------------------------: |
| C# and C# 5, each                         |                                                 430 |                                             473 |
| Kotlin, Scala, Scala 2.9 and Groovy, each |                                                 428 |                                             471 |
| Visual Basic                              |                                                 315 |                                             339 |
| Swift and Swift 1, each                   |                                                 416 |                                             459 |

Of 4,536 pairs, 368 more reproduced the original meaning and 21 advanced
to a reader failure. No previously successful pair failed. The [native
checks](data/2026-12-21/batch95-native.log.gz) on five profiles compare
mixed character and line reads, an astral scalar, NUL, EOF, CRLF, a final
CR, BOM preservation, empty input, replacement and file creation on
append. The CI probe also checks Scala, Scala 2.9, Groovy and both
translators. A period Swift 1 compiler is still missing.
These measurements do not supply independent programs. The [inventory](data/2026-12-21/batch95-final-inventory.log.gz)
still fails for 1,160 tasks.

## Swift and Visual Basic interpolation

At 00:29 UTC the [draft checks at d48429c0](data/2026-12-21/pipeline-50699291891.log.gz) reported 5,153 passing Bun tests (line 20927). The inventory still reported 1,160 incomplete contracts (line 779), the only failing job in the summary on line 21243. A [separate run at fab7d46a](data/2026-12-21/job-156423701023.log.gz) still used the old C writer. Lines 2200–2202 show both engines rejecting captured functions. The [JavaScript engine rerun](data/2026-12-20/batch93-compose-after.log.gz) used the environment record introduced by eb6823f8. The hosted check for that change is still needed.

The [generated sources](data/2026-12-21/batch96-samples.log.gz) show two problems. Swift argument strings containing parentheses and Visual Basic arguments containing quotes ended the surrounding interpolated text early. Visual Basic also emits a line break either literally or by joining strings with `vbLf`. Its reader rejected both spellings. Both readers now track the delimiter of each nested call and quoted argument and interpret doubled braces and quotes in the enclosing language. Literal line joins require an unshadowed constant.

Apply the tests from dbef7dc0 to its parent and run
`bun test js/tests/language-versions.test.js -t 'nested Swift|Visual Basic'`.
[Three tests failed](data/2026-12-21/batch96-first.log.gz). With both readers updated, [278 focused Bun tests passed](data/2026-12-21/batch96-tests-final.log.gz) and the [parity inventory](data/2026-12-21/batch96-check.log.gz) matched. Rust compilation and the corresponding Rust tests still require a hosted run.

Run `bun experiments/issue-57-session/priority-readback.mjs vb swift swift@1` on the same 504 tasks per profile. Compared with [the stream changes](data/2026-12-21/batch95-after.jsonl.gz), [the new pass](data/2026-12-21/batch96-after.jsonl.gz) and [repeat](data/2026-12-21/batch96-confirm.jsonl.gz) agreed byte for byte. Visual Basic rose from 339 to 467, Swift and Swift 1 from 459 to 482 each. All 174 changed pairs recovered semantic equivalence. Native Visual Basic and current Swift also matched the JavaScript engine's expected observations on [250](data/2026-12-21/batch96-250-native.log.gz), [402](data/2026-12-21/batch96-402-native.log.gz), [634](data/2026-12-21/batch96-634-native.log.gz) and [955](data/2026-12-21/batch96-955-native.log.gz).

## Identifier case, callable types and integer bases

At 00:48 UTC the [run for 8833bdd4](data/2026-12-21/pipeline-50701698280.log.gz)
recorded 5,174 passing Bun tests at line 21033. The task inventory on line 482
still lacked 1,160 complete contracts. It was the only failed job listed
at line 21349.

### Names in case-insensitive languages

The [generated programs](data/2026-12-21/batch97-samples.log.gz) for 6667 and
7361 lost the distinction between differently cased bindings. A single
case-insensitive lookup could now select a different variable. Both writers
reuse the reversible hex encoding for names that would change under folding.
They also protect the encoding prefix. Imported programs must reserve that
prefix. Long encoded names can exceed compiler limits, such as Fortran's
63-character limit.

Apply the identifier tests from cb4f2a6a to 8833bdd4 and run
`bun test js/tests/identifiers.test.js -t 'separates case'`.
[Four cases failed](data/2026-12-21/batch97-red.log.gz). With the change,
[63 tests passed](data/2026-12-21/batch97-final.log.gz). Of the same 2,016
[original](data/2026-12-21/batch97-before.jsonl.gz) and
[repeated](data/2026-12-21/batch97-after.jsonl.gz) round trips, only those
two tasks changed in each language. Visual Basic recovered 469 of 504,
Ada 368, Pascal 411 and Fortran 405. Visual Basic and Fortran executed
[6667](data/2026-12-21/batch97-6667-after.log.gz) and
[7361](data/2026-12-21/batch97-7361-after.log.gz) locally. Ada and Pascal
still require the hosted toolchains.

### Swift closures and Visual Basic delegates

The readers stopped at the comma after a Swift escaping callback or
the dot in a qualified Visual Basic delegate type. Reproduce by running
`bun test js/tests/arrow-functions.test.js` with the new tests on 928ecde5.
The [first run](data/2026-12-21/batch98-red.log.gz) shows ten failures.
The readers now recover the parameter and return types. They check a
referenced function against its delegate signature and only unwrap
`Invoke` on a known delegate. [105 tests passed](data/2026-12-21/batch98-final.log.gz),
including the tests for unrelated members and malformed signatures.

The [new measurements](data/2026-12-21/batch98-after.jsonl.gz) recovered
472 of 504 Visual Basic cases and 485 each for Swift and Swift 1.
The [nine changes](data/2026-12-21/batch98-delta.log.gz) across 1,512
pairs correspond to the [245](data/2026-12-21/batch98-245-confirm.log.gz),
[1917](data/2026-12-21/batch98-1917-confirm.log.gz) and
[10163](data/2026-12-21/batch98-10163-confirm.log.gz) native checks on
Visual Basic and current Swift.

### Signed integer bases

Run `bun test js/tests/integer-literals.test.js` with the tests from
f4fce9a0 on fb14d329. [Line 14](data/2026-12-21/batch99-first.log.gz)
shows the missing formatter. Both [2221](data/2026-12-21/batch99-2221-red.log.gz)
and [1658](data/2026-12-21/batch99-1658-red.log.gz) failed to emit on eight
profiles. Swift, Swift 1, Visual Basic, Scala, Scala 2.9, Groovy, Dart and D
now share the two engines' runtime definitions. Parsers check each ASCII digit
and test for overflow before multiplying. The formatter rejects values outside
the safe integer range. [All 16 pairs](data/2026-12-21/batch99-readback.log.gz)
round-tripped. [46 focused tests](data/2026-12-21/batch99-final.log.gz)
passed and the [parity audit](data/2026-12-21/batch99-check.log.gz) checked
4,595 entries with 33 known gaps.

Run `bun experiments/issue-57-session/radix-native.mjs vb swift`.
An independent BigInt calculation checks both signs, the safe limit and
the first overflowing magnitude for bases 2 through 36. [All 210 results
per target matched](data/2026-12-21/batch99-bounds.log.gz). The arithmetic
CI phase exercises five additional profiles. Swift 1 has only a semantic
comparison here. These read-back measurements add no independent source
programs to the inventory.

## Program arguments and filesystem operations

Run `bun test js/tests/objpak.test.js -t 'preserves program-name'` with
the test from b4acb8d8 on cdfd391a. [Line 11](data/2026-12-21/batch100-args-first.log.gz)
rejects C# before emission. Both translators now preserve the boolean
launcher flag in a linked call on Swift and .NET. [110 tests passed](data/2026-12-21/batch100-objpak.log.gz).
The JavaScript translator's output ran on Swift, C#, C# 5 and Visual Basic
for the [argument list](data/2026-12-21/batch100-403.log.gz) and
[argument processing](data/2026-12-21/batch100-7581.log.gz)
([C# editions](data/2026-12-21/batch100-7581-csharp.log.gz)).

Apply the path test from e26af25e to b4acb8d8 and run
`bun test js/tests/standard-input.test.js -t 'path operations'`.
[Line 11](data/2026-12-21/batch101-path-first.log.gz) reports the first
missing Swift operation. The linked libraries now implement all eleven
operations on nine profiles. The POSIX path functions use file descriptors,
the JVM libraries use NIO, and the .NET functions use System.IO. Directory
comparisons use scalar order even when UTF-16 code unit order differs.
[165 focused checks](data/2026-12-21/batch101-js.log.gz) passed.
[Parity](data/2026-12-21/batch101-check.log.gz) covers 4,598 entries with 33 known gaps.

Run `bun experiments/issue-57-session/linked-paths.mjs - javascript,swift,vb,csharp,csharp@5,kotlin`.
The [first execution with valid names](data/2026-12-21/batch101-native2.log.gz)
printed the directory but neither byte count on .NET. Run
`dotnet run --file experiments/issue-57-session/trace-link-resolution.cs`
on .NET 10. [Lines 1–6](data/2026-12-21/batch101-dotnet-trace.log.gz)
show that the dangling link itself passed File.Exists, and resolving
a relative link name returned a target rooted at `/`. Passing an
absolute link name before checking its target restored both counts.
[All three .NET results](data/2026-12-21/batch101-native3.log.gz)
match, including the final bytes after truncation. [Kotlin passed](data/2026-12-21/batch101-kotlin.log.gz)
with a 256 MiB compiler heap after its preloader exhausted the local
160 MiB heap. The hosted file I/O phase also checks Scala and Groovy with
both engines. A period Swift 1 toolchain remains unavailable here.

The [4,536 read-back checks](data/2026-12-21/batch101-after.jsonl.gz)
on the 504 four-language tasks now give [4,382 equivalent pairs](data/2026-12-21/batch101-delta.log.gz),
up from 4,284 with no previously equivalent pair lost. Both Swift
profiles reached 504. This measures the JavaScript engine reading its
own generated programs. Independent inputs and execution are separate
requirements. The strict gate still counts 1,160 incomplete tasks.

[Run 50686769615](data/2026-12-21/manual-50686769615.log.gz) lines 99259–99260
show the two missing C closure environments on page 1917 in an earlier
revision, addressed by eb6823f8. [Run 50703608700](data/2026-12-21/pipeline-50703608700.log.gz)
at cdfd391a reports 5,183 Bun passes at line 20893 and the inventory
failure at lines 776 and 21209. The manual Rust test and parity job at
that revision passed.

## Launcher arguments and array ownership

At e9ab72a9 the [launcher regression](data/2026-12-21/batch102-entry-first.log.gz)
failed for Scala and Kotlin. The new entries pass the original argument
vector before executing user code. The reader verifies the entry parameters
and the setup call before removing that call. In Groovy a blank line after
a function counted as the first executable statement. The [first pass](data/2026-12-21/batch102-focus.log.gz)
missed four scripts and the [trace](data/2026-12-21/batch102-script.log.gz)
showed the extra statement. Skipping blank lines and comments made
[all 48 pairs](data/2026-12-21/batch102-focus2.log.gz) equivalent.
Kotlin ran [403](data/2026-12-21/batch102-native403.log.gz) and
[7581](data/2026-12-21/batch102-native7581.log.gz). The [focused suite](data/2026-12-21/batch102-final2.log.gz)
passed 166 tests.

At dbd1bd1c [array growth failed on C#](data/2026-12-21/batch103-before.log.gz).
The linked helpers copy the array and rebind its sole local owner. This
would change what another reference sees, so both engines exclude
aliased arrays and parameters. The [first Kotlin regression](data/2026-12-21/batch103-shadow-first.log.gz)
also caught an unrelated local function being interpreted as a library call.
Both readers now check for a shadowing definition.
Run `bun test js/tests/{objpak,array-growth}.test.js` with the tests from
dbd1bd1c and 2bbb75d3 applied to their respective parents to reproduce.
[All 98 pairs](data/2026-12-21/batch103-focus.log.gz) and
[186 focused tests](data/2026-12-21/batch103-tests.log.gz) passed.
Page [722](data/2026-12-21/batch103-native722.log.gz) ran on C#, C# 5,
Visual Basic and Kotlin, and [10451](data/2026-12-21/batch103-vb10451.log.gz)
ran on Visual Basic. Hosted verification includes Groovy, both Scala profiles
and the Rust translator.

The [complete comparison](data/2026-12-21/batch103-after.jsonl.gz) raised
JavaScript engine equivalence from 4,382 to 4,516 of 4,536 with
[no losses](data/2026-12-21/batch103-delta.log.gz). The 20 remaining
failures involve radix conversion and callbacks. The [inventory log](data/2026-12-21/job-156463212941.log.gz)
at e9ab72a9 still reports 1,160 incomplete tasks at lines 480–482 even
though the twelve priority directions pass at lines 496–513. Generated
programs cannot stand in for independent inputs.

## Radix conversion and typed callbacks

Of the previous 20 failures, six affected pages 1658 and 2221. Apply the
integer literal tests from 21f6368d to 66441054 and run
`bun test js/tests/integer-literals.test.js -t 'nested radix'`.
The [first failure](data/2026-12-21/batch104-before.log.gz) at line 11
shows a missing C# formatter. Adding the adapters exposed another
[error at line 11](data/2026-12-21/batch104-width-before.log.gz).
The function returning the parsed value still declared a 32-bit result.
Both writers now propagate the wider scalar type through calls when a
program parses a radix. Both readers accept the emitted literal suffix.

[All 116 tests](data/2026-12-21/batch104-final.log.gz) passed.
Run `bun experiments/issue-57-session/radix-native.mjs csharp csharp@5 kotlin`.
The [native checks](data/2026-12-21/batch104-oracle.log.gz) compare
210 results on each profile, including negative numbers and the safe
integer boundaries in each base from 2 through 36. Both
[1658](data/2026-12-21/batch104-native1658.log.gz) and
[2221](data/2026-12-21/batch104-native2221.log.gz) passed on all three.

For the other 14 failures, apply the arrow function tests from 96b4bbec to
21f6368d and run `bun test js/tests/arrow-functions.test.js`.
The [failure log](data/2026-12-21/batch105-before.log.gz) shows a
parenthesized expression ending at a typed parameter on line 16,
a declaration breaking at a comma on line 57 and an unrecognized
`System.Func` on line 196. C# delegates with scalar arguments now
carry a function signature. Kotlin and Scala readers recognize the
function type and method reference syntax. Groovy can infer an erased
closure's signature from its calls, and an unrelated method called
`call` retains its receiver. Both engines have tests for malformed
signatures and application-specific types.

[All 18 callback pairs](data/2026-12-21/batch105-focus.log.gz)
and [121 focused tests](data/2026-12-21/batch105-check-tests.log.gz)
passed in the JavaScript engine. Native execution passed on C#, C# 5
and Kotlin for [245](data/2026-12-21/batch105-native245.log.gz),
[1917](data/2026-12-21/batch105-native1917.log.gz) and
[10163](data/2026-12-21/batch105-native10163.log.gz).
[Parity inventory](data/2026-12-21/batch105-check-inventory.log.gz)
records 4,601 entries and 33 known gaps.

Run `bun experiments/issue-57-session/priority-readback.mjs csharp csharp@5 kotlin scala scala@2.9 vb groovy swift swift@1`.
At 96b4bbec the [4,536 generated round trips](data/2026-12-21/batch105-after.jsonl.gz)
all preserved meaning in the JavaScript engine, up from 4,516 with
[no losses](data/2026-12-21/batch105-delta.log.gz). The corpus still needs
independent inputs for these profiles, native execution and Rust checks.
The probe never counts a translation as an independent source.

## Thinning, typed formatting and leading powers

The [run at e9ab72a9](data/2026-12-21/pipeline-50705259742.log.gz)
reported 5,183 Bun passes on line 20,682. The inventory on line 776
still had 1,160 gaps. GitHub cancelled the run during the next push.
At 692814fa the [inventory job](data/2026-12-21/job-156473072287.log.gz)
still failed on lines 504–506. Lines 520–537 confirm all twelve direct
translations of 1,137 inputs each in the JavaScript engine.

For page 9753, the [first failure](data/2026-12-21/batch106-native.log.gz)
affected all three translations out of Go. The parser recognized a call
to `fmt.Sprint`, but only `fmt.Sprintf` had a rule for constructing text.
The [control](data/2026-12-21/batch106-check-native.log.gz) explicitly
supplied the format and passed all 17 checks. To reproduce the smaller
failure, apply the tests from 6aad49e3 to a42a3f43 and run
`bun test js/tests/rust-texts.test.js -t 'single computed value'`.
The [old reader](data/2026-12-21/batch107-before.log.gz) kept a
`Call` on line 14. Both engines now look up the library spelling,
check the import and resolve the argument's type. A single integer
converts to text and a string retains its value. Calls with adjacent
numbers can insert spaces, so the regression tests keep multiple
arguments unresolved. Other tests cover arrays, booleans, floating
point values and missing imports.

The [258 tests](data/2026-12-21/batch107-tests.log.gz) and
[parity inventory](data/2026-12-21/batch107-parity-verified.log.gz)
passed locally. Run `node experiments/issue-57-session/thinning.mjs`
to compare a circular-run test with a transition count. Every
[3×3 and 4×4 image](data/2026-12-21/batch107-raster.log.gz) agreed,
including the unchanged border and the final fixed point.
The [six examples](data/2026-12-21/batch107-final-native.log.gz) use
the original Go call and include the published 32×10 image.
[Seven other native targets](data/2026-12-21/batch107-final-more.log.gz)
also passed.

On page 12699 the four implementations advance from one leading-digit
match to the next by adding integer shifts on the logarithm scale.
For 123, the possible gaps are 196, 289 and 485. For 12, shifts of
20 and 30 revisit subsets of the overlap for 10. The
[first check](data/2026-12-21/batch108-rank.log.gz) incorrectly counted
these as new intervals. Run
`python3 -I experiments/issue-57-session/leading-powers.py`
to derive the shifts and verify the results independently. For each
exponent, two sums of integer floors count all matching powers up to
it and up to its predecessor. The lower and upper bounds on those sums
agree for [all eleven ranks](data/2026-12-21/batch108-rank3.log.gz).
The 678,910th match for 123 has exponent 193,060,223. The
[direct checks](data/2026-12-21/batch108-native.log.gz) and
[seven extra executions](data/2026-12-21/batch108-more.log.gz) passed.
The 15-place shifts are verified for these inputs. Error can accumulate
at larger ranks.

At ab13638e the [inventory](data/2026-12-21/batch108-inventory.log.gz)
counts 633 populated, 506 incomplete and 654 absent tasks. Each priority
language has 1,139 inputs. The additional executions used the JavaScript
translator. Rust engine checks remain open.

## Fibonacci powers and Python editions

The [full workflow at cdfd391a](data/2026-12-21/manual-50703627519.log.gz)
finished at 02:05 UTC. The Rust tests and all twelve priority groups passed,
including the Go scope regression and the ES5 runtime. Lines 275 and
186710 report the remaining 1,160 incomplete or missing contracts.
The [draft run at 692814fa](data/2026-12-21/pipeline-50708386517.log.gz)
was interrupted at line 8119. The [next draft run](data/2026-12-21/pipeline-50710023725.log.gz)
checked 1,139 inputs in each of twelve directions at lines 792–810 and
reported 5,196 passing Bun tests at line 20909. The inventory failed at
line 777.

[Page 12717](../../../examples/rosetta/priority/fibonacci-matrix.mjs)
computes powers of the symmetric Fibonacci matrix from the most significant
bit. For large indices the programs track a leading window and a residue
modulo 10²⁰. Run `python3 -I experiments/issue-57-session/fibonacci-matrix.py`
to check all [ten answers](data/2026-12-21/batch109-bounds.log.gz).
The check multiplies full matrices from the other end of the bit sequence,
rounding down and up separately after each operation. Both bounds agree
on the digit count and leading digits through index 2⁶⁴. Fast doubling
checks the tail independently. This bounds the errors for the tested
indices. The [source checks](data/2026-12-21/batch109-unit.log.gz),
[17 behavior and translation checks](data/2026-12-21/batch109-native.log.gz)
and [seven other native profiles](data/2026-12-21/batch109-more.log.gz)
passed with the JavaScript engine.

At 28b71442 the [Rust job](data/2026-12-21/job-156479776434.log.gz)
failed at lines 12552 and 12579–12580. Run
`cargo test -j 1 --test objpak argument_helpers_require_the_real_entry_parameters`
on that commit. Removing the semicolon from the mutation pattern made
Rust's global replacement rename both the entry parameter and the value
forwarded to the library in C, C++ and Java. The reader correctly recognized
a valid launcher. JavaScript replaced only the first occurrence. Both tests
now require consistent renames to work and separately change just the setter.
The [JavaScript regression](data/2026-12-21/batch111-argv.log.gz) passed.
The Rust assertion now includes the language and changed program.

Run the same command on either side of the Python changes.

```sh
bun experiments/issue-57-session/priority-readback.mjs python@2 python@3.5 python@3.12 python@3.13
```

The [initial run](data/2026-12-21/batch110-before.jsonl.gz) found 49
Python 2 failures among 507 priority drafts. Both translators had disabled
text files and directory operations for Python 2. The common library
assumed Unicode objects, pathlib and Python 3 exception types.
Apply the test in 5b5f98b4 to 11b5ada0 and run
`bun test js/tests/versions.test.js -t 'shared UTF-8 input'` to see the
[missing bindings](data/2026-12-21/batch110-red.log.gz) at line 11.
The library validates UTF-8 input and keeps bytes on Python 2.7. It checks
existence before resolving paths and distinguishes an existing directory
from other creation errors. The [initial test run](data/2026-12-21/batch110-tests.log.gz)
also found a stale list of supported file targets. All
[137 tests](data/2026-12-21/batch110-green.log.gz) passed after updating it.

The [x86 executable](data/2026-12-21/batch110-setup.log.gz) lacked a
matching loader here. The [native packages](data/2026-12-21/batch110-setup-arm.log.gz)
record the corresponding arm64 downloads and digests. Both
[stream boundaries](data/2026-12-21/batch110-streams.log.gz) and
[temporary directory operations](data/2026-12-21/batch110-paths.log.gz)
passed on Python 2.7, 3.5, 3.12 and 3.13. Under Python 2.7 the
[49 file cases](data/2026-12-21/batch110-files.log.gz) passed. Among the
[other 458](data/2026-12-21/batch110-other.log.gz), only page 7361 failed
at lines 118–122. Our parser accepted a Greek identifier that Python 2.7
rejects even with the UTF-8 source declaration.

Apply the identifier test in 4ed18dbf to 6d8f5dae and run
`bun test js/tests/identifiers.test.js -t 'literal escape names in python@2'`.
The [failure](data/2026-12-21/batch111-red.log.gz) shows the literal
letters. Both engines now reuse the reversible ASCII spelling and protect
the escape prefix itself. Rebinding one symbol must change meaning.
[67 tests](data/2026-12-21/batch111-tests.log.gz) and
[12 native probes](data/2026-12-21/batch111-natives.log.gz) passed.
The JavaScript translator now recovers all
[2,028 pairs](data/2026-12-21/batch111-after.jsonl.gz). The hosted
priority jobs exercise both engines on these editions. The
[group selection regression](data/2026-12-21/batch112-unit.log.gz)
ensures generated translations cannot satisfy independent input requirements.
The [inventory](data/2026-12-21/batch112-inventory.log.gz) counts
633 populated, 507 incomplete and 653 absent tasks.

## Scalar arrays and title search

At c333d267 the [draft checks](data/2026-12-21/pipeline-50712277708.log.gz)
counted 653 absent and 507 partial tasks at line 582. Only the inventory
blocked the draft at line 21168. The [previous full run](data/2026-12-21/manual-50710048819.log.gz)
failed the argument setter check at lines 31452–31455.
The [next Rust job](data/2026-12-21/job-156485717686.log.gz) passed
the launcher test but failed at lines 12698–12701. The test at
`rust/tests/ontology.rs:2533` still expected Python 2 file reads to fail.
Reproduce with `cargo test -j 1 --test ontology standard_input_preserves_order_independently_of_file_support`.
Commit 5f2522b1 requires file I/O, excludes standard input from the
recovered tree and compares meaning.

Page 18182 searches all 1,793 pinned titles for four queries. The independent
oracle counts overlapping pairs per word and sorts by score. The four
programs consume positions once and break ties in file order. They check
repeated pairs, tabs, punctuation, non-ASCII case and a short result list.
The [17 priority checks](data/2026-12-21/batch113-native.log.gz) passed with
the JavaScript engine. The [wider probe](data/2026-12-21/batch113-more.log.gz)
found C and Perl rejected the scalar array. Apply the JavaScript tests from
1b9eec7e to its parent and run
`bun test js/tests/text-operations.test.js -t 'owned scalar sequence'`.
The [errors](data/2026-12-21/batch114-red.log.gz) at lines 11, 26 and 41
also include ES5. Its existing regular expression already handles pairs.

Both writers now split decoded Perl strings and store C UTF-8 scalar strings
alongside a pointer table. Length checks follow the verified helper through
function parameters. The [original diagnostic](data/2026-12-21/batch114-parameter.log.gz)
exposed a missing binding in the C reader. The [regression](data/2026-12-21/batch114-parameter-green.log.gz)
also rejects a forged length. The standalone runner originally
[missed the C header](data/2026-12-21/batch114-native-before.log.gz).
Both [default](data/2026-12-21/batch114-native.log.gz) and
[common library](data/2026-12-21/batch114-common.log.gz) checks now pass.
Looking up the same query array scanned all previous allocations inside
a nested loop for over a minute. Moving a match to the front of the cleanup
list reduced the [C probe](data/2026-12-21/batch114-elapsed.log.gz) to
1.09 seconds including compilation. Run it with
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 18182 c,perl`.

The [reader comparison](data/2026-12-21/batch114-readback.log.gz)
passed for all three targets. [C and Perl](data/2026-12-21/batch114-faster.log.gz)
matched every observation, as did [ES5 on modern Node](data/2026-12-21/batch114-es5.log.gz).
The pinned Node 0.10 binary requires a different loader here. CI checks the
pinned version. The [203 focused tests](data/2026-12-21/batch114-final.log.gz)
passed. The [inventory](data/2026-12-21/batch114-inventory.log.gz)
still requires 508 partial contracts and 652 missing ones.

## Autograms, prime pairs and lucky numbers

Each of the three additions passed all 17 priority checks in the JavaScript
engine. See the [autogram](data/2026-12-21/batch115b-native.log.gz),
[tetraprime](data/2026-12-21/batch116-native.log.gz) and
[lucky number](data/2026-12-21/batch117-native.log.gz) observations.
Each also passed the [eleven additional targets](data/2026-12-21/batch117-more.log.gz).
The ES5 executions used modern Node locally. The historical runtime runs in CI.

- Page 14304 checks all eight sentences and eight variants. Replacing the
  only b with c also changes the claimed letter. The [first run](data/2026-12-21/batch115-native.log.gz)
  exposed the false negative. Keep the valid substitution and check an
  incorrect count separately.
- Page 18762 visits both neighbors of each prime through ten million.
  Run `node experiments/issue-57-session/tetraprimes.mjs --check` to
  [compare](data/2026-12-21/batch116-oracle-check.log.gz) the compact
  sieve against an independent sieve over all integers.
- Page 9984 exercises 19 command lines, including invalid options and
  selection by value or position. The [direct sieve](data/2026-12-21/batch117-checked.log.gz)
  checks the reverse rank calculation through the 10,000th member of both
  sequences. Run `node experiments/issue-57-session/lucky.mjs --check`.

The [inventory](data/2026-12-21/batch117-inventory.log.gz) now has 1,144
inputs per priority language. It still reports 633 populated, 511 partial
and 649 absent tasks. None are stale.

## Ada arrays, text and arguments

Run `bun experiments/issue-57-session/priority-readback.mjs ada` to compare
all 511 partial contracts. The JavaScript engine recovered
[372 initially](data/2026-12-21/batch118-before.jsonl.gz) and
[427 after the changes](data/2026-12-21/batch121-after.jsonl.gz).
The remaining 84 include 23 requests for file lines and ten for single
character input. A successful read-back does not establish native behavior.

- Apply the tests from d8aa6143 to its parent and run
  `bun test js/tests/real-numbers.test.js -t Ada`. The [failures](data/2026-12-21/batch118-red.log.gz)
  at lines 11 and 37 exposed a missing array type and an assumption that
  every initializer has an elements list. The array can take its bounds
  from a function result. GNAT then rejected three literal tabs.
  After encoding ASCII controls as named Latin-1 constants, all
  [50 native cases](data/2026-12-21/batch118-confirm.log.gz) passed.
  [Ada and Pascal](data/2026-12-21/batch118-compiler3.log.gz) also preserved
  the two case-sensitive examples.
- The [next three failures](data/2026-12-21/batch118-direct.log.gz)
  required decoded scalar sequences, command-line arguments and space for
  a large sieve. Apply the tests from d8d10959 and 378a0c64 to their respective
  parents. Run `bun test js/tests/text-operations.test.js -t 'owned scalar sequence'`
  and `bun test js/tests/objpak.test.js -t 'preserves program-name inclusion'`.
  Check the [reversed combining mark](data/2026-12-21/batch119-unicode.log.gz)
  and [empty and UTF-8 argument boundaries](data/2026-12-21/batch120-unicode.log.gz).
  The [golden comparison](data/2026-12-21/batch121-examples.log.gz) caught
  the GML dialect losing its runtime alias. Selecting helpers by runtime
  syntax [restored the examples](data/2026-12-21/batch121-gml.log.gz).
- The ten-million limit exhausted an 8 MiB stack. Allocating on the heap
  without reclamation [failed after ten calls](data/2026-12-21/batch121-allocate.log.gz).
  Compile `experiments/issue-57-session/ada_local_pool.adb` with
  `gnatmake -gnat2022 -gnatwa -gnatwe`. Run with `ulimit -d 262144` and
  `ulimit -s 8192` in a subshell. Removing the pool, its import and the
  storage clause reproduces exhaustion. The local pool [completed all
  twelve calls](data/2026-12-21/batch121-exp.log.gz). Both engines use it
  for dynamic and large filled arrays and require matching ownership and
  zero-based bounds on read-back. The [native probes](data/2026-12-21/batch121-native.log.gz),
  [138 focused tests](data/2026-12-21/batch121-unit.log.gz) and
  [parity check](data/2026-12-21/batch121-parity-verified.log.gz) passed.
  The latter tracks 33 known gaps.

## Scala argument boundaries in the hosted file checks

The [earlier hosted run](data/2026-12-21/manual-50712265589.log.gz)
confirmed the stale Python 2 assertion at lines 31541–31542. The Rust suite
passed at 73d71521. The [draft workflow](data/2026-12-21/pipeline-50714286740.log.gz)
still failed inventory at line 284. In the [full run](data/2026-12-21/job-156495077988.log.gz)
lines 2174–2175 show failures on page 403 in both engines, after all
linked path checks passed. The two Scala 2.9 runs also passed.

With the verified 3.3.4 distribution on PATH, run
`ROSETTA_VERBOSE=1 bun experiments/issue-57-session/probe-rosetta-targets.mjs 403,7581 scala`.
Before bacc9d60, [line 2](data/2026-12-21/batch122-red.log.gz) identifies
line 68 of the launch script. Its shell parsed the apostrophe in `a'b` a
second time. The [upstream launcher has since changed](https://github.com/scala/scala3/pull/20351).
The verifier uses the compiled entry point with the matching Scala libraries
on the Java class path. This also covers a cached program first run with no
arguments. The job now keeps verbose errors. Run
`bun test js/tests/rosetta-conformance.test.js -t Scala` with the test
from bacc9d60 on either side of the change to see the [failure](data/2026-12-21/batch122-unit-red.log.gz)
and [passing cases](data/2026-12-21/batch122-unit2.log.gz). Both
[real Scala probes](data/2026-12-21/batch122-green.log.gz) passed locally.

## Ada files, bare calls and signed radix conversions

The input, filesystem and callable changes affect the two translators.
The native results below use the JavaScript engine with GNAT 13.2 or
Free Pascal 3.2.2. Run the tests on the parent with the indicated test
changes applied, then repeat with the implementation.

1. For af52d445 run `bun test js/tests/standard-input.test.js`.
   [The first failure](data/2026-12-21/batch123-red.log.gz) at line 11
   predates the new character, line-array, write and append operations.
   Standard input now uses one byte stream for both lines and characters.
   File streams preserve BOM, NUL, tabs and bare carriage returns. Only
   CR before LF is stripped in a line array. The [first native check](data/2026-12-21/batch123-native.log.gz)
   found a final newline on the character copy at line 3 and a redundant
   use clause on the line reader at line 15. Use `GNAT.IO.Put` for fragments
   and import only the packages needed. Probe 12142 and 13766 with
   `bun experiments/issue-57-session/probe-rosetta-targets.mjs 12142,13766 ada`.
   [Both passed](data/2026-12-21/batch123-fixed.log.gz), as did
   [linked streams](data/2026-12-21/batch123-linked-streams.log.gz),
   [character input](data/2026-12-21/batch123-character-input.log.gz) and
   [file lines](data/2026-12-21/batch123-file-lines.log.gz).
2. At 909ba876 run the same suite with `-t 'path operations'`.
   [Line 11](data/2026-12-21/batch124-red.log.gz) lists all eleven missing operations.
   The shared parameter definitions now distinguish paths from sizes and byte
   arrays. Run `bun experiments/issue-57-session/linked-paths.mjs - ada` to
   [check names, links and mutations](data/2026-12-21/batch124-paths.log.gz)
   under a temporary directory. The [14 page probes](data/2026-12-21/batch124-native.log.gz)
   and [90 input tests](data/2026-12-21/batch124-tests.log.gz) passed.
3. At ed206814 run `bun test js/tests/arrow-functions.test.js -t 'parameterless Ada'`.
   A bare Ada name [became a function reference](data/2026-12-21/batch125-red.log.gz)
   at line 11. Resolve the name in its scope first. A parameter hides an outer
   function and a JavaScript callback remains a reference. [50 tests](data/2026-12-21/batch125-unit.log.gz)
   and [four affected native examples](data/2026-12-21/batch125-native.log.gz) passed.
   Compare the three complete read-back reports for [file I/O](data/2026-12-21/batch123-after.jsonl.gz),
   [paths](data/2026-12-21/batch124-after.jsonl.gz) and [bare calls](data/2026-12-21/batch125-after.jsonl.gz).
   Ada advanced from 427 to 465, 479 and 483 of 511 without losing a passing pair.
4. At 00fbb8cb run `bun test js/tests/integer-literals.test.js` to reproduce
   [missing radix support](data/2026-12-21/batch126-red.log.gz). The runtime
   adapters check every digit, base and intermediate value. Ada converts
   the input text for parsing and the result for formatting. Run
   `bun experiments/issue-57-session/radix-native.mjs ada pascal`.
   Each language matched [210 independent BigInt results](data/2026-12-21/batch126-bounds.log.gz).
   Pages 1658 and 2221 also [passed natively](data/2026-12-21/batch126-native.log.gz).

At 29ed6368, [draft CI](data/2026-12-21/pipeline-50718795411.log.gz)
lines 631–632 recorded 633 populated, 511 incomplete and 649 absent tasks.
Lines 6152–6154 and [manual CI](data/2026-12-21/pipeline-50718784076.log.gz)
lines 6884–6886 report Prettier on this file. That failure prevented the
hosted language suites from running. The [local check](data/2026-12-21/batch126-doc-red.log.gz)
reproduced it. Include the case study in formatting verification before pushing.

## Random draws, character input and Ada output

At a0fae21e [the full run](data/2026-12-21/manual-50721002101.log.gz)
failed the Ada real output check at line 5929. Lines 16364–16367 list four
Bun failures. Lines 17145–17146 identify the two missing Ada file examples.
[Draft CI](data/2026-12-21/pipeline-50721013587.log.gz) lines 12629–12657
show the literal between two real numbers going through GNAT.IO.Put.
Regenerate the samples and run `bun examples/programs/write-translations.mjs --check`.
The [native file observations](data/2026-12-21/batch127-file-observations.log.gz)
preserve BOMs, blank lines, Unicode and NUL. The [real printing tests](data/2026-12-21/batch128-real-tests.log.gz)
passed. At 0f44df17 Bun passed on both workflows, but the
[Rust job](data/2026-12-21/job-156520064390.log.gz) lines 12957–12964
showed two more failures for positions.adb. Rust emitted GNAT.IO before
the other imports. Commit cb019a4a aligns import order and includes both
texts in failure messages. Run `cargo test -j 1 --test real_printing` in CI.

For 551b57af, run `bun test js/tests/random-control.test.js`.
[Line 11](data/2026-12-21/batch127-red.log.gz) rejected a single draw
inside arithmetic. Inspect its siblings and evaluation order before
allowing it. Keep ambiguous order and short-circuiting unsupported.
[Eight tests passed](data/2026-12-21/batch127-final.log.gz).
The [native comparison](data/2026-12-21/batch127-native.log.gz)
passed nine Ada pages. On AArch64 line 8 shows the missing GCC
atomic helper. Link the replay object with the library path from
`gcc -print-libgcc-file-name`. [Seven Pascal programs](data/2026-12-21/batch127-pascal-link.log.gz)
then linked. The [other two](data/2026-12-21/batch128-guess.log.gz)
needed character input and escaped carriage returns. Run
`bun experiments/issue-57-session/character-input.mjs - pascal`
to [mix characters and lines](data/2026-12-21/batch128-char-native.log.gz)
across the buffer boundary. Pages 6102 and 6114 [passed](data/2026-12-21/batch128-guess-green.log.gz)
after the literal fix.

## Pascal paths, arrays and repeated allocation

| Stage                                                            | Pascal round trips out of 511 | Independent check                                                      |
| ---------------------------------------------------------------- | ----------------------------: | ---------------------------------------------------------------------- |
| [Character input](data/2026-12-21/batch128-after.jsonl.gz)       |                           434 | [158 input tests](data/2026-12-21/batch128-input-green.log.gz)         |
| [Files and line arrays](data/2026-12-21/batch129-after.jsonl.gz) |                           467 | [Long lines and embedded bytes](data/2026-12-21/batch129-lines.log.gz) |
| [Arguments and paths](data/2026-12-21/batch130-after.jsonl.gz)   |                           482 | [17 native programs](data/2026-12-21/batch130-raw.log.gz)              |
| [Named array results](data/2026-12-21/batch131-after.jsonl.gz)   |                           491 | [Nine native programs](data/2026-12-21/batch131-second.log.gz)         |
| [Scalar sequences](data/2026-12-21/batch133-after.jsonl.gz)      |                           494 | [Five native programs](data/2026-12-21/batch133-native.log.gz)         |

Use `bun experiments/issue-57-session/priority-readback.mjs ada,pascal`
to compare each generated program's recovered ontology. [Ada](data/2026-12-21/batch127-after.jsonl.gz)
also reached 494. Both have 14 array growth and three function value
failures. These counts measure JavaScript engine read-back only.
[Draft inventory](data/2026-12-21/pipeline-50723098614.log.gz) lines
295–296 still report 633 populated, 511 incomplete and 649 absent tasks.

- Run `bun test js/tests/standard-input.test.js` for file operations and
  process arguments. Open arrays of short strings truncated long lines.
  Use UTF8String elements. Page 475 lost a filename with an accent.
  Compile `experiments/issue-57-session/pascal-literal-bytes.pas` with and
  without `-dRaw`. [Lines 2 and 6](data/2026-12-21/batch130-literal.log.gz)
  show the duplicate encoding and the original bytes. RawByteString
  keeps filesystem names and file contents intact.
- Run `bun test js/tests/real-numbers.test.js -t Pascal`.
  [Line 11](data/2026-12-21/batch131-red.log.gz) shows the anonymous
  function result failed to parse. Declare aliases before forward
  declarations. [Lines 1, 4 and 9](data/2026-12-21/batch131-native.log.gz)
  then exposed length recognition and open parameters used for mutation.
  Track array producers and retain a dynamic array for mutable parameters.
- Run `bun test js/tests/text-operations.test.js -t 'owned scalar sequence'`.
  Pascal now [reverses Unicode scalars](data/2026-12-21/batch132-reverse.log.gz)
  including combining characters. For the native regression run
  `bun experiments/issue-57-session/probe-rosetta-targets.mjs 9984,14304,18182 pascal`.
  [Line 5](data/2026-12-21/batch132-first.log.gz) scored the first matching
  title 6/35. Each iteration reused the previous flags because Pascal
  hoists the array declaration and SetLength preserves existing entries.
  Clear the array before allocating it. Both readers fold the reset only
  when SetLength immediately targets the same variable. [119 focused tests](data/2026-12-21/batch133-tests.log.gz)
  passed and page 18182 matched the expected rankings.

## Pascal append and two matrix decompositions

At 0f44df17 the [full run](data/2026-12-21/manual-50723088151.log.gz)
failed on the two Ada sample comparisons at lines 21370–21376. The
[Rust job](https://github.com/link-foundation/universal-translator/actions/runs/50725369351/job/156527344623)
at 5c3aedc6 passed with cb019a4a. The [draft run](data/2026-12-21/pipeline-50725381267.log.gz)
at that commit reports 1,144 equivalent inputs in each of twelve directions
at lines 821–840. Lines 609–610 still report 649 absent tasks and 511 partial tasks.

The same run failed in Bun. Compare the Pascal fields at line 18017,
the assertion at line 18024 and [manual job line 7221](data/2026-12-21/job-156527344798.log.gz).
The independent renderer shares the lexical word sets. Reserving Length for
Pascal arrays changed the renderer's local name in 29 integer searches.
Reproduce on 5c3aedc6 with
`bun test js/tests/rosetta-integer-search.test.js -t 'page 11873$'`.
Only the name of the Pascal local changed. All [29 checks](data/2026-12-21/batch136-integer.log.gz)
passed after refreshing those programs.

Run `bun test js/tests/array-growth.test.js -t 'owned Pascal'` with the tests
from 596322f0 on its parent. [Line 11](data/2026-12-21/batch134-red.log.gz)
rejects array growth. The generated Insert and Length calls need
[standard-library resolution](data/2026-12-21/batch134-first.log.gz).
Accept only an owned array and an insertion at that same array's length.
[Page 10451](data/2026-12-21/batch134-second.log.gz) reads elements from the
array being extended. Compile `experiments/issue-57-session/pascal-append.pas`
with `fpc -Sew -gh -Cr` to check the [element values](data/2026-12-21/batch134-alias.log.gz)
under range and heap checks. Free Pascal evaluates the item before growing
the array. [Stern's sequence](data/2026-12-21/batch134-stern.log.gz) now
passes along with the other 13 native probes and [21 unit tests](data/2026-12-21/batch134-test4.log.gz).
The [508 of 511 read-backs](data/2026-12-21/batch134-after.jsonl.gz) leave
three function-value cases on that snapshot.

Reproduce both matrix tasks with
`bun experiments/issue-57-session/priority-probes.mjs - 6760 6783`.
Both [Cholesky](data/2026-12-21/batch135-native.log.gz) and
[LU](data/2026-12-21/batch137-native.log.gz) passed 17 checks per page
with the JavaScript engine. The generators verify the triangular factors
by multiplying them, allowing for rounding in the published Cholesky example.
LU swaps the previously computed multipliers with each pivot. Its last two
blocks are U and P. The product of L and U must reproduce the permuted rows,
even for a zero column or a singular matrix.

[The extra C probe](data/2026-12-21/batch135-more.log.gz) failed because the
writer only moved an integer array into a caller consuming the final argument.
Run `bun test js/tests/real-numbers.test.js -t 'real matrix results'` with the
test from 05a4c9dd on its parent to reproduce [line 11](data/2026-12-21/batch136-red.log.gz).
Both engines now identify one nested result among forwarded arguments.
The bound may use input dimensions and array lengths, sums and products.
Reject effects, local values and mismatched types. Check a modified allocation
and a redirected consumer. The [focused checks](data/2026-12-21/batch136-tests.log.gz)
and native C probes for [6760](data/2026-12-21/batch136-native.log.gz)
and [6783](data/2026-12-21/batch137-more.log.gz) pass locally.
[Inventory](data/2026-12-21/batch137-inventory.log.gz) at 5cfc10e4 has
1,146 sources in each priority language. The two new tasks are partial.

## Ada vector storage and Householder QR

The [draft run at 488bdf3e](data/2026-12-21/pipeline-50727028585.log.gz)
passed the Bun tests after the Pascal fixture refresh. Lines 499–511 report
1,146 equivalent inputs for each of the 12 language pairs. The required
inventory still fails at lines 286–287 and 21163. It found 633 populated,
513 partial and 647 absent contracts.

Run `bun experiments/issue-57-session/priority-probes.mjs - 7300` for
[QR decomposition](data/2026-12-21/batch138-native.log.gz). Check the two
products QᵀQ and QR and compare the least-squares residual with every
design column. This checks both published fits and an inconsistent
constant fit independently of Householder reflections. All 17 checks and
[11 additional native probes](data/2026-12-21/batch138-more.log.gz) passed with
the JavaScript engine. The [updated inventory](data/2026-12-21/batch139-inventory.log.gz)
has 1,147 examples per priority language.

Apply the Ada test from da1eef4b to its parent and run
`bun test js/tests/array-growth.test.js -t 'owned Ada'`.
[Line 11](data/2026-12-21/batch139-red.log.gz) rejects the first append.
Both writers now instantiate a vector for each element type that needs it.
Keep ordinary arrays at routine boundaries, copy elements before resizing,
and reject aliases. Both readers check the import, generic arguments,
constructor, variable and operation. An unrelated package cannot stand in
for the verified implementation.

The first [GNAT probe](data/2026-12-21/batch139-gnat.log.gz) exposed an
index wider than the container count in a-convec.adb at lines 1074 and 1736.
Limit the last index to one less than Count_Type'Last. Copy the common
library and `experiments/issue-57-session/ada_append.adb` to a scratch
directory and run `gnatmake -gnat2022 -gnata -gnatwa -gnatwe ada_append.adb`.
[All three types](data/2026-12-21/batch139-gnat2.log.gz) passed. Compile the
mixed text and real example in the unit test with the same flags to
reproduce [the missing Unbounded_String import and obsolete padding syntax](data/2026-12-21/batch139-mixed.log.gz).
The generic needs the type and its equality visible even with fully qualified
text conversions. [The corrected output](data/2026-12-21/batch139-mixed2.log.gz)
prints the bee and 2.75. Both readers still accept the previous printer.
Compare the [regression](data/2026-12-21/batch139-print-red.log.gz) and
[20 passing tests](data/2026-12-21/batch139-print.log.gz).

All [22 array tests](data/2026-12-21/batch139-tests.log.gz) and
[14 native Ada probes](data/2026-12-21/batch139-native.log.gz) passed with
the JavaScript engine. In the [Ada round trips](data/2026-12-21/batch139-after.jsonl.gz),
511 of 514 partial tasks preserve meaning. Pages 245, 1917 and 10163
still require function values. Native checks on a subset give no guarantee
for the other translations.

## Singular vectors, inverse interpolation and CLI package sources

The [draft at 32914930](data/2026-12-21/pipeline-50728938014.log.gz)
passed all 12 priority directions on 1,147 inputs apiece (lines 499–516).
The strict inventory still rejects 514 incomplete and 646 absent tasks
(lines 286–287 and 21167). [The integer search failure](data/2026-12-21/job-156530267655.log.gz)
at lines 2191–2193 and 2213–2214 records the earlier Pascal name change.
The regenerated fixtures passed the hosted Bun checks at 32914930.

Run `bun experiments/issue-57-session/priority-probes.mjs - 18335`
and repeat with page 5873. The
[rectangular SVD](data/2026-12-21/batch140-native.log.gz) fixture checks
orthogonality of both bases and reconstructs the input, including a wide
matrix, repeated values, deficient rank and the zero matrix. The
[Thiele fixture](data/2026-12-21/batch141-native.log.gz) checks the three
inverse estimates of π and additional interpolated values against native
mathematical functions. Both passed 17 checks with the JavaScript engine.
The [new inventory](data/2026-12-21/batch141-inventory.log.gz) has 1,149
inputs in each priority profile, 633 populated, 516 partial and 644 absent.

[Additional SVD probes](data/2026-12-21/batch140-more.log.gz) exposed two
lost declarations in both Ruby and PHP at ontology lines 381 and 570.
Apply the lexical counter tests from be1c833a to its parent and run
`bun test js/tests/lexical-counters.test.js -t 'separates foreach'`.
[Line 11](data/2026-12-21/batch140-loop-red.log.gz) shows the reader treated
a later declaration of x as assignment to a previous loop element.
Use the fresh variable analysis already used for Python. Retain the old
binding if there was a preceding declaration or the program reads the
element before replacing it. All [16 tests](data/2026-12-21/batch140-final-tests.log.gz)
and [both native reruns](data/2026-12-21/batch140-ruby-php.log.gz) passed.
[Both readers](data/2026-12-21/batch140-after.jsonl.gz) recovered all 515
partial tasks at that point. The additional [Ada and Pascal SVD](data/2026-12-21/batch140-ada.log.gz)
and [interpolation](data/2026-12-21/batch141-ada.log.gz) probes passed.

The [file stream job](data/2026-12-21/job-156530270877.log.gz) stopped before
running tests at lines 675–677. An unrelated Microsoft feed returned HTTP 403
during the runner-wide package update and APT exited with 100. Use the same
isolated signed Ubuntu sources for both the update and the CLI package
installations in every file and portable job. Apply the new test from
6fa9913c on its parent to reproduce [the unrestricted update](data/2026-12-21/batch142-red.log.gz)
at line 11. Run `bun test js/tests/native-setup-scripts.test.js js/tests/workflow-reliability.test.js`.
All [55 tests](data/2026-12-21/batch142-setup-final.log.gz) passed, including
the missing Python path and propagation of a failed installation.

## Scalar callbacks, fifth powers and checked Java arrays

The [complete run 50725369351](data/2026-12-21/manual-50725369351.log.gz)
finished at 05:06 UTC. Lines 968–970 show the unrelated feed failure,
36578–36588 and 162939–162957 show the stale Pascal names, and
186219–186220 count 511 partial and 649 missing contracts. The aggregate
status reported the three failing job groups at line 275. The subsequent
run at 488bdf3e passed the Bun and Rust tests.

Apply the callback tests from 5cf75afb to its parent, then run
`bun test js/tests/arrow-functions.test.js`. The [first run](data/2026-12-21/batch143-red.log.gz)
failed on named scalar callbacks at lines 18 and 32. Ada can pass an
access-to-subprogram argument. Free Pascal can name the signature in
a procedural type. Both require the parameter types to match at the
address-taking site. [Both compilers](data/2026-12-21/batch143-mixed-red.log.gz)
rejected a function whose argument had defaulted to integer even though
the caller passed a real through a callback. [Line 11](data/2026-12-21/batch143-trace-red.log.gz)
isolates the wrong type. Use the inferred signature when collecting
indirect calls. The [53 tests](data/2026-12-21/batch143-final-tests.log.gz),
[two Rosetta programs](data/2026-12-21/batch143-native.log.gz) and
[mixed signatures](data/2026-12-21/batch143-mixed-native.log.gz)
passed. Run `bun experiments/issue-57-session/scalar-callbacks.mjs -`
with GNAT and Free Pascal to repeat the native check. An escaping closure
on page 1917 still needs storage beyond the creating call in both languages.

Run `bun experiments/issue-57-session/priority-probes.mjs - 10577 18874`
for the [fifth-power search and decimal CORDIC](data/2026-12-21/batch144-native.log.gz).
All four independent programs and all twelve directions passed with
the JavaScript engine for each task. The [extra probes](data/2026-12-21/batch144-verbose.log.gz)
revealed three failed searches and one rejected array argument.

- Lines 1–11 and [Main.java](data/2026-12-21/batch144-java.txt.gz)
  show an array index of −1. With the old square bound, 249 fits, but its
  fifth power overflows a 32-bit accumulator, corrupting the stopping
  condition. Count all integer factors on both sides of each product and
  cap the walk at 31 because even 2 to that power exceeds signed int.
- Line 16 and [the unit reproduction](data/2026-12-21/batch145-red.log.gz)
  show why C rejected a computed real array. Both engines now recognize
  arithmetic and indexing. A call may appear alongside literals.
  Initializers with calls and other computations are rejected because
  C can reorder them. Integer casts still require range-checked constants.
- Repeat `bun experiments/issue-57-session/probe-rosetta-targets.mjs 10577,18874 c,cpp,java,ada,pascal -`.
  [All ten executions](data/2026-12-21/batch145-native.log.gz) passed.

The [wider scan](data/2026-12-21/batch145-after.jsonl.gz) checked both
directions for 518 tasks on five profiles. All C and C++ cases passed.
Java lost the initial empty strings on page 11907 in read-back. The
[generated Java](data/2026-12-21/batch146-java.txt.gz) checks both the
allocation length and each index. Before type inference, the matcher
compared the checked length with the plain limit and missed the complete
fill. [Line 11](data/2026-12-21/batch146-red.log.gz) shows the resulting
null fill and spurious mutation. Match the exact checked conversions
while retaining the allocation check for inference. A shorter loop still
has a different meaning. Run `bun test js/tests/integer-arithmetic.test.js js/tests/real-numbers.test.js`.
[All 78 tests](data/2026-12-21/batch146-tests.log.gz), the [native example](data/2026-12-21/batch146-native.log.gz)
and [all 518 Java round trips](data/2026-12-21/batch146-after.jsonl.gz)
passed. These read-backs measure translation only.

The [inventory](data/2026-12-21/batch145-summary.log.gz) now has 1,151
inputs in each priority profile, 633 populated, 518 incomplete and 642
absent contracts. The strict check still fails. A local Node probe with
a [164 MiB heap cap](data/2026-12-21/batch145-inventory.log.gz) exhausted
its own heap. The inventory above used `bun --smol scripts/check-rosetta.mjs inventory`.
The [Gaussian primes check](data/2026-12-21/batch145-gaussian.log.gz)
reproduced the 123 textual profiles and 378 outputs from 83a496ce
after putting the local WebAssembly assembler on the search path.

## Replacing C arrays in four random streams

The [draft run on e73203c3](https://github.com/link-foundation/universal-translator/actions/runs/50730718444)
stopped when a4344ee8 was pushed. [Lines 583–584 and 782](data/2026-12-21/pipeline-50730718444.log.gz)
record 633 populated, 516 incomplete and 644 absent tasks. Lines 792–813
record 1,149 successes in each of twelve direct translations. Line
20,921 records the cancellation of Bun. The manual workflows for
488bdf3e, 32914930 and e73203c3 passed Rust translation and parity and
Bun while their strict inventories failed.

The next four tasks exercise state passed between functions. Each of the
following native runs used the JavaScript engine, including the independent
sources and twelve direct translations among the four priority languages.

- [MRG32k3a](data/2026-12-21/batch147-native.log.gz) uses two modular
  recurrences. Check seed boundaries, samples and bucket counts on
  [additional targets](data/2026-12-21/batch147-more.log.gz).
- [Xorshift star and PCG32](data/2026-12-21/batch148-native.log.gz) and
  [SplitMix64](data/2026-12-21/batch149-native.log.gz) keep word arithmetic
  exact across JavaScript and signed integer targets. Run
  `bun test js/tests/rosetta-generators.test.js`. The [independent BigInt tests](data/2026-12-21/batch149-oracle.log.gz)
  check the sample digits, a zero result and the histograms from 400,000
  generated values.

In [the first wider probe](data/2026-12-21/batch148-more.log.gz), GCC
rejected [the generated C](data/2026-12-21/batch148-c.txt.gz). Line 3
reports an array initialized with a pointer. Lines 6, 9 and 12 assign
a fresh value to a nonassignable array. Line 22 assigns a result carrying
both a pointer and a length to a pointer variable. [SplitMix64](data/2026-12-21/batch149-more.log.gz)
hit the same problem. These failures have a common cause. The writer
tracked allocation at the declaration but missed subsequent changes
in ownership and length.

Apply the array ownership test from bba69741 to e27bedbb and run
`bun test js/tests/real-numbers.test.js`. [The old code](data/2026-12-21/batch150-red.log.gz)
emitted a bare assignment on replacement. Both translators now
evaluate the producing call before releasing the old storage, preserve
borrowed inputs and update the logical length. An outstanding alias
would point to freed memory. The translators reject that case and
reject edits which remove the ownership operation.
[All 52 tests](data/2026-12-21/batch150-unit.log.gz) passed.
Run `bun experiments/issue-57-session/c-array-storage.mjs -` to check
[scoped cleanup and portable cleanup](data/2026-12-21/batch150-portable.log.gz)
with zero and four replacements. The caller still observes the original
input. The large C and Objective-C cases also passed.

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 13005,12998,12999,13007 c,cpp,java,ada,pascal -`.
[All 20 executions](data/2026-12-21/batch150-native.log.gz) passed.
[Round trips](data/2026-12-21/batch150-after.jsonl.gz) covered all 522
partial contracts in C, C++ and Java. Ada and Pascal each passed 521
with page 1917 failing on a returned closure. [The inventory](data/2026-12-21/batch150-summary.log.gz)
now reports 1,155 sources per priority profile, 633 populated, 522
incomplete and 638 absent tasks. It correctly exits with code 1.

## Returning a composed function in Ada and Pascal

At 850cac2c the [draft checks](data/2026-12-21/pipeline-50736832348.log.gz)
reported 1,155 inputs per priority language (lines 582–589). The inventory
still failed at lines 781 and 794–810. The [preceding run](data/2026-12-21/pipeline-50733885338.log.gz)
recorded 1,151 in each language before cancellation of some jobs on push.
The four new inputs explain the difference. Neither count measures full
acceptance.

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917 ada,pascal -`.
Named callbacks could cross subprogram boundaries, but the result of
composition needs two captured functions after its creator returns.
[Both writers refused that type](data/2026-12-21/batch151-red.log.gz).
In 26ff4f28, the two engines lift an immutable unary integer closure into
a named evaluator with explicit captured values. Ada uses a local pool
reclaimed with the enclosing program. Pascal uses indices into a managed
array and copies the node before evaluating it so growing the array
cannot invalidate a reference. Both readers validate the runtime,
evaluator signature, binding order and capture slots. Tests mutate the
reference, index, tail and expression and introduce an unbound evaluator.

[GNAT's warning](data/2026-12-21/batch151-gnat-red.log.gz) at lines
2–3 caught two helpers unused by a program that captures only functions.
The Ada writer marks just the unused declarations. See the emitted
[Ada](data/2026-12-21/batch151-ada.txt.gz) and
[Pascal](data/2026-12-21/batch151-pascal.txt.gz).
[Both native compilers](data/2026-12-21/batch151-native.log.gz)
produced the expected 25, 17 and 36. Run
`bun experiments/issue-57-session/scalar-callbacks.mjs -` to exercise
[the five programs](data/2026-12-21/batch151-scalar.log.gz) including
mixed captures and 80 additional allocations. The JavaScript engine
[round-tripped all 522 partial tasks](data/2026-12-21/batch151-after.jsonl.gz)
on C, C++, Java, Ada and Pascal. The [parity inventory](data/2026-12-21/batch151-parity-verified.log.gz)
contains 4,614 entries and 33 known gaps. Hosted native and Rust
results are tracked separately in [run 50738765798](https://github.com/link-foundation/universal-translator/actions/runs/50738765798).

### Test registration and native job boundaries

- In the [manual Bun job](data/2026-12-21/job-156557273099.log.gz),
  lines 6237–6244 and 10358 report a wrapped test. The registration
  scanner read the opening conditional of a multiline example as a
  conditional around later tests. Reproduce on 850cac2c with
  `bun test js/tests/visible-skips.test.js`. [The focused failure](data/2026-12-21/batch151-skip-red.log.gz)
  moves with the example. Commit fea4f510 quotes its source lines
  separately and preserves the conditional in the translated program.
- In the [loop job](data/2026-12-21/job-156543269768.log.gz) .NET
  finished by line 2231 and SQL reached lines 2346–2351. The 660 s
  budget expired before the remaining probes. Commit 5bba5bbd splits
  the native group after .NET, keeping the previous ordered entry point.
- [Run 50727330859](data/2026-12-21/manual-50727330859.log.gz)
  reported 714 s of 900 s in file I/O (lines 57180–57514). The next
  [file job](data/2026-12-21/job-156543269731.log.gz) spent over seven
  minutes on arrays (2208–2309) and reached the managed streams
  (2311–2355) before exit 124 (2356–2357). Commit aafdf992 assigns
  arrays and streams to separate jobs, retaining the probe order and
  budgets. Both splits require a hosted rerun.

Run `bun test js/tests/{arrow-functions,visible-skips,workflow-reliability,ci-timeouts}.test.js`.
[All 745 tests](data/2026-12-21/batch151-unit.log.gz) passed.

## Four Bézier intersections and call evaluation order

At revision b9c7d4bd the [Python to Go probe](data/2026-12-21/batch152-native-red.log.gz)
failed for page 18723. [Lines 62–63 of the Go program](data/2026-12-21/batch152-go-red.txt.gz)
converted an already real parameter in the body of `interpolate`.
The fixed four inference passes updated the signature without propagating
the change through the body. Run `bun test js/tests/real-numbers.test.js -t 'deep forwarding'`
to reproduce [the smaller case](data/2026-12-21/batch152-red.log.gz).
Commit 655434b9 iterates until the declarations and promoted locals
stabilize, with a bound derived from the declarations to handle cyclic
types. [Chains of four and nine calls](data/2026-12-21/batch152-green.log.gz)
cover both declaration orders. [The related suite](data/2026-12-21/batch152-unit-types.log.gz)
passed 758 tests.

Commit 1b12d554 evaluates both parabolas with de Casteljau's algorithm.
For an independent check let `u = y - 2`. The equations `x = 5u² - 3`
and `u = 3 - 5x²` imply `(x+u)(1-5(u-x)) = 0`. Substituting each factor
gives four roots `(1 ± √61)/10` and `(-1 ± √57)/10` for x. Bisection
on page 18733 covers the full range, its halves and a range without
roots. For page 18723 only the 0.1 and 0.9 seeds of eleven equally
spaced starts converge within 1,000 steps under both 1e-8 tolerances.
A looser step threshold at 0.5 illustrates why the residual must also
be checked. Run `bun experiments/issue-57-session/priority-probes.mjs - 18733 18723`
for [34 native comparisons](data/2026-12-21/batch152-native.log.gz).

[C translation failed twice](data/2026-12-21/batch152-more-red.log.gz)
because C permits evaluating the elements in either order. The
[focused reproduction](data/2026-12-21/batch152-array-red.log.gz)
points to `array-spellings.js`. Commit ed121984 sequences the calls before
the array is passed, keeping literal siblings in their original slots.
The inverse checks declaration, use, type and order. The
[generated C](data/2026-12-21/batch152-ordered.c.gz) prints
[1.25, 3 and 6](data/2026-12-21/batch152-order-native.log.gz).
GCC lacked the Objective-C frontend here. [GCC for C](data/2026-12-21/batch152-final-c.log.gz)
and [Clang for Objective-C](data/2026-12-21/batch152-final-objc.log.gz)
passed. [693 tests](data/2026-12-21/batch152-array-unit.log.gz) passed
across `real-numbers`, `evaluation-order` and `visible-skips`.
[Read-back](data/2026-12-21/batch152-after.jsonl.gz) covered 524 partial
tasks each in C, C++, Java, Ada and Pascal. The [inventory](data/2026-12-21/batch152-summary.log.gz)
still fails with 636 absent and 524 partial contracts.

### Hosted checks and reference programs

[Run 50728927736](data/2026-12-21/manual-50728927736.log.gz) at
32914930 reports the inventory and native failures on lines 275–276.
Lines 25357–25358 and 55528–55529 show the same loop and file budgets
investigated above. Line 187609 records the inventory failure.
[Run 50738765798](data/2026-12-21/job-156575355835.log.gz) at
26ff4f28 stopped before Rust compilation. Lines 756–764 list eight
missing Ada and Pascal callback and closure programs. Reproduce with
`bun examples/programs/write-translations.mjs --check`
([before](data/2026-12-21/batch152-drift-red.log.gz),
[after, empty output on success](data/2026-12-21/batch152-drift-green.log.gz)).
Commit d6a10ba9 adds the eight generated files. The [shared golden tests](data/2026-12-21/batch152-golden.log.gz)
and [GNAT and Free Pascal executions](data/2026-12-21/batch152-golden-native.log.gz)
passed. [Run 50741321791](https://github.com/link-foundation/universal-translator/actions/runs/50741321791)
checks the full hosted jobs.

For the cancelled draft jobs the CLI lacked individual logs. The run
archives still include the inventory results at [line 7085](data/2026-12-21/manual-50733885338.log.gz)
and [line 7434](data/2026-12-21/manual-50738776912.log.gz).
Lines 7448–7465 of the latter report 1,155 equivalent programs for each
of twelve direct translation directions.

## Parity after the callback examples

The earlier [native timeout](data/2026-12-21/job-156554092868.log.gz)
at lines 2339–2344 occurred after the Swift probe at 900 seconds. The
[full log](data/2026-12-21/manual-50730706559.log.gz) records that
failure at lines 49388–49389. That run predates the separation of
array, stream and loop jobs in `aafdf992`.

The [Bun job](data/2026-12-21/job-156575355855.log.gz) for `26ff4f28`
also reported missing generated programs at lines 2413, 2420 and 3467.
After `d6a10ba9` added those eight programs, the comparison passed but
the [Rust job](data/2026-12-21/job-156577778091.log.gz) at line 821
and [Bun job](data/2026-12-21/job-156577778037.log.gz) at lines
5364 and 7825 reported stale parity data. The parity inventory includes
the translations themselves. Running
`bun --smol scripts/build-parity-inventory.mjs --check`
[reproduced the drift](data/2026-12-21/batch153-parity-before.log.gz).
Comparing records across all shards showed [exactly eight additions](data/2026-12-21/batch153-added.log.gz).
After regeneration in `a46911df` the [Node check](data/2026-12-21/batch153-parity-verified.log.gz)
and [Bun check](data/2026-12-21/batch153-parity-bun.log.gz) agreed on
4,622 entries and 33 known gaps. Rebuild the parity inventory after
updating golden programs. The [superseded draft](data/2026-12-21/manual-50741333864.log.gz)
and the [replacement](data/2026-12-21/pipeline-50742020476.log.gz)
still failed the mandatory inventory. Lines 581–588 and 793 onward
of the latter show 633 populated entries and 1,157 comparisons in
each direct translation direction. Bun passed on the replacement.

## Apéry and Meissel–Mertens constants

The [initial Apéry run](data/2026-12-21/batch153-apery-before.log.gz)
failed on `polynomial.iter`. The [tree](data/2026-12-21/batch153-iter-tree.json.gz)
represents `values.iter().copied()` as a call with the iterator receiver.
In Rust a loop over this iterator takes numeric elements by value.
In both engines `09e351bc` identifies that sequence during loop typing
only when the receiver is a known numeric vector and both methods have
zero explicit arguments. Other method calls and unknown receivers retain
their ordinary meaning. Run `bun --smol test js/tests/for-each.test.js -t 'copied numeric'`
to compare the [original failure](data/2026-12-21/batch153-copied-before.log.gz)
with the [repair](data/2026-12-21/batch153-copied-green.log.gz).
The [three focused suites](data/2026-12-21/batch153-copied-tests.log.gz)
passed 720 checks including real elements and reuse of the vector.

- Page 18450 evaluates the first 1,000 reciprocal cubes, 158 Markov
  terms and 20 Wedeniwski terms, plus three short sums. The programs
  use 24 integer and 128 fractional decimal places, folding the alternating
  sums backwards using adjacent factorial ratios. An independent BigInt
  calculation evaluates the original factorials at 160 places and checks
  that an error of 1,000 last-place units cannot affect the displayed
  100 fractional digits. See [fixture tests](data/2026-12-21/batch153-unit.log.gz),
  [direct tests](data/2026-12-21/batch153-native.log.gz) and [five more targets](data/2026-12-21/batch153-more.log.gz).
- Page 18212 computes the Meissel–Mertens constant with the Möbius
  weighted sum of log zeta divided by the exponent, plus Euler's constant.
  The four programs use a divisor sieve, 56 Euler transform terms for
  eta and 20 odd terms for the logarithm. The reference uses trial
  division, Euler–Maclaurin summation and the native logarithm.
  Exponents through 48 give 0.261497212848. The limits 2, 6 and 12 check
  intermediate results. See [fixture tests](data/2026-12-21/batch154-unit.log.gz),
  [direct tests](data/2026-12-21/batch154-native.log.gz) and [five more targets](data/2026-12-21/batch154-more.log.gz).
- Page 12451 normalizes signed angles by subtracting doubled periods.
  It checks all 16 conversions between degrees, gradians, mils and
  radians on 12 requested values and six boundaries against independent
  remainder calculations at eight digits. See [fixture tests](data/2026-12-21/batch155-unit.log.gz),
  [direct tests](data/2026-12-21/batch155-native.log.gz) and [five more targets](data/2026-12-21/batch155-more.log.gz).
- Page 8193 computes great-circle distance for both specified radii
  and checks nine cases including coincident points, the antimeridian
  and nearly antipodal points. Measuring the short arc to the antipode
  preserves precision near a half turn. Bisection and a sine series
  are checked against the angle from the cross and dot products.
  See [fixture tests](data/2026-12-21/batch156-unit.log.gz),
  [direct tests](data/2026-12-21/batch156-native.log.gz) and [five more targets](data/2026-12-21/batch156-more.log.gz).

All four cases passed 17 native checks apiece plus C, C++, Java, Ada
and Pascal using the JavaScript engine, 88 checks in total. The
[mandatory inventory](data/2026-12-21/batch157-inventory.log.gz)
still fails with 633 populated, 528 partial and 632 absent contracts.
A [readback scan](data/2026-12-21/batch156-wide.err.gz) of the 528
partial programs found equivalent meanings in C#, Kotlin and Swift
for every case. D retained 451. The [per-case results](data/2026-12-21/batch156-wide.jsonl.gz)
identify missing shared operations for D. Native execution and the Rust
engine require separate checks.

## D standard input and files

The [six failures](data/2026-12-21/batch157-red.log.gz) at lines 31,
66, 107, 151, 184 and 199 came from missing argument, character and
file operations. The two readers now require an import of the common
library and its declared D spellings. D reads characters and lines
through the same buffered input stream. File lines accept LF and CRLF
and preserve other CR characters. The runtime validates UTF-8 before
returning text and orders directory entries bytewise. Real path lookup
and truncation use POSIX. Truncation checks the open descriptor, rejects
nonregular files, and never creates or extends a file.

Reproduce with `bun --smol test js/tests/{standard-input,objpak}.test.js`.
[All 117 tests](data/2026-12-21/batch157-first.log.gz) passed after the
change. For native checks, extract the Ubuntu 24.04 GDC 13 compiler and
Phobos packages to a temporary directory, using the
[signed archive](data/2026-12-21/batch157-gdc-verify.log.gz) and
[package checksums](data/2026-12-21/batch157-gdc-packages.log.gz).
Set `DC` to that compiler and supply its library and compiler paths.

The [61 native probes](data/2026-12-21/batch157-dfiles.log.gz) found
two additional gaps. Pages 1392, 7030, 12953 and 14324 allocated
`new long[size]` for `string[]`. Pages 9984 and 18182 needed Unicode
scalar iteration. The [small reproductions](data/2026-12-21/batch157-array-red.log.gz)
check element types, initializers and Unicode. D now iterates over
`dchar` scalars and initializes real arrays explicitly even for zero,
since a default D double starts as NaN. The [six retries and page 14304](data/2026-12-21/batch157-dretry.log.gz),
[four new golden programs](data/2026-12-21/batch157-golden-native.log.gz)
and [845 JavaScript tests](data/2026-12-21/batch157-unit.log.gz) passed.

## D array growth and function values

The next [read-back scan](data/2026-12-21/batch158-after.err.gz) reached
513 of 528. The [dynamic growth test](data/2026-12-21/batch158-red.log.gz)
failed on line 11. When a fixed capacity cannot be proven, a local
owned D slice can append a single value with `~= [value]`. Both
readers check ownership before accepting this operation. The tests
include aliased slices, multiple appended values and nonarrays.
[All twelve affected tasks](data/2026-12-21/batch158-native.log.gz)
passed under GDC and [743 JavaScript tests](data/2026-12-21/batch158-final-unit.log.gz)
passed. The [next scan](data/2026-12-21/batch158-final.jsonl.gz)
left only pages 245, 10163 and 1917.

The [original programs](data/2026-12-21/batch159-before.log.gz) use
parentheses inside a delegate type. The reader ended the declaration
at that first list. Run `bun --smol test js/tests/arrow-functions.test.js`
to exercise [five reproductions](data/2026-12-21/batch159-red.log.gz).
The parsers now distinguish the type's argument list from a function's
own parameters. A forwarding delegate calls a module function with
a leading dot, so the wrapper's parameters cannot hide its target.
Before restoring a named function reference, both readers check
parameter order, types, target and return behavior. Closures over
other delegates retain the captured values.

[All three tasks](data/2026-12-21/batch159-native.log.gz) and
[four callback examples](data/2026-12-21/batch159-golden-native.log.gz)
passed with GDC. The [JavaScript regression tests](data/2026-12-21/batch159-final-unit.log.gz)
passed 691 cases. The [golden comparison](data/2026-12-21/batch159-checked.log.gz)
and [4,626 inventory entries](data/2026-12-21/batch159-parity-verified.log.gz)
were checked after regeneration. Run
`bun --smol experiments/issue-57-session/priority-readback.mjs d` to
repeat the [528 equivalent round trips](data/2026-12-21/batch159-final.jsonl.gz).
This measures JavaScript engine semantics. The native sample, Rust
engine and independent D inputs are separate requirements.

The hosted [26ff4f28 run](data/2026-12-21/manual-50738765798.log.gz)
recorded the missing Ada and Pascal programs at lines 5001 and
12663–12670. After regeneration, the [d6a10ba9 run](data/2026-12-21/manual-50741321791.log.gz)
reported stale parity data at lines 1111, 7744 and 10205. At
[a46911df](https://github.com/link-foundation/universal-translator/actions/runs/50742042817)
the Bun and Rust translation jobs passed. The Rosetta inventory
still failed independently.

## Real counters and callbacks

[Page 796](../../../examples/rosetta/priority/integration.mjs) exercises
left, right and midpoint rectangles, trapezoids and Simpson's rule.
The four independent programs share seven sets of arguments, including
the two multi-million panel examples, one panel, reversed limits and
a zero-width interval. The reference uses closed forms for the linear
integrals and direct per-panel weights for the other two functions.

The [first execution](data/2026-12-21/batch160-native.log.gz) passed
8 of 17 checks. Lines 3–13, 17–27 and 53–64 show Python rejecting
floating point arguments to `range`. At line 30 Rust rejected
`Range<f64>` with E0277. The loop recognizer replaced a repeated real
increment with an integer range. Both implementations now preserve
the real loop, including when a later type inference pass discovers
the start or bound. [The counter test](data/2026-12-21/batch160-loops-before.log.gz)
includes a positive integer control. [The first correction](data/2026-12-21/batch160-loops-after.log.gz)
also exposed a redundant Go conversion inside the loop.

Lines 1–2 and 65–66 show the second problem. Run
`bun --smol experiments/issue-57-session/trace-real-callback.mjs`.
The [original trace](data/2026-12-21/batch160-trace.log.gz) assigned
`function<integer;real>` before connecting the array input at the call
site. This changed real division during Rust read-back. The type
solver now resolves elements and arithmetic together before defaulting
unconstrained arrays. [The new trace](data/2026-12-21/batch160-trace-after.log.gz)
shows a real argument and result. [All 17 checks](data/2026-12-21/batch160-retry-native.log.gz)
passed with `bun --smol experiments/issue-57-session/priority-probes.mjs - 796`
on the JavaScript engine. The [additional probe](data/2026-12-21/batch160-extra.log.gz)
lists missing independent and binary inputs. The [inventory](data/2026-12-21/batch160-inventory.log.gz)
records 1,162 inputs for each priority language, 529 partial contracts
and 631 absent tasks.

### Go array initialization

The [callback regression](data/2026-12-21/batch160-callback-after.log.gz)
also exposed a silent change from 0.5 to zero. The Go writer only
expanded declarations. A [nested constructor](data/2026-12-21/batch160-nested-before.log.gz)
became `make([]float64, 2)` without its fill. A computed initializer
in a loop could also run once per element. Both writers now pass
length and fill to a scoped function, preserving order and evaluating
each once even for zero elements. Both readers verify the whole
function before restoring the array operation. An edited store is
a negative test. Run `bun --smol experiments/issue-57-session/trace-go-fill.mjs`
to compare [native Go output and the generated program](data/2026-12-21/batch160-go-trace.log.gz).
The [five targeted suites](data/2026-12-21/batch160-go2-unit.log.gz)
passed 810 checks. [Parity inventory verification](data/2026-12-21/batch160-go2-parity-verified.log.gz)
still distinguishes 33 known gaps.

### Hosted checks and D array growth

The [earlier hosted run](data/2026-12-21/manual-50733872838.log.gz)
recorded the conditional registration warning at lines 165023–165030.
The [draft at 2c7dfc85](data/2026-12-21/checks-50747657980.log.gz)
failed the inventory at lines 580–780 and a D assertion at lines
12673–12678. The corresponding [Bun job](data/2026-12-21/job-156598945418.log.gz)
at line 1957 and [Rust job](data/2026-12-21/job-156598945513.log.gz)
at lines 13003–13011 expected a fixed-storage error. D now has a
growable slice and can read its current length on every append.
[GDC printed 10](data/2026-12-21/batch160-slice.log.gz). Both tests
check the successful D translation and keep the negative checks
for fixed storage.

## Real columns and disk unions

Five more pinned tasks now have independent programs in Python,
JavaScript, Rust and Go. Rebuild the [fixtures](data/2026-12-21/batch165-rebuild.log.gz)
with `node experiments/issue-57-session/build-priority.mjs --check 800 8946 12288 12274 12768`.
Run `bun --smol experiments/issue-57-session/priority-probes.mjs - 800 8946 12288 12274 12768`
to execute the originals and all twelve directed translations through
the JavaScript engine. The [shard test](data/2026-12-21/batch165-shards.log.gz)
checks membership separately.

- [File output](data/2026-12-21/batch161-native.log.gz) checks two runs
  with independently selected significant digits in each column, including
  the requested three and five. Trailing zero removal, three-digit
  exponents, rounding across a power of ten, negative signs and replacing
  existing files all affect the observed bytes.
- [Circle union](data/2026-12-21/batch162-native.log.gz) gives 21.565037
  for the supplied 25 disks. Split the upper and lower boundaries at
  intersections and integrate the exposed arcs. This avoids dependence
  on grid spacing. Testing arc midpoints against all disks takes cubic
  time overall, with linear scratch space. Near tangency the distances
  are sensitive to floating point rounding. The inverse tangent uses
  angle reduction and twelve Taylor terms with truncation bounded by
  `8 tan(π/16)^25 / 25`. Eight additional checks include overlapping,
  duplicate, disjoint, tangent and zero-area disks.
- [Network reduction](data/2026-12-21/batch163-native.log.gz) accepts
  positive decimal edge resistances. It eliminates internal vertices by
  star-mesh conversion. Both grids, the Wheatstone bridge, the
  ten-resistor network, parallel edges, identical terminals, an open
  circuit and a balanced bridge test connectivity and conductance.
- [Postfix reduction](data/2026-12-21/batch164-native.log.gz) encodes
  series as 0 and parallel as −1 among positive resistances. A recursive
  reference divides current through parallel branches and checks the
  stack programs. Current is volts divided by ohms, following the
  example. [All 19 rows agree after whitespace normalization](data/2026-12-21/batch164-reference.log.gz)
  and both network representations give 10 ohms at the terminals.
  The original [brace](data/2026-12-21/batch163-original-lint.log.gz)
  and [template](data/2026-12-21/batch164-original-lint.log.gz)
  findings were corrected before verification.
- [Pisano periods](data/2026-12-21/batch165-retry-native.log.gz) use
  the least common multiple of the prime-power periods. For an independent
  check, iterate the invertible recurrence directly on the original modulus
  until the initial pair returns, bounded by the number of possible pairs.
  The [227 calls](data/2026-12-21/batch165-retry-build.log.gz) cover the
  squares of the six primes below 15, all 41 primes below 180 and every
  modulus from 1 through 180.

### Hosted verification and remaining inventory

The [earlier complete run](data/2026-12-21/manual-50742042817.log.gz)
failed inventory at lines 193635–193834. Both native matrices passed.
The [next run](data/2026-12-21/manual-50747714227.log.gz) includes the
D assertion failures in Rust and Bun near lines 13274 and 15278.
After the assertion fix, [the draft at da53e414](data/2026-12-21/checks-50750757721.log.gz)
passed Bun and twelve directions on 1,162 contracts at lines 821–838.
The inventory failure at lines 608–807 propagated to pipeline status
at line 21774. The [hosted Rust tests and parity check](https://github.com/link-foundation/universal-translator/actions/runs/50750743803/job/156607489674)
passed at the same commit.

With these five additional inputs the [strict inventory](data/2026-12-21/batch165-inventory.log.gz)
reports 1,167 per priority language. There are 633 populated, 534
incomplete, 626 absent and zero stale contracts. Neither a populated
contract nor the four-language probe certifies native behavior in all
profiles and both binary formats.

## Lua path operations and exact integer output

The [52ab6747 draft](data/2026-12-21/checks-50754283371.log.gz) reported
633 populated tasks at line 286, failed the inventory at line 485 and passed
1,167 comparisons in each of twelve directions at lines 499–516.
The [full workflow on da53e414](data/2026-12-21/manual-50750743803.log.gz)
also found a TypeScript regression in both engines at lines 146973–147006.
Read-back of page 796 changed a real variable declaration and while loop
into an integer counting loop. The JavaScript-family writers had discarded
the decimal marker on integral real constants. The [small failing test](data/2026-12-21/batch166-real-before.log.gz)
and [native probe](data/2026-12-21/batch166-ts-before.log.gz) reproduce the
mismatch. Preserving the explicit fractional part in JavaScript, ES5 and
TypeScript restores [the native TypeScript case](data/2026-12-21/batch166-typescript796.log.gz)
and [the regression suite](data/2026-12-21/batch166-real-unit.log.gz).
The [four-profile comparison](data/2026-12-21/batch166-all.jsonl.gz) checked
534 inputs per profile after the radix work. Both TypeScript and ES5 passed
all 534 in the JavaScript engine. The local machine could not launch the
[ES5 binary](data/2026-12-21/batch166-ts.log.gz). Its native test runs in CI.

For Lua, compare [477 of 534 before](data/2026-12-21/batch166-lua.jsonl.gz)
with [518 after the first changes](data/2026-12-21/batch166-next.jsonl.gz).
The [initial probes](data/2026-12-21/batch166-red.log.gz) showed distinct
failures. A single computed interpolation needs an explicit conversion,
and a boolean cannot be concatenated directly. Two-argument `table.insert`
on an unshadowed library appends to an array. Anonymous function expressions
capture their surrounding variables. The common library now distinguishes
argument zero from user arguments and consumes one validated scalar on
standard input. Both readers and writers preserve these distinctions.

Page 1658 and page 2221 required radix operations. Lua 5.1 converted
large exact numbers to [rounded scientific notation](data/2026-12-21/batch166-boundary.log.gz).
The integer writer uses fixed zero-place decimal formatting with a
canonical zero. The reader checks the helper body before recognizing
the conversion. A changed format remains legal Lua and has different
meaning. The [focused tests](data/2026-12-21/batch166-finalradio-unit.log.gz)
cover this change. Run `bun experiments/issue-57-session/radix-native.mjs lua lua@5.1`
to compare [210 results per interpreter](data/2026-12-21/batch166-green-boundary.log.gz)
against signed BigInt conversions in bases 2 through 36, including overflow.

The final 14 cases needed 11 filesystem operations. Stock Lua has no
directory iterator, symlink inspection or file descriptor truncation.
The optional [POSIX module](../../../common-library/ut_filesystem.c)
reuses C predicates and truncation, checks for embedded NULs in paths
and sorts UTF-8 bytes independent of locale. Names go directly to POSIX
calls. The [linked path probe](data/2026-12-21/batch166-linked.log.gz)
checks hidden names, dangling links, supplementary characters, negative
and nondecreasing sizes, and the resulting files inside a temporary tree.
The [14 case rerun](data/2026-12-21/batch166-fs-probe.log.gz) passed with
both interpreters. See [the build instructions](../../../common-library/README.md#filesystem-operations).

The [complete native rerun](data/2026-12-21/batch166-full.log.gz) passed
534 cases each with Lua 5.4.4 and 5.1.5. Reproduce from the repository root
with matching Lua development headers installed and `lua5.1` on PATH.

```sh
bun --smol experiments/issue-57-session/priority-readback.mjs lua > /tmp/ut-lua.jsonl
pages=$(jq -r '.pageid' /tmp/ut-lua.jsonl | paste -sd,)
LUA=lua5.4 bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs "$pages" lua,lua@5.1 -
```

These are JavaScript-engine translations. The [254 focused tests](data/2026-12-21/batch166-path-unit.log.gz),
[golden comparison](data/2026-12-21/batch166-fs-checked.log.gz) and
[parity inventory](data/2026-12-21/batch166-fs-parity-verified.log.gz)
are separate checks. CI exercises the recovered cases with both engines.
Independent input programs and the remaining task profiles still count
against the full inventory.

All 588 [integer fixture comparisons](data/2026-12-21/batch166-integer-fixtures.log.gz)
matched, including 378 Gaussian prime outputs at line 2135. JDK 25 reports
that the Java 8 release target is obsolete. The fixture check deliberately
keeps the existing class file version for compatibility.

Continue with [the hosted results, two high precision programs and the R investigation](december-21-more.md).
