# Counting and printing calendars

Three independent source sets exercise integer output procedures. The
[JavaScript engine replay](evidence/cal-probe.log.gz) covers 131 independent
sources per page (lines 1, 142 and 283), translation back to JavaScript and
36 directed comparisons among JavaScript, Python, Rust and Go (426–437).
This establishes a subset of UT-57.1. Running the produced programs on all
target runtimes and checking both translation engines are separate tests.

| Task | Observable result | Independent check |
| --- | --- | --- |
| [Integer sequence](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Integer-sequence/00-TASK.txt) | The finite byte fixture prints 1 through 255. The [streaming example](../../../../../../examples/rosetta/integer-sequence.mjs) offers the safe Number range and a BigInt iterator without a preset bound. | Test widths 1, 3, 8 and 9. Sample both iterators beyond the byte boundary. |
| [Calendar](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Calendar/00-TASK.txt) | A 1969 calendar fits an 80 by 43 terminal. Each of the four bands contains three months, at most 72 columns wide. | Carry the weekday forward in JavaScript. Compute month offsets from March in Python. Compare each cell to the standard calendar library. |
| [Calendar for REAL programmers](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Calendar---for-REAL-programmers/00-TASK.txt) | Six months per band on a 132-column printer. The [Fortran program](../../../../../../examples/rosetta/calendar.f90) contains no lowercase letters. | Enforce uppercase, compile with bounds checks and compare every row including trailing spaces. |

Both calendars use the proleptic Gregorian rules, Sunday first, a four-digit
year and an art placeholder. The portable text fixtures encode characters
as integers with 1114112 between rows. The [native comparison](evidence/cal-native-3.log.gz)
checks the C and SQLite fixtures, plus JavaScript, Python and Fortran for
years 1, 1583, 1900, 1969, 2000, 2024, 2100 and 9999. These distinguish the
century rule from divisibility by four. The [fixture regeneration](evidence/calendar-final.log.gz)
also checks the supplemental input digests.

## SQLite calls

The [initial replay](evidence/cal-probe-before.log.gz) failed JavaScript
to SQL at lines 12, 154 and 296. The [smaller regression](evidence/procedures-before.log.gz)
reached the non-query rejection at line 11. The planner understood the
loops but could not reach them inside a procedure that only printed values.
Both implementations now specialize a single output procedure at up to
16 calls with safe integer literal arguments. Each call has private names.
The planner checks the expanded sequence together so the budget, overflow,
division and termination checks still apply across calls.

Adding the placeholder initially exceeded the recursive query limit
([line 21](evidence/cal-placeholder-before.log.gz)). The calendar reuses
two temporary columns and fits the original limit. The [focused tests](evidence/procedures-after.log.gz)
cover positive and rejected calls. The [SQLite replay](evidence/procedure-all.log.gz)
checks SQL generation, readback and stdout on all three pages.

```sh
bun --smol experiments/issue-57-session/build-integer-search.mjs --check 7198 7210 6688
python3 experiments/issue-104/check-calendar.py
bun --smol test js/tests/sqlite-nested-calls.test.js
cargo test -j 1 --test sqlite_nested_calls
bun --smol experiments/issue-104/probe-modular.mjs 6688 7198 7210
```
