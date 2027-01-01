# SQLite stream translation

The aggregate log for [run 53142379525](https://github.com/link-foundation/universal-translator/actions/runs/53142379525)
contains all 64 Rosetta shard labels. Grouping SQL target diagnostics by
page, reason and translator engine gives 582 distinct reports for 291 pages.
Both engines reported the same reason for each page. These counts describe
the original run. They do not measure the remaining failures after this PR.

| Reason | Pages |
| --- | ---: |
| non-query-program | 251 |
| array-growth | 14 |
| file-lines | 14 |
| file-bytes | 5 |
| file-io | 3 |
| filesystem | 2 |
| file-append | 1 |
| function-value | 1 |

Five pages in the largest group exercise interactive streams. A recursive
SQLite query advances one statement at a time, so a random draw needs its
own transition to preserve the order of reads and draws. Snake and ladder
(11500) also needs a proof that automatic turns end when input runs out.
Magic 8-ball (11933) indexes a text array with a bounded draw. The planner
tracks integer ranges through branches and loop iterations to check indices.

Guess the number (6102), its feedback variant (6114) and Read a file line
by line (6833) use character readers. The planner gives each eager helper
call fresh local columns, preserves early returns and checks whether the
outer loop can continue at end of input. It follows both branches of an
unknown condition and declines a loop if the proof runs out of steps.

## Reproduction

From the repository root, supply the aggregate log path as the first
argument to the diagnostic counter. The [compressed evidence](sql.log.gz)
includes the resulting page list, focused test output and SQLite replay
counts.

```sh
python3 experiments/issue-104/sql-gaps.py "$LOG"
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-scanner.test.js js/tests/sqlite-turns.test.js js/tests/rosetta-sql-stream.test.js js/tests/rosetta-sql-lines.test.js js/tests/quarter-square.test.js js/tests/sqlite-file-search.test.js
bun --smol experiments/issue-104/sql-replay.mjs
```

All 22 focused JavaScript tests passed. The replay used the JavaScript
engine to translate 11 inputs to SQL and check JavaScript readback.
It covered JavaScript, Python, Go and Rust sources for 11500 and 11933,
and JavaScript sources for 6102, 6114 and 6833. Python's SQLite executed
37 fixture runs with substitute functions for input, output, text operations
and controlled draws. Each run checked exact output and draw consumption.
These local checks leave the Rust translator and native SQLite extension
to separate verification.
