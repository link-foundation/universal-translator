# Counting original Rosetta Code tasks for UT-16.18

The [Issue 16 native evidence](../../../../../../docs/case-studies/issue-16/ROSETTA-CODE.md#verified-rosetta-tasks-beyond-the-baseline)
supports **39 distinct tasks** beyond the historical baseline. More than 100
requires at least 101. The evidence reviewed leaves 62 more to document.

The [focused test](../../../../../../js/tests/rosetta-originals.test.js)
compares the JavaScript and Rust summaries in five archived logs, including
revision, source identifier, route and recorded observations where available.
The two single-task logs get their missing labels from the case study.
The independent Rust printing regression is excluded. The 42 paired results
cover 40 source identifiers because String interpolation (included) has three
routes. Copy stdin to stdout has two sources. Mapping titles to
[catalog page IDs](../../../../../../docs/case-studies/issue-57/data/task-catalog.jsonl)
therefore gives 39 tasks. The catalog supplies identity only. The observations
apply to the recorded revisions and have not been rerun.

## Checking published source

I compared the task fixtures for pages 1175, 1185 and 8845 with their
[archived wiki revisions](../../../../../../docs/case-studies/issue-57/data/2026-12-07-continuation/).
Only page 1185, [Loops/Continue](../../../../../../examples/rosetta/1185.json),
matched published solutions after the repository's standard wiki extraction.
The test requires exact matches to the extracted text in D, Go, Groovy, Julia,
Kotlin, Nim, R and Swift. It checks strict translation and semantic read-back
through JavaScript in both directions without executing the wiki programs.

These eight matches represent one task. The [Issue 57 study](../../../../../../docs/case-studies/issue-57/README.md)
reports native results for loop control, but I found no matching comparison
to the Issue 16 baseline for this task. I did not add it to the 39. The
later JavaScript-only published-source audit, independent task implementations
and source indexes also cannot establish new paired behavioral results.

Run the bounded checks offline from the repository root with
`node --test js/tests/rosetta-originals.test.js`. To extend the count, retain
the original revision and solution identity, document the baseline failure,
and compare both engines' round trips with the original program's behavior
under the same inputs for each additional page.
