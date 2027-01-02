# Ordered text arrays in SQLite

The JavaScript and Rust writers now rank words from closed literal array calls in Unicode scalar order. Rank zero represents the empty string. Comparisons operate on ranks, while printing a selected word decodes its rank. Index checks still use each original array's length. The pass declines unsupported uses of the array parameters.

* 10225 (Compare a list of strings) exercises alternating predicates, empty arrays, and scalar ordering across U+E000 and U+1F34F.
* 13300 (Merge and aggregate datasets) selects the latest date and prints it alongside a rounded aggregate. Floor division now accepts bounded arithmetic expressions and checks the computed divisor.

The independent SQL recipe builds its own ranked rows and loops from the recipe input. The two reviewed inputs have separate supplemental hashes. The translation replay separately writes SQL from JavaScript, checks SQL readback and compares SQLite stdout against each expected result.

## Targeted verification

Both probes, both independent recipes and both translation replays passed. The focused JavaScript suite passed all eight tests, including mutations for out-of-range reads and a computed zero divisor. ESLint passed. The paired Rust tests were added but have not been run in this batch.

```sh
UT_TRANSLATION_ONLY=1 bun --smol test js/tests/sqlite-lifetimes.test.js
bun --smol experiments/issue-104/sql-translation.mjs 10225 13300
bun --smol experiments/issue-89/sql-recipes.mjs 10225 13300
UT_TRANSLATION_ONLY=1 bun --smol scripts/check-rosetta.mjs probe-text 10225 sql
UT_TRANSLATION_ONLY=1 bun --smol scripts/check-rosetta.mjs probe-text 13300 sql
node_modules/.bin/eslint examples/rosetta/priority/recipe-sql-{order,literals,compact}.mjs js/tests/sqlite-lifetimes.test.js js/src/meta/sqlite-{array-inputs,word-order}.js
```
