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

## Independent programs and translation are separate checks

[Four native checks](sql-lifetimes.log.gz) covered 2502, 9242, 13005
and 19517. Three gained independent SQL inputs. The fourth already had
an input and shares its 81 labels with page 9242. The original diagnostics
identify a scratch vector treated as loop feedback and two recursive text
storage overflows. The fixture generator now infers the width of a copied
entry field, materializes a large immutable table around its sole lookup
and clears output between iterations only when the next initialization
precedes every use. Both readers distinguish loop-local scratch storage
from persistent feedback. Transition, storage and width limits still apply.

Run these checks from the repository root.

```sh
bun experiments/issue-89/priority-inputs.mjs sql 2502 9242 13005 19517
for id in 2502 9242 13005 19517; do
  UT_TRANSLATION_ONLY=1 bun scripts/check-rosetta.mjs probe-text "$id" sql
done
node --test --test-concurrency=1 js/tests/{rosetta-sql-lifetimes,rosetta-sql-widths,sqlite-lifetimes,rosetta-translation-only}.test.js
```

The independent programs passed native execution and JavaScript readback.
Initially the separate JavaScript-to-SQL probes rejected the first three
reference programs. The 19517 reference passed. A new reader fixture cannot
retire a writer refusal. Both PRs and main treat every refusal as an error.

The [follow-up replay](sql-translation.md) verified translation and SQLite
execution for those three reference programs. The initial draft compared
writer failures against a list of known refusals on PRs. The review identified
that its successful comparison could be mistaken for complete coverage.
The list and the exception have been removed.
