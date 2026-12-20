# December 20 · Array results and 812 four-language programs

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
