# December 21 continued

## Hosted checks for Lua and typed counters

The [draft](data/2026-12-21/checks-50758700986.log.gz) and
[manually dispatched checks](data/2026-12-21/manual-50758684490.log.gz) ran
on `45f1eacc`. The draft's twelve direction summaries at lines 795–811
passed. The full workflow exercised both translators on the Lua operations
and TypeScript page 796 from the [previous investigation](december-21.md#lua-path-operations-and-exact-integer-output).
It exposed two copies of a stale test and the outstanding coverage failure.

- The [Bun assertion](data/2026-12-21/job-156633124999.log.gz) at lines
  1978–1985 and the [Rust assertion](data/2026-12-21/job-156633124837.log.gz)
  at lines 13043–13046 expected `ratio /= 3`. Ada's division of a real
  by a real promotes that divisor. With the new real literal handling,
  read-back correctly preserves `3.0`. Both assertions now require the real
  divisor in Ada and still check the case of the printed identifier.
  Compare the [local reproduction](data/2026-12-21/batch169-real-red.log.gz)
  and [76 passing tests](data/2026-12-21/batch169-real-green.log.gz).
- The [inventory](data/2026-12-21/job-156632440931.log.gz) reported 633
  populated, 534 partial, 626 absent and zero stale contracts at lines
  285–292. It exited with status 1 at line 484. The pipeline summary also
  failed. There were 1,167 sources in each of the four priority languages.

## Long integer roots and near integers

For [page 11266](../../../examples/rosetta/priority/integer-roots.mjs),
base 10,000 digits represent both the integer and the degree. The 17 calls
include the neighbors of an exact fifth power, a degree of 10⁶⁰, zero
and the entire 2,001-digit answer for the square root of 2 × 10⁴⁰⁰⁰.
A separate binary search checks the floor using BigInt powers.

For [page 12337](../../../examples/rosetta/priority/ramanujan.mjs),
the programs evaluate exp(π√x) with fixed-point binomial and exponential
series for 19, 43, 67 and 163. A separate computation uses Machin's identity,
Newton iteration and repeated squaring. It must agree at 300 and 360
squaring steps before the generator accepts 36 fractional places.
Comparing floating-point results rounded to an integer would miss the
quantity the task asks to measure.

The [fixture check](data/2026-12-21/batch170-fixtures.log.gz) reproduces
both sets of inputs. The JavaScript engine passed 17 checks per task for
[integer roots](data/2026-12-21/batch167-native.log.gz) and
[Ramanujan's constant](data/2026-12-21/batch168-native.log.gz).
They bring each priority language to 1,169 inputs. The
[inventory](data/2026-12-21/batch170-inventory-current.log.gz) now has
536 partial and 624 missing contracts. Populated contracts remain at 633.

```sh
node experiments/issue-57-session/build-priority.mjs --check 11266 12337
bun --smol experiments/issue-57-session/priority-probes.mjs - 11266 12337
bun --smol test js/tests/real-printing.test.js
```

## R input, iteration and decimal output

Of 536 JavaScript programs, [445](data/2026-12-21/batch169-r.jsonl.gz)
retained the same ontology through R and back. On the same inputs
[Perl](data/2026-12-21/batch169-perl.jsonl.gz) retained all 536.
The R failures split into three groups.

1. Input, process arguments, files and vector growth required dedicated
   operations. The first [native run](data/2026-12-21/batch169-native.log.gz)
   exposed empty input, indexing, ownership and byte handling errors.
   Empty R vectors can be NULL. Single cell extraction needs double
   brackets to recover a scalar. Read-back recognizes an append only
   when it replaces the same vector and the built-in is available.
   The [second run](data/2026-12-21/batch169-native2.log.gz) isolated
   page 11603. Byte accumulation exceeded signed integer range. The
   [byte comparison](data/2026-12-21/batch169-wide.log.gz) and
   [path checks](data/2026-12-21/batch169-paths.log.gz) passed with numeric
   bytes. File mutations use a fresh temporary directory for each run.
2. R ranges need explicit empty-range guards. Replacing a counting loop
   with a declaration and a while loop had changed its ontology. Nested
   functions also need the lexer depth restored on exit. R arguments are
   lazy, so the writer forces parameters on entry and the reader requires
   the complete sequence. The [intermediate comparison](data/2026-12-21/batch170b-r.jsonl.gz)
   left three cases, including a reused counter on page 18335. Fresh loop
   names prevent an earlier counter from being overwritten.
3. At lines 1–9 and 13–25 of the [native failures](data/2026-12-21/batch170-nativereds.log.gz),
   `key * 11L` and `decimal * 3L` became `NA`. Small digits can accumulate to
   more than 2³¹ − 1. Both writers now use unsuffixed numbers for growing
   folds and convert integers to decimal text with zero fractional digits.
   The conversion canonicalizes signed zero and avoids implicit rounding.
   The radix adapters limit magnitudes to 2⁵³ − 1. [All 210 signed values](data/2026-12-21/batch170-radix.log.gz)
   matched an independent computation. [Both folds and both radix tasks](data/2026-12-21/batch170-numerics.log.gz)
   ran successfully. A test changes the format to one fractional digit
   and verifies the reader cannot recover the original operation.

The JavaScript engine now passes [all 536 R round trips](data/2026-12-21/batch170-r.jsonl.gz),
[91 native rechecks](data/2026-12-21/batch170-native.log.gz) and
[374 focused tests](data/2026-12-21/batch170-unit5.log.gz). The
[parity inventory](data/2026-12-21/batch170-parity-checked.log.gz) retains
33 known gaps. Generated R output supplies execution evidence only. The
inventory still requires independently written R programs.

```sh
bun --smol experiments/issue-57-session/priority-readback.mjs r > /tmp/ut-r.jsonl
pages=$(jq -r '.pageid' /tmp/ut-r.jsonl | paste -sd,)
ROSETTA_VERBOSE=1 bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs "$pages" r -
bun --smol experiments/issue-57-session/radix-native.mjs r
bun --smol test js/tests/{integer-literals,standard-input,array-growth,ontology,rosetta-rules,rust-texts,for-each,layout}.test.js
```

## R sequence types and multiplication before reduction

At `416ee966` both [draft checks](data/2026-12-21/checks-50764022974.log.gz)
(lines 7337–7342) and the [full workflow](data/2026-12-21/manual-50764002746.log.gz)
(lines 606–611) stopped at ESLint. The new R bracket path in
`indexAfterName` had increased the complexity from 15 to 16. The Perl
reference test now lives in a separate predicate. The draft's lines
797–814 report all 1,169 inputs passing in each of twelve directions.
Lines 584–586 and 783 record the separate inventory failure. There were
633 populated, 536 incomplete and 624 absent contracts.

The [complete R run](data/2026-12-21/batch170-full.log.gz) passed 534
programs and exposed two cases where intermediate results were missing
despite equivalent ontology on read-back.

- At line 264, page 10577 raised an error comparing fifth powers.
  R can store both `:` and `seq.int` as integer sequences even when
  supplied with double bounds. Multiplication then overflowed before
  assignment to the result array. Both writers now convert the sequence
  with `base::as.double` in wide programs. The readers recognize only
  that wrapper applied to a range. See the [regression](data/2026-12-21/batch171-r-red.log.gz)
  and [native result](data/2026-12-21/batch171-r-powers.log.gz).
- At line 437, page 13749 produced `NA` multiplying two factors
  before computing their remainder. R uses a helper for truncation
  towards zero. By the time the writer chose scalar widths, the product
  was an argument to a call. Both writers now account for computed
  integer products in call arguments. The [small reproduction](data/2026-12-21/batch171-product-red.log.gz)
  multiplies 3,999,999 by 2,000 before reducing modulo 4,000,000.
  The [native program](data/2026-12-21/batch171-wilson.log.gz) passed
  after the correction.

Both cases run with both engines in the R native CI step. Locally,
[401 tests](data/2026-12-21/batch171-final.log.gz),
[536 R semantic comparisons](data/2026-12-21/batch171-r2.jsonl.gz),
the example output check, lint with zero warnings and the
[parity inventory](data/2026-12-21/batch171-parity-check3.log.gz) passed.

```sh
bun --smol test js/tests/{integer-arithmetic,ontology,array-growth}.test.js
bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs 10577,13749 r -
```
