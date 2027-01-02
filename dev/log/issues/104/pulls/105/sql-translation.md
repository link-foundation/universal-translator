# Writing the reference programs as SQL

The JavaScript and Rust writers now use the existing SQLite flow planner
for three reference programs whose independent SQL inputs already passed.
The SQL query still performs the calculations for every call.

| Page | What changed |
| --- | --- |
| 2502 | A declaration can receive a fresh vector from a helper that takes an integer. Each call copies its argument once and renames the helper's locals. Nested calls execute inside the original loop or branch. |
| 9242 | Repeated calls with the same read-only text table can load up to 100 words at first use inside the call. The loop releases the table and mutable text buffers after output. This keeps the 81 labels out of the recursive rows that shuffle and search the deck. |
| 13005 | The writer can substitute a pure integer expression inside a function that returns text. The original guard still controls when the expression is evaluated. |

The flow planner checks intermediate arithmetic, indices, recursive storage
and transition counts as before. The vector expansion allows at most eight
call sites. Page 2501 has the same helper structure as 2502 but runs a
million trials, beyond the transition budget.

## Verification

Run from the repository root with Bun and the SQLite CLI.

```sh
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-{lifetimes,array-inputs,nested-calls,text-calls}.test.js
UT_TRANSLATION_ONLY=1 bun --smol experiments/issue-104/sql-translation.mjs
for id in 2502 9242 13005; do
  UT_TRANSLATION_ONLY=1 bun --smol scripts/check-rosetta.mjs probe-text "$id" sql
done
```

All 74 focused JavaScript tests passed. The probes passed on all three reference programs. The replay
checks SQL readback into JavaScript, executes the translated SQL in a fresh
in-memory SQLite database and compares all stdout with the fixture.
All three executions matched. Rust has matching lifetime tests, which
were formatted but not compiled or executed in this check.

## Graph batches

Page 21051 uses six graphs including a final empty graph. Each writer now
uses the full supported JSON array arity for integer chunks. This reduces the
number of columns and branches without changing the state budget. The
independent recipe retries exhausted plans with shared read-only input
slices and fresh work arrays that also represent a zero length correctly.
Writable arguments keep separate slices.

The focused JavaScript tests plus `js/tests/rosetta-sql-lifetimes.test.js`
passed 77/77. The native replay above also covers 21051. Both that replay
and `bun --smol experiments/issue-89/priority-inputs.mjs sql 21051` matched
the fixture. The translation-only probe passed for 21051. The Rust test
remains unexecuted in this check.

## Multiple word traversals

Page 10508 scans the same word list twice. The writers now share its
immutable character data, positions and divisors across passes. Each pass
retains its own buffer, cursor and bounds. The independent SQL recipe keeps
a text argument as a text column when its only use is appending to a string.
It uses up to 100 elements per JSON array in the final compact retry.

The 23 SQLite text-call tests passed on JavaScript. The native replay
matched 10508 stdout. Both 10508 and 21051 passed the translation-only
probes and `bun --smol experiments/issue-89/sql-recipes.mjs 10508 21051`
on JavaScript and SQLite. The paired Rust test was formatted only.
