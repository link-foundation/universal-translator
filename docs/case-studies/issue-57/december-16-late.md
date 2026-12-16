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
