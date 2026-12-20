# File inclusion, addresses and text formats

## Assignments misread as imports

The [initial run](data/2026-12-20/batch89-expand-native.log.gz) failed
on all three translations from Go. A local declaration `use := 0` became
an import node. The same classification applied to subsequent writes,
including indexed writes. The statement emitter correctly refused an
import inside a function. Reproduce the [failure](data/2026-12-20/batch89-key-before.log.gz)
by running `bun test js/tests/identifiers.test.js -t 'keeps import words'`
with the parsers from 9dfb8c63.

The two parsers now let the assignment parser handle these forms.
They consult the same set of operators used to parse writes, including
the dialect's assignment operator. A Go import block can still start
with an opening parenthesis. The [45 tests](data/2026-12-20/batch89-key-after.log.gz)
cover identifier escaping and module resolution. The corresponding Rust
test in `rust/tests/identifiers.rs` needs hosted verification.
The [parity inventory](data/2026-12-20/batch89-key-parity.log.gz)
records 4,578 entries and 33 known gaps.

## Native observations

Run `bun experiments/issue-57-session/priority-probes.mjs - 10203 2051 20594 7194 13668`
with the JavaScript engine. Each row has 17 passing checks across
four native programs, all 12 directed translations and reference
reconstruction. The last column covers seven more translations from
JavaScript to C, C++, Java, Perl, Ruby, PHP and TypeScript.

| Page                                                   | Assumptions and distinguishing cases                                                                                                                                                                                                            | Further targets                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| [10203](data/2026-12-20/batch89-address-native.log.gz) | Mark 38 street boundaries manually. A number after an attached rd or zw stays with the house number. Treat Laan ’40-’45 as a street without a number.                                                                                           | [7 passed](data/2026-12-20/batch89-address-more.log.gz) |
| [2051](data/2026-12-20/batch89-date-native.log.gz)     | Read EST as a fixed five hours behind UTC. Add twelve hours and check the UTC instant. Exercise all months, including February in 1900 and 2000.                                                                                                | [7 passed](data/2026-12-20/batch89-date-more.log.gz)    |
| [20594](data/2026-12-20/batch89-escape-native.log.gz)  | Check before and after files against JSON parsing with an explicit unpaired surrogate check. The input is a UTF-8 string body. A single FF byte distinguishes errors from valid empty and NUL text. Retest the shared encoder on 11603.         | [7 passed](data/2026-12-20/batch89-escape-more.log.gz)  |
| [7194](data/2026-12-20/batch89-include-native.log.gz)  | Link an adjacent module to copy empty, binary and emoji files. Compile both Go files as one package.                                                                                                                                            | [7 passed](data/2026-12-20/batch89-include-more.log.gz) |
| [13668](data/2026-12-20/batch89-expand-fixed.log.gz)   | Expand whole lines in one pass. Check both directives, repeated files, mixed line endings, missing final newline and literal nested directives. Only existing adjacent files named with a lowercase ASCII stem and .inc extension are in scope. | [7 passed](data/2026-12-20/batch89-expand-more.log.gz)  |

The [inventory](data/2026-12-20/batch89-inventory.log.gz) records 1,113
inputs per priority language. The five new contracts need the remaining
independent sources and both binary formats. There are 630 populated,
483 incomplete and 680 absent tasks.

## Earlier CI runs

[Run 50678332816](data/2026-12-20/manual-50678332816.log.gz) on 969a509c
reports C composition failures at lines 51,358–51,359 and incorrect
Wilson orders at 107,483–107,507. See the [reproductions and corrections](december-20-words.md#interpreters-utf-8-and-numeric-boundaries).
The 5,073 passing Bun tests at line 149,472 did not detect the native
failures. [Run 50686777868](data/2026-12-20/pipeline-50686777868.log.gz)
recorded 688 absent and 475 partial inputs on line 306. Cancellation
superseded that run before all checks finished.

## Periods, decimal checks and UPC

On December 20, the [hosted Rust run at 654e8781](data/2026-12-20/job-156408433015.log.gz)
ran the array growth regression at line 11,635 and passed the nested radix
adapter test at line 12,041. This verifies the earlier reader changes.
The following comparisons ran locally with the JavaScript engine.

- Page 10941 prints 40 iterates of the quadratic map starting at 3.
  Brent's constant-space method finds period 6 and entry index 2.
  A table of first occurrences provides the expected results.
  [SQLite rejected the helper function](data/2026-12-20/batch90-brent-trace.log.gz).
  Inlining its pure expression preserves the closed integer operations required by this profile.
  See the [123-profile audit](data/2026-12-20/batch90-cycle-parity.log.gz)
  and [ten native comparisons](data/2026-12-20/batch90-cycle-native-10941.log.gz).
- Page 8787 checks the decimal and hexadecimal filters for Kaprekar
  numbers from 1 through 100. The first [unit test](data/2026-12-20/batch90-nines-unit.log.gz)
  failed at line 13 because the split loop skipped 1. Including the
  endpoint fixed that case. In the [next run](data/2026-12-20/batch90-ninefix-native-8787.log.gz),
  lines 3 and 8 exposed overflow in C and incorrect JVM output when
  squaring 318682. The source now uses groups of three decimal digits
  and carries. The independent program reduces the two halves of the known
  square. [All 123 profiles](data/2026-12-20/batch90-limbs-parity.log.gz)
  and [ten native checks](data/2026-12-20/batch90-limbs-native-8787.log.gz)
  passed. The two integer tasks include WebAssembly and JVM class inputs.
- Page 12646 decodes UPC-A in both directions. Check ten supplied scans,
  including the timing error, and nine edge cases for quiet zones, check
  digits, guard bars, input length and invalid characters.
  [All 17 comparisons](data/2026-12-20/batch90-upc-native.log.gz)
  and [seven additional targets](data/2026-12-20/batch90-upc-more.log.gz)
  passed. This remains a four-source task.

Rebuild the integer examples with `bun experiments/issue-57-session/build-integer-search.mjs 10941 8787`
and filter `js/tests/rosetta-integer-search.test.js` by page.
Run `bun experiments/issue-57-session/priority-probes.mjs - 12646`
for the UPC checks. The [inventory](data/2026-12-20/batch90-inventory.log.gz)
reports 632 populated, 484 incomplete and 677 absent tasks, with
1,116 inputs for each priority language.

## Variable widths and interactive stories

At `654e8781` the [second group](data/2026-12-20/job-156416920049.log.gz)
(lines 2192–2203) rejected appending to the tape output and station dates.
The [eighth group](data/2026-12-20/job-156416920039.log.gz) (lines 2191–2195)
rejected appending to PPM bytes and raster data. This run preceded the C
and Java integer array changes. The JavaScript translator now passes both
targets for [722](data/2026-12-20/batch91-722-after.log.gz),
[1447](data/2026-12-20/batch91-1447-after.log.gz) and
[1548](data/2026-12-20/batch91-1548-after.log.gz).
The [draft check](data/2026-12-20/pipeline-50688967917.log.gz)
at `2bd9edb1` still had 1,163 incomplete contracts on line 782.

Page 8047 reads a story up to a blank line. Six transcripts test
repeated placeholders, adjacent fields, Unicode, literal substitutions,
empty fields and unmatched delimiters. All [17 priority checks](data/2026-12-20/batch91-mad-native.log.gz)
passed. The [additional targets](data/2026-12-20/batch91-mad-more.log.gz)
failed on lines 1 and 3. Both writers limited growth to integer arrays,
even though prompts and answers are owned text arrays. In C, using the
integer width for a pointer could have underallocated storage. The new
runtime derives the width from the element and checks capacity before
reallocation. The Java writer carries the array type through the copy.

Reproduce with `bun test js/tests/array-growth.test.js` and
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 8047 c,java`.
Compare the [minimal failure](data/2026-12-20/batch91-grow-fail.log.gz)
at line 11 with [18 passing tests](data/2026-12-20/batch91-grow-unit.log.gz),
[legacy C readback](data/2026-12-20/batch91-grow-legacy.log.gz),
[native output for three element types](data/2026-12-20/batch91-grow-refs.log.gz)
and [seven passing targets](data/2026-12-20/batch91-madfix-more.log.gz).
The corresponding Rust integration test is in `rust/tests/array_growth.rs`.

Two numerical tasks use independent reference calculations.

- Page 19223 compares digit sums of powers for exponents 2 through 100.
  The four programs use decimal groups of different sizes. Extending the
  [BigInt search](data/2026-12-20/batch91-reference.log.gz) through exponent
  300 preserves the first 20 bases and the first ten with at least three
  solutions. This finite check gives no bound on arbitrary higher powers.
- Page 14351 compares factor widths, including exponent digits, for numbers
  below one million in bases 10 and 11. [Independent string counts](data/2026-12-20/batch91-width-check.log.gz)
  verify each category and rank. A small base-two range exercises the
  exponent threshold at two.

Run `bun experiments/issue-57-session/priority-probes.mjs - 19223 14351 8047`
and check the [power](data/2026-12-20/batch91-sums-native.log.gz)
and [factor](data/2026-12-20/batch91-width-native.log.gz) results.
The [inventory](data/2026-12-20/batch91-inventory.log.gz) now has 1,119
programs in each priority language, 632 populated contracts, 487 partial
and 674 absent. The full gate still fails.

## Missing C examples and parity

The callback declarations enabled C output without adding four corresponding
example files. At `2bd9edb1` the [requirements and golden tests](data/2026-12-20/job-156418819786.log.gz)
reported missing files at lines 2320 and 3126. The [Rust job](data/2026-12-20/job-156418819760.log.gz)
stopped at the same four files on lines 761–765 before running the compiler.
Reproduce on the parent of `9dd22bde` with
`bun examples/programs/write-translations.mjs --check`. The [local failure](data/2026-12-20/batch92-golden-before.log.gz)
lists exactly those four paths. Regenerating them and refreshing the
inventory restored the [two tests](data/2026-12-20/batch92-golden-unit.log.gz)
and [4,583 parity entries](data/2026-12-20/batch92-golden-recheck.log.gz).
All four examples [compiled and ran in C11](data/2026-12-20/batch92-golden-c.log.gz).
The earlier [first group](data/2026-12-20/job-156416920084.log.gz) at
`654e8781` also refused the growing binary string array on lines 2208–2212.
Both [C and Java](data/2026-12-20/batch92-1982-after.log.gz) now pass for
page 1982 with the JavaScript engine. The draft run at `519e66a5`
[ended before any steps ran](data/2026-12-20/batch92-cancelled.log.gz).

## Parsing, animation and consecutive primes

Run `bun experiments/issue-57-session/priority-probes.mjs - 9399 7853 2635 12088 12161 11037 14009`.
Each page passed 17 checks with the JavaScript engine. For an additional
seven targets run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 11037 c,cpp,java,perl,ruby,php,typescript`
with the desired page number. These comparisons do not supply independent
inputs for those seven languages.

- [Page 9399](data/2026-12-20/batch92-iban-native.log.gz) checks the
  fictitious GB example against a BigInt calculation using the
  [IBAN remainder procedure](https://en.wikipedia.org/wiki/International_Bank_Account_Number#Validating_the_IBAN).
  The 33 tests cover replacements at all 22 positions and malformed GB
  fields with recomputed check digits. Only the GB layout is in scope
  for this example.
- [Page 7853](data/2026-12-20/batch92-ip-native.log.gz) reads 15 well-formed
  endpoints. Keeping the address as hexadecimal digits preserves all 128
  bits. A dash distinguishes a missing port from port zero.
- [Page 2635](data/2026-12-20/batch92-wire-native.log.gz) reads seven
  Wireworld files. The expected output uses a list of electron heads to
  check the four grid scans. Playwright showed the sample advancing by
  128 pixels every 300 ms and returning to the first of twelve frames
  after 3.6 seconds.

![Wireworld generations 0, 1, 2 and 7](rosetta-wireworld.png)

- [Pages 12088 and 12161](data/2026-12-20/batch92-packed-native.log.gz)
  check the prefixes and counts below one and ten million. The
  [first Rust draft](data/2026-12-20/batch92-prime-native.log.gz) had
  seven placeholders for six fields. After correcting that mismatch the
  [PHP run](data/2026-12-20/batch92-12088-more.log.gz) exhausted its 128 MiB
  limit while allocating 5,000,001 slots. The JavaScript program now
  stores the two composite flags for 4k+1 and 4k+3 together. Both
  [partitions](data/2026-12-20/batch92-packed-12088-more.log.gz)
  [pass](data/2026-12-20/batch92-packed-12161-more.log.gz) at the same limit.
- [Pages 11037 and 14009](data/2026-12-20/batch92-next-native.log.gz) report
  exact transition frequencies using 9,999 and 999,999 pairs and the
  first two qualifying gaps for each power of ten from 10 through a million.
  The optional 100-million-prime run and larger gap thresholds are outside
  these observations. Recompute all four prime tasks with
  `node --max-old-space-size=128 experiments/issue-57-session/prime-neighbors.mjs --check`.
  The [linear sieve](data/2026-12-20/batch92-reference.log.gz) independently
  checks the prime ranks and gap bounds.

The [inventory](data/2026-12-20/batch92-inventory.log.gz) reports 1,126
inputs in each priority language, 632 populated contracts, 494 partial
and 667 absent. The strict gate still fails on 1,161 tasks.

## Quotient tables, expression trees and SQLite bounds

Run `bun experiments/issue-57-session/build-priority.mjs --check 13774 9105 1606 783 6821`
to reproduce the five sets of source programs. The selector checks all IDs
before writing. Omitting IDs still processes every priority task.
Run `bun experiments/issue-57-session/priority-probes.mjs - 13774 9105 1606 783 6821`
for the four native languages, JavaScript output and twelve direct translations.
Each page passed all 17 checks and seven further target checks using the
JavaScript engine.

- [Legendre's formula](data/2026-12-20/batch93-leg-native.log.gz) stores counts only for
  floor quotients and small integers. The 20 inputs include prime squares,
  their neighbors and powers of ten through a billion.
- [Topswops](data/2026-12-20/batch93-top-native.log.gz) assigns cards when
  they first reach the front. Running `node --max-old-space-size=64 experiments/issue-57-session/topswops.mjs --check`
  instead visits [all 4,037,913 permutations](data/2026-12-20/batch93-tops-final.log.gz)
  for decks of sizes one through ten. The maximum for ten is 38.
- Run `python3 experiments/issue-57-session/xml-output.py` to
  [recover all seven pairs](data/2026-12-20/batch93-xml-check.log.gz)
  and an empty collection from four XML documents. The parser normalizes
  literal attribute whitespace, so the writer uses numeric character references.
- The four [arithmetic parsers](data/2026-12-20/batch93-ast-native.log.gz)
  build trees before evaluating rational values. Tests use well-formed
  binary operations on unsigned decimal literals with nonzero divisors.
  Run `bun --smol experiments/issue-57-session/arithmetic-tree.mjs` to
  [compare 63 expressions](data/2026-12-20/batch93-ast-exp2.log.gz)
  with Python fractions. The reference strips leading zeroes before Python
  parses the decimal tokens.
- [Box the compass](data/2026-12-20/batch93-compass-native.log.gz)
  uses the [32 compass abbreviations](https://en.wikipedia.org/wiki/Points_of_the_compass).
  The 33 headings use integer hundredths. The last heading, 354.38°, wraps
  to index one immediately beyond the sector boundary at 354.375°.

The [first Brilliant numbers run](data/2026-12-20/batch93-brilliant-native.log.gz)
included 1,111 (11 × 101) and skipped 10 (2 × 5) at the first power of ten.
The factors must have equal digit counts and the lower bound is inclusive.
Run `node --max-old-space-size=96 experiments/issue-57-session/brilliant.mjs`
to compare the first hundred products and eight thresholds with ranks against
[sorted prime pairs](data/2026-12-20/batch93-oracle.log.gz).

Two independent SQLite limits surfaced. Skipping even divisors brought the
execution within the existing transition budget. The [trace](data/2026-12-20/batch93-br3-trace.log.gz)
still showed 128 distinct instructions in the independent SQL program.
The [new regression](data/2026-12-20/batch93-flow-red.log.gz) failed
at the old limit of 96. Both engines now permit 128 instructions and
reject 129. The limits on columns, executed rows and transitions are unchanged.
Initialize the prefix before the loop to keep the value in scope. The
[final trace](data/2026-12-20/batch93-br5-trace.log.gz) shows 94 and 127
instructions. Run `bun test js/tests/sqlite-flow.test.js` for the
[41 tests](data/2026-12-20/batch93-sql-suite.log.gz). The [ten native targets](data/2026-12-20/batch93-br6-native.log.gz)
and [123-profile audit](data/2026-12-20/batch93-br6-parity.log.gz) passed
with the JavaScript engine. Hosted Rust verification remains open.

The [earlier run at 654e8781](https://github.com/link-foundation/universal-translator/actions/runs/50683155892)
reported the same failures as the [integer and closure investigation](december-20-words.md#interpreters-utf-8-and-numeric-boundaries).

| Hosted failure in both engines                                                                                                                                          | Current JavaScript engine rerun                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [PPM lines 2,215–2,219](data/2026-12-20/job-156416920042.log.gz) refused array growth                                                                                   | [C and Java](data/2026-12-20/batch93-1557-after.log.gz)                                                                         |
| [Formatting lines 2,221–2,233](data/2026-12-20/job-156416920050.log.gz) and [parsing lines 2,198–2,210](data/2026-12-20/job-156416920034.log.gz) rejected radix helpers | [Output](data/2026-12-20/batch93-1658-check-more.log.gz) and [input](data/2026-12-20/batch93-2221-check-more.log.gz)            |
| [Group seven](data/2026-12-20/job-156416920142.log.gz) rejected C captures at lines 2,197–2,199 and lost Wilson orders to integer overflow at 2,237–2,261               | [Composition](data/2026-12-20/batch93-compose-after.log.gz) and [widened products](data/2026-12-20/batch93-wilson-after.log.gz) |

The [completed run at 2bd9edb1](data/2026-12-20/manual-50688958485.log.gz)
records the four missing C files at lines 19,400–19,403. See [the repair](#missing-c-examples-and-parity).
[Draft run 50692587745](data/2026-12-20/batch93-cancelled.log.gz) was cancelled.
The [local inventory](data/2026-12-20/batch93-final-inventory.log.gz)
counts 633 populated, 499 incomplete and 661 absent contracts. Each
priority language has 1,132 inputs. The gate fails on 1,160 tasks.
