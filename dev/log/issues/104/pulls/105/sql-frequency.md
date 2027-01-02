# Frequency table loops in SQLite

Page 18628 (Inventory sequence) stops on a count loaded from a mutable
array. Both engines now accept this feedback when the loop always reads
the cursor from the same table and index variable. Each table write
must increment the same bucket it reads by one. The bucket can be the
cursor or zero, since reconstructing the independent query repeats the
lookup and folds the zero branch. The existing simulation still checks
every executed index, arithmetic operation and transition.

## Copy budget

The large input reaches 1000 after 24,256 iterations. It needs all the
buckets through index 999. Sampling the translated flow at row 210,000
showed 458,176,562 cumulative vector bytes, past the original 368,640,000
allowance. The table itself fits in 4 KiB. For plans whose combined
vector payload stays within 4 KiB on every row, the cumulative allowance
is now 512 MiB. Crossing 4 KiB restores the previous limit for the entire
run. The 20,000-row grace period and all other limits are unchanged.
Tests cover excessive copying on both sides of that boundary.

## Verification

The ten lifetime tests and two selected action tests passed. The probe
and JavaScript translation replay passed, including SQL readback and
SQLite stdout. The existing independent SQL recipe also matched on
SQLite and its translated JavaScript. Peak RSS measured per command
with Python resource.getrusage was at most 277,636 KiB. ESLint passed.
The Rust changes and equivalent tests were formatted only.

```sh
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-lifetimes.test.js
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-actions.test.js -t 'budgets recursive SQLite rows|bounded stack pop'
UT_TRANSLATION_ONLY=1 bun --smol scripts/check-rosetta.mjs probe-text 18628 sql
UT_TRANSLATION_ONLY=1 bun --smol experiments/issue-104/sql-translation.mjs 18628
bun --smol experiments/issue-89/sql-recipes.mjs 18628
node_modules/.bin/eslint js/src/meta/sqlite-{flow,cursors}.js js/tests/sqlite-lifetimes.test.js experiments/issue-104/sql-translation.mjs
```
