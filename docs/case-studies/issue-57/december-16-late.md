# December 16 continued

[Prior evidence](december-16.md) · [PR 58](https://github.com/link-foundation/universal-translator/pull/58)

## 22:47–23:11 UTC Fortran

See the [Fortran analysis](bulk-grammar-conversion.md#free-form-fortran)
for the first failure, changes in 2d13b427 and 01a91711, and the scanner
comparisons. The [grammar tests](data/2026-12-16-continuation/f10-tests.log.gz)
passed 57 checks. At eea190b6 the [cancelled run](data/2026-12-16-continuation/ci-49923409877.log.gz)
still reported 1,637 gaps on line 240. GitHub
[did not return](data/2026-12-16-continuation/f9-get.log.gz)
a log for job 153870804973.

## 23:05–23:12 UTC Sorting and control flow

In the first [audit](data/2026-12-16-continuation/sort1-audit.log.gz),
lines 1 and 3 reject both cocktail sorts in SQL. The SQLite compiler kept
declarations from earlier blocks in scope and rejected reuse in a sibling.
The [regression](data/2026-12-16-continuation/sort1-sqlite.log.gz)
failed on line 11. In d79a9e5e each block gets its own declaration set,
and counters leave scope after a loop. The storage column can be reused
after the old value is out of scope. [All 33 checks](data/2026-12-16-continuation/sort3-sqlite.log.gz)
passed.

Line 2 of the audit rejects page 1481 at byte 490. To reproduce, read
[the class file](../../../examples/rosetta/integer-search/Cocktail.class)
with the JVM reader. The [disassembly](data/2026-12-16-continuation/sort1-javap.log.gz)
shows two backward conditional jumps at offsets 151 and 164 to the outer
header at 50. The inner loop returns from 245 to 160. The reader assumed
a single closing jump. [The test](data/2026-12-16-continuation/sort1-jvm.log.gz)
failed on line 11. The change in 52ae1ee9 checks both jump destinations,
locates the unique inner header and lifts the final loop inside its guard.
[All 45 checks](data/2026-12-16-continuation/sort4-jvm.log.gz)
passed, including malformed destinations. [Cargo](data/2026-12-16-continuation/sort4-cargo.log.gz)
includes 210 static test inputs.

At 20cf37d5, run `bash scripts/check-cross-language.sh rosetta-sorting`
with the native toolchains installed. Locally the [12 task tests](data/2026-12-16-continuation/sort5-tests.log.gz)
and [six additional arrays for each algorithm](data/2026-12-16-continuation/sort5-cases.log.gz)
passed. The [JavaScript audit](data/2026-12-16-continuation/sort5-audit.jsonl.gz)
covers 123 text profiles, two binary formats and 214 executions of
recovered programs. The [native probes](data/2026-12-16-continuation/sort5-native-1481.log.gz)
ran eight text profiles and both binary formats per task. The [CST replay](data/2026-12-16-continuation/sort6-replay.jsonl.gz)
passed 144 checks across 12 profiles. [Parity](data/2026-12-16-continuation/sort6-parity.log.gz)
still has 33 known gaps. The [inventory](data/2026-12-16-continuation/sort6-inventory.log.gz)
has 168 populated tasks and 1,625 missing. Full native and Rust verification
remain open.

## 23:13–23:45 UTC Assembly and grammar checks

The [20d54924 checks](https://github.com/link-foundation/universal-translator/actions/runs/49922270387)
finished with 61 successes, 11 skips and three failures. The
[inventory](data/2026-12-16-continuation/job-153863764951.log.gz)
reported 1,642 gaps at line 231. Both engines failed to assemble
Pandigital prime, page 13854. The [native job](data/2026-12-16-continuation/job-153870131706.log.gz)
at lines 2036 and 2042 shows the same diagnostic about `variant` in
`.locals` at line 52. The [aggregate](data/2026-12-16-continuation/job-153896402931.log.gz)
reported both failed jobs at line 270.

The CIL writers passed identifiers through even when ILAsm would
recognize a keyword. Run `bun test js/tests/machine-dialects.test.js -t 'quotes ILAsm'`.
It [failed](data/2026-12-16-continuation/cil4-regression.log.gz) on line 11.
At 34219234 the [test](data/2026-12-16-continuation/cil9-regression.log.gz)
and [JavaScript native probe](data/2026-12-16-continuation/cil9-native-13854.log.gz)
pass. Both writers quote reserved names using the same 290 spellings
derived from the pinned tables. The readers recognize quoted method
references. Verify the Rust change in the hosted `rosetta-modular` phase.

See the [MATLAB](bulk-grammar-conversion.md#matlab) and
[ILAsm](bulk-grammar-conversion.md#ilasm) grammar checks for the scanner
reproductions, upstream comparisons and limits. [Parity](data/2026-12-16-continuation/cil14-parity.log.gz)
records 4,444 entries and 33 known gaps.

## 23:25–23:33 UTC Six additional sorts

Run `bash scripts/check-cross-language.sh rosetta-recursive-sorts`.
The [first audit](data/2026-12-16-continuation/rs2-audit.jsonl.gz)
reported a SQL round-trip failure for strand sort. Line 10 of the
[trace](data/2026-12-16-continuation/rs2-trace.log.gz) shows the
declaration check at `sqlite-flow.js:111`. The example required 17 names.
Comparing the run heads directly eliminated the extra temporary within
the 16-column limit. The [repeat audit](data/2026-12-16-continuation/rs4-audit.jsonl.gz)
and [native check](data/2026-12-16-continuation/rs4-native-6938.log.gz)
then passed.

At 26d5d1f4 the [six cases](data/2026-12-16-continuation/rs2-tests.log.gz)
cover 123 text profiles, both binaries and 113 recovered executions in
JavaScript. [Array checks](data/2026-12-16-continuation/rs5-cases.log.gz)
exercise all 18 sorts with six more inputs. The
[78 grammar checks](data/2026-12-16-continuation/rs3-replay.jsonl.gz)
include [a final rerun](data/2026-12-16-continuation/rs5-replay.jsonl.gz)
of the updated page. [ILAsm](data/2026-12-16-continuation/cil9-native-6938.log.gz)
also passed on all six programs. The [inventory](data/2026-12-16-continuation/rs3-inventory.log.gz)
contains 174 populated contracts and 1,619 missing. Full native and Rust
coverage remain open.
