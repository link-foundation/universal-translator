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

The [focused test](../../../../../../js/tests/rosetta-originals.test.js) reads
the first published block per selected language directly from each of three
[archived wiki revisions](../../../../../../docs/case-studies/issue-57/data/2026-12-07-continuation/).
It checks page identity and revision against the task catalog and each
uncompressed page against its digest in the
[pinned source catalog](../../../../../../docs/case-studies/issue-57/data/2026-12-06-continuation/pinned-source-catalog.jsonl.gz).
That supplies 17 blocks. For three more pages the test uses four source
digests from the [published directions archive](../../../../../../docs/case-studies/issue-57/data/2026-12-20/published-directions.jsonl.gz).
Each fixture minus its final file newline matches the SHA-256 of a published
block in that language and revision. Both programs for Newline omission
belong to the same page.

The JavaScript engine checks strict translation and semantic read-back in
both directions for 21 blocks across six pages. JavaScript sources go through
Python and the other sources go through JavaScript.

| Page and revision | Original language blocks | Output check |
| --- | --- | --- |
| [Hello world/Text](../../../../../../examples/rosetta/19.json) 420471 | Python | Greeting with a final newline |
| [Hello world/Standard error](../../../../../../examples/rosetta/1623.json) 413243 | Python | Empty stdout, message on stderr |
| [Hello world/Newline omission](../../../../../../examples/rosetta/7485.json) 415862 | Python, JavaScript | Message without a final newline |
| [Loops/Do-while](../../../../../../examples/rosetta/1175.json) 419876 | C, C# | Six lines from 1 to 6 |
| [Loops/Continue](../../../../../../examples/rosetta/1185.json) 418313 | C, C++, C#, D, Go, Groovy, Java, Julia, Kotlin, Nim, Python, R, Rust, Swift | Two lines of five numbers each |
| [Sum digits of an integer](../../../../../../examples/rosetta/8845.json) 420382 | TypeScript | Read-back only. The interpreter cannot resolve `Number.MAX_SAFE_INTEGER`. |

The [bounded interpreter](../../../../../../experiments/issue-57-session/observe-portable-output.mjs)
checks the 16 loop blocks and four Hello world blocks at all three stages
against the exact task fixture stdout and stderr, including line endings.
Existing stdout-only callers still reject writes to stderr. The interpreter applies
the machine writer’s signed rounding helpers before lowering the program.
It never executes wiki text or generated JavaScript. The fixture output
is a separate expectation from any output displayed on the wiki. For
example, the wiki's D output omits the final newline. The test retains
the eight exact matches between Loops/Continue fixture sources and extracted
D, Go, Groovy, Julia, Kotlin, Nim, R and Swift blocks.

These checks lack paired native observations against the Issue 16 baseline.
They leave the historical count at 39. Later JavaScript-only published-source
audits, independent implementations and source indexes also cannot establish
new paired behavioral results.

Run the bounded checks offline from the repository root with
`node --test js/tests/rosetta-originals.test.js`. To extend the count, retain
the original revision and solution identity, document the baseline failure,
and compare both engines' round trips with the original program's behavior
under the same inputs for each additional page.
