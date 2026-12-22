# December 16 evening checks

[Previous section](december-16.md)

## 21:51–21:59 UTC PHP scanner

[Job 153832380870](data/2026-12-16-continuation/job-153832380870.log.gz)
line 240 confirmed the 1,657 remaining gaps at 513cc6f1. The
[PHP scanner](bulk-grammar-conversion.md#php-boundaries-and-interpolation)
now passes 95 comparisons and [136 fixture checks](grammar-roundtrip.md#php-markup-regression).
The [nested documents](data/2026-12-16-continuation/php8-nested.log.gz)
round-trip. The [catalog](data/2026-12-16-continuation/php8-catalog-report.json.gz)
reports 34 conversions, 13 incomplete sources and zero import errors.

## 22:02–22:04 UTC matrix programs

At bc0f9013 the [inventory](data/2026-12-16-continuation/mx2-inventory.log.gz)
has 144 populated fixture sets and 1,649 missing contracts. The eight
[matrix programs](../../../examples/rosetta/integer-search/matrices.mjs)
compute their cells in row order. The independent program walks the spiral
and the odd magic square while the reference computes the value from
each coordinate. The [display helper](../../../examples/rosetta/display-matrix.mjs)
formats the resulting stream. The three pattern tasks use text output for
all profiles, including the terminal and machine targets.

The [tests](data/2026-12-16-continuation/mx2-tests.log.gz) check the
pinned examples, dimensions, and magic sums in every direction.
[JavaScript checks](data/2026-12-16-continuation/mx1-audit.jsonl.gz)
covered 123 profiles, both binaries and 113 recovered executions.
[Grammar replay](data/2026-12-16-continuation/mx2-replay.jsonl.gz)
passed for all 72 inputs in nine profiles. Eight native profiles per
task passed, including SQLite and ARM64. The logs are named
`mx1-native-<page>.log.gz` in the same directory. The new
`rosetta-matrices` group passes [workflow tests](data/2026-12-16-continuation/mx2-ci.log.gz).
The full hosted matrix is still required.

## 22:05–22:07 UTC collections and middle-square iteration

The [five added programs](../../../examples/rosetta/integer-search/collections.mjs)
at b0701042 cover coprime triplets, the lower triangle sum, sorting
squares with repetitions, middle-square numbers and sorting primes.
The reference for 14125 initially used the same local name as a parameter
of its primality test. The [first trace](data/2026-12-16-continuation/lst1-trace.log.gz)
retained a function. Separating the bindings permits
[SQLite lowering](data/2026-12-16-continuation/lst2-trace.log.gz) to 42
statements. The [tests](data/2026-12-16-continuation/lst2-tests.log.gz),
[workflow checks](data/2026-12-16-continuation/lst2-ci.log.gz) and
[45 grammar checks](data/2026-12-16-continuation/lst2-replay.jsonl.gz)
pass. [JavaScript](data/2026-12-16-continuation/lst2-audit.jsonl.gz)
checked all 123 profiles, the binaries and 75 recovered executions.
The five `lst2-native-<page>.log.gz` files in the same directory record
eight native profiles per task. The [inventory](data/2026-12-16-continuation/lst2-inventory.log.gz)
still requires 1,644 contracts and full hosted checks.

## 22:08–22:11 UTC counting primes

The initial 13996 [trace](data/2026-12-16-continuation/pt1-trace.log.gz)
identified the statement at which the reference ran out of control
transitions. Inlining the loop and testing candidates coprime to six
addresses that failure. Even after substituting temporary divisors and
remainders into the next SQLite assignment, the independent program
[still used](data/2026-12-16-continuation/pt3-measure.log.gz) 644,501
transitions for 2,079,991 rows. The [measurement tool](../../../experiments/issue-57-session/measure-integer-rows.mjs)
checks the printed result while counting guard, jump and print rows.
Screening the first eight fixed divisors outside the inner loop
[reduces the counts](data/2026-12-16-continuation/pt4-measure.log.gz)
to 560,720 transitions and 1,911,607 rows. Both limits are unchanged.

At 5e29f806 both [plans](data/2026-12-16-continuation/pt4-trace.log.gz)
are accepted. The [tests](data/2026-12-16-continuation/pt5-tests.log.gz)
reject stale, repeated or nonadjacent uses of temporary values. The
[JavaScript audit](data/2026-12-16-continuation/pt4-audit.jsonl.gz),
[grammar checks](data/2026-12-16-continuation/pt4-replay.jsonl.gz)
and [eight native probes](data/2026-12-16-continuation/pt4-native-13996.log.gz)
pass. [1,643 tasks remain](data/2026-12-16-continuation/pt4-inventory.log.gz).
The [cancelled run at 513cc6f1](data/2026-12-16-continuation/ci-49913358950.log.gz)
uses the available job logs from the Actions archive. The inventory
job was preserved separately before cancellation.

## 22:06–22:14 UTC PHP parser comparison

The released PHP Tree-sitter parser disagreed with PHP lint on eight
cases. The [comparison](bulk-grammar-conversion.md#php-comparison-with-the-released-parser)
links the two new reports and one existing report. Each new report
includes a minimal parser call, the expected behavior, verified workarounds
and suggested code changes.

## 22:15 UTC Magic constant

At 1aabdc57, two bounded searches compute the smallest orders for all
twenty powers of ten. The statement counts from order 3 and labels its
1,000th term order 1003. We use its explicit order. The
[focused test](data/2026-12-16-continuation/mg1-tests.log.gz) compares
both implementations with exact integer boundary checks.
[JavaScript](data/2026-12-16-continuation/mg1-audit.jsonl.gz) recovered
all profiles and the two binaries. [Nine grammar checks](data/2026-12-16-continuation/mg2-replay.jsonl.gz),
[eight native profiles](data/2026-12-16-continuation/mg1-native-13974.log.gz)
and [VB and Zig](data/2026-12-16-continuation/mg2-probe-13974.log.gz) passed.
The hosted inventory failed with 1,644 missing contracts at 24c267d4
(job 153846030338, line 242) and 1,643 at ca9339d3 (job 153848824983,
line 240). The [local inventory](data/2026-12-16-continuation/mg2-inventory.log.gz)
now reports 1,642 missing contracts.

## 22:19–22:38 UTC JVM assembly

At 3c2c7493 the [inventory](data/2026-12-16-continuation/job-153853530678.log.gz)
failed on 1,642 tasks at line 241. The [format check](data/2026-12-16-continuation/job-153854802860.log.gz)
at lines 333–335 flagged the missing paragraph break before the plan
checklist. Commit 4db84562 restored the break. The [aggregate](data/2026-12-16-continuation/job-153855952447.log.gz)
reports both failures at line 289. The earlier [hosted run](data/2026-12-16-continuation/job-153854341015.log.gz)
at 6e44081e also reported the Bun failure at line 270.

Commits d3193582 and 20d54924 address [Jasmin scanner and writer
disagreements](bulk-grammar-conversion.md#jasmin-assembly-and-reserved-words).
The [catalog](data/2026-12-16-continuation/jvm10-catalog-report.json.gz)
has 35 conversions and 12 incomplete sources. The
[grammar tests](data/2026-12-16-continuation/jvm10-tests.log.gz)
and [focused rerun](data/2026-12-16-continuation/jvm11-cup-test.log.gz)
exercise the scanner and substitutions offline.

## 22:39–22:41 UTC list operations

The [five programs](../../../examples/rosetta/integer-search/lists.mjs)
at 137fbdc9 compare distinct row counts, block and single rotations,
row and column traversal, and membership by scanning or by bits. Both
sets of sources retain the duplicates, zero and negative values. The
first generator pass [rejected](data/2026-12-16-continuation/lst1-build.log.gz)
an unsupported comparison. Using a strict integer bound preserves
the same input domain.

[Regeneration](data/2026-12-16-continuation/lst2-build.log.gz)
and [focused tests](data/2026-12-16-continuation/lst2-tests.log.gz)
check the sources and expected numbers. All 50 [syntax replays](data/2026-12-16-continuation/lst2-replay.jsonl.gz)
and the [JavaScript audit](data/2026-12-16-continuation/lst2-audit.jsonl.gz)
passed, including 83 recovered executions. Run
`bun scripts/check-rosetta.mjs probe PAGE javascript,python,c,ruby,wat,arm64,llvm,sql`
for each of [13431](data/2026-12-16-continuation/lst2-native-13431.log.gz),
[13446](data/2026-12-16-continuation/lst2-native-13446.log.gz),
[13447](data/2026-12-16-continuation/lst2-native-13447.log.gz),
[13485](data/2026-12-16-continuation/lst2-native-13485.log.gz)
and [13948](data/2026-12-16-continuation/lst2-native-13948.log.gz).
The [SQLite trace](data/2026-12-16-continuation/lst2-trace.log.gz)
checks control flow separately.

At 20d54924 the [PR run](data/2026-12-16-continuation/ci-49922285923.log.gz)
reported 1,642 missing contracts at line 240 and failed the aggregate
at line 12,715. The hosted [inventory job](data/2026-12-16-continuation/job-153863764951.log.gz)
agrees at line 231. After these additions the [local inventory](data/2026-12-16-continuation/lst2-inventory.log.gz)
reports 156 fixture sets and 1,637 gaps.

## 22:41–22:48 UTC GameMaker grammar

Commit b187c4cc adds [GameMaker syntax and independent comparisons](bulk-grammar-conversion.md#gamemaker-functions-arrays-and-interpolation).
The [catalog](data/2026-12-16-continuation/gml6-catalog-report.json.gz)
reports 36 converted sources, 11 incomplete and no import failures.
The [four grammar suites](data/2026-12-16-continuation/gml6-tests.log.gz)
passed 56 tests. The [focused test](data/2026-12-16-continuation/gml7-peg-test.log.gz)
rechecks the pinned grammar after extracting the common parser-generator
dispatch. The [earlier hosted Rust suite](data/2026-12-16-continuation/job-153864459430.log.gz)
passed at 20d54924 in 389 seconds (line 12,296). It predates the list
and GameMaker commits. At eea190b6 the [inventory](data/2026-12-16-continuation/job-153867777960.log.gz)
confirms 1,637 gaps at line 240.

[Continue with Fortran and sorting](december-16-late.md).
