# December 21 execution and CI investigation

## Inventory and job size

[Draft 50694631818](data/2026-12-21/draft-50694631818.log.gz) reported 1,161 incomplete contracts across 123 textual profiles at lines 485–487 before cancellation. In [run 50697283892](data/2026-12-21/pipeline-50697283892.log.gz), commit a4d0fd24 reduced the gap to 1,160 at line 778. At 00:08 UTC, line 19165 reported 61 tasks in group 1. This was the only failure among 5,146 tests. Line 21109 reports both the test and inventory failures.

Nine jobs could hold 540 tasks at 60 per job. Each additional noninteger page takes native compiler time in the two engines, including the return translations. The [local failure](data/2026-12-21/batch94-shard-before.log.gz) on the next five pages reproduced the same error. With 549 pages the new matrix assigns [45 or 46 pages to each of twelve jobs](data/2026-12-21/batch94-shard-count.log.gz). It retains the 1,380 second command budget and the 60 task safety check. Compare the flattened job assignments against the complete noninteger list for duplicates and omissions. Check the [assignment](data/2026-12-21/batch94-shard-after.log.gz) and [workflow tests](data/2026-12-21/batch94-shard-tests.log.gz) after any matrix change. Hosted durations remain to be measured.

## Reproducing the path, scope and overflow failures

1. On the parent of e9e7ab25 run the fixture path test from that commit with `bun test js/tests/io.test.js -t 'spaces inside'`. [Page 4709 failed at line 12](data/2026-12-21/batch94-idx-unit.log.gz) before launching a program. The path validator rejected the file named `first text`. Permit internal spaces within a component. Reject surrounding whitespace, empty components, separators within names and parent traversal. [All 25 I/O tests](data/2026-12-21/batch94-path-test.log.gz) passed.
2. On the parent of b227cf68 run its new test with `bun test js/tests/lexical-counters.test.js -t 'expires a Go'`. A Go branch introduces `k` with `:=`. A later `for k := 1` uses an update of two and lowers to a while loop. Both declaration passes dropped inferred bindings at block exit but retained explicit declarations. The [first translation](data/2026-12-21/batch94-scope-before.log.gz) writes to an expired variable. The [native run](data/2026-12-21/batch94-blum-native.log.gz) reports an ontology mismatch at line 7 and Rust E0425 at line 9. Both engines now remove newly introduced block locals while preserving earlier reads, outer bindings and function-scoped names. [14 JavaScript tests](data/2026-12-21/batch94-scope-test.log.gz) passed. The corresponding Rust test is in `rust/tests/lexical_counters.rs`.
3. Separately, removing the i64 annotation from the independent Rust count on page 18669 reproduces the multiplication overflow at lines 3–4 of the same native log. The frequency times 100,000 exceeds the inferred i32 range. The integer calculation now uses i64. An [independent smallest-factor sieve](data/2026-12-21/batch94-oracle.log.gz) checks the first 50 values, the 26,828th, four six-digit ranks and final digit frequencies. The 400,000th term is 8,802,377.

## Direct translation and execution

| Page  | Behavior and input conventions                                                                                                                                            | Native sources and directions                            | Additional targets                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| 7373  | Both games, all ordered weapon pairs, repeated guesses, invalid choices and EOF. Sample earlier choices with one initial ticket per weapon and reject out-of-range draws. | [17 checks](data/2026-12-21/batch94-rps-native.log.gz)   | [7 targets](data/2026-12-21/batch94-rps-more.log.gz)   |
| 4709  | Construct postings once for file arguments. Intersect successive search terms, including duplicates.                                                                      | [17 checks](data/2026-12-21/batch94-idx2-native.log.gz)  | [7 targets](data/2026-12-21/batch94-idx2-more.log.gz)  |
| 10591 | Execute a self-modifying greeting and byte echo. Check EOF independently of 0, 128 and 255.                                                                               | [17 checks](data/2026-12-21/batch94-sub-native.log.gz)   | [7 targets](data/2026-12-21/batch94-sub-more.log.gz)   |
| 7993  | Create and append tab-separated books using single-line fields without tabs. Order by date and break ties by insertion order. Query each category.                        | [17 checks](data/2026-12-21/batch94-rows2-native.log.gz) | [7 targets](data/2026-12-21/batch94-rows2-more.log.gz) |
| 18669 | Enumerate distinct prime pairs congruent to three modulo four. Compute percentages to three decimal places.                                                               | [17 checks](data/2026-12-21/batch94-blum2-native.log.gz) | [7 targets](data/2026-12-21/batch94-blum2-more.log.gz) |

```sh
bun experiments/issue-57-session/build-priority.mjs --check 7373 4709 10591 7993 18669
node --max-old-space-size=64 experiments/issue-57-session/blum-integers.mjs --check
bun experiments/issue-57-session/priority-probes.mjs - 7373 4709 10591 7993 18669
for page in 7373 4709 10591 7993 18669; do
  bun experiments/issue-57-session/probe-rosetta-targets.mjs "$page" c,cpp,java,perl,ruby,php,typescript
done
```

These results cover the JavaScript engine. The Rust engine and ES5 runtime require hosted checks. The [inventory](data/2026-12-21/batch94-final-inventory.log.gz) shows 1,137 inputs per priority language. Of 1,793 tasks, 633 have all inputs, 504 have partial inputs and 656 have none. The complete native matrix remains blocked. [The requirements and roadmap](december-20.md) still apply.
