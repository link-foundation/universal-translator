# December 20 · Array results and 956 four-language programs

This continues the [requirements and investigation](december-20.md) for
[issue 57](https://github.com/link-foundation/universal-translator/issues/57)
and [PR 58](https://github.com/link-foundation/universal-translator/pull/58).
The [latest development request](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7879230367)
prioritizes Python, JavaScript, Rust and Go while retaining all languages.

## What the hosted checks measured

At `b0f0b0d0` the [automatic inventory job](data/2026-12-20/job-156140284653.log.gz)
reported 531 populated, 221 partial and 1,041 absent on lines 285–286.
The exit at line 485 and [pipeline failure](data/2026-12-20/pipeline-50602459499.log.gz)
on lines 15448–15449 follow directly from the missing contracts.
Lines 498–517 of the job show all 9,024 directed comparisons on the 752
four-language programs passed in the JavaScript engine. The
[manual job](data/2026-12-20/job-156140262172.log.gz) confirms the same
counts on lines 273–274 and exits at line 473. The
[previous manual run](data/2026-12-20/manual-50599202274.log.gz) also
failed inventory (lines 275–276 and 151428). The
[branch run list](data/2026-12-20/runs15-review.json.gz) identifies
the commits and timestamps.

## Inventory and behavior

The [new inventory](data/2026-12-20/seventeenth-inventory.log.gz) and
[per-language results](data/2026-12-20/seventeenthsummary.md.gz) show
561 populated, 251 partial, 981 absent and zero stale contracts. Each
priority language now has 812 inputs. The gate still requires all 1,793.
Each task needs both engines, all 123 textual profiles, both binary
formats, independent behavior checks and semantic readback.

- The two [priority](data/2026-12-20/round19-priority-summary.log.gz)
  [batches](data/2026-12-20/round20-priority-summary.log.gz) add 30
  programs with 510 native probes and 60 supplemental C and Ruby checks.
  The [contract list](../../../examples/rosetta/priority.md) records
  the chosen cases and limits. Rust overflowed in the original
  [13947](data/2026-12-20/round19-priority-13947-red.log.gz) and
  [9987](data/2026-12-20/round19-priority-9987-red.log.gz) reference
  calculations. The corrected versions pass both batches of checks.
  [3967](data/2026-12-20/round19-priority-3967-red-pair.log.gz)
  exposed excessive automatic storage in native C. The revised sequence
  retains a smaller prefix. The original C allocation remains a separate
  regression to address.
- The [first](data/2026-12-20/round20-integer-regen.gz) and
  [second](data/2026-12-20/round21-integer-regen.gz) integer batches
  add 30 sets of all-profile inputs. JavaScript audits recorded no
  missing inputs or semantic failures after the reader fix below.
  See the final [first batch](data/2026-12-20/round20-audit5.log.gz)
  and [second batch](data/2026-12-20/round21-audit4.log.gz) groups.
  The two [native](data/2026-12-20/round20-integer-native.gz)
  [logs](data/2026-12-20/round21-integer-native.gz) record C and
  SQLite checks. These are separate from CI across every target.
- The [graphics guide](../../../examples/rosetta/integer-search/graphics.md)
  explains how to rerun the SVG renderers. Each image below uses the
  program output. The peripheral drift image is static. Two depths of
  the pentagon show how the five recursive branches compose.

![Stripe and contrast test images, B-spline and color separation](rosetta-cards.png)

![Geometry, raster patterns and turtle paths](rosetta-patterns.png)

## Reader and writer regressions

- A [graphics audit](data/2026-12-20/round20-audit2.err.gz) identified
  Ruby and Python 2 output whose first argument was a parenthesized
  arithmetic factor. Both readers consumed the first parentheses as
  the whole call. The [grouped expression tests](data/2026-12-20/group20-tests-final.log.gz)
  and [repeat audit](data/2026-12-20/round20-audit2fixed.log.gz)
  include the rest of the product.
- The [initial Java and C++ scan](data/2026-12-20/round22-reader-summary.log.gz)
  passed 120 and 201 of 221 cases respectively. Java needs explicit
  array types at call sites. In both languages, widening only a final
  destination still overflows intermediate products. The
  [affected-case reruns](data/2026-12-20/round23-reader-summary.log.gz)
  left just one Java case, page 10451. It [passes after the append fix](data/2026-12-20/growth20-native.log.gz).
  This is cumulative evidence for the original 221 programs.
- The [C failure on page 18409](data/2026-12-20/round19-priority-18409-red-pair.log.gz)
  prints −478420006 on line 6. Repeated local multiplication and addition
  assembled 3816547290. Both engines now select a wide accumulator.
  [C, C++ and Java](data/2026-12-20/digits20-native.log.gz) produce
  the full number using the original input.
- A machine slot holding 0 or 1 needs a verified boolean type to become
  a flag. The [regression](data/2026-12-20/bools20-red.log.gz) and
  [tests](data/2026-12-20/bools20-tests.log.gz) cover literal stores and
  reject 2. [Distinct name tests](data/2026-12-20/names20-tests.log.gz)
  cover Unicode, case collisions and the reserved escape prefix.
  [Loop tests](data/2026-12-20/loops20-tests.log.gz) recover sibling
  counting loops only when the old and final values are unobserved.
  LLVM used to lift fresh array initializers before earlier scalar
  arguments. The reader now replays them at their operand positions.
  The [native rerun](data/2026-12-20/order20-native.log.gz) includes 10551.

## Array identity, size and lifetime

Reproduce at `b0f0b0d0` using the JavaScript sources in pages 10451,
10580, 13386 and 18610. Translate each to Java, WAT, LLVM, JVM, CIL,
ARM64, GAS and NASM, read back the result and compare the recursive
trees with `meaningDifference`. The [initial 28 failures](data/2026-12-20/array20-red.log.gz)
split into two distinct causes.

1. The growable sequence in 10451 has an exact length. Both writers
   lower only a fixed literal range of unconditional safe appends with
   initialized reads. They reject early length observations and oversized
   storage. The counter must enter the naming pass with the rest of the
   machine identifiers. Instruction lifting has no declaration annotations
   yet, so the inverse proof checks the zero fill, contiguous writes,
   cursor, bounds and later uses before inference. The
   [fixed storage tests](data/2026-12-20/growth20-tests.log.gz) exercise
   all seven targets, Java and C.
2. Shuffling and binning return fresh arrays. Transforming an input in
   place returns a borrowed reference. A caller-owned output parameter
   cannot represent both. Native assembly and WAT already retain allocated
   storage. LLVM needs pointer calls and returns, JVM needs an array
   descriptor and reference return instruction, and CIL needs matching
   method signatures. Both readers preserve the result type. The
   [alias test](data/2026-12-20/arrays20-tests.log.gz) observes the
   original, fresh and borrowed arrays after mutation. All
   [32 readbacks](data/2026-12-20/array20-fifth.log.gz) passed.
3. [Execution](data/2026-12-20/arrays20-native.log.gz) still failed on
   the 10,000-card shuffle. The [trace](data/2026-12-20/arrays20-trace.log.gz)
   shows the first eight answers before a WebAssembly bounds trap.
   The repeated allocations outgrew the 256 initial pages. The shared
   allocator now checks length and header before narrowing, rounds the
   required space up to whole pages and commits the heap pointer only
   after growth succeeds. Storage still lives until program termination.
   The [native rerun](data/2026-12-20/arrays20-final.log.gz) passed all
   20 combinations on the five locally available runners.
   Run `bun experiments/issue-57-session/machine-text-scalars.mjs - wat`
   with WABT installed. The [bounded allocator test](data/2026-12-20/arrays20-integration-final.log.gz)
   uses one initial page and two maximum pages, verifies old data,
   tests negative and wrapped lengths, forces a failed growth and checks
   that a following allocation succeeds at the expected address.

## Outstanding verification and plan

The [parity inventory](data/2026-12-20/parity20.log.gz) records 4,514
entries and 33 known gaps. Five wrapper modules now reach a specific
[dependency diagnostic](data/2026-12-20/round24-reader-after.log.gz).
The [probe](data/2026-12-20/round24-reader-summary.log.gz) found an extra
Rust wildcard export and incompatible stack and queue substitutions.
Preserve binding identity, evaluation order and initializer effects
before counting a whole module. No wrapper has been promoted to passing.

Keep the priority directions running even on incomplete inventory.
Group failures by shared operation, rerun the original native examples
and compare intermediate meanings before adding another language.
Check both translator implementations for each group. Retain the
separate all-language inventory and the full module audit. The unresolved
cryptanalysis task on page 7215 remains in the denominator. This PR
must remain unmerged while any required check or case is outstanding.

## From 812 to 842 priority programs

[The completed manual run at b0f0b0d0](data/2026-12-20/manual-50602450477.log.gz)
failed only inventory and its dependent pipeline status (lines 152162 and
275–276). The [following runs](data/2026-12-20/runs16.json.gz) at
`e7c8a745` confirm the change to 561 populated and 251 incomplete on
[automatic](data/2026-12-20/pipeline-50605514232.log.gz) lines 583–584 and
[manual](data/2026-12-20/job-156149809592.log.gz) lines 270–271.
Automatic lines 783 and 15642 show the blocking exit and composite error.
Lines 796–815 show 812 passes in each of 12 JavaScript engine directions.

The [next inventory](data/2026-12-20/stack20-inventory.log.gz) counts
576 populated, 266 incomplete, zero stale and 951 absent. The
[prime enumeration batch](data/2026-12-20/round21-priority-summary.log.gz)
adds 15 programs across 53 input cases. All 255 native probes plus 30 C
and Ruby checks passed. The [regressions](data/2026-12-20/round21-priority-test.log.gz)
include boundary primes and cases where the next prime is outside the
printed interval. The interpretation of the rank on page 13498 includes
2 as explained in the [task notes](../../../examples/rosetta/priority.md).

The next 15 all-profile tasks include plotting, numerals and image
processing. The four JS engine audits
([1](data/2026-12-20/round22-audit1.log.gz),
[2](data/2026-12-20/round22-audit2.log.gz),
[3](data/2026-12-20/round22-audit3.log.gz),
[4](data/2026-12-20/round22-audit4.log.gz)) checked 123 textual
profiles per page and ran 220 distinct JavaScript executions in total.
All [60 native C and SQLite checks](data/2026-12-20/round22-contract-native-final.gz)
and the [contract](data/2026-12-20/round22-contract-new.gz) and
[graphics](data/2026-12-20/round22-contract-graphicse.gz) tests passed.
Read the [rendering guide](../../../examples/rosetta/integer-search/graphics.md)
for seeds, data and assumptions. For example, the Canny input exercises
straight edges and a linear gradient. This test cannot establish behavior
on arbitrary images.

![Chromium render of six plotted programs](rosetta-shapes.png)

The [module audit](data/2026-12-20/self-audit25.jsonl.gz) reports 19
whole-module roundtrips among 467 inputs, including 11 JavaScript,
five Rust and three TypeScript declarations. The
[export checks](data/2026-12-20/round25-reader-summary.log.gz) recover
all 5,186 bytes of `js/src/formal/rocq-runtime.js`. Rust validates both
exported strings and rejects a same-length change in the imported JSON.
This relies on immutable text and a reversible source layout. General
initializers and side effects still need a separate proof.

## Reproducing the original 3967 recurrence

The smaller fixture masked two independent faults. Restore the archived
million-element input for verification with the command below. Supply
the Rust executable as a second argument to repeat with both engines.

```sh
bun experiments/issue-57-session/c-array-storage.mjs docs/case-studies/issue-57/data/2026-12-20/round19-priority-3967-red.json.gz
```

1. The [original C translation](data/2026-12-20/stack20-original.c.gz)
   stored 1,048,577 elements plus padding on the stack. The array alone
   required 8,388,624 bytes. With an 8 MiB stack it
   [exited 139](data/2026-12-20/stack20-red.log.gz). Both engines now
   move variable bounds and constants over 16,384 elements to checked
   [allocated storage](data/2026-12-20/stack20-written.c.gz). GCC and
   Clang release at scope exit. The portable fallback retains allocations
   until exit. The reader verifies the whole runtime before lifting.
2. The [empty file probe](data/2026-12-20/stack20-native-red.log.gz)
   failed because the byte writer counted the padding. Use logical
   length for writes and preserve the physical count for the existing
   length reconstruction. Cover literal zero, computed zero and two bytes.
3. [Objective-C](data/2026-12-20/stack20-objc-red.log.gz) compiled
   successfully but returned three wrong ratios. The multiplication
   overflowed a signed 32-bit integer. Apply the C widening pass to
   Objective-C and retain wide literals and casts through readback.
   The [bounded rerun](data/2026-12-20/stack20-checked.log.gz) matches
   exact output in both languages under a 128 MiB memory limit.
   The [82 focused tests](data/2026-12-20/stack20-test-final.log.gz)
   passed. The [parity inventory](data/2026-12-20/stack20-parity-final.log.gz)
   has 4,516 entries and 33 known gaps.

The investigation changes the testing order. Keep the original large
inputs as bounded native regressions, test empty and nonempty files
with both integer widths, then compare the runtime data and the lifted
meaning in both engines. Track concrete native checks separately from
profile availability. The full inventory is still a release blocker.

## From 842 to 877 priority programs

At `20320c76` the [automatic inventory job](data/2026-12-20/job-156157032694.log.gz)
reports 576 populated, 266 partial and 951 absent on lines 288–289.
Line 488 fails the job. All 842 programs in each JavaScript-engine
direction passed on lines 503–521. The
[automatic run](data/2026-12-20/pipeline-50607795242.log.gz) identifies
inventory as the only failed dependency on line 15757. Compare the
[manual job](data/2026-12-20/job-156157017310.log.gz) at lines
270–271, 470 and 484–502 and the [branch runs](data/2026-12-20/runs17-refresh.json.gz).

The [next inventory](data/2026-12-20/wide21-inventory2.log.gz) finds
593 populated, 284 incomplete, 916 absent and zero stale contracts.
This adds 17 sets of inputs across 123 profiles and both binary formats,
and 18 independently written four-language programs. The same strict
native execution and recursive comparison requirements apply to all 1,793.

### Four-language and all-profile evidence

- The [eight number programs](data/2026-12-20/round22-priority-summary.log.gz)
  cover 19 inputs. The [ten text programs](data/2026-12-20/round23-priority-summary.log.gz)
  add 111 inputs. Both sets passed 17 native probes per program plus C
  and Ruby from JavaScript. Case folding is ASCII, word lists are local,
  and 18844 reaches rank 10,000. Larger optional ranks remain unverified.
- C++ and Java now run alongside C and Ruby in all three priority CI
  groups. At the 274-program checkpoint, [readback](data/2026-12-20/readback21.err.gz)
  passed for each target in the JavaScript engine. The
  [106 native probes](data/2026-12-20/cpp-java21-native.log.gz) cover the
  53 programs added since the previous 221. Native compilation catches
  issues such as integer width that may survive a source round trip.
- The [nine earlier tasks](data/2026-12-20/round23-contract-regen.gz)
  cover linked trees, meshes, point pairs, transportation, state machines,
  LZW, deep copies and cards. Their [C and SQLite checks](data/2026-12-20/round23-contract-native-final.gz)
  cover both fixture and translated output. The
  [eight additional tasks](data/2026-12-20/round24-contract-regen.gz)
  exercise VList, fair allocation, list division, clique enumeration,
  blossom contraction, streaming moments, tournament ranking and
  numbered deals. Their [structure tests](data/2026-12-20/round24-contract-structuresd.gz)
  and all 32 C and SQLite checks passed. The fixture compiler targets
  Java 8 bytecode. Local javac warns of future removal of that release.
- The [first audit](data/2026-12-20/round24-audit1.err.gz) found that
  javac threaded three consecutive loop exits through their parent
  headers on 21902. Both JVM readers had matched only two. The readers
  follow the ordered chain of headers, require matching stack frames
  and reject four mutated edges. The [rerun](data/2026-12-20/round24-audit5.log.gz)
  preserves the same class and passes recursive comparison including
  the two earlier failing WebAssembly cases.

### Failures, reproductions and corrections

1. On `e7c8a745`, the [quarter-square](data/2026-12-20/job-156153750402.log.gz)
   and [post-test](data/2026-12-20/job-156153750392.log.gz) jobs fail
   at lines 2173 and 2152 respectively. Their generators embed the shared
   allocator. Pages 22873 and 1173 still had its previous implementation,
   which assumed the original memory was sufficient. Run
   `bun experiments/issue-57-session/build-quarter-square.mjs --check`
   and `bun experiments/issue-57-session/build-list-programs.mjs --check`.
   Regeneration changed only the two WAT strings. Both checks and the
   JavaScript-engine readback now pass.
2. On `20320c76`, the [wide buffer regression](data/2026-12-20/wide21-red.log.gz)
   shows 4294967297 becoming 1 on line 6 and incompatible pointers on
   lines 9 and 17. Widening local variables left the C file library
   expecting ordinary integers. Generated C and Objective-C now select
   the same element type for both. The [padded size test](data/2026-12-20/wide21-padded-red.log.gz)
   trapped an allocation on line 18 before the extra element could fit
   in an int. Both emitters reject the overflowing count first. The
   [bounded native regression](data/2026-12-20/wide21-padded-green.log.gz)
   uses an intercepted allocation, an 8 MiB stack and a 128 MiB memory
   limit. Run the 3967 reproduction above to exercise all buffer cases.
3. Go `var n [5]int` previously [became a scalar](data/2026-12-20/go21-before.log.gz).
   Grouped declarations and implicit fixed arrays now follow the Go
   [variable declarations](https://go.dev/ref/spec#Variable_declarations)
   and [zero value](https://go.dev/ref/spec#The_zero_value) rules.
   The [octal probe](data/2026-12-20/go21-octal-red.log.gz) shows decimal
   treatment of `010`. Both lexers distinguish the Go
   [integer bases](https://go.dev/ref/spec#Integer_literals) from decimal
   fractions and exponents. The [native probe](data/2026-12-20/go21-bases-native.log.gz)
   runs via `bun experiments/issue-57-session/go-variables.mjs`.
4. The Python [probe](data/2026-12-20/slice-red.log.gz) fails on line 8
   because the parser only read a single index. For Python 3 text,
   negative literal indices and bounds now count from the end per
   [common sequence operations](https://docs.python.org/3/library/stdtypes.html#common-sequence-operations).
   The inferred receiver must be text before converting to scalar
   operations. The [native test](data/2026-12-20/slice-green.log.gz)
   runs via `bun experiments/issue-57-session/python-text-slices.mjs`
   and compares non-BMP and combining characters in six targets.
   Dynamic bounds, non-unit strides, lists and Python 2 bytes have
   separate semantics and remain unsupported by this reader. Scalar
   item access outside the string still returns empty text instead of
   raising Python's IndexError. Both native probes also run with the
   Rust translator in the core CI group.
5. The Rust test root is outside Cargo's discovery directory. Ten suites
   were missing, including the JVM products and integer literal tests.
   The [registration audit](data/2026-12-20/suites.log.gz) now covers
   70 test targets including a new test that checks offline Cargo metadata
   against each suite. This exposed two previously unformatted suites.
   Formatting passes. Actual execution belongs to the hosted Rust build.

### Whole-module progress and remaining limits

The [module audit](data/2026-12-20/self-audit27.jsonl.gz) roundtrips
12 JavaScript, five Rust and three TypeScript declaration files out of 467.
The new whole module is `machine-wasm-abi.js`. The
[independent Rust probe](data/2026-12-20/round26-reader-probe.log.gz)
checks 36 line expansions and 216 suffix and ownership cases.
The new [forwarding probe](data/2026-12-20/round27-reader-probe.log.gz)
covers named, aliased and wildcard immutable exports. It also exposes a
real mismatch in the common library. JavaScript can enqueue into a
stack, while Rust expects a VecDeque. Rust also exports ThreadHandle.
Keep that module blocked until public names, ownership and shared storage
all agree. The [paired inventory](data/2026-12-20/parity18.log.gz)
records 4,516 entries and 33 known gaps.

Run the fixture generators whenever their shared runtime changes.
Check the full directed graph before counting a four-language program,
and keep machine-class readback independent of the source reader. The
next verification step is to rerun the Rust suites and native groups
with these exact inputs, then compare each stage against the inventory.

## From 877 to 892 priority programs

At `80365515`, the [PR inventory](data/2026-12-20/job-156167185825.log.gz)
reports 593 populated, 284 incomplete and 916 absent on lines 285–286.
The exit at line 485 caused the [pipeline failure](data/2026-12-20/pipeline-50611025282.log.gz)
on lines 15923–15924. Lines 498–518 of the inventory job show
10,524 successful JavaScript-engine comparisons. At line 531 the hosted
live membership check encountered a Cloudflare challenge. A
[local live check](data/2026-12-20/catalog18.log.gz) verified all 1,793
catalog entries. The [manual inventory](data/2026-12-20/job-156167159167.log.gz)
agrees. The [Rust job](data/2026-12-20/job-156168180106.log.gz) ran the
integration suite registration test and the two literal slice tests
(lines 11912, 12861 and 12863). It passed. The
[previous manual run](data/2026-12-20/manual-50605506689.log.gz) records
the WAT failures and inventory failure on lines 4020, 29266 and 153185.
The [next post-test run](data/2026-12-20/job-156163312865.log.gz) at
`20320c76` still has the old WAT on line 2174. The regeneration in
`5c0eb7f0` is part of the following revision.

### Coverage and verification

The [new inventory](data/2026-12-20/inventory19.log.gz) reports 599
populated contracts, 293 partial contracts and 901 absent. All four
priority languages have 892 inputs. The full gate still fails.

- The six [regenerated fixtures](data/2026-12-20/round25-contract-regen.gz)
  cover the [24 game](data/2026-12-20/round25-audit1.log.gz),
  [Fibonacci heap](data/2026-12-20/round25-audit2.log.gz),
  [repeated tuples, practical numbers and harmonic sums](data/2026-12-20/round25-audit3.log.gz)
  and [nimber arithmetic](data/2026-12-20/round25-audit4.log.gz).
  Run `bun experiments/issue-57-session/audit-contracts.mjs - 2735 11676 9496 13527 13640 12904`
  to repeat JavaScript-engine comparisons of all 123 text profiles and
  both binaries. The heap covers a single cut. Its three slots cannot
  demonstrate cascading cuts. The harmonic series covers five thresholds.
- The [nine priority tasks](data/2026-12-20/round24-priority-summary.log.gz)
  add 66 inputs, including 4,000 fractional digits of e, Fibonacci word
  entropy through rank 37, digit searches in bases 2–12 and digit-square
  chains through 14 digits. The 153 native probes and 18 C and Ruby checks
  passed. The [C++ and Java checks](data/2026-12-20/cpp-java19-native.log.gz)
  passed for all nine. See the [case descriptions](../../../examples/rosetta/priority.md)
  for sample ranges and optional extensions.
- The [whole-module audit](data/2026-12-20/self-audit29.jsonl.gz) passes
  12 JavaScript, six Rust and three declaration files of 467. The
  [new case](data/2026-12-20/round29-reader-audit.log.gz) preserves 4,989
  bytes of `rust/src/formal/rocq_runtime.rs` through nested Links and
  JavaScript. The [tests](data/2026-12-20/round29-reader-test.log.gz)
  include the first read of an empty cached string. Mutable JSON values
  remain outside this reader. The [parity check](data/2026-12-20/parity19.log.gz)
  still reports 33 known gaps in 4,516 entries.

### Reducing repeated work without weakening the comparisons

The hosted comparison at `80365515` took 125 of 150 seconds. Each target
caused the same input to be read during translation and again during
comparison. One worker now holds the most recent typed source for its
own language while checking the three targets. Each comparison reads
the actual output anew. A regression changes an output and checks that
it fails, then reuses an older source to check eviction.

Run `bun experiments/issue-57-session/direction-timing.mjs` with and
without `--uncached`. On 12 tasks the [original](data/2026-12-20/direction18-uncached.log.gz)
and [revised](data/2026-12-20/direction18-cached2.log.gz) checks made 432
and 192 parser calls respectively. All 144 outputs had the same combined
fingerprint. The [visitor audit](data/2026-12-20/walk19-audit.log.gz)
also found that read-only traversal allocated a copy of every visited
node. The JavaScript walk now visits original nodes as in Rust.
Counting printed interpolation occurrences handles a single node used in
two roles. The [identity regression](data/2026-12-20/walk19-red.log.gz)
failed on copies. All [331 focused tests](data/2026-12-20/walk19-green.log.gz)
passed with the [same output fingerprint](data/2026-12-20/walk19-timing.log.gz).
Use hosted timings to assess the full run because local CPU load varies.

### Named Python bounds

At `80365515`, run `bun experiments/issue-57-session/python-text-slices.mjs`
with the new probe. The [failure](data/2026-12-20/slice19-red.log.gz)
at line 14 comes from rejecting a variable before type inference. Read
simple integer names, choose a length-relative position only when they
are negative, then clip as for literals. Reject bounds that would repeat
a call or a property read. This exposed a [second failure](data/2026-12-20/slice19-second.log.gz)
on line 17. The C++ emitter uses an immediately invoked capture-by-value
lambda, and the reader treated its opening bracket as an array. Both
readers now check the integer return type, conditional body and immediate
call. The [76 tests and native runs](data/2026-12-20/slice19-final.log.gz)
cover five targets for variable bounds and six for literals. C still
lacks the captured function lowering used by variable bounds.
Non-unit strides, lists and the out-of-range exception remain open.

## 906 tasks with four source languages

The [inventory](data/2026-12-20/inventory20.log.gz) at `b5033034` counts
603 populated, 303 partial, 887 absent and zero stale contracts. That
leaves 1,190 incomplete tasks under the original criterion. The partial
programs still require 119 independent textual inputs each and both
binary formats. Generated targets count only as execution evidence.

### Hosted evidence and scheduling

- At `20320c76`, the [complete manual run](data/2026-12-20/manual-50607785611.log.gz)
  failed inventory and three native jobs. The quarter-square and post-test
  fixtures differed in the WebAssembly output. See the [quarter-square
  assertion](data/2026-12-20/job-156163313077.log.gz) at line 2151 and
  [post-test assertion](data/2026-12-20/job-156163312865.log.gz) at line 2174. The regeneration in `5c0eb7f0` addresses these two failures.
- In the [algebra job](data/2026-12-20/job-156163312703.log.gz), lines
  2257–2259 show 102 of 117 cases completed before exit 124 at 1,380
  seconds. Subsequent additions had brought this group to 144. A
  [failing scheduling test](data/2026-12-20/balance20-red.log.gz) now
  budgets 18 seconds per case, keeping 50 within 900 seconds, below
  the warning at 966. Spread the cases over the existing native jobs.
  The sorted page IDs [before](data/2026-12-20/balance20-before.txt.gz)
  and [after](data/2026-12-20/balance20-after.txt.gz) compare byte for
  byte. The largest [group](data/2026-12-20/balance20-counts.log.gz) now
  has 44 cases. [Both scheduling tests](data/2026-12-20/balance20-green.log.gz)
  pass. Actual execution time still depends on the programs in a group.
- At `64639e6e` the [automatic pipeline](data/2026-12-20/pipeline-50612994917.log.gz)
  reports 4,643 Bun tests passed and two skipped at lines 15691–15694.
  The exit at 486 and summary at 16008 identify inventory as the sole
  failed job. The [manual inventory](data/2026-12-20/job-156173318949.log.gz)
  counted 599 populated, 293 partial and 901 absent. All 10,704 direct
  comparisons passed across the 12 directions at lines 487–506. The
  [Rust job](data/2026-12-20/job-156175760995.log.gz) passed both Python
  slice tests at lines 12860 and 12862.

### Programs, readers and verification

Four contracts add [iterators and compensated summation](data/2026-12-20/round26-audit1.log.gz),
[superpermutations](data/2026-12-20/round26-audit2.log.gz) and
[combinations and permutations](data/2026-12-20/round26-audit3.log.gz).
The audits check 123 textual profiles with the JavaScript engine.
The summation program emulates decimal arithmetic and the superpermutation
example compares constructions without assuming optimality.

The [first six](data/2026-12-20/round25-priority-summary.log.gz) and
[next four](data/2026-12-20/round26-priority-summary.log.gz) independent
programs cover numeral families, square-free intervals, factorials, Juggler
trajectories, Cullen and Woodall numbers, abundant odd ranks and Padovan
words. Each ran 17 priority checks plus C and Ruby. The factorial digit
proportion test used 1,000 locally for these probes. JavaScript verified
the required 10,000 case at 0.17300385. The optional 49,999 extension
requires about 1.19 billion group visits and is outside these observations.
The [six](data/2026-12-20/cpp-java20-native.log.gz) and
[four](data/2026-12-20/cpp-java20b-native.log.gz) C++ and Java checks
used the committed inputs. Hosted checks must exercise the full inputs
with both engines.

The [whole-source audit](data/2026-12-20/self-audit30.jsonl.gz) now
roundtrips 13 JavaScript, seven Rust and three declaration files of 467.
The two new modules preserve half-open intervals and Unicode row indexing
through nested Links. There are [33 focused tests](data/2026-12-20/round30-reader-test.log.gz)
and [18 native comparisons](data/2026-12-20/round30-reader-native.log.gz).
The [parity inventory](data/2026-12-20/parity20.log.gz) still has 33
recorded gaps in 4,516 entries.

### Python bounds in C and Objective-C

Run `bun experiments/issue-57-session/python-text-slices.mjs` to reproduce
the [C refusal](data/2026-12-20/slice20-red.log.gz) at line 11 with the
earlier engine. A sign-dependent index is an immediate choice and needs
no stored function pointer. The two writers now emit a lazy conditional
for a scalar result. Both readers recover the two branches. Stored
closures and incompatible types still fail. The [77 focused tests](data/2026-12-20/slice20-tests.log.gz)
and [12 execution checks](data/2026-12-20/slice20-native.log.gz) include
named and literal bounds. Objective-C has local read-back coverage only.

### ECMAScript 5 and TypeScript

Run `bun experiments/issue-57-session/priority-readback.mjs javascript@es5 typescript`.
The [initial survey](data/2026-12-20/readback26.err.gz) found only 150
of 299 ES5 programs equivalent. Computed sizes could be evaluated twice
and a literal text fill failed recognition. The writer now uses the
allocated length, and the reader checks the array, cursor, bound and
store. Compare the [failing example](data/2026-12-20/es520-red.log.gz)
with [295 of 303 after this change](data/2026-12-20/es520-readback.err.gz).
The eight residual cases reduced to [single and adjacent fields](data/2026-12-20/es520-text-red.log.gz).
An explicit string conversion keeps adjacent text fields separate.
The reader reconstructs a single field and honors locally bound String.

A [counterexample](data/2026-12-20/es520-singleton-red.log.gz) produced
`[9] * "12"` in Python. A nonnumeric single argument to JavaScript Array
initializes one element. Both readers check the inferred type before
normalizing a complete fill. They refuse to discard effectful expressions.
A [parameter named Array](data/2026-12-20/es520-shadow-red.log.gz) also
hid the built-in constructor. Both engines preserve that binding and
exclude visible loop counters. The [147 version tests](data/2026-12-20/es520-shadow-final.log.gz)
and [313 progress tests](data/2026-12-20/es520-progress.log.gz) passed.

The [final read-back](data/2026-12-20/es520-checked.jsonl.gz) passed each
target for all 303 drafts. All [TypeScript executions](data/2026-12-20/typescript20-native.log.gz)
passed in Bun. The [ES5 syntax check](data/2026-12-20/es520-parse.log.gz)
used Espree with ecmaVersion 5. The native priority jobs now run the
pinned Node 0.10 executable and Bun with both translators. The syntax
check alone cannot establish runtime behavior.

## 928 tasks with four source languages

The [inventory](data/2026-12-20/inventory21.log.gz) found 612 populated
sets, 316 incomplete, 865 absent and none stale. The last two batches
added nine all-profile sets and 13 four-language drafts. The release
check still requires every page. Native verification in both engines
remains separate from these counts.

### Shared exits in JVM bytecode

The [first four](data/2026-12-20/audit21.jsonl.gz) and [next five](data/2026-12-20/audit21b.jsonl.gz)
cases include bounded octal output, stair recovery, Pell and Motzkin
sequences, assignment histories, three-column iteration, red-black
trees, K-means++ and the Sisyphus sequence. The [first](data/2026-12-20/round27-contract-final.gz)
and [second](data/2026-12-20/round28-contract-final.gz) regeneration
checks passed. The Sisyphus case uses the statement's reduced milestone
allowance through 10,000. The tree rebuilds from membership bits.
Clustering uses four points and one or two clusters. Motzkin terms stop
within signed 32-bit arithmetic. These choices constrain the examples.

The [audit failure](data/2026-12-20/audit21b.log.gz) at class byte 489
only appeared on the binary path. Run
`bun experiments/issue-57-session/audit-contracts.mjs - 18741`
with `ROSETTA_VERBOSE=1`. In the [disassembly](data/2026-12-20/sisyphus21.txt.gz)
the conditional at 131 and the loop test at 143 both target 236.
Requiring a unique test hid the loop at 140. The two readers now select
the last test only when all earlier tests are outside the reconstructed
cycle. The [new test before the change](data/2026-12-20/jvm21-red.log.gz)
failed. All [47 JVM tests](data/2026-12-20/jvm21-tests.log.gz) passed
afterwards, including rejection of five moved targets. The [repeat audit](data/2026-12-20/audit21c.jsonl.gz)
passed in the JavaScript engine across 123 textual profiles and both
binary inputs. The paired Rust test checks three reconstructed loops.

### Priority programs and generated output

The [first five](data/2026-12-20/round27-priority-summary.log.gz) cover
45 inputs, including truncations and aliquot paths. The [next eight](data/2026-12-20/round28-priority-summary.log.gz)
cover 39 inputs, including billing, decimal expression enumeration,
RPN evaluation and token frequency. Each program passed 17 native
comparisons using the JavaScript translator. The additional C++ and
Java [first](data/2026-12-20/cpp-java21a-native.log.gz) and [second](data/2026-12-20/cpp-java21b-native.log.gz)
checks also include two earlier regressions. Circular primes cover 19
rotation classes. Token counts use ASCII identifiers without comments or
string literals. RPN expressions use unsigned literals, nonzero divisors
and nonnegative integer exponents.

In run 50611015597 the [first shard](data/2026-12-20/job-156171743434.log.gz)
lines 2255–2287 and [third shard](data/2026-12-20/job-156171743337.log.gz)
lines 2279–2311 lost the counting loop on pages 9746 and 13943.
Run `bun experiments/issue-57-session/trace-cpp-counting.mjs`.
The [trace](data/2026-12-20/cpp21-trace.log.gz) shows a potentially
mutating call before type inference. Indexing alone cannot distinguish
a C++ string from a vector. Register C++ parameters before examining
undeclared names and retry loop recognition once size resolves to
length. A mutation of the bound still prevents conversion. Compare
the [regression](data/2026-12-20/cpp21-test-red.log.gz) and
[117 passing checks](data/2026-12-20/cpp21-tests.log.gz).
The [algebra job](data/2026-12-20/job-156171743340.log.gz) passed
134 cases at line 2278.

Run `bun experiments/issue-57-session/priority-readback.mjs php cpp perl`.
The [original survey](data/2026-12-20/readback26.err.gz) found nine
PHP gaps among 299 drafts. Case-sensitive variables, a single computed
text field and a discarded `array_push` result now survive translation.
The [316 focused tests](data/2026-12-20/php21-green.log.gz) include
scalar receivers and used return values. Native PHP then rejected
[eight redeclarations](data/2026-12-20/php21-native.log.gz), including
pack and shuffle. Reproduce the [collision](data/2026-12-20/builtin21-red.log.gz)
with `bun test js/tests/identifiers.test.js`. The two engines share a
list of PHP core and standard functions. Regenerate it with
`php experiments/issue-57-session/php-functions.php`. Escaping a whole
suffix family preserves a distinct user function named `pack_`.

The [new survey](data/2026-12-20/php21-after.jsonl.gz) passed PHP and
C++ for all 316 drafts. Four Perl cases still failed on array growth
and Boolean literals. The [PHP rerun](data/2026-12-20/php21-native-after.log.gz)
covered 315 drafts and [page 8009](data/2026-12-20/round28-priority-8009-pair.log.gz)
passed separately. PHP now runs in the hosted priority jobs. A
[progress test](data/2026-12-20/php21-progress.log.gz) keeps generated
targets separate from independent source coverage.

### Module audit and CI

The [whole-file audit](data/2026-12-20/self-audit32.jsonl.gz) recovers
14 JavaScript, eight Rust and three TypeScript files out of 467.
The Rust levels table preserves ordered lookup, enum tags and missing
keys. A [native comparison](data/2026-12-20/round31-reader-native.log.gz)
matched nine records and 125 lookups. The JavaScript version also
preserves shared mutable references and snapshots of initial indexes.
An [independent check](data/2026-12-20/round32-reader-native.log.gz)
matched 100 rows and entries before and after updates. The current
translation models a module per thread with dense typed arrays and
nonnumeric own keys. Getters and prototype behavior remain open.

At ee850564 [the automatic workflow](data/2026-12-20/pipeline-50615791611.log.gz)
failed inventory at line 783, formatting at 1239–1241 and status at 7082. The [manual run](data/2026-12-20/manual-50615783013.log.gz)
reported the Markdown formatting error at 4675–4677 and the inventory
failure at 6598. Prettier interpreted a wrapped page number as the
start of an ordered list. The [format check](data/2026-12-20/format21.log.gz)
now passes. The skipped hosted tests for that revision provide no
evidence of success. Recheck both engines on the updated revision.

## 941 tasks with four source languages

The new [inventory](data/2026-12-20/inventory22.log.gz) has 616 complete
sets of inputs, 325 four-language drafts and 852 absent contracts.
The full gate remains red. Even a complete set still requires tests of
the translations and native behavior in both engines.

### Programs and evidence

- For idoneal numbers, enumerate ordered triples and exclude every
  integer with a strictly increasing representation. The same
  [audit](data/2026-12-20/audit22.jsonl.gz) checks Möbius values and
  Mertens partial sums. A separate [power-sum audit](data/2026-12-20/audit22b.jsonl.gz)
  covers the reduced coefficients of ten formulas. Replay with
  `bun experiments/issue-57-session/audit-contracts.mjs - 18180 12707 12708 10893`.
  [Regeneration](data/2026-12-20/round29-contract-regen.gz) and
  [35 structural tests](data/2026-12-20/round29-contract-structuresc.gz)
  complement [30 input checks](data/2026-12-20/round29-contract-final.gz).
- The [nine new drafts](../../../examples/rosetta/priority.md) use 50 cases.
  Run `bun experiments/issue-57-session/priority-probes.mjs - 12495 18181 3001 10775 12513 13066 7671 12282 12489`.
  The [summary](data/2026-12-20/round29-priority-summary.log.gz) records
  the additional language checks. The N-smooth search includes the
  [optional windows](data/2026-12-20/round29-priority-opt.log.gz)
  beginning at term 30000. The [self number program](data/2026-12-20/round29-priority-13066.log.gz)
  reaches term 100000000 via overlaps between shifted blocks.
  Larger prime bounds, the optional Mersenne case and odd Zumkeller numbers
  excluding multiples of five remain outside the tested ranges.
- The [module audit](data/2026-12-20/self-audit33.jsonl.gz) recovers
  15 JavaScript, eight Rust and three declaration files among 467 inputs.
  The new record ranking model assumes plain records, dense lists and string
  queries. [Native comparison](data/2026-12-20/round33-reader-native.log.gz)
  matched 23 cases including shared references and confidence bits.
  See the [44 tests](data/2026-12-20/round33-reader-test.log.gz).
  This leaves 441 modules without a demonstrated round trip.

### Perl in both translators

Run `bun experiments/issue-57-session/priority-readback.mjs perl php cpp`.
A translation can read back correctly yet call a built-in function at
runtime. The [first native pass](data/2026-12-20/perl22-native.log.gz)
failed on eight pages. Lines 69, 73, 190 and 296 report collisions with
Perl built-ins. Preserve the suffix family for subroutine names, including
`pack` and `pack_`. Regenerate the shared list with
`perl experiments/issue-57-session/perl-functions.pl`.
Lines 91, 187 and 201 show Boolean values becoming integer counters.
Only explicit double negation around a literal marks a stored predicate.
Line 295 records the missing array append. Recognize a single value pushed
onto a dereferenced array when the statement discards the new length.
Keep scalar receivers and calls that use the result distinct.

Compare the failing [name](data/2026-12-20/perl22-core-red.log.gz),
[append](data/2026-12-20/perl22-push-red.log.gz) and
[truth](data/2026-12-20/perl22-truth-red.log.gz) tests with
[346 passing checks](data/2026-12-20/perl22-tests.log.gz).
The [rerun](data/2026-12-20/perl22-final.log.gz) covered 319 programs.
[Additional cases](data/2026-12-20/perl22-late-native.log.gz),
[updated inputs](data/2026-12-20/perl22-updated-native.log.gz) and
[two divisor searches](data/2026-12-20/perl22-last-native.log.gz)
completed the set. [C++ and Java checks](data/2026-12-20/cpp-java22-native.log.gz)
also include two of the original C++ failures. The hosted jobs now
exercise Perl outputs with each engine. A [regression test](data/2026-12-20/perl22-progress.log.gz)
keeps generated targets out of independent input counts.

### Hosted runs and scheduling

The [complete run at 80365515](data/2026-12-20/manual-50611015597.log.gz)
reports inventory and cross-language failures at line 275.
[Shard two](data/2026-12-20/job-156171743454.log.gz) shows the counting
loop mismatch at lines 2256–2288 and 2334–2366 on pages 9408 and 13953.
At 64639e6e, [shard two](data/2026-12-20/job-156179609335.log.gz)
lines 2252–2284, 2289–2321 and 2363–2395 and
[shard three](data/2026-12-20/job-156179609407.log.gz)
lines 2298–2330 reproduce the same four C++ failures across both jobs.
[Shard one](data/2026-12-20/job-156179609368.log.gz) passed in 1135 seconds
at line 2345. The 966-second warning also appears on the earlier
[third shard](data/2026-12-20/job-156171743337.log.gz) at line 2329.
Distribute the growing set across four jobs under the same 1380-second
limit. [Scheduling tests](data/2026-12-20/shards22.log.gz) check each
page has exactly one owner.

At 34eeeeb7 the [Rust job](data/2026-12-20/job-156190718495.log.gz)
failed before native checks. Lines 11329–11348 report E0308 in
`rust/src/formal/arrays.rs` at line 592. The ES5 fill rule retrieves an
owned length. Borrow it for the completeness predicate before moving it
into the new array. Reproduce with `cargo test --test language_versions`.
The C++ fix and the new Perl rules still require hosted Rust verification.

## 956 tasks with four source languages

The [inventory](data/2026-12-20/inventory23.log.gz) has 623 populated,
333 partial, 837 absent and zero stale contracts. Each priority language
has 956 inputs. These counts measure the presence of fixtures.
Conformance requires successful native runs and recursive comparisons
across both engines and every profile. Keep the gate failing and the PR
unmerged while any required case is missing.

### Coverage and independent checks

The JavaScript engine checked 123 textual profiles and both binary
formats for [Zsigmondy numbers](data/2026-12-20/audit23.jsonl.gz),
[cubefree ranks](data/2026-12-20/audit23b.jsonl.gz),
[prime partitions and power seeds](data/2026-12-20/audit23c.jsonl.gz)
and [Giuga numbers and reciprocal sums](data/2026-12-20/audit23d.jsonl.gz).
The [algorithm notes](../../../examples/rosetta/integer-search/algorithms.md)
explain the bounds, including the cases where larger requested terms
exceed the shared signed integer range. These audits include selected
executions. The full hosted native matrix is still required.

Eight [four-language examples](../../../examples/rosetta/priority.md)
cover totients, divisor ranks, S-expressions, balanced ternary, numeric
suffixes in both directions, taxicab numbers and Hickerson numbers. Each
passed 17 checks with the JavaScript engine, including the 12 direct
language pairs. The [C++ and Java checks](data/2026-12-20/cpp-java23-native.log.gz)
covered all eight programs.

The [whole-file audit](data/2026-12-20/self-audit34.jsonl.gz) reports
28 round trips out of 468 files. Five are TypeScript declaration files,
15 are JavaScript modules and eight are Rust modules. The new declarations
exercise imports from both tree-sitter modules, ordered maps and method
signatures. The [native check](data/2026-12-20/round34-reader-native.log.gz)
verifies the Rust declarations with warnings denied and the
[35 tests](data/2026-12-20/round34-reader-test.log.gz) check forward and
reverse projections separately. Translating an interface leaves the
implementation as a separate, unverified requirement.

### Arithmetic and storage

The [base-10000 variant](data/2026-12-20/round30-priority-9850-red.json.gz)
passed the priority checks and then returned incorrect digits at term 13
in [generated C](data/2026-12-20/round30-priority-9850-red-pair.log.gz).
At [line 98](data/2026-12-20/work23-red.c.gz) the
[sanitizer](data/2026-12-20/work23-ubsan.log.gz) found the signed sum
1959952800 + 298931760. The widening rule recognized scalar products
but missed multiply-adds stored back in an indexed array. The new tests
accumulate three products of 30000 by 30000. Both engines now widen
indexed accumulations. The [repeat run](data/2026-12-20/work23-ubsan-after.log.gz)
matched the reference and the [native regression](data/2026-12-20/work23-native.log.gz)
checks the same input in C, Objective-C, C++ and Java. Keep this regression
independent of the base-1000 program in the live fixture.

Page 10451 needs a bounded append loop in C# and Kotlin. The
[first test](data/2026-12-20/fill23-red.log.gz) failed during target
selection. Lowering to a fixed array needs a separate used length.
Kotlin's inferred declarations had no types at the point where the
reader looked for this pair. The [trace](data/2026-12-20/fill23-trace.log.gz)
shows the missed reconstruction. Recover the pair only when the
initialization, bounds and uses establish this pattern.
[Native runs](data/2026-12-20/cs-kt23-10451.log.gz) cover C#, C# 5 and Kotlin.

### Text fields and array calls

The [nested quotes regression](data/2026-12-20/quotes23-red.log.gz)
caught a string argument closing the surrounding field too early.
The lexer and the field parser now share the nested scanner for C# and
Kotlin. They track quotes, escaped braces and comments in a field.
[Page 9625](data/2026-12-20/cs-kt23-9625.log.gz) exercises native output.
Older profiles also need explicit conversions around single fields and
adjacent text. Compare the [C# 5 failures](data/2026-12-20/readback23.err.gz)
with the [C# 5 and Python results](data/2026-12-20/readback23b.err.gz)
after preserving those conversions.

A successful round trip still admitted invalid code. In the
[first trace](data/2026-12-20/text-params23-red.log.gz), C# passed bare
braces as an argument and Kotlin passed strings to an integer constructor.
Both [failed to compile](data/2026-12-20/text-params23-native-red.log.gz).
Other writers emitted scalar parameters for lists of text. Use explicit
array construction at C# call sites, Kotlin's arrayOf and target-specific
signatures. Pascal requires const on open array parameters. The
[second trace](data/2026-12-20/text-params23-trace.log.gz) shows Scala
recovering the index and length operations on page 1535.
[Page 10230](data/2026-12-20/text-params23-native-first.log.gz) and a
[small call](data/2026-12-20/text-params23-native-local.log.gz) now run
natively. The [187 focused tests](data/2026-12-20/text-params23-tests-after.log.gz)
also inspect parameter types and constructor syntax. Run
`bun experiments/issue-57-session/text-array-arguments.mjs` with the
Rust binary on a machine with the native toolchains.

The [333-program survey](data/2026-12-20/readback23c.jsonl.gz) now
passes structural comparisons in C#, C# 5 and Kotlin. Scala 2.9 improved
from 246 to 281. Of the 52 remaining failures, 49 need scalar substring
handling, two lose identifier case and one needs bounded array growth.
Verify the remaining emitters with the same small native checks before
counting output coverage.

### CI evidence

At 34eeeeb7 the [manual workflow](data/2026-12-20/manual-50618004469.log.gz)
failed on the missing Rust borrow and incomplete inventory. The
[PR pipeline](data/2026-12-20/pipeline-50618011918.log.gz) also records
the cancellation of a superseded check. At 12f24962 the
[Rust test](data/2026-12-20/job-156196541414.log.gz) at lines 11805–11819
and [Bun test](data/2026-12-20/job-156196541429.log.gz) at lines
2352–2356 and 5984–5992 both expected the context pipeline to omit
spellTruthBindings. The tests now require the rule between text equality
and name spelling. See the [failure](data/2026-12-20/grammar23-red.log.gz)
and [rerun](data/2026-12-20/grammar23-after.log.gz).
The [older algebra job](data/2026-12-20/job-156179609389.log.gz)
at 64639e6e reached 119 of 140 tasks at lines 2283–2285 before its
1380-second limit. Commit f66900f5 already redistributed the group.
The current algebra group has 45 tasks and the scheduling regression
requires every integer contract to run exactly once.

## Unicode slices and nested quotes

The previous survey separated 52 failures on Scala 2.9 into three causes.
The [five failing assertions](data/2026-12-20/scalar24-red.log.gz) reproduce
all three with small inputs. The fix shares the scalar slicing operation
between the engines on 16 further profiles, preserves distinct case-sensitive
variables and extends the existing bounded integer append rule. Bash has
to save the scalar result before another call overwrites REPLY.

Use `bun experiments/issue-57-session/scalar-slice-targets.mjs - bash,fortran,vb,lean,rocq`
to check slices across an emoji, a combining mark, excessive bounds and empty
strings. See the [Bash](data/2026-12-20/scalar24-bash.log.gz),
[Fortran](data/2026-12-20/scalar24-fortran.log.gz),
[Visual Basic](data/2026-12-20/scalar24-vb.log.gz),
[Lean](data/2026-12-20/scalar24-lean.log.gz) and
[Rocq](data/2026-12-20/scalar24-rocq.log.gz) local runs. Hosted checks
exercise both engines on all 16 profiles.

Modern Scala still rejected 22 programs in the
[first rerun](data/2026-12-20/readback24.jsonl.gz). In
[page 402](data/2026-12-20/scala24-402.scala.gz) the scanner treated a
quote in an interpolation field as the outer delimiter. Run
`bun test js/tests/language-versions.test.js -t 'nested quote'` to see the
[original failure](data/2026-12-20/quotes24-red.log.gz). Track field
depth independently for Scala, Groovy and both Dart delimiters. Preserve
ordinary strings and Scala's doubled dollar escape.

The [next comparison](data/2026-12-20/readback24b.jsonl.gz) exposed
bounded append failures on three more targets and a separate name collision.
Dart reduced Δ and D to one spelling. The
[regression](data/2026-12-20/dart24-red.log.gz) exercises reversible
ASCII escaping and changes one use deliberately to require the checker to
detect the wrong binding. The [final survey](data/2026-12-20/readback24c.jsonl.gz)
recovers 333 of 333 programs on each of Scala, Scala 2.9, Groovy, D and Dart
in the JavaScript engine. Pages 402, 6667, 7361 and 10451 exercise those
targets in native CI. The [635 focused tests](data/2026-12-20/arrays24-tests.log.gz)
and [parity inventory](data/2026-12-20/parity24.log.gz) leave 34 known engine
gaps. Structural results alone cannot promote a priority example.

The [manual run](data/2026-12-20/manual-50619425933.log.gz) and
[superseded pipeline](data/2026-12-20/pipeline-50619435281.log.gz) at
12f24962 preserve the stale context assertions discussed above.
At 9aff97a6, [Bun completed](data/2026-12-20/pipeline-50622059004.log.gz)
at line 16112. Lines 281–282 and 16425 report the remaining inventory
failure. The [Rust job](data/2026-12-20/job-156204093412.log.gz) at
lines 11367–11377 caught an unused tokenize import after field scanning
moved. Commit 0c6a4345 removes the import. Recheck both the Rust build
and native executions before relying on the wider survey.

## 960 tasks with four source languages

The [input audit](data/2026-12-20/inventory25.log.gz) finds 623 populated,
337 incomplete and 833 absent tasks. Four new inputs exercise the shared
library and loop scoping in all four languages. The [counted streams](data/2026-12-20/line25.log.gz)
and [loop reset](data/2026-12-20/reset25.log.gz) pass all 68 reference,
translation and return checks with the JavaScript engine. The
[generation check](data/2026-12-20/check25.log.gz) and
[regressions](data/2026-12-20/line25-tests.log.gz) reproduce the four programs
per task. Recheck with the Rust binary as the first argument to
`experiments/issue-57-session/priority-probes.mjs` followed by
`4486 9809 9863 14232`.

- Page 4486 separates spaces from unary signs, including the limits ±1000.
  Page 9809 uses the same scanner on a count and on each subsequent pair.
  Page 9863 passes the entire line to a function. Embedded blanks, trailing
  spaces and a last line without a terminator are observable. The count makes
  it possible to distinguish blank input from the end of the run. A different
  task that reads until EOF needs an explicit stream state.
- Page 14232 contrasts a persistent local with initialization on each
  iteration. The positive sample excludes the sentinel. Python assignment
  resets the value despite the lack of a separate scope for the loop body.
- The [stream](data/2026-12-20/line25-targets.log.gz) and
  [loop](data/2026-12-20/reset25-targets.log.gz) probes pass on C, C++, Java,
  PHP, Perl, Ruby and TypeScript. The pinned x86-64 Node 0.10 executable
  could not load its dynamic linker [locally](data/2026-12-20/line25-es5.log.gz).
  Hosted ES5 and Rust engine results are still required.

### Keeping the Bun checks within budget

The [coverage job](data/2026-12-20/job-156204093378.log.gz) on 9aff97a6
reached the 540-second limit at line 3192 while checking four-language
programs. The grammar catalog started at line 1514 and the integer search
file at line 2286. The 578 integer page checks alone took 244 seconds.
The next long file, Rosetta progress, started at line 3004 with about
59 seconds left. The same commit completed the serial PR run without
coverage in 432.70 seconds.

Preserve the deadline, 30-second per-test cap, coverage floors and discovery.
Use two Bun workers with a shared module registry within each worker and
give the scheduler the observed durations of the six longest files. Start
the two largest files first to avoid leaving both behind short tests.
Compare [serial](data/2026-12-20/serial25.log.gz) and
[parallel](data/2026-12-20/parallel25.log.gz) runs of the identifiers,
real-numbers and text-operations suites. The 140 checks have
[identical LCOV totals](data/2026-12-20/workers25-metrics.log.gz) for
source and CLI lines and functions. The [scheduling regression](data/2026-12-20/workers25-red.log.gz)
and [628 CI assertions](data/2026-12-20/workers25.log.gz) cover both modes.
Full-suite timing and coverage still depend on the hosted runner.

The [complete older run](data/2026-12-20/manual-50612986221.log.gz)
records the algebra deadline at 59648 and Rust to C++ read-back failures
at 75551, 75588, 75662 and 80722. The
[80b811d2 Rust job](data/2026-12-20/job-156207847067.log.gz) stopped at
lines 754–784 before compiling. The scalar extension opened two more
example outputs on 15 targets. Run
`bun examples/programs/write-translations.mjs --check` to reproduce
[30 missing files](data/2026-12-20/slice25-red.log.gz).
Regenerating the [two sets of translations](data/2026-12-20/slice25-commit.log.gz)
restores both the translation and fragment checks. Run those checks
alongside parity whenever the set of supported operations expands.

## 964 tasks with four source languages

The [inventory](data/2026-12-20/inventory26.log.gz) records 623 populated,
341 incomplete, 829 absent and no stale contracts. Keep the 1,170 gaps
visible. These numbers measure source availability. Native execution and
ontology checks must still pass independently on both engines.

### Whole files, Boolean arguments and array storage

Run `bun experiments/issue-57-session/priority-probes.mjs - 5191 10848 5351 2437`
to check all four references and every direct translation in the priority
group. The JavaScript engine passed 17 checks per page, including these cases.

- [5191](data/2026-12-20/file26-priority.log.gz) loads an entire file into
  one variable. The [first run](data/2026-12-20/file26-red.log.gz) emitted
  an undefined helper at lines 11–14. The C runtime uses a sentinel to carry
  embedded NUL through text operations, but the [printer](data/2026-12-20/file26-out.log.gz)
  at line 6 emitted it unchanged. Use the same length-aware output as
  standard input. [Seven other native targets](data/2026-12-20/file26-native.log.gz)
  and [binary file controls](data/2026-12-20/file26-bytes.log.gz) pass.
- [10848](data/2026-12-20/write26-priority.log.gz) creates and truncates
  files, including replacement with an empty file. The [Go reference and
  translations](data/2026-12-20/write26-red.log.gz) failed at lines 3–15.
  Distinguish whole UTF-8 files from line arrays and raw bytes in both
  capability checks and the runtime. Compare the [native results](data/2026-12-20/write26-native.log.gz)
  and [byte controls](data/2026-12-20/write26-bytes.log.gz).
- [5351 and 2437](data/2026-12-20/basics26-first.log.gz) exercise short-circuit
  call order and fixed versus growable arrays. Perl [lost argument types](data/2026-12-20/basics26-5351.log.gz)
  when passing 0 and 1. Extend the double negation used in bindings to
  [Boolean arguments only](data/2026-12-20/basics26-perl-test.log.gz).
  [Native Perl](data/2026-12-20/basics26-perl.log.gz) preserves the trace.
- C and Java [declined](data/2026-12-20/basics26-2437.log.gz) consecutive
  appends even when the size was provable. Reuse bounded storage for
  adjacent independent integer values. Reject observing the growing array,
  counter collisions and altered lengths or increments. See the [native
  checks](data/2026-12-20/basics26-append.log.gz) and [mutation tests](data/2026-12-20/basics26-append3.log.gz).
  Repeat each target check with
  `bun experiments/issue-57-session/probe-rosetta-targets.mjs PAGE c,cpp,ruby,java,typescript,php,perl`.

### Hosted results and dependencies between generated files

The [9aff97a6 run](data/2026-12-20/manual-50622050896.log.gz) reached
the Bun deadline and failed the inventory. In the [80b811d2 run](data/2026-12-20/manual-50623888208.log.gz),
lines 9781, 10087 and 15253–15259 show the same missing substring outputs
as the [PR run](data/2026-12-20/pipeline-50623896778.log.gz) at lines
1403–1410 and 1707–1715. Both native groups finished successfully.

After adding those outputs, [1bb429ca](data/2026-12-20/runs25.json.gz)
finished the [Bun suite](data/2026-12-20/job-156210400397.log.gz)
in 401 of 540 seconds at line 9792. The two failures at 4285 and 7266
also occur in the [PR run](data/2026-12-20/pipeline-50624754661.log.gz)
at 14448 and 17306. The [Rust job](data/2026-12-20/job-156210400352.log.gz)
identifies the first stale file at line 815. Adding generated translations
also changes the shared file list. After updating the translations, run
`node scripts/build-parity-inventory.mjs`, inspect the file changes and run
the same command with `--check`. The [regenerated inventory](data/2026-12-20/parity26-check.log.gz)
has 4,556 entries including 34 known engine gaps.

## 968 tasks with four source languages

The [complete 1bb429ca run](data/2026-12-20/manual-50624746927.log.gz)
confirms the two synchronization failures at lines 12694 and 15621 and the
stale file list at 19034. Both native groups passed. The [380aa0a9 checks](data/2026-12-20/runs26.json.gz)
then stopped at formatting before Bun or Rust tests ran. See lines
6249–6252 of the [manual run](data/2026-12-20/manual-50626836915.log.gz)
and 6729–6732 of the [PR run](data/2026-12-20/pipeline-50626846033.log.gz).
The formatter flagged two file fixtures. Repeat the
[failing check](data/2026-12-20/io27-format-red.log.gz) with
`node_modules/.bin/prettier --check examples/rosetta/{10848,5191}.json`.
After formatting the JSON, the [style check](data/2026-12-20/io27-stylecheck.log.gz),
[fixture reconstruction](data/2026-12-20/io27-rebuild.log.gz) and
[parity inventory](data/2026-12-20/io27-parity.log.gz) pass.

Run `bun experiments/issue-57-session/priority-probes.mjs - 7423 7826 10463 11585`.
The [file tasks](data/2026-12-20/io27-first.log.gz) and
[number tasks](data/2026-12-20/math27-first.log.gz) passed 34 checks each.
[Repeat runs](data/2026-12-20/io27-second.log.gz) include characters
that expand to ASCII letters on Unicode uppercasing. Only ASCII letters
in the input count. All four [source tests](data/2026-12-20/io27-tests.log.gz)
check the fixtures against the independent programs. The seven additional
targets also pass for [line seven](data/2026-12-20/io27-7423.log.gz),
[letter counts](data/2026-12-20/io27-7826-final.log.gz),
[amicable pairs](data/2026-12-20/math27-10463.log.gz) and
[CUSIP validation](data/2026-12-20/io27-11585-final.log.gz).

Page 7423 uses a 16-scalar result buffer so the overlength path can be
tested with a small file. A trailing line separator does not start another
line. Page 10463 treats 20,000 as an exclusive bound on both members.
Page 11585 assumes the specified nine-character input format.
The [full gate](data/2026-12-20/inventory27.log.gz) still reports 345
partial and 825 missing contracts. Completing four-language inputs does
not remove the requirement for all profiles and both engines.

## 971 tasks with four source languages

The [abac87ba runs](data/2026-12-20/runs27b.json.gz) exposed two distinct
problems. Reproduce the [ten failures](data/2026-12-20/red28.log.gz) with
`bun test js/tests/{standard-input,vocabulary-effect}.test.js` at that commit.

- Nine profiles gained whole-file input. The [PR job](data/2026-12-20/pipeline-50627380975.log.gz)
  at lines 14261–14403 and the [Rust job](data/2026-12-20/job-156218699433.log.gz)
  at 12469–12478 still expected translation to fail. For these profiles
  both engines now check that ordered file reads retain the file operation,
  stay distinct from standard input and preserve meaning. Other profiles
  still have rejection tests. The [36 checks](data/2026-12-20/reads28.log.gz) pass.
- Lines 16255–16262 of the PR job and the [Bun run](data/2026-12-20/job-156218699466.log.gz)
  show that the writer ignored a custom Perl false literal. Double negation
  distinguished Boolean arguments from counters but replaced custom words
  as well as digits. Both engines now consult each configured spelling
  separately. The [new test](data/2026-12-20/word28-red.log.gz) reproduces the
  problem in a call and a binding. All [227 focused checks](data/2026-12-20/vocab28.log.gz)
  and the [parity inventory](data/2026-12-20/parity28-verify.log.gz) pass locally.

Run `bun experiments/issue-57-session/audit-contracts.mjs - 10494 20078 21717`
to check [Ulam spirals](data/2026-12-20/a28-10494.log.gz),
[signed Rice words](data/2026-12-20/a28-20078.log.gz) and
[Floyd–Steinberg dithering](data/2026-12-20/a28-21717.log.gz).
The JavaScript engine passed 51 execution checks. The [fixture builder](data/2026-12-20/b28-rebuild.log.gz)
also checks the programs for 123 textual profiles. Seven more native
targets passed on each of [10494](data/2026-12-20/native28-10494.log.gz),
[20078](data/2026-12-20/native28-20078.log.gz) and [21717](data/2026-12-20/native28-21717.log.gz).
The [graphics tests](data/2026-12-20/b28-graphics.log.gz) verify dot positions
and reject invalid cells. The [inventory](data/2026-12-20/inventory28.log.gz)
now records 626 populated, 345 partial and 822 absent tasks.
Hosted Rust and cross-language checks remain necessary.

![Prime spirals and dithered grayscale ramp](rosetta-spirals.png)

## Character input and four more tasks

The [earlier run list](data/2026-12-20/runs28.json.gz) identifies the checks
for 0972d1e4. On December 20 the inventory reached
[975 inputs per priority language](data/2026-12-20/inventory29.log.gz).
The 349 partial tasks and 818 absent tasks still fail the strict check.

On page 8013 a line reader would wait for a terminator, discard it and
store words before the program could process them. The
[initial tests](data/2026-12-20/char29-red.log.gz) failed in 16 cases.
The new ReadCharacter operation keeps CR, LF and NUL distinct, returns
one scalar of valid UTF-8, and signals EOF with an empty string. Both
translators now check the character capability separately. The JavaScript
runtime consumes bytes retained by the line reader first. Run
`bun experiments/issue-57-session/character-input.mjs - javascript,python,go,rust,c,cpp,java,ruby,typescript,php,perl`
to repeat the [mixed reads](data/2026-12-20/char29-mixed.log.gz) with a
four-byte character straddling a buffer boundary. Hosted file I/O tests
include the Rust engine and four historical profiles. There were
[394 passing focused tests](data/2026-12-20/char29-tests.log.gz).
The [parity inventory](data/2026-12-20/char29-paritycheck.log.gz) still
lists 34 known engine gaps.

Run `bun experiments/issue-57-session/priority-probes.mjs - 13970 18674 20085 8013`.
The four independent source languages passed 68 direct execution checks
with the JavaScript engine. The probes for seven other targets passed
for each page. The remaining profiles and the Rust engine require
separate verification.

- [Prime sums and radicals](data/2026-12-20/math29-first.log.gz) use an
  odd sieve. A [linear sieve](data/2026-12-20/math29-reference.log.gz)
  checks the sum below two million and classifies one million integers
  by distinct prime factors. Of 78,734 numbers with one prime factor,
  78,498 are primes and 236 are higher powers.
- [Byte stuffing](data/2026-12-20/byte29-first.log.gz) checks runs of
  253, 254 and 255 bytes, three alternate delimiters and six invalid frames.
- [Odd words](data/2026-12-20/odd29-second.log.gz) uses one recursive
  call per pending letter. The [first run](data/2026-12-20/odd29-first.log.gz)
  exposed an unsupported Rust member call. The reference now compares
  owned strings. Both published examples, a one-letter input and mixed
  case with punctuation [pass](data/2026-12-20/odd29-extra.log.gz).
  Recursion depth grows with the length of the longest reversed word.

## Redirected input and 979 priority cases

The [complete abac87ba checks](data/2026-12-20/manual-50627370883.log.gz)
show the stale standard-input expectations on lines 12543–12678 and
30516–30525, the Perl spelling on line 14530 and the inventory failure
on line 40154. The 0972d1e4 changes above address both test failures.
The inventory remains open.

The earlier example called readFileLines, which splits the entire file
in memory. This cannot demonstrate reading one line at a time. The
[native runner regression](data/2026-12-20/stream30-red.log.gz) also
shows that a program received an empty stream when given a file for
redirection. Each run now opens the declared file as standard input
and closes it on return, including when a compiled program is reused.
Run `bun test js/tests/rosetta-conformance.test.js -t 'redirects a declared'`
to check that the child receives a regular file, sees the exact bytes
and rejects ambiguous or invalid requests. The [12 runner tests](data/2026-12-20/stream30-fixtures.log.gz)
also cover arguments, output files and isolation.

Run `bun experiments/issue-57-session/priority-probes.mjs - 955 9350 6833 2323`.
The [68 checks](data/2026-12-20/stream30-first.log.gz) and
[reconstruction tests](data/2026-12-20/stream30-tests.log.gz) passed.
Each linked log covers seven additional targets.

- [955](data/2026-12-20/stream30-955.log.gz) reads words until EOF,
  including a final word without trailing whitespace.
- [9350](data/2026-12-20/stream30-9350.log.gz) reads a redirected file
  one scalar at a time, keeping NUL distinct from EOF.
- [6833](data/2026-12-20/stream30-6833.log.gz) measures one line per call.
  A blank line contributes zero. A final unterminated line keeps a bare CR.
- [2323](data/2026-12-20/stream30-2323.log.gz) preserves the input string
  and parses the next line as a decimal integer. A signed value with
  leading zeros rules out a simple echo.

The [inventory](data/2026-12-20/inventory30.log.gz) has 626 populated
contracts, 353 partial and 814 absent. These additions verify four source
languages. They do not establish coverage for all target profiles.

## Machine character input

Adding a scalar read to the source runtimes exposed a second gap. All
[seven machine targets rejected the operation](data/2026-12-20/machine30-red.log.gz).
The hosts now return an interned text handle for one UTF-8 scalar, including
NUL, or the empty string at EOF. They use the same stream as line input.
The JVM and WebAssembly readers also recover the operation from binaries.

Run `bun experiments/issue-57-session/character-input.mjs - arm64,llvm,wat,jvm`.
The [native and binary checks](data/2026-12-20/machine30-final.log.gz)
exercise a supplementary character split across the 4096-byte read boundary,
combining marks, CRLF and repeated EOF. The JavaScript engine passed these
checks, [59 focused tests](data/2026-12-20/machine30-tests.log.gz) and
[the parity inventory](data/2026-12-20/machine30-check.log.gz).
[Local x86-64 assembly and linking](data/2026-12-20/machine30-first.log.gz)
failed on ARM64. The file I/O CI job runs the same script with the Rust CLI
path in place of `-` and the default list of targets, including GAS, NASM
and CIL.

The [previous draft run](data/2026-12-20/pipeline-50628969570.log.gz)
at `0972d1e4` recorded 4,800 passing Bun tests, two skipped and zero
failures (lines 19780–19784). Lines 482–484 and 20096 show the remaining
inventory failure. Of 1,793 tasks, 1,167 still lacked full inputs.

## Literals and conditional loops

Run `bun experiments/issue-57-session/priority-probes.mjs - 272 2312 2330 634`.
The [first three cases](data/2026-12-20/basics31-first.log.gz) exercise branch
selection, assignment, and Boolean operators. The [string literal case](data/2026-12-20/basics31-raw-red.log.gz)
failed seven checks. Both readers needed to preserve literal backslashes in
JavaScript raw templates while still evaluating substitutions. Separately,
comparison retained the Rust character marker after evaluating a cast.
The marker guides casting. It has no further effect when comparing a
printed scalar. Tests distinguish a different character and the number 960
from the string π, and check that casting π to i64 still gives 960.

See the [initial failures](data/2026-12-20/basics31-reg-red.log.gz),
[159 reader, equivalence and parity tests](data/2026-12-20/basics31-tests-full.log.gz)
and [new literal results](data/2026-12-20/basics31-raw.log.gz). Seven additional
targets passed per page in the JavaScript engine for
[272](data/2026-12-20/basics31-extra-272.log.gz),
[2312](data/2026-12-20/basics31-extra-2312.log.gz),
[2330](data/2026-12-20/basics31-extra-2330.log.gz) and
[634](data/2026-12-20/basics31-extra-634.log.gz).
The [inventory](data/2026-12-20/inventory31.log.gz) counts 626 populated,
357 incomplete and 810 absent contracts. Moving Rust literal parsing into
its own module increased the [self-translation audit](data/2026-12-20/self-audit35.jsonl.gz)
to 469 modules. Only 28 passed.

At `0972d1e4` the [Scala loop job](data/2026-12-20/job-156230937870.log.gz)
passed in JavaScript (lines 2191–2192) but failed in Rust (2200–2204).
Adding Scala to fixed-size array allocation made the Rust translator skip a
subsequent conditional restart rewrite. Both passes now run in order.
The new lexical counter tests combine both features and check that only
the second value prints. [Twelve JavaScript tests](data/2026-12-20/scala31-js.log.gz)
passed. Reproduce the hosted comparison with
`bun experiments/issue-57-session/conditional-loop-restart.mjs target/debug/universal-translator`.

## Process arguments and console entry

At `9bc4f97c` the [draft checks](data/2026-12-20/pipeline-50631601823.log.gz)
failed on two Bun assertions and the inventory (lines 12620–12623,
15208–15211 and 19950). The [manual job](data/2026-12-20/job-156232868799.log.gz)
also found both failures at lines 2338–2354 and 5221–5228. Adding
`readCharacter` increased the number of runtime exports from 27 to 28.
Check the full forwarding list against the runtime names and pin the new
function on the public translation surface. Run
`bun test js/tests/{forwarding-exports,translation}.test.js` to compare
[the two failures](data/2026-12-20/api32-red.log.gz) with
[14 passing tests](data/2026-12-20/api32-green.log.gz).

Run `bun experiments/issue-57-session/priority-probes.mjs - 403 451 7032 7414 12142`.
The argument example [failed ten of 17 checks](data/2026-12-20/args32-first.log.gz).
The readers expected a symbol or name where Python and Rust spell the
offset as the number 1. Both engines now check the token type and support
Go's `os.Args` with and without the slice that drops the program name.
The [next failure](data/2026-12-20/args32-green.log.gz) came from writing
`arguments` as a JavaScript binding in strict mode. Escape reserved names
including their underscore suffixes so two distinct names stay distinct.
See the [name collision](data/2026-12-20/args32-names.log.gz),
[identifier tests](data/2026-12-20/args32-names2.log.gz),
[64 focused tests](data/2026-12-20/args32-all.log.gz),
[17 argument checks](data/2026-12-20/args32-final.log.gz)
and [six additional targets](data/2026-12-20/args32-extra2.log.gz).

The [other 68 checks](data/2026-12-20/entry32-first.log.gz) cover comments,
multiline delimiters, starting a program and copying stdin including NUL and
CRLF. Seven further targets passed for each of
[451](data/2026-12-20/entry32-extra-451.log.gz),
[7032](data/2026-12-20/entry32-extra-7032.log.gz),
[7414](data/2026-12-20/entry32-extra-7414.log.gz) and
[12142](data/2026-12-20/entry32-extra-12142.log.gz).
The [inventory](data/2026-12-20/inventory32b.log.gz) now has 988 sources
per priority language, 626 populated contracts, 362 incomplete and 805 absent.

## Wide integer division on ECMAScript 5

At `0972d1e4`, [priority shard 1](data/2026-12-20/job-156230937672.log.gz)
reported five ES5 failures per translator (lines 2459–2460).
[Shard 3](data/2026-12-20/job-156230937652.log.gz) also reported five,
including square-free numbers at lines 2273–2279 and Riordan numbers at
2306–2320. Both writers coerced a quotient to a signed 32-bit integer with
double bitwise negation. This can turn the starting offset in a sieve into
a large negative value, or change a positive sequence term into a negative one.

Run `bun test js/tests/{integer-arithmetic,language-versions}.test.js`.
Truncating 8589934595 divided by 2 [returned 1 instead of 4294967297](data/2026-12-20/es532-red.log.gz).
The shared helper now evaluates the quotient once and uses ceiling for
negative values and floor otherwise. Readers check the whole definition
before treating the helper as truncation. [171 tests](data/2026-12-20/es532-final.log.gz)
cover both signs, negative zero and the difference between floor and
truncation. [All ten outputs and round trips](data/2026-12-20/es532-pages.log.gz)
passed in Bun with the JavaScript engine. The hosted jobs also exercise
Node 0.10 and the Rust engine. Reproduce one native case with
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 14397 javascript@es5 target/debug/universal-translator`.

## Interactive input and dictionary searches

The [guessing games](../../../examples/rosetta/priority/guessing.mjs) exercise
both participants. Replay fixes the random draws and checks the prompts
and responses in order, including invalid input, CRLF and end of input.
A translated correct guess [failed after a CRLF](data/2026-12-20/games33-structure.log.gz).
The [generated templates](data/2026-12-20/games33-trace.log.gz) contained a
literal CR. ECMAScript normalizes that character to LF. Both writers now
escape CR and both readers normalize physical line endings before decoding
escapes. Run `bun test js/tests/published-readers.test.js` for the
[regression](data/2026-12-20/games33-cr-red.log.gz) and
[corrected output](data/2026-12-20/games33-cr-green.log.gz). The three games
passed [51 checks](data/2026-12-20/games33-first.log.gz) in the JavaScript
engine on the four priority languages.

For the next eight tasks, stream the whole word list. Use small independent
fixtures to catch incorrect handling of ties, reversed order and empty input.
Follow the [dictionary instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
to compare all 25,104 entries. The [archive and pinned mirror](data/2026-12-20/dict34-digests.log.gz)
match byte for byte. [All 136 comparisons](data/2026-12-20/dict34-full8.log.gz)
passed in the JavaScript engine, including 16 tied winners for ordered
words. Each small case also passed in C, C++, Ruby, Java, TypeScript, PHP
and Perl. The text scalar CI group repeats the full check in both engines.

## Arrays of UTF-8 lines

Whole-file reads did not imply support for an array of lines.
[Go](data/2026-12-20/lines35-red.log.gz) and
[eight more profiles](data/2026-12-20/lines36-red.log.gz) rejected the
operation. Both engines now read and write the common-library calls.
C needs a separate pointer type for text arrays and must recover the line
count from the allocation. The portable check reads two files before
inspecting either array so it catches accidental sharing. It checks empty
files, blank lines, CRLF, embedded NUL, multibyte characters and a final CR.

The [single-file example](data/2026-12-20/lines36-native.log.gz) ran with
the common library unconditionally present. [Isolated runs](data/2026-12-20/lines36-edge.log.gz)
exposed missing Go and Java dependencies and a Perl import relative to
the input directory. Detect both calls in the launcher and use Perl's
library search path. Reproduce the [11 passing local targets](data/2026-12-20/lines36-edge-green.log.gz)
with `bun experiments/issue-57-session/file-lines.mjs - go,c,cpp,php,perl,java,python,rust,ruby,javascript,typescript`.
The portable job also runs the pinned legacy editions. [109 focused tests](data/2026-12-20/lines36-tests.log.gz)
passed and the [parity index](data/2026-12-20/lines36-check2.log.gz) verified
4,564 entries with 33 known gaps.

## CI through d2344608

[Priority shard 2](data/2026-12-20/job-156230937667.log.gz) reported four
more wide division failures at lines 2296, 2315, 2356 and 2412. Their
[ES5 output and readback](data/2026-12-20/es533-pages.log.gz) passed with
the updated helper in Bun. The Scala restart issue also appears in the
[continue job](data/2026-12-20/job-156230938033.log.gz) at lines 2646 and 2650
and [loop control](data/2026-12-20/job-156236195492.log.gz) at 2205 and 2208.
These runs predate the fix in ea3defbf.

[PR checks](data/2026-12-20/pipeline-50634486031.log.gz) at d2344608
passed 4,851 Bun tests with two skips (lines 19681–19683). Inventory alone
failed (lines 283–284 and 19997). The [new local inventory](data/2026-12-20/inventory36.log.gz)
reaches 999 inputs per priority language. Of 1,793 tasks, 626 have complete
input sets, 373 have incomplete sets and 794 have none. Native verification
of all languages and whole-module self-translation remain open.

## Looking up words in the same file

The first eight dictionary programs can process an entry and forget it.
An alternade needs two further lookups, sometimes at opposite ends of
the file. The pinned dictionary contains 25,104 sorted, distinct entries.
Using that order lets each program perform binary search in the loaded
array. Each language keeps the array in the caller to avoid a whole-file
copy for every search. The reference checks membership with a set.

[Reproduce](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
with page numbers `13269 13292 13402 13385 13294`. The [full run](data/2026-12-20/lookup37-full.log.gz)
found 58 alternades, 14 odd-position matches (one-based), 26 e-to-i
changes, 31 diagonal matches and 26 unordered pairs differing at one
position. Repeated results matter. Both salvation and siltation give
slain. Filtering the short words before forming the windows also matters.
The smaller cases include an intervening short word and an odd-length
alternade. The [fixture tests](data/2026-12-20/lookup37-test2.log.gz)
and [85 comparisons](data/2026-12-20/lookup37-run2.log.gz) passed.
All five [sets](data/2026-12-20/lookup37-extra-13269.log.gz) of seven
additional target checks passed through JavaScript. An [unknown page](data/2026-12-20/lookup37-invalid.log.gz)
must fail even when there would otherwise be zero programs to check.

### Investigating the fourth native shard

Run [50628961775](data/2026-12-20/manual-50628961775.log.gz) at 0972d1e4
took 1,353, 1,219 and 1,005 seconds in three groups (lines 92188, 110897
and 113338). The [fourth](data/2026-12-20/job-156230937848.log.gz) failed
on left factorials and the juggler sequence (2299 and 2379), then stalled
on triangular numbers (2389–2403). Its bisection starts with an upper
bound of six trillion. Coercing the midpoint to a signed 32-bit integer
can move it outside the interval and prevent convergence. With the ES5
division change [all three cases](data/2026-12-20/lookup37-es5.log.gz)
passed in Bun. Pinned Node 0.10 execution requires the hosted runner.

Six groups now share the pages at the same 1,380 second limit. The
[workflow tests](data/2026-12-20/lookup37-shards.log.gz) and [partition check](data/2026-12-20/lookup37-shards2.log.gz)
cover job budgets and ensure every page is assigned once. At 9bc4f97c the
[Scala errors](data/2026-12-20/job-156236195616.log.gz) at lines 2640 and
2644 still predate ea3defbf. The [inventory](data/2026-12-20/inventory37.log.gz)
counts 1,004 inputs per priority language, 626 complete sets, 378 partial
sets and 789 missing tasks. The strict acceptance condition remains open.

### Counting three letters with two dictionaries

Page 20589 requires one configurable routine in each program. It searches
for abc, the and cio. The minimum frequencies increase for the second
file. The [small examples](data/2026-12-20/letters38-run.log.gz) swap
the files and include an empty list. The [full run](data/2026-12-20/letters38-full.log.gz)
uses the same 25,104 words and the [pinned second list](https://github.com/dwyl/english-words/blob/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words_alpha.txt)
of 370,105 entries. The independent reference sorts the three counts
and checks both gaps. The first list yielded 3, 24 and 1 matches, the
second 0, 6 and 1. All 17 checks and [seven other targets](data/2026-12-20/letters38-extra.log.gz)
passed through the JavaScript engine. Use the [dictionary commands](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
with page selector `20589` to reproduce them.

[PR checks](data/2026-12-20/pipeline-50637376592.log.gz) at c982337c
passed 4,872 Bun tests, skipped two and failed none (19797–19799).
Only inventory failed (288–289, 20113). At ace30f2b the
[inventory](data/2026-12-20/inventory38.log.gz) shows 1,005 inputs
for each priority language, 626 complete sets, 379 partial and 788 absent.

### Ranking and transforming file contents

The 25,104 entries in the pinned list include punctuation and digits.
For [14303 and 13981](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
the reference first folds ASCII case for isograms and separately requires
hexadecimal letters for hex words. The [full outputs](data/2026-12-20/rank39-full.log.gz)
contain 65 isograms and long heterograms in rank order, 26 hex words
and 13 with four or more distinct letters. The latter two lists use
different orderings. A [draft change](data/2026-12-20/rank39b-build.log.gz)
at line 348 applied the new comparison to an unrelated ordered-word
test. Keeping the comparator local to the new input sort restored
[all three tests](data/2026-12-20/rank39c-test.log.gz). The generator
also checks the original fixture for 6175.

Use `bun experiments/issue-57-session/priority-probes.mjs - 6122 7424 10608 13766`
for [file edits, extensions and reversal](data/2026-12-20/files40-run.log.gz).
The byte comparisons cover adjacent matches across multiple files,
one-based ranges, a final record without a separator, standalone empty
records and CRLF. An incomplete range must leave the entire file intact.
The [library comparison](data/2026-12-20/files40-builtin2.log.gz) explains
why the programs implement a narrower suffix grammar. Every library
accepts underscores. Only Go returns the full name for `.desktop`.
See [the calls and results](../../../examples/rosetta/priority.md#file-extensions).
All 68 comparisons passed through the JavaScript engine, as did
[ES5 output and read-back in Bun](data/2026-12-20/files40-es5.log.gz).

For pages 13289, 8931 and 12469 the [full run](data/2026-12-20/related41-full.log.gz)
found 36 words with prime letter codes, 158 distinct reverse pairs and
three complete rotation cycles. A word equal to its own reverse cannot
form a pair. Each rotation cycle starts at its smallest member and
stops on the first return, so `abab` and `baba` give one two-member
cycle. The programs use the existing dictionary search. The reference
builds sets independently. Both [these small cases](data/2026-12-20/related41-run.log.gz)
and [the ordering tests](data/2026-12-20/rank39c-run.log.gz) passed.
Reproduce all five full-file tasks using the dictionary instructions
with page selectors `13981 14303 13289 8931 12469`.

### Hosted results through a350b0a6

[Run 50631591398](data/2026-12-20/manual-50631591398.log.gz) at 9bc4f97c
failed Bun, inventory and native checks (line 275). In addition to
the previously diagnosed assertion and Scala failures, the second Scala
[job](data/2026-12-20/job-156236195492.log.gz) failed to emit loop
continue at lines 2206 and 2209. The [first](data/2026-12-20/job-156236195346.log.gz)
and [third](data/2026-12-20/job-156236195393.log.gz) native groups each
reported ES5 errors in both engines (2547–2548 and 2429–2430).
[Group two](data/2026-12-20/job-156236195305.log.gz) reached 83 of 87
pages (2417–2419), [group four](data/2026-12-20/job-156236195326.log.gz)
85 of 90 (2307–2309). Both timed out. In particular, waiting for two
failed square-free integer executions (2267–2273) can consume several
minutes. Both jobs predate the change to ES5 division and six groups.

[Draft CI at a350b0a6](data/2026-12-20/pipeline-50638939162.log.gz)
passed 4,878 Bun tests with two skips (19754–19756). Only the required
inventory failed (583, 779 and 20070). The [new local count](data/2026-12-20/inventory41.log.gz)
at dd37716a gives 1,014 inputs per priority language, 626 complete sets,
388 partial and 779 absent. The additions do not satisfy the all-language
requirement. Execution in the Rust translator and on legacy runtimes is
tracked separately.
