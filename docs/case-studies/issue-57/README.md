# Issue 57 · Rosetta Code conformance

## December 21 language coverage

The [native checks and CI investigation](december-21.md) reproduce
a scope error, an integer overflow and a fixture path failure. They
explain the new job sizes and report five additional program comparisons.

## December 20 language coverage

The [file and text report](december-20-files.md) traces a Go local assignment
through both import readers and checks five more four-language tasks.

The [argument and dictionary report](december-20-words.md) covers page 403,
the five native writer failures and the dictionary source.

The [array and numeric regression report](december-20-arrays.md) covers
1,014 four-language inputs, WebAssembly growth and the open module gaps.

The [requirements, investigation and verification plan](december-20.md)
separate reader progress on 8,665 published examples from native execution
of reviewed contracts. They trace the new direct translation matrix, the
two original CI regressions and the outstanding corpus and module gaps.

## December 19 coverage and recovery

The [retrospective and plan](december-19.md) links the requirements,
session history, failing CI steps, grammar reproductions and verification
for 32 additional tasks. The inventory reached 235 of 1,793. The
complete native matrix and two-way repository translation remain open.

## December 18 native grammar whitespace

The pinned Tree-sitter importer maps Unicode `White_Space` to separator
categories alone. This dropped six controls, including LF, and broke every
multiline Perl fixture. Extend the shared character table before generating
either a positive or a complemented class. Compare both forms with the
JavaScript Unicode property on tabs, line breaks, separators, U+0085,
U+200B, U+FEFF and a letter. The [regression](data/2026-12-18/white-space.log.gz)
fails before the patch and passes after it. Run
`bun test js/tests/grammar-catalog.test.js -t White_Space`.
Applying the patch to the pinned upstream bytes reproduces the local
importer exactly. See [meta-language issue 273](https://github.com/link-foundation/meta-language/issues/273).

The [complete manual log](data/2026-12-18/ci-50204356379.log.gz)
records the earlier ontology failures at lines 18864 and 22089. The
[draft at 15a684a8](data/2026-12-18/ci-50205191777.log.gz) and
[Visual Basic draft](data/2026-12-18/ci-50206003852.log.gz) stopped
after reporting the inventory gap at lines 230 and 237. In the
[Ruby run](data/2026-12-18/ci-50207504243.log.gz), line 2710 flags
a Markdown line break before `190.` in the bulk grammar guide. Keep
that number on the preceding line. Line 230 still shows 1,595 absent.

## December 18 ontology validation

The [earlier hosted checks](data/2026-12-18/ci-50195595488.log.gz)
failed only the inventory at line 124169 and the pipeline at line 273.
The [draft](data/2026-12-18/ci-50202329989.log.gz) and
[manual](data/2026-12-18/ci-50202349349.log.gz) runs at e9694044
reported the guide size at lines 1510 and 767. Splitting the guide
restored that check and let the tests run.

At 2b67ab2b, [Bun](data/2026-12-18/ci-50204224978.log.gz) line 9998
and [Rust](data/2026-12-18/rust-154833581783.log.gz) line 11161
identified a capability used as the target of `means`. The formal
validator accepts nodes, types and operators. Use the nodes for the
re-export and its static text array, then rebuild the embedded ontology.
The [focused regression](data/2026-12-18/aspect.log.gz) includes the
failure and 148 passing tests. Reproduce with
`bun test js/tests/ontology.test.js -t "defines every term"`
and `cargo test -j 1 --lib every_term_is_formally_defined`.
The inventory failure at line 231 is independent.

## December 18 Swift terminal controls

Swift 6.4.3 rejected six independent programs containing literal BEL or
ESC bytes. The writers also copied these bytes directly. Both readers
could read them back, which concealed the invalid native source. The
[diagnostics, regression and probes](data/2026-12-18/swift-controls.log.gz)
show the failing JavaScript test, 59 passing tests after escaping controls,
and seven passing Swift probes. The generator and both writers now use
braced Unicode escapes in both Swift profiles. The native Swift 1 and
hosted Rust checks still require verification.

Run `bun test js/tests/text-operations.test.js -t "Swift terminal"`,
`cargo test -j 1 --test swift_text` and
`bun scripts/check-rosetta.mjs probe 5908 swift`. To reproduce the native
rejection at 522f8ed3, pipe the Swift source from page 5908 into
`swift-frontend -parse -`.

## December 18 digit divisibility and prime sums

[Three searches](../../../examples/rosetta/integer-search/README.md#digit-divisibility-and-prime-sums)
passed the JavaScript audit over all 123 profiles and both binary recoveries
plus six native textual probes. Run
`bun experiments/issue-57-session/audit-contracts.mjs - 11740 13512 18563`.
The [audit and inventory](data/2026-12-18/prime-sums.log.gz) show 198
populated sets and 1,595 missing. The native matrix is still open.

## December 18 guide size

[Run 50201578385](data/2026-12-18/ci-50201578385.log.gz) reported 1,512
lines at line 4404 and identified the Rosetta guide at line 5481. Move
the [search notes](../../../examples/rosetta/integer-search/README.md)
beside the programs and run `bash scripts/check-file-line-limits.sh`.
Line 230 separately reports 1,598 absent contracts.

## December 18 decimal and hexadecimal digit sets

[Page 13667](data/2026-12-18/hex-digits.log.gz) compares all 100,000
inputs with two searches that skip every spelling containing A through F.
The JavaScript search reweights the place values. Python carries at ten
in each hexadecimal position and checks both directions of membership.
All 69 results matched in the JavaScript audit and six native textual
probes. Run `bun test js/tests/rosetta-integer-search.test.js -t "page 13667$"`.

## December 18 four squares

[Page 11548](data/2026-12-18/four-squares.log.gz) compares digit searches
with all permutations for the two distinct sets. For unrestricted digits,
fixing the common sum and middle digit makes the left and right halves
independent. Squaring each count of valid halves and summing gives 2,860.
Run `bun test js/tests/rosetta-integer-search.test.js -t "page 11548$"`.
The JavaScript audit and six native textual probes passed.

## December 18 alternate SQLite branches

The Rust example on page 12044 prints a label for cubes and increments
the count only for other squares. A guard with a single successor after
the true arm could not represent that choice. Emit a forward jump over
the alternate arm and verify the graph again after reconstructing scopes.
The first attempt exposed a fallback that accepted 20,001 mixed rows
after the projection planner rejected them. Both engines now check the
same 20,000 rows and eight million UTF-16 units for mixed results.

[Before and after](data/2026-12-18/sqlite-branches.log.gz) includes the
80 passing JavaScript tests, native SQLite result 12 for the nested
branches and all 123 textual round trips for the published Rust example.
Run the two suites below and
`cargo test -j 1 --test sql_values sqlite_recovers_alternate_branches`.

## December 18 labeled SQLite results

The published Nim example on page 14003 preserved its numeric loop but
SQLite rejected its final interpolated line. The flow planner required
an integer in every output row. Both implementations now validate each
integer independently and pass text as quoted arguments to a fixed format.
Changing the number or type of conversions invalidates the recovered plan.
The regression also tests division by zero inside an interpolation.

Run `bun test js/tests/sqlite-flow.test.js js/tests/sql-values.test.js`
and `cargo test -j 1 --test sql_values sqlite_keeps_loop_output`.
[JavaScript checks and native SQLite output](data/2026-12-18/sqlite-output.log.gz)
include all 123 textual profiles for the Nim example. Page 12044 still
requires an alternate branch and page 13560 uses a strict-mode directive.

## December 18 divisor classification

[Run 50195593066](data/2026-12-18/ci-50195593066.log.gz) reported 1,609
missing contracts at line 498. Bun ran 3,506 tests at line 12521 and
the aggregate identified the inventory at line 12830.
[Page 10466](data/2026-12-18/divisor-sums.log.gz) brings coverage to
190 populated sets and 1,603 absent. A sieve and prime factorization
agree on 15,043 deficient, four perfect and 4,953 abundant integers.

```sh
bun test js/tests/rosetta-integer-search.test.js -t 'page 10466$'
bun experiments/issue-57-session/audit-contracts.mjs - 10466
bun scripts/check-rosetta.mjs probe 10466 javascript,python,c,ruby,wat,sql
```

## December 18 combinations and arrays

[Checks for pages 321, 774, 6224 and 11446](data/2026-12-18/combinations.log.gz)
bring the inventory to 189 populated sets and 1,604 absent. Selection
and insertion sorts cover the integer sort. Two sum compares an inward
scan to a reverse search and an independent map of previously seen
indices. Combinations compare radix enumeration, subset masks and recursive
selection. Empty and impossible cases differ in their counts. The extra
case on page 6224 has 220 multisets and prints only that number.
All 210 static Cargo test fixture references are packaged.

```sh
bun test js/tests/rosetta-integer-search.test.js -t 'page (321|774|6224|11446)$|sorts independent'
bun experiments/issue-57-session/audit-contracts.mjs - 321 774 6224 11446
for page in 321 774 6224 11446
do
  bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,wat,sql
done
```

## December 18 counting coins

[Run 50194658820](data/2026-12-18/ci-50194658820.log.gz) reported 1,610
absent contracts at line 499. Bun ran 3,504 tests before the aggregate
job was canceled. [Page 13343](../../../examples/rosetta/integer-search/wallet.mjs)
now checks all three wallets and both extra requirements. In an early
version, reducing the last coin modulo 16 changed 25 to 9, producing
623 subsets. The dynamic program with original indices found 464.
Read the last coin as a separate integer in both searches. The
[checks](data/2026-12-18/wallet.log.gz) match the pinned ordered and
unordered counts and verify one selection per wallet. Run
`bun test js/tests/rosetta-integer-search.test.js -t 'page 13343$|coin indices'`
and `bun scripts/check-rosetta.mjs probe 13343 javascript,python,c,ruby,wat,sql`.
The inventory reports 185 populated sets and 1,608 absent.

## December 18 unpaired examples

Run `node --max-old-space-size=192 experiments/issue-57-session/published-examples.mjs --unpaired`
against the pinned cache. The [interpreter audit](data/2026-12-18/unpaired.jsonl.gz)
checks each block without an adjacent labeled output. It compares the
original and translated programs through the same bounded interpreter
used for paired examples. Only a nonempty byte match to output on the
same revision qualifies for further round trips. The output digest
joins each candidate to the [draft index](data/2026-12-18/drafts.jsonl.gz).
The [tests](data/2026-12-18/unpaired-tests.log.gz) check page isolation,
different final newlines and the distinction from a direct observation.

Of 21,589 blocks, 102 exceeded size limits, 18,730 failed translation,
230 failed equivalence, 1,897 failed observation and 581 had no matching
output. Of 49 candidates on nine pages, 24 on six pages passed all 123
textual round trips in JavaScript. Four came from page 3157. A matching
factorial cannot establish compile-time evaluation. Six came from page 14052. Even exact output cannot prove shortest program length or absence
of literals. The original task requirements remain mandatory.

## December 18 longest increasing subsequences

[Run 50193490808](data/2026-12-18/ci-50193490808.log.gz) reported 1,610
absent contracts at line 498. The next push canceled the Bun job at
line 11511. GitHub did not return a log for job 154800597395.
The [next contract](../../../examples/rosetta/integer-search/increasing.mjs)
exercises both required lists on page 9691. Reproduce the
[fixture, JavaScript and native checks](data/2026-12-18/increasing.log.gz)
with the following commands. [Additional probes](data/2026-12-18/increasing-extra.log.gz)
passed in Perl, PHP, R, C++ and Java. The inventory now reports 184 populated sets
and 1,609 absent.

```sh
bun experiments/issue-57-session/build-integer-search.mjs --check 9691
bun test js/tests/rosetta-integer-search.test.js -t 'page 9691$'
bun experiments/issue-57-session/audit-contracts.mjs - 9691
bun scripts/check-rosetta.mjs probe 9691 javascript,python,c,ruby,wat,sql
```

## December 18 top-level SQLite calls

The Go example on page 9566 (source digest beginning `5f0d3c6a`) passed
122 textual targets. SQLite rejected the helper that assigns to a
parameter before declaring more locals. The compact recurrence expects
initializers at the beginning, and only loop bodies reached the general
helper expansion. The expansion now starts at the main block, preserves
existing compact recurrences and rejects writes to constant locals.
The JavaScript engine now passes all 123 targets for this example.
A second Go program on the page still fails translation.

Run `bun test js/tests/sqlite-flow.test.js js/tests/sql-values.test.js`
to compare the [reproduction](data/2026-12-18/before-sql.log.gz)
and [78 passing tests](data/2026-12-18/after-sql.log.gz).
Executing the generated query in SQLite returned 45, then 10, preserving
the caller's bound. The Rust regression is
`sqlite_copies_mutated_parameters_for_top_level_calls`.

## December 18 published examples

[Run 50192594354](data/2026-12-18/ci-50192594354.log.gz) failed the inventory
at lines 229–246 with 178 populated sets. The aggregate failed at line 12824. To find more usable examples, the extractor now accepts spaces in
output templates, plain output labels and explicitly typed text blocks.
The number of pages with matching output in multiple languages rose from
687 to 775. The number of paired blocks rose from 17,439 to 19,003, including
one duplicate within a group.

Run `node --max-old-space-size=192 experiments/issue-57-session/published-examples.mjs`
after preparing the pinned cache. The [bounded interpreter audit](data/2026-12-18/published.jsonl.gz)
found 134 oversized blocks, 18,096 translation failures, 144 equivalence
failures, 570 observation failures, 27 output differences and 12 final
newline differences. Of 20 exact output matches, only three survived all
123 textual round trips. These were the Kotlin examples on pages 1172
and 1185 and the R example on page 6077. This measures the JavaScript
engine before extending SQLite helper support. No wiki source was run
natively.

## December 18 numeric contracts

Five more contracts bring the inventory to 183 populated sets and 1,610
absent. The [fixture tests](data/2026-12-18/numeric-tests.log.gz),
[JavaScript audit](data/2026-12-18/numeric-audit.jsonl.gz) and
[native probes](data/2026-12-18/numeric-native.log.gz) cover proper
divisors, Thue–Morse, the Damm checksum, lexicographic sorting and the
tau function. Reproduce the audit with
`bun experiments/issue-57-session/audit-contracts.mjs - 10462 10798 11653 12024 13315`.
The native probes use JavaScript, Python, C, Ruby, WAT and SQLite plus
both binary inputs. The SQL writer rejected the initial multiple helper
calls and branching traversal. A single divisor-count call per iteration
and an explicit next prefix fit the supported SQL control flow. The
full native and two-engine gate remains red.

## December 18 bulk drafts and array contracts

[Run 50191419118](data/2026-12-18/ci-50191419118.log.gz) passed formatting
(line 6239) and displayed the inventory bar (line 12777). Only inventory
failed the aggregate (line 289). After that run, [four array scans](../../../examples/rosetta/integer-search/array-scans.mjs)
brought the populated count to 178 of 1,793. Each program uses a bounded
packed representation. The [fixture tests](data/2026-12-18/array57.log.gz)
and [JavaScript audit](data/2026-12-18/audit57.log.gz) checked both directions,
all textual profiles, recovered binary inputs and expected JavaScript output.
[Native probes](data/2026-12-18/native57.log.gz) covered JavaScript, Python,
C, Ruby, WAT and the binaries. Rust and the full native matrix remain open.

To reproduce the bulk pass, run these commands from the repository root.

```sh
node experiments/issue-57-session/cache-pinned-revisions.mjs
node experiments/issue-57-session/draft-contracts.mjs > .cache/drafts.jsonl
bun test js/tests/rosetta-published.test.js
bun experiments/issue-57-session/audit-contracts.mjs - 148 515 612 748
```

The cache verifies page ID, revision and content digest. The draft generator
groups programs on the same page by exact adjacent labeled output, retaining
alternative programs and grouping unpaired blocks separately with no runs.
The [digest index](data/2026-12-18/drafts.jsonl.gz) contains one row per page.
Only the ignored local cache contains the wiki programs. Treat all downloaded
programs as untrusted. The generator never runs them.

| Evidence from the pinned revisions                      |  Count |
| ------------------------------------------------------- | -----: |
| Pages with a recognized source block                    |  1,784 |
| Pages with an adjacent labeled output                   |  1,651 |
| Pages with the same output in at least two language IDs |    775 |
| Distinct page and output pairs                          | 16,565 |
| Program alternatives across groups                      | 40,548 |
| Alternatives with an adjacent labeled output            | 19,002 |

Matching text can come from different inputs, and a single observation may
omit required behavior. None of these candidates increases the verified
count automatically. [Extraction tests](data/2026-12-18/draft-tests.log.gz)
cover duplicate programs, differing line endings and unpaired blocks.
Pages 1383, 8897, 9290, 10145, 12253, 13870, 14313, 20113 and 22777 had
no recognized inline block in a supported language. These include prose,
external solutions and examples in other languages.

## December 18 inventory and Nim scanner

[Run 50037447869](data/2026-12-18/ci-50037447869.log.gz) at `260711df`
reported 1,619 missing contracts at line 507 and 18 formatting errors at
lines 2721–2745. The aggregate failed at lines 5387–5388. Prettier corrected
the scanner trace and both grammar scripts. Comparing all 14 recovery paths
at `74b41e20` with `f8b3240c` showed identical contents.

The [verbose inventory](data/2026-12-18/inventory.log.gz) lists all 1,793
tasks. Run `ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs inventory` to
reproduce the failure. The CLI and Actions summary count 174 populated
fixture sets, 1,619 absent, zero stale and zero incomplete current sets.
Both engines still need native and recursive equivalence checks.

The [initial Nim test](data/2026-12-18/before-nim.log.gz) stopped at a
missing block comment span. Tracing the remaining examples exposed a
collision between the identifier boundary and the generated `continue`
keyword. Separate names preserve keyword boundaries. The converted grammar
also distinguishes spaced infix operators from command arguments and
separates statements without requiring a final layout token after an
inline suite. [Focused tests](data/2026-12-18/focused-tests.log.gz) cover
these cases and the inventory breakdown. Reproduce with
`bun test js/tests/rosetta-conformance.test.js js/tests/grammar-catalog.test.js -t 'inventory bar|requires current textual fixtures|Nim indentation'`.

[Issue 57](https://github.com/link-foundation/universal-translator/issues/57) requires behavioral and ontology coverage for every Rosetta Code task and every supported language. On December 4, 2026, the wiki listed **1,792 distinct tasks** across its 1,363 programming and 429 draft task pages. The two translator implementations expose **123 target identifiers**, including 11 non-default formal editions. The scope includes controlled natural languages, SQL, machine text targets, and both binary input formats. [Programming tasks](https://rosettacode.org/wiki/Category:Programming_Tasks) · [Draft tasks](https://rosettacode.org/wiki/Category:Draft_Programming_Tasks)

The [December 16 investigation](december-16.md) records the current inventory of **1,793 tasks**. The newest member is Quarter square multiplication. At `890b0559`, 1,758 tasks lack a pinned contract and 14 have partial fixtures. The remaining 21 have complete fixture sets. Full native and recursive verification in both engines is open. [PR 58](https://github.com/link-foundation/universal-translator/pull/58) remains a draft.

## Timeline and archived evidence

The [bulk grammar conversion investigation](bulk-grammar-conversion.md) records
the latest feedback, requirements inventory, 47-source conversion run,
dependency patch, regression evidence and outstanding acceptance criteria.

| Time (UTC)         | Event and evidence                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nov 25, 2026 10:02 | The original coverage analysis read 508,806 of 1,292,095 lines (39.4%) across 1,782 tasks. It selected the first listed solution for each measured language and allowed partial readings. [Issue 8 coverage](../issue-8/data/rosetta-code/README.md) · [PR 9](https://github.com/link-foundation/universal-translator/pull/9)                         |
| Before issue 57    | The acceptance inventory recorded 39 pinned solutions verified in both engines and known gaps in original-source round trips. PR 41 exercised task examples for inherited Unicode text operations. [Issue 16 Rosetta evidence](../issue-16/ROSETTA-CODE.md) · [PR 41](https://github.com/link-foundation/universal-translator/pull/41)                |
| Dec 4 17:35        | PR 51 merged recursive controlled-language grammar work. Its evidence covers grammar composition and selected runtime examples. [PR 51](https://github.com/link-foundation/universal-translator/pull/51)                                                                                                                                              |
| Dec 4 17:37–17:38  | Issue 57 opened with a single-PR merge criterion, followed by draft PR 58. Initial records showed zero issue comments, zero sub-issues and zero PR comments or reviews. [Issue](data/issue.json) · [Issue timeline](data/issue-timeline.json) · [Initial PR](data/initial-pull.json)                                                                  |
| Dec 4 17:38        | The check and security runs for the placeholder SHA passed. They predate the conformance gate. [Checks and release](https://github.com/link-foundation/universal-translator/actions/runs/47389233119) · [Security](https://github.com/link-foundation/universal-translator/actions/runs/47389233629)                                                  |
| Dec 4 17:43        | MediaWiki returned the complete task membership for both categories. The snapshot records the page ID, exact revision and category membership for every entry. [Pinned snapshot](data/task-catalog.jsonl)                                                                                                                                             |
| Dec 4 17:47–17:55  | An authored reproduction of _100 doors_ isolated unbraced JavaScript `for` statements. The previous JavaScript engine failed at the nested `for`. The updated JavaScript engine produced Python that prints the ten expected squares. [Reproduction](../../../experiments/issue-57-100-doors.mjs) · [Local observations](data/local-observations.txt) |

At 18:00 UTC, the first conformance check on `c7f91674` matched all 1,792 upstream tasks, then failed on 1,791 incomplete contracts. [GitHub job](https://github.com/link-foundation/universal-translator/actions/runs/47392794699/job/145250353968) · [Archived job log](data/ci/145250353968.txt.gz)

The next inventory run reported the same gaps. A separate Rust job stopped before rebuilding because the new active requirement ID lacked a dotted suffix. The heading now uses `UT-57.1`, which passes the local validator. [Second inventory log](data/ci/145255391889.txt.gz) · [Requirements error](data/ci/145259310085-requirements.txt.gz)

Node, Bun and Deno in the same run rejected test expectations for the old workflow job count and timeout list. The tests now account for the five-minute inventory job and require the status gate to cover all 19 other jobs. [Workflow assertion failures](data/ci/47394198620-workflow-assertions.txt.gz)

An earlier default-branch run failed during the native job's one-minute `npm ci` step. Its first postinstall downloaded and verified the 198 pinned grammar files, leaving the prepare hook at the timeout boundary. The materializer now uses batches of four. A cold local materialization verified the same pin in 11.34 seconds, and the offline check verified every digest. [Default-branch run](https://github.com/link-foundation/universal-translator/actions/runs/47388705784/job/145238329302) · [Archived failure log](data/ci/47388705784-main-failed.txt.gz)

A later inventory job received HTTP 403 before checking its local contracts. Earlier CI runs and a local check reached the wiki successfully. The job now checks the pinned contracts first and runs the live check even when those contracts are incomplete. An unavailable wiki still fails live verification and produces its own diagnostic. [GitHub job](https://github.com/link-foundation/universal-translator/actions/runs/47399435288/job/145273570311) · [Archived job log](data/ci/145273570311.txt.gz)

At 18:50 UTC, the inventory check on `3960c099` reported 1,790 incomplete contracts and matched all 1,792 live tasks. That check required independent behavior but only one textual source per task. The checker now also requires separately written source fixtures, since a round trip through generated code can miss gaps in a language reader. The stricter local inventory reports 1,792 incomplete contracts. [GitHub job](https://github.com/link-foundation/universal-translator/actions/runs/47401090568/job/145279396047) · [Archived job log](data/ci/145279396047.txt.gz)

At 19:00 UTC, the first Deno shard on `main` reached its 100-second budget. The log shows 1,243 completed tests, including expensive language detection and golden translation checks on that shard. The second shard finished in 50 seconds with 1,257 passing tests and one skip. The first three-way shard took 144.7 seconds locally with two workers. Five shards put language detection and golden translation on different runners and retain the 100-second budget per shard. The first of the five shards completed locally in 81.2 seconds with 442 passing tests and two existing skips. [Default-branch shard 1](https://github.com/link-foundation/universal-translator/actions/runs/47399688433/job/145279961153) · [Default-branch shard 2](https://github.com/link-foundation/universal-translator/actions/runs/47399688433/job/145279960945) · [Archived logs](data/ci)

At 19:18 UTC, the third of the five shards also exceeded 100 seconds locally. In isolation, one controlled-language test spent 65 seconds translating the same source texts into every programming target. The test now reuses the parsed sentences for consecutive translations and copies the syntax tree before inference. The translation assertions and the independent source read-back checks still run. The matrix took 30 seconds in the revised shard. This shard also runs the ontology tests and package install smoke test. It completed in 114 seconds under a 140-second budget with 368 passing tests and one existing skip. [Initial shard timeout](data/ci/local-deno-shard3-timeout.txt.gz) · [Isolated natural-language run](data/ci/local-deno-natural.txt.gz) · [Revised shard](data/ci/local-deno-shard3-verified.txt.gz)

Both inventory jobs at `020244c5` matched all 1,792 upstream tasks (line 233) and exited 1 because all 1,792 contracts were incomplete across the 123 advertised targets (lines 223–224). The Checks and release status gate listed the inventory as its only failed dependency (lines 271–274). [First inventory log](data/ci/145304614721-excerpt.txt.gz) · [Second inventory log](data/ci/145314431985-excerpt.txt.gz) · [Checks and release status log](data/ci/145346910667-excerpt.txt.gz)

The Safari job at the same head measured an empty marker list at line 300 and failed at line 304. Its screenshot already showed the markers because Safari took it after measuring the DOM. The Example app status gate identified `safari-gutter` as its only failure at lines 223–226. The test now polls for Monaco's mapping bars along with the blank gutter geometry before recording its first observation. It still checks that the markers stay within the source lines and that clicks and drags leave the native selection empty. A WebDriver regression reproduces the delayed paint deterministically. Playwright also found 11 visible bars in the same built app, all within the source lines, with no native selection after the gestures. [Safari failure log](data/ci/145306112776-excerpt.txt.gz) · [Example app status log](data/ci/145316208476-excerpt.txt.gz) · [Safari failure capture](data/gutter-failing-safari.png) · [Chromium verification capture](data/gutter-after-chromium.png)

Native WebAssembly and JVM executions of _100 doors_ print the expected squares. The same bytes fail at WebAssembly section 4 (table) and JVM opcode `0xbc` (`newarray`) in the JavaScript engine. The failure reproduces after supplying real binary inputs, so completing the fixture leaves decoder coverage open. [Sources and build commands](../../../examples/rosetta/README.md#100-doors-binary-fixtures) · [Local observations](data/local-observations.txt)

The original conformance verifier compared the two engines' decoded output with the expected observations and did not execute the input bytes as part of the task contract. The native WebAssembly host and JVM now execute the same fixture bytes for each observation. The conformance regression checks that a mismatching native result fails even when both decoders yield the expected output. JVM, WebAssembly and decoder failures have distinct labels in the probe. [Native execution](../../../examples/programs/verify-native.mjs) · [Conformance regression](../../../js/tests/rosetta-conformance.test.js)

After the 0.31.0 release, the fresh-merge test jobs picked up `54c26a25`. The root entry in its lockfile carries `hasInstallScript` for the project's own lifecycle hook. The npm and Deno dependency-policy tests treated that entry as an installed dependency. Node and Bun caught both assertions, as did Deno shard 2. The policy tests now exclude the empty root path and still require decisions for every dependency with an install script, including optional OS packages. [Release commit](https://github.com/link-foundation/universal-translator/commit/54c26a25c2009a360aa7fd67942a2a6578e64e21) · [Archived assertions at lines 1440–1448 and 8183–8201](data/ci/47428995598-failed-excerpt.txt.gz)

Bun's discovery also included the Safari mock regression from `experiments/`, while the general Node and Deno suites only collect `js/tests/`. The discovery policy failed on those three runtimes, including Deno shard 5. Moving the regression out of Bun's automatic discovery fixed the runtime jobs and allowed the hosted Safari job to run it explicitly before checking the real browser. [Archived assertions at lines 4631, 8210 and 9668](data/ci/47428995598-failed-excerpt.txt.gz) · [Passing Safari job](https://github.com/link-foundation/universal-translator/actions/runs/47445469480)

Both inventory jobs at `a9d1614d` reported incomplete contracts at lines 223–224 and a challenge at lines 237–244. The aggregate job listed `test` and `rosetta-inventory` as failed dependencies at lines 9777–9780 of the later run. A pull request now warns and skips live membership verification only when the explicit Cloudflare challenge header accompanies HTTP 403. Local verification still matched all 1,792 tasks. If `main` receives the challenge, ask a Rosetta Code site administrator to allow read-only GitHub Actions runner requests to `/w/api.php` for `list=categorymembers` in both task categories, then rerun the Checks and release workflow. The pinned contract check continues to fail at 1,792 incomplete contracts across 123 target identifiers. [First inventory log](data/ci/47424816114-inventory-excerpt.txt.gz) · [Later run log](data/ci/47428995598-failed-excerpt.txt.gz) · [Cloudflare challenge detection](https://developers.cloudflare.com/cloudflare-challenges/challenge-types/challenge-pages/detect-response/) · [Rosetta Code Village Pump](https://rosettacode.org/wiki/Rosetta_Code:Village_Pump)

All seven hosted runtime jobs passed on `da1fcaaa`, as did the Rust cross-language job and the two native target groups. The inventory job matched all 1,792 live tasks and failed solely on the incomplete contracts. On December 5, PR 64 consolidated hosted runtime checks to Bun and Rust on Linux. The Safari timing regression now runs in the shared test suite, including on hosted Bun. Run it locally with `node --test js/tests/safari-gutter-regression.test.js` or exercise the browser itself on macOS with `bash experiments/issue-16-gutter-safari.sh SITE_DIR CURRENT_BASE`. The Rosetta gate and the focused cross-engine probes now invoke Bun in CI. A complete inventory triggers native task validation even on an ordinary pull request update. [Checks and release](https://github.com/link-foundation/universal-translator/actions/runs/47445469546) · [Linux and Bun CI change](https://github.com/link-foundation/universal-translator/pull/64)

On merged commit `b4cd566a`, hosted Bun reported 2,692 passing tests, two skips for Node-specific pipe behavior and zero failures in 134 seconds. The live inventory matched all 1,792 upstream tasks. The pinned completeness check failed on the incomplete contracts. Pipeline Status listed `rosetta-inventory` as its sole failing dependency. [Hosted Bun](https://github.com/link-foundation/universal-translator/actions/runs/47455731142/job/145479258161) · [Bun test summary](data/ci/145479258161-bun-summary.txt.gz) · [Hosted Pipeline Status](https://github.com/link-foundation/universal-translator/actions/runs/47455731142/job/145480611302) · [Archived failed steps](data/ci/47455731142-failed.txt.gz)

The [archived data](data) includes the three kinds of PR feedback, issue comments, sub-issues, [CI logs](data/ci), and local diagnostics. The updated conversation snapshot captures all 15 comments through auto-restart 5. There were no submitted reviews, inline review comments, issue comments, or sub-issues when it was collected. The task catalog retains stable links to all specifications through `https://rosettacode.org/wiki/Special:PermanentLink/<revision>`. Rosetta Code presents contributed programs and page text under its copyright policy. The conformance fixtures in this repository implement the task statements independently. [PR conversation snapshot](data/pull-conversation.json) · [Rosetta Code copyrights](https://rosettacode.org/wiki/Rosetta_Code:Copyrights)

The 0.31.1 integration run still failed on incomplete contracts. Its aggregate check reported the inventory as the sole failure. PR 62 then merged corrected decimal-integer handling into `main` at `dc21616f`. The two branches conflicted in the generated parity shard and its manifest checksum. Commit `6f0b9d53` regenerated both from the merged JavaScript and Rust sources. `node scripts/build-parity-inventory.mjs --check` verified all 4,196 entries. [Archived 0.31.1 failures](data/ci/47461418143-failed.txt.gz) · [PR 62](https://github.com/link-foundation/universal-translator/pull/62)

A workflow regression test reproduced the native job being skipped in manual `checks` and `instant` runs. Change detection is intentionally skipped on manual dispatch, but the native job required a successful result from change detection. Both manual modes now run the native regressions, and the complete Rosetta matrix still requires a passing inventory. The release jobs continue to require both the inventory and native conformance. [Workflow regression tests](../../../js/tests/workflow-reliability.test.js)

On December 5, both checks on `74469416` reported 1,792 incomplete contracts across 123 target identifiers. Both Pipeline Status jobs listed `rosetta-inventory` as their sole failure. Run `47466800453` verified live membership. Run `47470195412` received a Cloudflare challenge and skipped the live step under the pull request exception. A separate local request matched all 1,792 live tasks. The latest hosted checks run on `main` completed successfully at `dc21616f`. The PR branch now includes the `main` release commit `1e93ca78` (0.31.2). [First run failures](data/ci/47466800453-failed.txt.gz) · [Second run failures](data/ci/47470195412-failed.txt.gz) · [Challenge and status excerpt](data/ci/47470195412-inventory-excerpt.txt.gz) · [Default-branch run](https://github.com/link-foundation/universal-translator/actions/runs/47466183560)

The WebAssembly readers rejected every table section before reading its contents. A native-valid module with a private function table and no instruction that accesses it reproduces the failure. Both readers now validate the declaration and emit the same machine program as for an otherwise identical module without a table. A native-valid `table.size` case confirms that a module using its table still gets an unsupported-opcode diagnostic. At that point the pinned _100 doors_ binary reached section 5 (linear memory). It also needs instructions and host bindings beyond the straight-line `i64` profile. [Binary table format](https://webassembly.github.io/spec/core/binary/types.html#table-types) · [Bun regression](../../../js/tests/wasm-binary.test.js) · [Rust regression](../../../rust/tests/machine_dialects.rs)

Both latest runs on `8633950c` failed the pinned contract inventory. Run `47481020390` shows the incomplete count at line 235, the Cloudflare challenge warning at line 248, and the sole failed dependency at line 9643. Run `47482583042` shows the same incomplete count at line 506, verifies all 1,792 live memberships at line 525, and lists `rosetta-inventory` as the sole failure at line 28893. Rust and cross-language translation and both native regression groups passed in the latter run. The latest `main` commit (`110449b7`, version 0.31.3) was already in the PR branch. [First run archive](data/ci/47481020390-inventory-status.txt.gz) · [Second run archive](data/ci/47482583042-inventory-status.txt.gz) · [Default-branch integration](https://github.com/link-foundation/universal-translator/commit/110449b7)

The _Hello world/Text_ native WebAssembly input exposed a narrower memory reader gap. Both previous readers rejected section 5 before reading data, and they accepted only `i64` function parameters. The updated readers recognize the `(i32, i32)` host print import, apply active data segments in order and validate the statically identified text range before lifting it to the shared print instruction. The executable fixture exercises overlapping segments, and the regression rejects an address that fails in the native host. The Python probe passed in both engines, including native WebAssembly and JVM execution and ontology comparison. The _100 doors_ probe first exposed the unsupported globals section at byte 79. Both readers now validate private integer globals and lift reads of immutable `i64` globals. The module still needs additional function signatures and mutable memory operations. The JVM reader still stops at `newarray`. [WebAssembly instantiation](https://webassembly.github.io/spec/core/exec/modules.html#instantiation) · [Rosetta fixtures](../../../examples/rosetta/README.md#hello-worldtext-binary-fixtures)

The WAT catalog import chose `value`, the first parser production in the
upstream ANTLR grammar. The resulting Links grammar rejected `(module)`.
The catalog now selects `module` explicitly and preserves all 172 rules. The
pinned ANTLR grammar generated with ANTLR 4.13.2 agrees with the Links grammar on
three accepted and three rejected modules. Both engine suites use those
fixtures to exercise Links read, write, and concrete source round-trips. The
catalog still reports 19 converted sources and 28 incomplete, including WAT.
The hosted inventory verified live membership and reported all 1,792 contracts
incomplete on both the WebAssembly and CIL, Lean, and Lua revisions.
[ANTLR lexer commands](https://github.com/antlr/antlr4/blob/4.13.2/doc/lexer-rules.md) ·
[Pinned WAT parser](https://github.com/antlr/grammars-v4/blob/87a918f83e312505db4dd3576a0c1569537ab239/wat/WatParser.g4) ·
[Native regression](../../../experiments/issue-57-session/wat-antlr.mjs) ·
[Evidence](data/2026-12-06-continuation/wat-antlr.log.gz) ·
[WebAssembly inventory](data/ci/47730845236-inventory.txt.gz) ·
[CIL, Lean, and Lua inventory](data/ci/47731846154-inventory.txt.gz)

Current upstream ANTLR rejects valid nested WAT comments and line comments at
EOF. It accepts a missing outer delimiter when the inner comment closes at
EOF. The uncorrected Links lexer also consumes across separate block comments,
accepting a second module inside a comment span. The catalog now lowers these
forms using a recursive `BLOCK_COMMENT` Links rule with explicit delimiter
boundaries. The corrected grammar agrees with WABT 1.0.39 on all six comment
fixtures and preserves the exact source, including comments and delimiter-like
text within strings. The upstream report includes an ANTLR lexical-mode patch
tested on the current upstream revision and the Java target.
[WebAssembly lexical format](https://webassembly.github.io/spec/core/text/lexical.html#comments) ·
[Upstream ANTLR report](https://github.com/antlr/grammars-v4/issues/5279) ·
[Before and after evidence](data/2026-12-06-continuation/wat-comment-lexing.log.gz)

The hosted WAT inventory log confirms all 1,792 live entries on line 253 and
reports 1,792 incomplete contracts across 123 targets on line 240. The Bun job
found two additional failures on lines 1361 and 2668. The generated parity
inventory still had the previous catalog checksum and omitted the three new WAT
files. Regenerating the inventory records the WAT and Go artifacts. Both targeted
synchronization suites pass all 17 tests under Node and Bun.
[Hosted inventory log](data/2026-12-06-continuation/job-146347748662.log.gz) · [Hosted Bun failure excerpts](data/2026-12-06-continuation/job-146351731786-failures.log.gz)

## Root causes and reproductions

[Root-cause analysis and evidence](root-causes.md) records the focused reproductions, fixes and verification for the recovered work, catalog, translators and hosted jobs.

## Requirements, evidence and work remaining

| Requirement                                                                           | Evidence in this PR                                                                                                                                                                                       | Acceptance still open                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cover every task.                                                                     | Capture and verify both categories using the MediaWiki continuation protocol. Require page IDs, revisions and current behavioral contracts.                                                               | Encode complete task contracts, including task-specific edge cases and allowed result variations. Review each against the original specification.                                                                         |
| Cover every supported language in both engines.                                       | Derive the target set from programming, query, machine and natural language APIs, including non-default editions. Require independent source variants and both binary inputs per contract.                | Implement omitted source constructs and corresponding target features. Run the entire matrix with exact native toolchains or verified controlled-language read-back.                                                      |
| Use the recursive ontology to understand programs.                                    | The harness requires strict translation, read-back, ontology equivalence and independent expected observations. The loop regression builds shared loop and statement nodes.                               | Supply typed operations for text, arithmetic, collections, object identity, exceptions, concurrency and host effects. Test independent source variants so writers and readers cannot rely on each other's syntax choices. |
| Keep CI failing until conformance is complete, in this single PR.                     | A missing or stale contract or task inventory drift fails CI. Native conformance is a prerequisite through the native job, and the aggregate status and release jobs require successful prerequisites.    | Full CI and complete behavioral verification at the same head commit.                                                                                                                                                     |
| Archive relevant data, reconstruct the timeline, research and diagnose failures.      | Issue and PR records, pinned wiki revisions, initial CI logs, implementation links, sample observations and this analysis.                                                                                | Extend the evidence with the results of full execution and subsequent review feedback.                                                                                                                                    |
| Add opt-in diagnostics when normal output lacks detail.                               | Inventory reports the first gaps and the overall count. `ROSETTA_VERBOSE=1` lists every task and its missing contract fields. Conformance failures include the task, engine, target and underlying error. | Task-specific runtime diagnostics remain necessary where an external runtime cannot reproduce an expected observation.                                                                                                    |
| Report confirmed upstream issues with a reproduction, workaround and code suggestion. | Parser defects were reproduced in both matching in-tree readers. Existing runner constraints are documented below.                                                                                        | An upstream filing is applicable when a failure reproduces against the relevant dependency independently.                                                                                                                 |
| Apply fixes across all affected implementations and keep the work together.           | JavaScript and Rust share the `100 doors` regression contract. PR 58 holds the investigation, fixes and guard.                                                                                            | Audit the remaining implementations and native editions for every uncovered semantic feature before marking the PR ready.                                                                                                 |

## Options evaluated

- **MediaWiki task catalog.** The category API provides live membership and the revision API identifies exact specifications. A full export remains useful for language samples. The community `RosettaCodeData` archive describes its collection as almost all solutions and documents extraction limitations, so a catalog of both task categories provides the independent denominator. [MediaWiki categorymembers API](https://www.mediawiki.org/wiki/API:Categorymembers) · [MediaWiki revisions API](https://www.mediawiki.org/wiki/API:Revisions) · [RosettaCodeData](https://github.com/acmeism/RosettaCodeData)
- **Complete format parsing.** Expand the existing pinned Meta Language grammar adapters and use Tree-sitter's concrete syntax trees for mature language grammars where appropriate. Separate parser acceptance from ontology lowering. Trees describe syntax, so scope, evaluation order, types and target effects still require explicit semantics and version-specific fixtures. [Meta Language](https://github.com/link-foundation/meta-language) · [Tree-sitter](https://github.com/tree-sitter/tree-sitter)
- **Recursive semantic lowering.** Define reusable typed concepts in the existing ontology. String repetition, for example, needs ordering, integer/count semantics and explicit behavior for invalid counts before sharing a lowering with other languages. Relative Meta Logic can express structural match and rewrite rules, and the existing schema can encode concepts and references. Verify effects through native comparisons before claiming equivalence for any lowering. [Meta Ontology](https://github.com/link-foundation/meta-ontology) · [Relative Meta Logic](https://github.com/link-foundation/relative-meta-logic)
- **Runtime and behavioral verification.** Reuse the repository's native runners and fixture handling for the supported targets. Extend runtime adapters with edition selection and data for exit status, filesystem behavior, virtual clock/randomness and bounded interactions as the task contracts require them. A complete run needs task and target sharding with aggregate result validation to fit CI execution budgets. _100 doors_ has a deterministic oracle: a door is toggled once per divisor, so precisely the squares have an odd number of toggles.
- **GML runtime candidates.** OpenGML aims at GML 1.4 compatibility and labels GML 2.0 support experimental. Its pinned headless runner verifies Empty program, Hello world/Text and String length as standalone scripts. ENIGMA provides the `emake` command and a language that combines EDL with GML compatibility. The Igor workflow actions use GameMaker's runtime and require an access key and a project. They document Windows, Android and iOS build targets. Full GameMaker support still requires validated project and runtime semantics. [OpenGML](https://github.com/maiple/opengml) · [ENIGMA](https://github.com/enigma-dev/enigma-dev) · [Igor setup](https://github.com/bscotch/igor-setup) · [Igor build](https://github.com/bscotch/igor-build)

The measured parsing and lowering failures originate in this repository. The local Rust compiler memory kill documents a runner limit. An existing upstream package publication item applies to earlier requirements. [Meta Language issue 230](https://github.com/link-foundation/meta-language/issues/230)

The _Sum digits of an integer_ baseline executed correctly in Ruby and WebAssembly but failed recursive translation. Both readers initially classified `n.div` as an unresolved member. Binding Ruby's method to floor division recovers the operation, including for negative operands in the arithmetic regression. The original WebAssembly loop also exposed an unsupported branch to its enclosing block. The independent WebAssembly fixture checks for zero before entering the loop and uses a trailing conditional backedge. Both engines verify seven textual targets and two binary formats. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420382) · [Archived task](data/2026-12-07-continuation/rosetta-revision-420382.wikitext.gz) · [Before and after logs](data/2026-12-07-continuation/sum-digits.log.gz)

Hosted Rust verification found that a corrupted conditional jump within an integer branch was being interpreted as a loop candidate. JavaScript and Rust now require the header stack map for modern post-tested loops. The existing malformed-bytecode regression reports the jump outside its enclosing region again, and all 71 focused Rust machine dialect tests pass. [Hosted failure](https://github.com/link-foundation/universal-translator/actions/runs/47979709267/job/147186132587) · [Before and after logs](data/2026-12-07-continuation/jvm-backedge-frame.log.gz)

The baseline sum-of-digits WebAssembly passes in both readers after adding support for a conditional exit from a loop to its immediately enclosing block. The loop needs no values on the operand stack at the branch boundary and ends in a backedge just before both frames close. The verification reassembles the pinned binary, checks named and numeric branches, and exercises the rejection path when an outer instruction could be skipped. Both engines pass every input through both WebAssembly formats and all targets claimed by the task contract. [Regression](../../../experiments/issue-57-session/wasm-pretested-loop.mjs) · [Before and after logs](data/2026-12-07-continuation/wasm-pretested-loop.log.gz)

The _Loops/Continue_ baseline parsed `continue` as an unresolved name and emitted it literally in Ruby, whose loop keyword is `next`. Both engines now represent plain break and continue as loop control and preserve the nearest enclosing loop. The pinned fixture and native matrix cover nine textual profiles. The focused regression exercises nested loops and rejects transfers that cross a scope boundary or skip the update of a non-counting for loop. The text probe runs independently of the strict task inventory, which still requires both binary fixtures and all textual profiles. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418313) · [Archived task](data/2026-12-07-continuation/rosetta-revision-418313.wikitext.gz) · [Before and after logs](data/2026-12-07-continuation/loop-control.log.gz)

The independent Java and WebAssembly binaries now both pass the same contract. The JVM bytecode jumps to the induction variable update and lifts as a conditional with two arms. The independently written WebAssembly branches from the print arm to the loop header. The text and binary WebAssembly readers now retain that restart across nested if frames and the lifters preserve it as `continue`. They also keep a while loop in its original form when a continue can skip its trailing update. The regression compares native results for named and numeric WebAssembly branches and rejects a branch to a different enclosing frame. [Fixture recipe](../../../examples/rosetta/README.md#loopscontinue) · [Reproducer](../../../experiments/issue-57-session/wasm-loop-continue.mjs) · [Before and after logs](data/2026-12-07-continuation/wasm-loop-continue.log.gz)

Both machine emitters originally rejected the loop-control ontology node. They now lower a break to the closest loop exit, a while continue to its condition, and a counted continue to its update. The readers distinguish the last two targets, including when a while body has a join label immediately before its update. Three programs check output and recursive read-back in all seven machine dialects and both implementations. The pinned _Loops/Continue_ contract now includes WebAssembly text, bringing it to ten textual profiles and both binary formats. [Reproducer](../../../experiments/issue-57-session/loop-control-probe.mjs) · [Verification logs](data/2026-12-07-continuation/loop-control-machine.log.gz)

Both implementations now bind continue in Go, Kotlin, and Swift. The Go reader previously rejected every break and continue token because its expressionless switches lower to ordered branches. It now distinguishes a continue to the enclosing loop from a break in a nested loop, and still rejects a break targeting the switch. Kotlin and Swift previously read continue as a name. The three programs from the pinned revision pass native execution and recursive read-back, bringing the task to thirteen textual profiles. [Go switch regression](../../../experiments/issue-57-session/go-switch.mjs) · [Before and after logs](data/2026-12-07-continuation/loop-control-structured.log.gz)

The controlled-language writers originally rejected the loop-control node. The Links syntax now provides optional productions for break and continue. Both implementations derive a default by quoting the operation in the profile's own evaluation sentence and check that the transfer has an enclosing loop. The independent sources write each number before checking whether a newline is due. Both engines passed recursive and behavioral checks across all 71 controlled profiles, bringing the pinned task to 84 of 123 textual targets and two binary formats. [Controlled fixture builder](../../../experiments/issue-57-session/build-controlled-loop-control.mjs) · [Nested-loop regression](../../../experiments/issue-57-session/controlled-loop-control.mjs) · [Before and after logs](data/2026-12-07-continuation/loop-control-controlled.log.gz)

Groovy, Julia, PHP, and R previously read loop transfers as names. Both engines now recognize `continue` in the first three languages and `next` in R. The PHP regression rejects a numeric level that would transfer to an outer loop. The pinned programs pass native output and recursive read-back checks alongside eight edition targets, bringing the task to 96 of 123 textual targets and both binary formats. [Fixture recipe](../../../examples/rosetta/README.md#loopscontinue) · [Before and after logs](data/2026-12-07-continuation/loop-control-editions.log.gz)

The pinned D program exposed a missing range form of `foreach`. Both parsers lower signed 32-bit literal ranges to an exclusive upper bound with a private cursor and a fresh copy for the body. The regression changes that copy, continues through the increment, and checks an inverted range. Nim's pinned program exposed a missing command form of `stdout.write`. Both sources pass alongside independently written Dart and Objective-C programs, bringing the task to 100 of 123 textual targets and both binary formats. [Fixture recipe](../../../examples/rosetta/README.md#loopscontinue) · [Before and after logs](data/2026-12-07-continuation/loop-control-four-dialects.log.gz)

The six machine text profiles that lacked task fixtures now have independent programs. The programs use the remainder to select newline or comma output before the shared counter update. Both engines pass native execution and recursive read-back for AArch64 and x86-64 GNU assembly, NASM, CIL, JVM assembly, and LLVM IR. The task now covers 106 of 123 textual targets and both binary formats. [Fixture recipe](../../../examples/rosetta/README.md#loopscontinue) · [Verification logs](data/2026-12-07-continuation/loop-control-machine-sources.log.gz)

The hosted Bun job caught a stale list of workflow matrix groups and missing source mappings for counted-loop setup and advance instructions. The two new matrix groups now participate in the budget checks. Both readers attach the instructions before and after the loop body to the reconstructed loop. The original source-ownership tests cover every machine target. The focused run passed 24 JavaScript and eight Rust tests. The hosted inventory still reported 1,792 incomplete contracts. [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47990324380/job/147221177959) · [Inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47990324380/job/147220741692) · [Focused logs](data/2026-12-07-continuation/loop-control-source-mapping.log.gz)

The next hosted Rust check failed the architecture requirement after the natural-language readers imported loop validation from the formal parser. Both implementations now validate loop ownership in their shared ontology layer. The source-layout check passes, and the controlled-language regression covers nested transfers and rejection outside a loop. [Hosted failure, log line 9820](https://github.com/link-foundation/universal-translator/actions/runs/47991531228/job/147225037359) · [Before and after logs](data/2026-12-07-continuation/loop-control-source-layout.log.gz)

Both readers rejected `cycle` in the pinned Fortran program and treated Pascal's qualified loop procedures as ordinary member calls. Fortran now runs the counter advance on a restart of a stepped `DO`. A restart in an inner loop belongs to that loop, and `CONTINUE` remains a no-op. Pascal resolves bare `Continue` and `Break` when the intrinsic binding is known. A local routine with the same name keeps its binding, and the emitter qualifies transfers with `System`. Both engines matched native output and recursive read-back for the pinned programs, bringing the task to 108 of 123 textual targets and two binary formats. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418313) · [Free Pascal intrinsic](https://www.freepascal.org/docs-html/rtl/system/continue.html) · [Before and after logs](data/2026-12-07-continuation/loop-control-fortran-pascal.log.gz)

Both readers rejected `echo -n` in the pinned Bash program, read Perl's `next` as a variable, and emitted MATLAB's `continue` as a call. Bash now reads the integer test and output commands used by the task, preserves a visible same-named function, and accepts a builtin transfer targeting the nearest loop. Perl recognizes `next` and `last` in statement position. MATLAB and Octave recognize `continue` and `break` in structured loops. Both engines match native output and recursive read-back for the Bash source, a Perl program with a lexical iterator, and a MATLAB and Octave program with exact separators. Nested regressions check that a transfer leaves the enclosing loop running. Loops/Continue covers 111 of 123 textual targets and two binary formats. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/418313) · [Before and after logs](data/2026-12-07-continuation/loop-control-script-dialects.log.gz)

The hosted Bun job hit its suite budget after the last completed machine lift at lines 1419–1434. A bounded NASM trace found that the counted-loop matcher accepted the first comparison of a compound `while` guard. The conditional reader then followed a branch backwards into that guard. Both lifters now require exactly one comparison for a counted range and reject a block reader that fails to advance. The strengthened regression preserves the compound `while`, the following counted loop and identical re-emission across all seven machine targets. Focused Bun coverage and the Rust lifting test passed. The Bash file also passed ShellCheck and both native probes after adding its interpreter directive. [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47991531228/job/147225037353) · [Hosted ShellCheck job](https://github.com/link-foundation/universal-translator/actions/runs/47993964036) · [Before and after logs](data/2026-12-07-continuation/loop-control-compound-machine-guard.log.gz)

A bounded Zig regression finished with cursor `3` after four iterations in both translators. Native Zig finished with cursor `5` after three iterations. The readers had placed the `while` update only at the end of the body, so restarting skipped it. Both now preserve loop transfers and apply the update before a restart of that loop. A nested restart leaves the outer cursor alone, and `break` skips the update. The new Zig fixture uses the current writer and supplies the task's exact separators and final newline. Both engines match native execution and recursive read-back for the fixture and the regression. Loops/Continue covers 112 of 123 textual targets and two binary formats. [Zig fixture](../../../examples/rosetta/loops-continue/list.zig) · [Before and after logs](data/2026-12-07-continuation/loop-control-zig.log.gz)

## Reproduction

```sh
npm ci
node scripts/rosetta-catalog.mjs check
ROSETTA_VERBOSE=1 node scripts/check-rosetta.mjs inventory
node scripts/check-rosetta.mjs probe 96 python
bun scripts/check-rosetta.mjs probe 19 python target/debug/universal-translator
node --test js/tests/for-each.test.js js/tests/rosetta-conformance.test.js js/tests/workflow-reliability.test.js
node experiments/issue-57-100-doors.mjs --native-binaries
CARGO_BUILD_JOBS=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 cargo test --locked -j 1 --test for_each
```

The inventory exits `1` for the recorded incomplete contracts. Use `node scripts/rosetta-catalog.mjs snapshot` to refresh both categories and record exact revisions, then review changed task statements and fixtures. The live check compares membership, titles and categories against the reviewed snapshot. Run `node scripts/check-rosetta.mjs verify target/debug/universal-translator` with both engines and installed runtimes to require the complete inventory and matrix.

For an exact before-and-after comparison, extract `js/src` from Git commit `d4084550` into a temporary directory, link the current `node_modules`, `data`, `vendor`, `common-library` and `package.json` into it, and set `BASELINE_TRANSLATOR_MODULE` to the extracted `js/src/index.js` when invoking the experiment. Passing the path to the Rust CLI as an argument runs the same native Python observation for its translation.

Visual Basic uses `Continue For` and `Exit While` to name the kind of loop receiving the transfer. Before the fix, both readers stopped at line 8 of the bounded nested-loop regression. The readers now check the suffix against the nearest loop and the writers track that loop when emitting a transfer. The regression checks nested `For` and `While` loops and rejects a transfer to an outer loop or an unsupported `Do` loop. The independent program adapts the pinned Visual Basic listing to use `Continue For`. Native execution and recursive read-back pass in both engines. Loops/Continue covers 113 of 123 textual targets and two binary formats. [Visual Basic fixture](../../../examples/rosetta/loops-continue/List.vb) · [Before and after logs](data/2026-12-07-continuation/loop-control-vb.log.gz)

The pinned Lua and Scala examples put the separator on the false branch of the restart condition. Both engines now lower a conditional restart by moving the rest of the iteration into that branch when the move preserves bindings. Fallthrough replaces a restart at the final statement of an iteration. The equivalence checks apply the same rewrite to both programs, retaining real loop exits and respecting nested loop ownership. The baseline rejected `continue` for current Lua, Lua 5.1, Scala 3 and Scala 2.9. All four now pass native execution and recursive read-back in both engines, including the independent examples and the nested regression. A suffix that introduces bindings remains outside this lowering. Loops/Continue covers 117 of 123 textual targets and two binary formats. [Lua fixture](../../../examples/rosetta/loops-continue/list.lua) · [Scala fixture](../../../examples/rosetta/loops-continue/Main.scala) · [Before and after logs](data/2026-12-07-continuation/conditional-loop-restart.log.gz)

The Ada task adapts the pinned conditional solution to `Long_Long_Integer` and uses `rem` for the portable signed remainder operation. Both engines lower conditional restarts for Ada and read its unconditional `exit` and guarded `exit when`. The Lean reader previously parsed a restart as an ordinary name and the writer rejected the loop-control node. Both Lean ports now use the native `do` block transfers. The native while-loop probe checks a skipped output and an early exit, and the task matrix verifies each independent program in both engines. Loops/Continue covers 119 of 123 textual targets and two binary formats. [Ada fixture](../../../examples/rosetta/loops-continue/main.adb) · [Lean fixture](../../../examples/rosetta/loops-continue/list.lean) · [Before and after logs](data/2026-12-07-continuation/loop-control-ada-lean.log.gz)

The GameMaker writer previously rejected partial writes because
`show_debug_message` emits a complete line. The reader also treated
`continue` as a name. Both engines now read and write native loop transfers
and convert a nonnegative counted loop into a bounded line buffer when the
final counter triggers a flush. The native regression checks a different
range, a name collision, an unflushed remainder, an externally read buffer and
a while-loop exit. OpenGML rejects the template-string spelling when its lexer
interprets the dollar sign as a hexadecimal prefix. The translated loop builds
each line with `string(index)` and concatenation. The independent program,
the emitted program and the earlier stepped-loop fixture pass in both engines.
Loops/Continue covers 120 of 123 textual targets and two binary formats.
[Fixture](../../../examples/rosetta/loops-continue/list.gml) ·
[OpenGML report](https://github.com/maiple/opengml/issues/19) ·
[Before and after logs](data/2026-12-07-continuation/loop-control-gml.log.gz)

Both Rocq writers previously rejected a restart before the end of a loop
body. Rocq now shares the existing conditional restart lowering with Ada,
Lua and Scala. Its `for_range` action selects between writing a line and
writing a number followed by the separator, then advances the counter.
The standalone Rocq fixture uses the signed `Z.rem` operation. The nested
loop probe verifies branch-local output and consecutive restarts. Both
engines execute and recursively read back the independent fixture and the
generated program. Loops/Continue covers 121 of 123 textual targets and two
binary formats. [Fixture](../../../examples/rosetta/loops-continue/list.v) ·
[Before and after logs](data/2026-12-07-continuation/loop-control-rocq.log.gz)

The SQLite shell ran the independent Loops/Continue query before the
translators could read it. Both readers expected the existing three-column
recursive text relation, and both writers rejected the source loop as a
non-query program. The new lowering keeps the counters in a recursive
relation and partitions them into groups ending at the next flush.
It preserves the order of the counters and selects each completed line at
its final counter. The reader verifies both orderings, the partition offset,
the modulus, and the final line. Alternate bounds and a quoted Unicode
separator run natively in both engines. Incomplete lines and groups that
exceed the result budget are rejected before execution. Loops/Continue now
covers 122 of 123 textual targets and two binary formats.
[Fixture](../../../examples/rosetta/loops-continue/list.sql) ·
[Before and after logs](data/2026-12-07-continuation/loop-control-sqlite.log.gz)

The hosted run for the Rocq revision passed Bun. Its inventory job reported
1,792 incomplete contracts at line 240 and exited with code 1 at line 242.
The live membership request encountered a Cloudflare challenge at line 253.
[Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47999667060/job/147251561176) ·
[Saved log](data/2026-12-07-continuation/147251561176-inventory.log.gz)

Both engines originally rejected the Loops/Break reference because
`Math.floor` and `Math.random` had no portable meaning in the reader.
The ontology now represents each bounded random draw as an effect.
The native verification replays a terminating first draw and a second
draw of 10 that must leave the loop running. It also checks for calls
after termination and unused draws. The source probes cover reassigned
or shadowed JavaScript names and unproven Python imports. Both engines pass
recursive read-back and native replay for eight textual targets, including
Node 0.10 and Python 2.
[Task contract](../../../examples/rosetta/2206.json) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-random.log.gz)

All 71 controlled profiles now have independent Loops/Break sources.
Each source names the second draw separately so its placement after the
exit test is visible. Both engines passed all 284 generated and independent
checks, with recursive read-back and both draw sequences. Loops/Break
covers 79 of 123 textual targets.
[Controlled fixture builder](../../../experiments/issue-57-session/build-controlled-loop-control.mjs) ·
[Verification log](data/2026-12-07-continuation/loops-break-controlled.log.gz)

Ruby readers now recognize `rand(20)` and Lua readers recognize the
inclusive `math.random(0, 19)` range. Both keep native calls when the
program can replace or reseed the random function. The pinned Lua example
used the one-argument form whose range starts at 1. The independent
fixture starts at 0 as specified by the task. Lua output encloses each
`break` in a `do` block so Lua 5.1 can compile trailing statements even
when they are unreachable. Both engines now cover 82 of 123 textual
targets for Loops/Break.
[Before and after logs](data/2026-12-07-continuation/loops-break-lua-ruby.log.gz)

The WebAssembly readers initially rejected the bounded random import.
After binding its exact `(i64) -> i64` signature, both text readers recovered
the draw. The generated WebAssembly exposed two more differences. The stack
machine expresses a literal Boolean loop guard as a comparison against zero,
and its dispatcher places the enclosing conditional's join branch immediately
after a loop exit. Both engines now recognize the guard in equivalence checks
and accept consecutive dispatcher branches with an empty operand stack.
The independent WAT uses a native block exit. Both engines' WAT and binary
output pass the two native draw sequences and recursive read-back. The
negative cases reject a mismatched signature, invalid bound, unexpected
draw, unused draw and a non-branch instruction after a dispatcher jump.
Loops/Break covers 83 textual targets and the WebAssembly binary.
[Before and after logs](data/2026-12-07-continuation/loops-break-wasm.log.gz)

The independent Jasmin source and its assembled class call the typed
`MachineHostIO.random_below(J)J` host method. Both class readers originally
required a stack-map frame on the inner branch, while Jasmin emits a legacy
class without stack maps. After both readers recognize the empty-stack
conditional exit to the current loop boundary, the independent class and
both generated classes retain the exit and draw order. The shared machine
lifter now treats a jump to the enclosing loop's exit as a terminal arm.
The independent source uses a single exit jump. The generated classes also
exercise the unreachable join jump emitted after the exit. Loops/Break covers 84 of 123
textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-jvm.log.gz)

The checks-only native job for `fd4b12b6` reached its 240-second limit
while the JVM private-call checks were still passing. The log reaches the
WebAssembly string-length results after 187 seconds and records exit 124
at line 4548. The workflow now gives the WebAssembly and JVM probes their
own 240-second step and runs the Fortran probe with the source examples.
Both steps keep their existing toolchain setup.
[Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/48006740049/job/147275076869)
· [Timing and failure excerpt](data/2026-12-07-continuation/147275076869-native-other.log.gz)

Splitting the native checks increased the workflow past the 1,500-line
limit. Its 27 source and binary probe commands now run from a shared shell
script. The workflow retains the split and is 1,473 lines long.
[Hosted line-limit check](https://github.com/link-foundation/universal-translator/actions/runs/48009538681/job/147284038902)

Two Bun workflow tests still expected inline probe commands after the split.
The hosted log identifies the failing assertions at lines 2969 and 3854.
The tests now verify both step budgets and the script commands. All 41
focused workflow and runtime tests pass locally.
[Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48010363958/job/147286940436)

The NASM, GNU x86-64, GNU AArch64 and LLVM IR writers originally rejected
the bounded draw. Both engines now lower and read back calls through the
native `ut_host_random_below` ABI. The replay driver verifies exact bound and
draw consumption in independent and generated programs. Both LLVM readers
accept an unused result or one immediately consumed by a local store or
an integer print. Delayed or repeated uses can change the draw order during
recursive read-back, so the readers reject them. Loops/Break covers 88 of
123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-native-machine.log.gz)

Both CIL writers now emit the typed `MachineHostIO::random_below(int64)`
call, and both readers recover the bounded draw. The .NET startup hook
checks the tape before, during and after running the original entry point.
The regression includes an executable with no host calls to verify it
cannot silently leave the tape untouched. Loops/Break covers 89 of 123
textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-cil.log.gz)

The C, C++ and Objective-C writers originally rejected bounded draws.
They now share a rejection-sampling helper with a native replay build.
The probe checks outputs, bounds, exact tape consumption, and reader
rejection when the helper body changes. ObjPak sources also link the
replay driver. Native compilation exposed missing declarations for
standalone boolean literals in C and Objective-C, so both writers now
select the existing headers when emitting a literal. Loops/Break covers
92 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-c-family.log.gz)

The PHP writers originally rejected bounded draws in both editions.
The shared helper now reduces the full MT19937 output range by rejection
sampling, so the two editions use the same bound semantics. The interpreter
prepends a replay driver that checks the tape at shutdown, including when
the program exits without making a draw. Both engines pass native
execution and recursive read-back on PHP and PHP 5. Loops/Break covers
94 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-php.log.gz)

The Java writers now emit a bounded draw through `Random.nextInt`. The
same independent source and native driver pass with the current JVM and
Java 1.4. The driver records draws directly and the verifier checks the
record after process exit. This catches unused draws and forged helpers
are rejected by recursive equivalence. Loops/Break covers 96 of 123
textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-java.log.gz)

The first Java replay driver relied on a shutdown hook. Kaffe 1.1.8
skips the hook on return from `main`, exiting with status 0. The minimal
reproducer exits with status 7 after running the hook on modern Java and
when explicitly calling `System.exit(0)` on Kaffe. The Kaffe 1.1.8
launcher returns through `DestroyJavaVM`, whose implementation calls
`exitThread`. A VM fix should run the registered hooks when its last
non-daemon thread finishes, using the same shutdown sequence as explicit
exit. Kaffe's repository is archived. The independent replay record
works for both exit paths without modifying the VM.
[Reproducer](../../../experiments/issue-57-session/LegacyJavaShutdown.java) ·
[Kaffe 1.1.8 launcher](https://github.com/kaffe/kaffe/blob/Release_1_1_8/kaffe/kaffe/main.c#L287-L302) ·
[VM teardown](https://github.com/kaffe/kaffe/blob/Release_1_1_8/kaffe/kaffevm/jni/jni-base.c#L399-L420)

Hosted Bun on `3ef28b10` caught a change in the modern Java runner's
compiled-class invocation at line 2789. The runner again uses `-cp` for
modern Java and retains `-classpath` for Java 1.4. All 37 focused
conformance tests pass with that change.
[Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/48015171137/job/147302998198) ·
[Failure and focused rerun](data/2026-12-07-continuation/java-runner-classpath.log.gz)

C#, C# 5 and Visual Basic now share the bounded draw contract. The source
runner uses a .NET startup hook to supply a replay implementation of
`System.Random.Next`. The CIL runner continues to call its existing draw
entry point. A separate native probe checks invalid bounds, tape exhaustion,
unused draws, explicit exit without a draw, and the default source's bounds.
Loops/Break covers 99 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-dotnet.log.gz)

The previous loop-control comparison used 527 of its 660 seconds for the
then-current Loops/Break and Loops/Continue probes. The growing native
replay matrix moved into its own comparison job. At that point the
loop-control job still ran the post-test and loop-transfer probes and
Loops/Continue. Both steps retained a 660-second budget.
[Hosted timing](https://github.com/link-foundation/universal-translator/actions/runs/48010363958/job/147290504460) ·
[Workflow regressions](data/2026-12-07-continuation/loops-break-ci-split.log.gz)

Go's bounded draw uses `math/rand.Intn`. The library binding is emitted
only for programs that draw random integers. The native verification build
binds the fixture before `main` and checks the draw count after process
exit, including a program that calls `os.Exit` without drawing. Both
engines pass native execution and recursive read-back. Loops/Break covers
100 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-go.log.gz)

Perl's writer spells a true guard as `1`. Its reader previously preserved
the number in a `while` guard, which failed recursive comparison with
the original boolean. Both engines now recover boolean literals in Perl
`if` and `while` guards while preserving numbers printed by the program.
Perl and R pass native replay and exact tape accounting on exit.
The R startup profile preserves the original script arguments. Both
drivers record invalid draws before raising an error, so a program that
catches the error still fails verification.
Loops/Break covers 102 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-perl-r.log.gz) ·
[R startup documentation](https://stat.ethz.ch/R-manual/R-devel/library/base/html/Startup.html)

Kotlin's bounded helper uses `java.util.Random.nextInt`. The verifier runs
the compiled `MainKt` through the Java replay driver, which records draws
before the JVM exits. Both engines pass independent and generated execution
on both tapes and recover the same loop and draw expressions when reading
the Kotlin source. The native regression checks wrong bounds, extra draws,
and tapes left unused by explicit exit. Loops/Break covers 103 of 123
textual targets and both binary formats.
Invoking the entry point through reflection initially hid the draw error
on Java 1.4. The driver now rethrows the original exception, and the same
native replay tests pass on Java and Java 1.4.
[Before and after logs](data/2026-12-07-continuation/loops-break-kotlin.log.gz)

In the checks-only run on `17deee46`, all other loop-control probes passed
after 313 seconds, then the pinned Loops/Continue matrix ran until the
660-second budget expired at log line 2178. Native Loops/Break replay passed
in 361 seconds in its separate job. The pinned Loops/Continue matrix now
has its own 660-second budget and logs each target during verification.
Both groups retain their previous language coverage.
[Hosted loop-control log](https://github.com/link-foundation/universal-translator/actions/runs/48016890098/job/147313448009) ·
[Timeout and workflow regression logs](data/2026-12-07-continuation/loop-continue-ci.log.gz)

Groovy already read and wrote the loop transfer, but both writers rejected
the bounded draw. Both now emit the same verified `Random.nextInt` helper.
The Groovy launcher loads the script on its own JVM and passes its class and
original arguments to the shared replay driver. Both engines pass the two
native tapes and recursive read-back. The probe also checks wrong bounds, extra
and unused draws, explicit exit, original arguments, and the default bounds.
Loops/Break covers 104 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-groovy.log.gz)

Both Scala editions now use a separate `scala.util.control.Breaks` instance
for each loop that has an early exit. Before the change both writers rejected
`break`. The two compilers now execute nested and counting loops with the
same output as JavaScript. Both readers reconstruct the nearest loop exit
and reject an outer transfer from an inner loop, shadowed bindings, and
escaping references to the transfer object. The writers reject transfers
from protected statements, where an exception handler could intercept them.
[Before and after logs](data/2026-12-07-continuation/scala-loop-exits.log.gz)

The Go tape driver now records invalid calls before it panics. The native
regression recovers from wrong-bound and after-exhaustion panics and exits
successfully. Both calls still fail verification because the driver records
them before the program recovers. Valid Go draws still pass both engines'
comparison and recursive read-back.
[Before and after logs](data/2026-12-07-continuation/loops-break-go-recovered.log.gz)

Both Scala editions now use the same verified JVM random helper for
Loops/Break. The shared replay driver injects the tape into Scala's singleton
object and calls `main` with the original arguments. The independent program
and both engines' generated programs agree on the two draw sequences and
the early exit. Both engines recover the same recursive meaning from the
Scala source. Loops/Break covers 106 of 123 textual targets and both binary
formats.
[Native regression logs](data/2026-12-07-continuation/loops-break-scala.log.gz)

The focused Scala comparison took about four minutes locally. JVM source
replay now runs in its own 660-second job for Java, Kotlin, Groovy and both
Scala editions. The original Loops/Break job keeps the binary and other
native replay checks. The workflow regression checks both routes.

The hosted Bun suite on `d00d344e` found a stale list of budgeted matrix
groups at log line 9012. The budget regression now checks the new JVM
group against the same runner backstop, and all 52 focused workflow and
budget tests pass locally. The earlier checks-only run also passed the
separate Loops/Break and Loops/Continue jobs.
[Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48025535309/job/147337884409) ·
[Before and after logs](data/2026-12-07-continuation/scala-replay-budget.log.gz)

Julia's writer originally had no bounded random operation. Both engines now
read and write `rand(0:(limit - 1))` through a verified runtime binding. The
Julia loader substitutes the tape at that binding and preserves the script's
arguments and path. Both engines pass the independent and generated programs
for both tapes. The probe also rejects invalid draws caught by the application
and unused draws left by an explicit exit. Loops/Break covers 107 of 123
textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-julia.log.gz)

Dart's writer also lacked a bounded random operation. Both engines now
verify the standard library import and the `Random.nextInt` binding before
recovering the operation. Native replay runs the unchanged program as an
import and substitutes the draw function before calling its entry point.
It preserves the runtime script path and arguments and waits for an
asynchronous entry point. Both engines pass both tapes and reject the
modified draw binding. Loops/Break covers 108 of 123 textual targets and
both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-dart.log.gz)

Both engines now write Swift's `Int.random(in:)` and recover the draw only
after verifying the entire helper. Native replay selects the fixture binding
at compile time. Both engines pass both tapes for independent and generated
sources. The regression checks argument forwarding, default bounds, exact
tape consumption, and a modified helper. The API was introduced in Swift 4.2,
so the Swift 1 target still rejects the draw. Loops/Break covers 109 of 123
textual targets and both binary formats.
[Swift Evolution proposal](https://github.com/swiftlang/swift-evolution/blob/main/proposals/0202-random-unification.md) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-swift.log.gz)

The compiled replay driver's `atexit` callback could miss an unused tape
when a program called `_Exit(0)`. The driver now writes each successful
draw to the progress file before returning it. The launcher checks complete
consumption after the process returns, including when exit handlers are
skipped. The regression reproduces the gap in the C family. The assembly and
LLVM fixtures use the same driver.
[Before and after logs](data/2026-12-07-continuation/loops-break-native-early.log.gz)

Both engines previously rejected bounded draws in Nim and D. Nim now uses a
local `Rand` and an inclusive upper limit of `limit - 1`. D draws a signed
integer from the half-open interval `[0, limit)`. Both engines verify both tapes
with the independent and generated programs and reject changes to the helper
body. Native checks also exercise both endpoint bounds and early exit. This
brings Loops/Break to 111 of 123 textual targets and both binary formats.
[Nim random API](https://nim-lang.org/docs/random.html#initRand) ·
[D random API](https://dlang.org/phobos/std_random.html#.uniform) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-nim-d.log.gz)

Both translators now support bounded draws in Bash. The helper uses three
`RANDOM` expansions and rejection sampling. Native replay records each draw
in a file so the parent and command substitutions share the next fixture
value. Bash expands command substitutions before evaluating arithmetic
short-circuit operands. Both engines reject draws in the skipped operand and
check that ordinary draw substitutions return `REPLY`. Both tapes pass for
the independent and generated programs. Loops/Break covers 112 of 123
textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-bash.log.gz)

Hosted Bun and the workflow ShellCheck job reported SC2148 for the Bash
fixture and startup driver. The fixture declares Bash in its shebang, and
the sourced driver declares it for ShellCheck. All 21 workflow lint tests
and both engines' Bash replay probes pass locally.
[Hosted ShellCheck job](https://github.com/link-foundation/universal-translator/actions/runs/48032985217)

Rust now supports a bounded draw in both engines. The standalone runtime
seeds SplitMix64 from Rust's randomized hash builder and rejects values
below the threshold before reducing the draw modulo the bound. The native
replay build links the shared C driver. Both engines pass both tapes for
independent and generated sources and reject a changed helper. The Rust
compiler verifies the default generator at the minimum and maximum
supported bounds. Loops/Break covers 113 of 123 textual targets and both
binary formats.
[SplitMix64 reference](https://prng.di.unimi.it/splitmix64.c) ·
[Rust RandomState API](https://doc.rust-lang.org/std/hash/struct.RandomState.html) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-rust.log.gz)

Fortran now draws with `random_number` and rejection sampling. The same
source compiles for native replay with the C driver. GNU Fortran evaluated
the draw inside the right operand of a false conjunction. The resulting
JavaScript short-circuited it. The two engines require the draw to supply an
entire assignment, return, or single print value when translating Fortran.
Both tapes and recursive read-back pass for the independent source and both
generated programs. Loops/Break covers 114 of 123 textual targets and both
binary formats.
[GNU Fortran random API](https://gcc.gnu.org/onlinedocs/gfortran/RANDOM_005fNUMBER.html) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-fortran.log.gz)

The Free Pascal fixture uses `System.Randomize`, power-of-two draws and
rejection sampling. Its statically linked C replay driver reproduced a bound
mismatch on the first valid draw because Free Pascal skipped the C constructor.
The driver now initializes lazily when required. Free Pascal with `{$B+}` also
consumed the right-hand draw of a false conjunction. Both readers and writers
require an entire assignment, return, or single print value for bounded draws
in Pascal. Both tapes and recursive read-back pass for the independent source
and generated programs. Loops/Break covers 115 of 123 textual targets and both
binary formats.
[Free Pascal Random API](https://www.freepascal.org/docs-html/rtl/system/random.html) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-pascal.log.gz)

The Ada fixture uses GNAT's bounded `Ada.Numerics.Discrete_Random.Random`
over `0 .. Limit - 1`. Its replay build imports the C driver with GNAT's
preprocessor. A false conjunction consumed a draw with `and` and skipped
it with `and then`. The reader also used to discard output-width arguments.
Both engines reject a bounded draw in these positions so they cannot erase
or reorder it. The independent program uses `exit when`. Both tapes and
recursive read-back pass for it and the generated programs. Loops/Break
covers 116 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-ada.log.gz)

Zig uses the standard library's bounded integer sampler. The replay launcher
compiles the same source as a module with a root that links the tape driver.
The native regressions check bound validation and exact draw counts across a
short-circuit expression, including a skipped draw. Both tapes and recursive
read-back pass for the independently written and generated programs.
Loops/Break covers 117 of 123 textual targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-zig.log.gz)

GNU Octave provides a bounded integer draw through `randi`. The MATLAB
dialect subtracts one from that result and checks the portable bound before
calling the sampler. The replay driver records every attempted draw in a
file. The launcher detects a wrong bound or an exhausted tape even when the
script catches the error, and detects unused draws after `exit(0)`. The
independent script and both generated versions pass native replay and
recursive read-back. Loops/Break covers 118 of 123 textual targets and both
binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-matlab.log.gz)

Lean uses rejection sampling over eight bytes from the system random source.
Native replay checks each requested bound and records attempts that fail.
The first short-circuit regression failed to elaborate because Lean inferred
propositions for both monadic operands. Both writers now coerce those
operands to `Bool` inside the delayed actions, preserving draw order. Lean
4.36.0 executes the independent and generated programs on both tapes. Both
translators recover their meaning. Loops/Break covers 119 of 123 textual
targets and both binary formats.
[Before and after logs](data/2026-12-07-continuation/loops-break-lean.log.gz)

The GameMaker program uses `irandom(limit - 1)` after seeding the generator.
Both translators recognize the verified helper, and the pinned OpenGML
headless runner executes it with both replay tapes. The probe checks the
largest supported bound, skipped short-circuit operands and exact draw
consumption. OpenGML warns and continues after a fatal `show_error` call.
The helper uses a failing numeric conversion to stop execution when a draw
is invalid. Loops/Break covers 120 of 123 textual targets and both binary
formats.
[OpenGML report](https://github.com/maiple/opengml/issues/20) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-gml.log.gz)

Both Rocq writers rejected bounded draws and lacked a way to exit `while`
without returning from the enclosing function. Extracted actions now draw
with OCaml's bounded sampler or record each replay request. The loop action
preserves assignments before a break and propagates returns through nested
loops. The Rust writer initially evaluated a filled array's draw for its
value before the draw for its length. It now evaluates the length first.
The filled-array regression also caught the unsigned integer library's
`size` shadowing the runtime's list length. A qualified reference keeps
both operations available.
Both engines pass native replay and recursive read-back for the independent
source and generated code. The regression exercises nested exits, guarded
operands, and reordered or duplicated draw bindings. Loops/Break covers
121 of 123 textual targets and both binary formats. SQLite and Swift 1
remain incomplete for this task.
[Rocq source](../../../examples/rosetta/loops-break/draw_until_ten.v) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-rocq.log.gz)

Both translators originally declined Loops/Break as a non-query program in
SQLite. They now lower the closed loop to a recursive query whose seed issues
the first draw. Each row emits one sample and carries the ordinal and phase.
The recursive term advances from the first phase only when its sample differs
from the stop value. The second phase always advances. The final query orders
the rows by ordinal and can buffer them until the loop finishes. The readers
check each bound, the phase transition, the stop condition and the output
ordering before reconstructing the imperative loop.
[SQLite recursive query evaluation](https://www.sqlite.org/lang_with.html)

SQLite's extension registers the draw as a non-deterministic scalar function.
It uses rejection sampling over SQLite's random bytes in ordinary execution.
Replaying the independent query and both translations checks that a second
draw of 10 leaves the loop running, a first draw of 10 stops it, and every
bound and draw matches the supplied tape. Focused tests also exercise
different bounds, quoted identifiers and queries with altered semantics.
Loops/Break now covers 122 of 123 textual targets and both binary formats.
Swift 1 still needs native execution.
[Independent SQL](../../../examples/rosetta/loops-break/draw_until_ten.sql) ·
[SQLite random bytes](https://www.sqlite.org/c3ref/randomness.html) ·
[SQLite function registration](https://www.sqlite.org/c3ref/create_function.html) ·
[Before and after logs](data/2026-12-07-continuation/loops-break-sql.log.gz)

On the Rocq commit, hosted Bun passed all 3,033 tests it executed but failed
the 94% line threshold with 93.81% at log line 4007. The regression suite now
exercises the Rocq and SQLite readers without requiring native toolchains.
It checks guarded draws, unused or reordered binds, loop state, nested
returns and SQL predicates. The updated local Bun suite passed 3,042 tests
with 94.08% line coverage and 97.42% function coverage. The cross-language job
separately runs the native replay cases. The strict inventory still reported
1,792 incomplete contracts at line 240 of its pull request log. The pipeline
reported that inventory failure at line 289.
[Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48046420755/job/147410082603) ·
[Hosted coverage log](data/2026-12-07-continuation/48046420755-bun.log.gz) ·
[Local coverage log](data/2026-12-07-continuation/loops-break-sql-bun.log.gz) ·
[Pull request inventory and pipeline logs](data/2026-12-07-continuation/48046421867-inventory-and-pipeline.log.gz) ·
[Checks-only inventory log](data/2026-12-07-continuation/48046420755-inventory.log.gz)

The SQLite commit's hosted Rust run failed the indexed recurrence regression
at log lines 11362–11363. Its parser stores one state object per dialect.
Looking up the bounded draw flag replaced the object holding the indexed
query flag. That cleared the check for a second query before it could run.
Both checks and the ordered-query binding counter now share a single object.
Appending `SELECT 99;` to either special query exercises the guard.
[Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/48049891400/job/147421212889) ·
[Archived job log](data/2026-12-07-continuation/48049891400-rust-parity.log.gz) ·
[Local regression and native replay](data/2026-12-07-continuation/sqlite-query-guards.log.gz)

The _Loops/Downward for_ task requires all eleven numbers from 10 down to
0 in order. The independent Ada, Free Pascal, and Rust sources initially
failed in both readers at `reverse`, `downto`, and `.rev()` without
`.step_by()`, respectively. Nim treated `countdown` as a call and Visual
Basic ignored the `Step` clause. Both readers now use the signed loop
representation, with a negative step and an exclusive end for descending
ranges. The Nim reader handles qualified `system.countdown` with literal
controls. Visual Basic handles literal strides with a `Long` loop counter.
The tests cover signed ranges, equal endpoints, empty ranges, a non-unit
stride and unsafe controls. The independent Java and WAT sources produce the
pinned JVM class and WebAssembly module.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420055) ·
[Fixture instructions](../../../examples/rosetta/README.md#loopsdownward-for) ·
[Before and after logs](data/2026-12-07-continuation/loops-downward.log.gz)

The _Sum of first n cubes_ draft task requires the 50 prefix sums for term
indices 0 through 49. The SQLite writer previously rejected the reference's
two-state loop at planning. The reader rejected a recursive query with three
columns, including the ordinal. Both engines now carry several integer
state values in one row. Each iteration computes the next values from
that row before any assignment, and the final query orders its output by
the separate ordinal. A second query uses a fresh set of bindings. The
independent SQLite program squares a running triangular number and matches
all 50 values, including 0 and 1500625, in native execution and recursive
read-back from both engines.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420674) ·
[Before and after logs](data/2026-12-07-continuation/sqlite-parallel-state.log.gz)

The draft contract now covers 122 of 123 textual targets and both binary
formats. The reference checks an accumulated sum against the closed form.
Independent programs square the running triangular number and are exercised
through native execution and recursive read-back. The first run exposed
source constructs outside the supported reader grammars. Ada uses an explicit
long integer declaration, Fortran uses a separate assignment, Julia keeps
its accumulator local, Rocq uses an unannotated state rebinding within
`for_range`, and Jasmin stores the square before calling `println`. Swift 1
still requires a native toolchain.
[Fixture instructions](../../../examples/rosetta/README.md#sum-of-first-n-cubes) ·
[Native verification logs](data/2026-12-07-continuation/sum-first-cubes.log.gz)

### Exact output for Hello world/Newline omission

The pinned task requires the exact UTF-8 bytes for `Goodbye, World!`. The
contract covers 122 of 123 textual targets and both binary formats. Ada's
text runtime appended a newline at exit even after `Ada.Text_IO.Put`.
Both engines now use `GNAT.IO` for closed programs that print text fragments
and keep the output channel explicit. OpenGML uses a closed file-text
sequence on `/dev/stdout`. The native runner gives that sequence a POSIX pipe
because reopening the stdout socket from `spawnSync` produced no bytes.
SQLite uses the CLI's literal empty record separator for fragment queries and
restores normal line endings for subsequent statements. The readers recognize
these forms in both engines. The initial native sweep isolated Ada and two
assembly fixtures. The focused replay passed Ada, AArch64, NASM, Zig and both
binary formats, and the controlled sweep covers all 71 profiles.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/415862) ·
[Before and after logs](data/2026-12-07-continuation/hello-no-newline.log.gz)

Bun 1.4.5 transpiled literal Unicode in a `String.raw` template into visible
escape sequences. The minimal script prints the same literal text under Node
but fails its assertion under that Bun build. The affected verification
sources use ordinary templates with explicit backslashes where the target
syntax requires them. The upstream Bun fix already covers scripts and tests.
[Bun report](https://github.com/oven-sh/bun/issues/8745) ·
[Upstream fix](https://github.com/oven-sh/bun/pull/44833) ·
[Minimal reproduction](../../../experiments/issue-57-session/bun-raw-unicode.js)

The hosted Rust parity job for the cubes revision halted at line 727 on a
stale `data/parity/inventory-4.jsonl` fingerprint. Both Bun and Node verified
all 4,297 entries after the inventory was regenerated.
[Hosted parity job](https://github.com/link-foundation/universal-translator/actions/runs/48059875007/job/147460932569)

The checks-only run on the newline-omission revision failed in
`sqlite_script_output_preserves_literal_lines` at log line 11123. The test
expected the writer to reject a fragment. Fragment output is now supported,
so the regression verifies recursive equivalence for a fragment followed by
three lines, including embedded whitespace and an empty line. The focused
Rust replay passes.
[Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/48063236432/job/147470118561)

### Standard error as a separate output stream

The pinned task writes `Goodbye, World!` to standard error. The contract uses a
trailing LF and requires empty standard output. The previous observer returned
stdout and written files only, so it could accept a missing stderr write. The
new check compares both streams exactly, including missing or extra line ends.
`PrintError` represents the output operation in both engines. The mixed-stream
regression exercises stdout, stderr with a newline, and a Unicode fragment with
literal Rust format braces. The Groovy runner had a separate native path for
ordinary programs that bypassed stderr capture. It now uses the shared native
executor for all fixture runs.

The independent fixtures cover 47 formal targets and editions. Both engines
recognize Python's explicit `file=sys.stderr` and preserve dynamic destinations
as native calls. The fixtures also cover C and Objective-C's `fputs`, C++ stream
insertion, Go's `fmt.Fprintln`, and the stream arguments in Julia, Lua, PHP and
Ruby. Mixed-stream native execution verifies that the generated programs send
each string to its designated stream. The 71 controlled profiles use an
existing evaluation phrase with a quoted operation. The independent WebAssembly
binary uses a separate host import and the JVM class uses `System.err`. Both
binary readers recover the stderr operation and both textual machine writers
reproduce the stream in native execution. Ada's qualified GNAT stream, Bash's
file descriptor redirection and MATLAB's `fprintf` file identifier also pass
the pinned contract in both engines. Their mixed-stream regression preserves a
fragment on stdout and a line plus a fragment on stderr through every native
runner. Fortran uses the intrinsic `iso_fortran_env` error unit and preserves
nonadvancing writes. Pascal qualifies both `Write` and `StdErr` with
`System`. Both engines pass the mixed native streams and the pinned fixture.
The Fortran emitter avoids name collisions when it imports the error unit.
CIL reads the managed console's error writer and invokes `Write` or `WriteLine`
on it. Lean uses `IO.eprint` and `IO.eprintln`. Zig uses `std.debug.print` with
a literal format or a static string argument. Both engines pass the three pinned
native sources and translate a program that writes to both streams. The
recursive regression preserves Unicode, braces and a NUL in a fragment, and
rejects an unsupported Zig format and an incorrect CIL writer. Perl writes
UTF-8 bytes with `CORE::print STDERR`. Base R's `cat` takes the stderr
connection and leaves unknown file destinations as native calls. Swift uses
Foundation's standard error file handle. All three pass the pinned task and
the mixed-stream native probe in both engines. OpenGML writes to guarded
inherited file handles. Its GML 1.4 lexer treats backslashes as literal
characters, which doubled them in an earlier generated fragment. Both
translators now read and write the pinned runtime's plain string spelling.
SQLite uses `.output stderr` for scalar queries and independently changes the
row separator for fragments. Both translators reject unknown destinations and
queries whose output boundary cannot be established from the script.
Rocq now recognizes the stderr actions of its explicitly loaded host module.
The extracted OCaml code writes and flushes stderr, and both engines verify
its separation from the standard output actions.
The LLVM reader previously treated the host stderr call's global byte pointer
as an unsupported value. Both readers now check the external signature, the
constant's bounds and UTF-8 before lifting the call. Both writers pass an
explicit byte count and preserve embedded NUL. The independent program and
mixed-stream regression passed natively on LLVM 18.1.3 in both engines.
The assembly readers previously rejected the address loads in the
independent fixtures. NASM, GNU x86-64 assembly and AArch64 now verify the
external call, including the x86 alignment bridge when present. They lift the
specified range of read-only UTF-8 bytes and preserve NUL bytes within it.
Both engines verify the three pinned sources and the generated mixed-stream
probe. Swift 1 is the remaining textual target for this task.
[Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/413243) ·
[Fixture instructions](../../../examples/rosetta/README.md#hello-worldstandard-error) ·
[Before and after logs](data/2026-12-07-continuation/standard-error.log.gz) ·
[Native stream regression logs](data/2026-12-07-continuation/standard-error-native-calls.log.gz) ·
[WebAssembly and JVM regression logs](data/2026-12-07-continuation/standard-error-machine.log.gz) ·
[Ada, Bash and MATLAB regression logs](data/2026-12-07-continuation/standard-error-dialects.log.gz) ·
[Fortran and Pascal regression logs](data/2026-12-07-continuation/standard-error-diagnostic.log.gz) ·
[CIL, Lean and Zig regression logs](data/2026-12-07-continuation/standard-error-runtime-targets.log.gz) ·
[Perl, R and Swift regression logs](data/2026-12-07-continuation/standard-error-console-runtimes.log.gz) ·
[OpenGML and SQLite regression logs](data/2026-12-07-continuation/standard-error-opengml-sqlite.log.gz) ·
[Rocq regression logs](data/2026-12-07-continuation/standard-error-rocq.log.gz) ·
[LLVM regression logs](data/2026-12-07-continuation/standard-error-llvm.log.gz) ·
[Assembly regression logs](data/2026-12-07-continuation/standard-error-assembly.log.gz) ·
[OpenGML lexer](https://github.com/maiple/opengml/blob/8c128dcccb03beadfa0e5a11230adb2fd301594b/src/ast/Lexer.cpp#L242-L275) ·
[SQLite CLI output documentation](https://sqlite.org/cli.html#writing_results_to_a_file) ·
[Hosted release log on `37abb34d`](data/2026-12-07-continuation/ci-48073933520-release.log.gz)

The Rust job on `5ebbc12f` reached Clippy and failed on the Perl packed-text
decoder at job log line 10327. The compiler required fixed-size slice chunks.
The decoder still rejects an odd nibble and non-hexadecimal input. A local
Clippy check for the library and the machine dialect tests passed with warnings
denied. [Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/48085117066/job/147543938351) ·
[Archived failure excerpt](data/2026-12-07-continuation/48085117066-clippy.log.gz)

The checks-only run on `22b364d7` completed the three controlled For and
Downward For matrices at lines 337, 343 and 345. Each took roughly six minutes.
The combined command exceeded its 1,380-second budget at line 346 before
the countdown matrix reported a result. Two hosted groups retain all five
execution commands and the fixture drift check. The original shell phase
still invokes the two groups in order. All 52 focused workflow tests pass.
[Hosted loop timeout and local checks](data/2026-12-07-continuation/controlled-loops-split.log.gz) ·
[Hosted newline and stderr checks](data/2026-12-07-continuation/ci-48067868899-newline.log.gz)

The two hosted For groups subsequently passed on `d5d45828`. In the same
run, the combined controlled Continue and Break job finished its fixture checks,
six nested-loop regressions, and the 71-profile Continue comparison. At lines
355–356 the 660-second budget ended with exit 124 while Break was running.
Continue and Break now have independent matrix jobs with their original budget,
and the combined shell command still runs both. The 52 focused workflow tests pass.
[Hosted checks-only run](https://github.com/link-foundation/universal-translator/actions/runs/48076320010) ·
[Job log excerpts and local tests](data/2026-12-07-continuation/controlled-loop-transfer-split.log.gz)

The same checks-only run verified the native, binary, and controlled Newline
omission comparisons at lines 2117–2118. It verified the native and binary
Standard error comparison at line 2121. Lines 2122–2123 show the combined
1,380-second budget ending with exit 124 during the remaining controlled
stderr comparison. Each task now has a hosted job with its own existing
budget. The `rosetta` and `all` shell phases still run both tasks.
[Newline and stderr timeout and local checks](data/2026-12-07-continuation/rosetta-console-checks-split.log.gz)

### Sum of squares across text and binary targets

Both readers rejected an ECMAScript 5 array fill when another function used the same spelling as the writer's temporary counter. The writer now reserves counter names across functions before emitting them, including camel-case spellings of calls. Both Scala readers also treated `vector(offset)` as a call when the array type came from a parameter. They now resolve indexing against the visible binding, so a separate function with the same name still receives normal calls. [Before and after logs](data/2026-12-07-continuation/sum-of-squares-array-read-back.log.gz)

The contract applies the same five vectors to 29 native textual targets. Each engine compiles or interprets its generated programs, reads the independent programs back, and checks their output and recursive ontology. Native WebAssembly and JVM binary references also pass in both engines. Both engines also passed all 71 controlled profiles in both directions. The independent surface programs use a reverse traversal. Using one-word sample names preserves their bindings across controlled-language and JavaScript read-back. The inventory still lists 23 missing textual targets for this task. [Native matrix](data/2026-12-07-continuation/sum-of-squares-native.log.gz) · [Controlled matrix](data/2026-12-07-continuation/sum-of-squares-controlled.log.gz) · [Fixture instructions](../../../examples/rosetta/README.md#sum-of-squares)

The hosted checks on `ba288030` rejected the stale parity fingerprint for `machine-native-io.js` in Rust at log lines 721–734 and in two Bun tests. The JVM and .NET job also spent its 420-second install budget unpacking unrelated packages and stopped at `r-base-core` at lines 662–668. The regenerated inventory passes locally. The JVM and .NET job now uses a Scala and Groovy archive mode and skips the system packages. The rerun on `a937813f` reached 3,080 passing Bun tests and identified two workflow assertions that still expected the old archive step name and unindented fetches. The repaired assertions check all five fetches and exercise the two-archive mode with stubs. [Archived failure excerpts](data/2026-12-07-continuation/48088259236-translation-checks.log.gz) · [Bun failure and local regression](data/2026-12-07-continuation/native-archives-ci.log.gz) · [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48091474253/job/147572894925)

### D binary64 operands and decimal output

GDC printed the D Sum of squares mixed vector as `17.8281` because `writeln`
uses a shorter default format. The portable formatter searches for the shortest
decimal that round-trips to the same binary64 value and uses the existing
notation boundaries. It preserves negative zero, infinities and NaN. Both
readers recognize the exact formatter as part of output and keep the original
numbers in the recursive program.

With the formatter alone, the D program still printed `0.3` for `0.1 + 0.2`.
The D specification allows extra precision during constant evaluation. The
GDC reproduction gives `0.29999999999999999` with decimal literals and with
explicit double casts. It gives `0.30000000000000004` when each operand goes
through a non-inlined double function. A nested addition and subtraction also
needs the intermediate rounded to double. Both emitters use this boundary for
real literals and nested real operands, and both readers remove it only after
matching its definition. [D floating-point specification](https://dlang.org/spec/float.html#fp_const_folding) · [Native reproduction and tests](data/2026-12-07-continuation/d-binary64.log.gz)

The independently written D traversal passed all five Sum of squares vectors
against both translators and GDC. The contract now has 101 textual references
and both binary formats. [Native D and binary verification](data/2026-12-07-continuation/sum-of-squares-d.log.gz)

### R shortest decimal output

The native R `cat` call rounded the mixed Sum of squares vector to `17.82812`.
`cat` formats numeric arguments using R's display settings. Both writers now
pass real output to a base R routine that finds the shortest round-tripping
decimal. It preserves negative zero, infinities and NaN. Both readers recover
the original values from the exact formatter definition. Tests cover a
formatter name collision and mixed text, real and integer output.
[R cat reference](https://stat.ethz.ch/R-manual/R-devel/library/base/html/cat.html) · [R sprintf reference](https://stat.ethz.ch/R-manual/R-devel/library/base/html/sprintf.html)

R matched JavaScript on 866 seeded and boundary binary64 samples. Its reverse
traversal passed all five task vectors through both engines, including native
execution and recursive read-back. The task has 102 textual references and
both binary formats. [R regressions and native probes](data/2026-12-07-continuation/sum-of-squares-r.log.gz)

### C and Objective-C shortest decimal output

Both writers used `printf` with `%g`, whose default precision rounded the
Sum of squares mixed-vector result from `17.828125` to `17.8281`. Both
use a formatter that finds a shortest round-tripping decimal under the
standard C startup locale and rounding mode. Its result has an inline
buffer in a returned structure. Each argument has separate storage when
one output statement or text interpolation formats multiple real values.
Both readers match the formatter definition and then recover the real
expressions inside the output or interpolation. Previously generated
source using `%g` remains readable.

The focused regressions cover multiline source, a stored interpolation,
and a call with two different real results. Native C and Objective-C also
match JavaScript on 32,000 fixed and seeded binary64 samples per target.
The Sum of squares contract still needs typed array parameters in both
targets. [Before and after logs](data/2026-12-07-continuation/c-binary64-output.log.gz)

```sh
bun test js/tests/real-printing.test.js js/tests/real-numbers.test.js
cargo test --locked --test real_numbers c_family_binary64_output_uses_independent_text_results
bun examples/printing/verify-reals.mjs --require-all c objc
node --max-old-space-size=96 experiments/issue-23-real-printing-stress.mjs 32000 c objc
```

### OpenGML zero-length arrays

Both forms of `array_create(0, ...)` throw on the pinned OpenGML build. The
empty array literal allocates valid array data, so it reports a length of zero
and grows on an indexed write. The headless installer now applies that same
allocation in the zero-length constructor path and verifies both overloads,
indexed growth, and the existing nonzero fills. The generated Sum of squares
program completes with the patch. Its mixed vector still prints `17.82`
because OpenGML's default real-to-string conversion truncates to two decimal
places. [Upstream reproduction and repair](https://github.com/maiple/opengml/issues/21) · [Native outputs](data/2026-12-07-continuation/opengml-empty-array.log.gz)

### Visual Basic .NET array parameters

Both readers rejected `Function SumSquares(values As Double()) As Double`
at the opening parenthesis after `Double`. They now preserve the element
type when the parentheses follow either the parameter name or its type.
They resolve `values(index)` using the array binding in scope and retain
the type of a `Double` declaration with a whole-number initializer.

The independent Visual Basic program uses `ByVal vector() As Double` and
traverses the vector in reverse. An upper bound of `-1` allocates an empty
array. The .NET runtime matched all five vectors for the independent source
and both emitters. Both readers also recovered the recursive ontology.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-vb.log.gz)

See [Typed array parameters](array-parameters.md) for the Ada, Free Pascal,
Zig, GNU Octave and Perl changes and their native Sum of squares verification.

### December 18 question keys and hosted checks

The [question key audit](self-translation.md#december-18-question-and-answer-keys)
includes the generated Rust runtime comparison. In the
[partial log for run 50197177998](data/2026-12-18/ci-50197177998.partial.log.gz)
at 93848814, lines 504–520 show the inventory failure with 1,603 absent
contracts. Lines 12534–12538 show 3,511 passing Bun tests and two skips.
The next push canceled the workflow. GitHub could not return a log for
job 154818026497.

### December 18 positional arithmetic

The [three contracts](../../../examples/rosetta/README.md#positional-arithmetic)
passed the [focused checks](data/2026-12-18/positions.log.gz) for all 146
outputs. Run `bun experiments/issue-57-session/audit-contracts.mjs - 12740 14144 21575`
for all 123 textual profiles and both binary recoveries with JavaScript.
The native probes covered JavaScript, Python, C, Ruby, WebAssembly and
SQLite plus both binary formats. Inventory still fails with 195 fixture
sets and 1,598 absent contracts.

### December 18 Kotlin grammar and canceled checks

The [Kotlin replay](bulk-grammar-conversion.md#kotlin-statements-nested-comments-and-interpolation)
and PSI comparison cover all 195 fixtures. GitHub canceled two draft
runs when subsequent commits arrived. The partial logs for
[52fef280](data/2026-12-18/ci-50199820471.partial.log.gz) and
[df1386bd](data/2026-12-18/ci-50200128978.partial.log.gz) exclude
unavailable job logs 154818055347 and 154823992450 respectively.
The latter inventory failed with 1,601 absent contracts at lines 239–255.

### December 18 puzzles and catalog replay

The [five puzzles](../../../examples/rosetta/integer-search/README.md#puzzle-searches)
passed [JavaScript verification](data/2026-12-18/puzzles.log.gz) for
123 textual profiles, binary recoveries and native probes of JavaScript,
Python, C, Ruby, WebAssembly and SQLite. Reproduce the profile checks with
`bun experiments/issue-57-session/audit-contracts.mjs - 1122 10602 11125 12120 13964`.
The [inventory](data/2026-12-18/puzzles-inventory.log.gz) now has 203
populated fixture sets and 1,590 absent contracts.

The [complete import](data/2026-12-18/catalog.json.gz) verified all 47
digest-pinned sources in one run. The [two-page replay](data/2026-12-18/greeting-pyramid.jsonl.gz)
retained exact bytes and JavaScript meaning for 40 of 41 profiles on
page 19 and 38 on page 1122. NASM failed on section attributes and a
context-local macro. The pyramid also failed on SQLite and Rocq syntax.

The [Bash run](data/2026-12-18/ci-50209156104.log.gz) repeated the Markdown
warning at line 909 and the inventory failure at line 231. The
[whitespace run](data/2026-12-18/ci-50209553582.log.gz) reported the
inventory at line 230 before cancellation. The [Scala run](data/2026-12-18/ci-50213476845.log.gz)
passed 3,532 Bun tests with two skips at lines 12701–12704. Only inventory failed at line 508,
propagating to pipeline status at line 13013.

## NASM names and scaled addresses

NASM 2.16.01 accepted both a context-local definition and an ELF stack
section. The generated parser rejected both at the pinned revision. See
[the upstream reproducer](https://github.com/naclsn/tree-sitter-nasm/issues/7)
and [parser output](data/2026-12-18/nasm-upstream.log.gz). The importer
now extends the name fields independently so subtraction still works.
Horizontal extras leave newlines available as instruction boundaries.

[Five programs](data/2026-12-18/nasm-addresses.jsonl.gz) exposed another
problem. The outer precedence on binary expressions hid the distinct
precedences inside `rax + rcx * 8`. Keeping the inner levels restored the
grouping. Page 780 still spent 1,993,668 steps on register alternatives
and exhausted the four million step budget. Sharing prefixes inside the
register token reduced that cost to 137,104 steps. Compare the traces
[before](data/2026-12-18/nasm-trace-before.jsonl.gz) and
[after](data/2026-12-18/nasm-trace.jsonl.gz).

Run `bun test js/tests/grammar-catalog.test.js -t NASM` and
`node experiments/issue-57-session/nasm-syntax.mjs`.
The [22 syntax cases](data/2026-12-18/nasm-scanner.jsonl.gz) agreed with
[the assembler](data/2026-12-18/nasm-syntax.jsonl.gz). The
[203 successful readings](data/2026-12-18/nasm-replay.jsonl.gz) preserve
251,745 fragments. These checks cover source reading and assembly.
They do not establish native output equivalence for all tasks.

At 18e4d232 the [CI log](data/2026-12-18/ci-50214622285.log.gz) records
1,590 missing contracts at line 498 and identifies the inventory as the
only failing dependency at line 13017.

## SQL recursive queries

Page 1122 stopped at the first VALUES row. The pinned grammar required
SELECT, then accepted WHERE only inside FROM. SQLite accepted the three
queries that Tree-sitter 0.3.13 rejected. See the [upstream report](https://github.com/DerekStride/tree-sitter-sql/issues/438)
and [parser comparison](data/2026-12-18/sql-upstream.log.gz).
Allowing nonempty VALUES rows left [32 failures](data/2026-12-18/sql-values.jsonl.gz).
Three used WHERE without FROM, eight began with SQLite shell commands
and 21 exhausted the 200,000 memo cells.

The importer recognizes leading .print, .output stderr and .separator
lines separately from SQL. A comma in a projection is a single token.
Previously each comma triggered comparisons with every token rule,
including hundreds of keyword patterns. The parser can also commit to
a simple column, addition, table reference or equality filter at a
confirmed boundary. Other expressions retain the general alternatives.
Page 13343 now reads 22,911 characters within the same four million
steps. Compare [the earlier trace](data/2026-12-18/sql-trace-before.jsonl.gz)
with [the final trace](data/2026-12-18/sql-trace.jsonl.gz).

Run `bun test js/tests/grammar-catalog.test.js -t SQL` and
`node experiments/issue-57-session/trace-sql.mjs <grammar.json> 13343`.
Both tests passed, including malformed rows and command boundaries.
The [full replay](data/2026-12-18/sql-replay.jsonl.gz) preserved 454,134
fragments across all 203 programs and passed the JavaScript meaning checks.
[Eleven SQLite probes](data/2026-12-18/sql-native.log.gz) covered the
eight shell programs and pages 563, 1122 and 13343.
[Dollar quoting](data/2026-12-18/sql-dollars.jsonl.gz) still matches its fixtures.
At 69b95376 the [CI log](data/2026-12-18/ci-50215928078.log.gz) shows
1,590 missing tasks at line 230 and only that dependency failing at line 13018.
