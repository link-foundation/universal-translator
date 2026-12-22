# Station measurements, interpreters and word search

[Previous section](december-20-words.md)

## Vector copies and station measurements

The [checks on 91a06355](data/2026-12-20/manual-50671523272.log.gz)
finished with all six priority groups passing. Lines 121489, 119144,
123834, 128455, 13124 and 26208 report 741, 867, 747, 987, 891 and
1,212 seconds respectively. The last group used 88% of the time
allowance. This confirms the need to redistribute the load as coverage
increases. The four calendar checks passed at lines 13045, 26134,
123729 and 128346. Line 140853 records 5,048 Bun tests passing.
The inventory at line 172078 and pipeline summary at line 275 still
report incomplete inputs.

A Rust binding such as `let mut b = a.clone();` must preserve the contents
of `a` after a write to `b`. Both readers stripped the ownership syntax
before type inference. The [Python result](data/2026-12-20/batch86-alias.log.gz)
assigned the original list to both variables. An additional append
[failed at line 22](data/2026-12-20/batch86-clone-before.log.gz).
The readers now keep the clone marker on local declarations until the
element type is available. For a named vector source, they allocate and
copy each element. A typed fill handles empty vectors. Scalar text and
the Rust writer's clones on call arguments retain their existing handling.
The regression covers direct bindings, leaving expression and reassignment
cases outside this test.

- Run `bun test js/tests/array-growth.test.js` and
  `cargo test -j 1 --test array_growth --test integration_targets`.
  [222 focused JavaScript tests](data/2026-12-20/batch86-final.log.gz)
  and the [binary strings replay](data/2026-12-20/batch86-native.log.gz)
  passed. The [parity check](data/2026-12-20/batch86-parity-check.log.gz)
  still lists 33 known differences.
- At 273c0326 the [hosted Rust check](data/2026-12-20/job-156389782728.log.gz)
  failed in `integration_targets.rs:41` (lines 12041–12042). Cargo does
  not discover tests in the nested directory. Comparing
  `cargo metadata --offline --no-deps --format-version=1` against
  `rust/tests/*.rs` reproduced [one omission](data/2026-12-20/batch86-before.log.gz).
  Registering the array growth suite brings the lists to
  [71 matching files](data/2026-12-20/batch86-after.log.gz).

### Station archive replay

Pages 1440 and 1447 share a [mirror of the station records](https://github.com/thundergnat/rc/blob/master/resouces/readings.zip).
Reproduce the full comparison using the pinned blob and a local file.
The probe verifies the extracted file's SHA-256 before running any program.

```sh
gh api --allow-escape-sequences -H 'Accept: application/vnd.github.raw+json' \
  repos/thundergnat/rc/git/blobs/15ecbe425a83e4a58d58c1e03842dc2ff9c1435a > readings.zip
unzip -p readings.zip readings.txt > readings.txt
UT_READINGS=$PWD/readings.txt bun experiments/issue-57-session/priority-probes.mjs - 1440 1447
```

[All 34 checks](data/2026-12-20/batch86-nativeb.log.gz) passed with
the JavaScript engine. The file has 5,471 rows, five distinct duplicate
dates, 5,017 fully working records and no format errors. In stream order
the longest invalid run spans 589 readings. The 129,403 valid
measurements sum to 1,358,393,400 thousandths. Each mean is the exact
ratio of the sum in thousandths to the valid count. A record with no valid
measurement reports NA. Format checking covers the shape of the date,
signed values with up to three fractional places and 24 integer flags.
It does not validate month lengths. Input must fit exact integer arithmetic.

An [independent AWK count](data/2026-12-20/batch86-independent.log.gz)
initially included nine extra measurements. Field 49 ended in a carriage
return. Comparing that field as a string counted nine zero flags as
positive. Explicit numeric coercion with `($i + 0) > 0` produced
[the same count as the four programs](data/2026-12-20/batch86-numeric.log.gz).
The committed examples include CRLF, repeated dates in separate records,
multiple separators, malformed input, all-invalid days and the six sample
records. The sample gap crosses the duplicate date and reaches 24.
The [inventory](data/2026-12-20/batch86-inventory.log.gz) has 630 populated
tasks, 472 incomplete and 691 absent. Each priority language has 1,102 inputs.

## Interpreters, UTF-8 and numeric boundaries

At 654e8781 the [draft checks](data/2026-12-20/pipeline-50683165676.log.gz)
reported 5,105 passing Bun tests at line 20,237. The inventory failed at line
485 with 1,163 incomplete contracts. The preceding [manual run](data/2026-12-20/manual-50681566298.log.gz)
had also failed to discover the Rust test file at line 30,592. The
[draft on that revision](data/2026-12-20/manual-50681575319.log.gz)
was cancelled during the Bun job at line 9,355.

The four source programs for each of [Core SNUSP](https://esolangs.org/wiki/SNUSP)
and [HQ9+](https://esolangs.org/wiki/HQ9%2B) exercise grid direction, conditional
skips, loops, tape and stream behavior, quines, case and all 99 verses.
[Thirty-four checks](data/2026-12-20/batch87-native.log.gz) covered both
programs. HQ9+ scans source scalars by index so a C or Perl target does
not need an allocated array of strings. [UTF-8](data/2026-12-20/batch87-utf8-native.log.gz)
checks both directions against independent binary files with 29 cases,
including overlong encodings, surrogates, truncation and the Unicode limit.

On 969a509c, [priority group 6](data/2026-12-20/job-156383129965.log.gz)
lines 2,245–2,269 found 15 Wilson orders instead of 20. The largest
constant fit in 32 bits. The product immediately before the remainder
did not. For q = 2,000, evaluating (q² − 1) × q needs 7,999,998,000
before reduction to 3,998,000. Both engines now widen computed products
in this position for C, Objective-C, C++ and Java. Compare [before](data/2026-12-20/batch87-before-native.log.gz)
and [after](data/2026-12-20/batch87-after-native.log.gz) with
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 13749 c,cpp,java`.
This still requires the product to fit the wide type.

The variable radix helpers extend integer formatting and parsing for
C, Objective-C, C++, Java, Perl, Ruby and PHP. Run
`bun experiments/issue-57-session/radix-native.mjs c cpp java perl ruby php`
to compare [1,260 signed observations](data/2026-12-20/batch87-radix-native2.log.gz)
in bases 2 through 36. A [C++ UTF-8 readback](data/2026-12-20/batch87-cpp-before.log.gz)
failed on the namespace separator in a range loop. Both parsers now
consume the qualified element type before the variable.

For pages 722, 1194, 1447, 1548, 1557, 1982 and 11603, C and Java
previously refused array growth. The C writer grows owned integer storage
geometrically and checks sizes and lifetime. Java copies the array for
each append, which costs quadratic time for repeated growth. Both readers
check the resize and the write to the new slot. Regression suites cover
a first append followed by a loop, altered indices and borrowed storage.
Compare [initial readback](data/2026-12-20/batch87-readback.log.gz)
with [C, C++ and Java](data/2026-12-20/batch87-recheck.log.gz) and
[five other targets](data/2026-12-20/batch87-extra.log.gz).
The JavaScript engine recovered 3,799 of 3,800 meanings. The outstanding
C composition on page 1917 also failed for both engines in
[priority group 8](data/2026-12-20/job-156383129928.log.gz) lines 2,301–2,302.
The [inventory](data/2026-12-20/batch87-inventory.log.gz) now records
630 populated, 475 incomplete, 688 absent and zero stale contracts.

## C composition, word search and Bulls and Cows

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917 c`.
A C function pointer could not carry the two callbacks beyond the return
of the composing function. Both writers now lift a unary integer expression
into a function taking its environment and its argument. Each environment
contains handles to immutable callbacks and boxed integer values. Environments
live until process exit, so repeated construction accumulates memory.
Block bodies, mutable captures and collisions with runtime names are refused.
The [native C probe](data/2026-12-20/batch88-fixed.log.gz) and
[475 semantic comparisons](data/2026-12-20/batch88-recheck.log.gz) passed
through the JavaScript engine. The resource cost and supported types still
limit use in long-running programs.

A second defect surfaced during readback. Replace `ut_fn_box(n)` with
`ut_fn_box(inc(n))` in the output of the offset fixture. The reader
[moved the call inside the lambda](data/2026-12-20/batch88-box-before.log.gz),
changing both call timing and frequency. Both readers now require a name
distinct from the evaluator argument. Compare the [failing test](data/2026-12-20/batch88-box-test-before.log.gz)
and [50 passing tests](data/2026-12-20/batch88-box-after.log.gz) in
`js/tests/arrow-functions.test.js` and `js/tests/lexical-counters.test.js`.
Rust has the same regression cases. Its hosted checks are pending.

Page 11057 packs 29 distinct words horizontally, alternating direction.
The endpoints are zero-based. The remaining eleven cells spell ROSETTACODE
in row order. The [small dictionary](data/2026-12-20/batch88-word-native.log.gz)
and [full dictionary](data/2026-12-20/batch88-word-full.log.gz) each passed
17 checks. Reproduce the full run with
`bun experiments/issue-57-session/dictionary.mjs - .cache/unixdict.txt 11057`.
The [additional targets](data/2026-12-20/batch88-word-more.log.gz) require
an x86-64 Node 0.10 binary for legacy JavaScript. Locally the
[ES5 output](data/2026-12-20/batch88-word-es5.log.gz) ran on Bun.

The player on page 5090 tests all 3,024 permutations against earlier
scores. Its two successive loops exposed a scoping bug. The ascending
Go loop introduced a local counter. When the descending loop was lowered
to a while loop, the writer reused a binding that had expired.
[Line 81](data/2026-12-20/batch88-games-native.log.gz) reports
`ReferenceError: n is not defined`. The two readers now discard a fresh
lexical counter on leaving its loop while preserving outer bindings.
Run `bun experiments/issue-57-session/priority-probes.mjs - 2023 5090`
for the [34 checks](data/2026-12-20/batch88-games-fixed.log.gz) on the
scorer and player. Seven further targets passed for
[2023](data/2026-12-20/batch88-other-2023.log.gz) and
[5090](data/2026-12-20/batch88-other-5090.log.gz). The
[inventory](data/2026-12-20/batch88-inventory2.log.gz) has 1,108 inputs per
priority language. There are 630 populated, 478 incomplete and 685 absent.

Continue with [file inclusion and text formats](december-20-files.md).
