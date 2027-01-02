# SQLite guards and permutation cases

## Array bounds

The [first diagnostic](evidence/lower-diagnose.log.gz) at lines 10 and 31
shows an out-of-bounds index on pages 12290 and 9987. The queen placement
loop tests the number of remaining queens before using it as an index.
The powers search checks the cursor before looking one element back.
Both planners tried to resolve both operands of a compound predicate
before checking its result. At the end of the array the source skips that
read. Translating to a plain SQL conjunction would still allow eager
evaluation.

Reproduce with the scan in
[the JavaScript tests](../../../../../../js/tests/sqlite-lifetimes.test.js)
or the [Rust counterpart](../../../../../../rust/tests/sqlite_lifetimes.rs).
The first false condition leaves the index at zero. Reading the previous
entry then would require a negative index. The disjunction after the loop
skips the same read.

```sh
bun --smol test js/tests/sqlite-lifetimes.test.js -t 'short-circuit|older safe'
cargo test -j 1 --test sqlite_lifetimes sqlite_skips_only_unreachable_indexed_guard_operands
node experiments/issue-99/sql-rejections.mjs 12290 9987 8935
```

The [original failure](evidence/sql-guards-before.log.gz) is on line 33.
Both planners now use SQLite's conditional `iif` for vector operands on
the right. For conjunction a false left operand selects zero. For
disjunction a true left operand selects one. During readback only the
corresponding conditional forms permit skipping the right operand.
Ordinary AND and OR still require both sides to be valid. The
[native regression](evidence/guards-native.log.gz) checks the output
5, 3, 0, nested alternatives, unsafe mutations and a valid older
conjunction. The [four focused suites](evidence/guards-checks.log.gz)
passed 147 tests with native execution disabled. The paired Rust test
still needs a hosted run.

The [second diagnostic](evidence/guards-post.log.gz) shows that both
programs reached later limits. The accumulated size of copied vectors
exceeds the budget on page 12290. Page 9987 allocates more than 1,024
elements. Neither is a successful full translation. A representation
that shares unchanged data between recursive rows needs independently
bounded lookup and update costs before replacing the current checks.

## Permutations

The [cycle task](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Cycles-of-a-permutation/00-TASK.txt)
and [factorial indexing task](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Factorial-base-numbers-indexing-permutations-of-a-collection/00-TASK.txt)
supply the worked examples and inputs. The catalog pins the revisions
separately. The [examples and output](../../../../../../examples/rosetta/integer-search/permutations.md)
distinguish the full JavaScript demonstrations from the portable numeric
contracts. The [five tests](evidence/perm-native.log.gz) cover the weekly
cycle, inversion parity, all 24 four-element permutations, three full
decks and enumeration of 39,916,800 leaves.

```sh
node --test js/tests/rosetta-permutations.test.js
bun --smol experiments/issue-104/probe-modular.mjs 12168 14235
bun --smol test js/tests/rosetta-integer-search.test.js -t '12168|14235|schedules every|leaves room'
```

The [probe](evidence/perm-probe.log.gz) verifies 131 independent inputs
per page at lines 1 and 142 and twelve directed comparisons on lines
285–296. The [scheduling and regeneration tests](evidence/perm-checks.log.gz)
passed. The [local inventory](evidence/perm-inventory.log.gz) at
`50d62d5ae` failed with 521 missing and 277 partial contracts. The 996
complete input sets still require separate translation and native checks.
