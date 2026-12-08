# Issue 57 · Rosetta Code conformance

[Issue 57](https://github.com/link-foundation/universal-translator/issues/57) requires behavioral and ontology coverage for every Rosetta Code task and every supported language. On December 4, 2026, the wiki listed **1,792 distinct tasks** across its 1,363 programming and 429 draft task pages. The two translator implementations expose **123 target identifiers**, including 11 non-default formal editions. The scope includes controlled natural languages, SQL, machine text targets, and both binary input formats. [Programming tasks](https://rosettacode.org/wiki/Category:Programming_Tasks) · [Draft tasks](https://rosettacode.org/wiki/Category:Draft_Programming_Tasks)

The conformance inventory has **1,792 incomplete contracts across 123 textual target IDs**. Of these, 1,765 lack pinned contracts and 27 have partial fixtures. Full conformance remains open and PR 58 remains a draft. [PR 58](https://github.com/link-foundation/universal-translator/pull/58)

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

The December 6 recovery restores the Unicode and text-repetition work with
focused passing Node and Bun checks. Live membership still matches all 1,792
tasks. Two conformance regressions also reproduce on the recovered branch. A
fixture named `program.js` overwrites the program before execution, and the
binary check compares an independent binary's translation against the
JavaScript reference's structure. The runner now separates source and fixture
directories. The check compares a binary translation against the binary's own
decoded ontology, using the existing integer zero normalization for JavaScript
and TypeScript targets. Native execution still checks the binary against the
task's expected observations. The existing arithmetic fixtures verify the
normalization and reject modified translations. [Bulk and CI evidence](bulk-grammar-conversion.md) · [Live check log](data/2026-12-06-continuation/rosetta-live.log.gz) · [Updated fixture recipes](../../../examples/rosetta/README.md)

| Observation                                                                                                      | Root cause                                                                                                                                                                                                                                   | Verification                                                                                                                                                                                                                                                                                                                        |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Historical coverage can increase while complete tasks still fail.                                                | The sampler measures partially parsed lines, picks the first solution and caps code by line count. It omits task pages that yielded no matching section. Its denominator and success condition differ from the issue's.                      | Inspect [the historical sampler](../../../scripts/rosetta-code.mjs) and compare the pinned inventory with its [historical report](../issue-8/data/rosetta-code/README.md).                                                                                                                                                          |
| The previous JavaScript engine expected `{` at the inner `for` in _100 doors_.                                   | Both subject parsers sent C-style and range loops directly to a block parser. Classic-header detection also looked past the closing parenthesis and could count the semicolon of a lone `for…of` body as a header separator.                 | Run the [reproduction](../../../experiments/issue-57-100-doors.mjs). Both [JavaScript](../../../js/tests/for-each.test.js) and [Rust](../../../rust/tests/for_each.rs) regressions cover nested single statements and a terminated `for…of` body. [Pinned specification](https://rosettacode.org/wiki/Special:PermanentLink/420243) |
| The wiki's Python, Rust and C solutions to _100 doors_ reach different failures.                                 | The profiles cover only part of each source grammar and its ontology lowering. Observed boundaries include the third `range` argument, Rust array repeat initialization, and C array declarators.                                            | Inspect the [pinned implementations](https://rosettacode.org/wiki/Special:PermanentLink/420243) and run strict translation of the selected language section. [Sample diagnostics](data/sample-diagnostics.txt)                                                                                                                      |
| _Repeat a string_ can parse while yielding a different observable result.                                        | The previous Python reader represented string repetition as numeric multiplication and the JavaScript emitter performed numeric coercion. A sample JavaScript reader rejects the corresponding unbound `.repeat` member call.                | Translate `print('ha' * 5)` from Python to JavaScript and compare the two runtimes. [Pinned specification](https://rosettacode.org/wiki/Special:PermanentLink/418530)                                                                                                                                                               |
| The _Hello world/Text_ browser example may translate while retaining `document.write` in a target without a DOM. | An unresolved host API can survive source reading as an opaque call. Cross-target behavior needs an explicit host capability and a mapping with the correct output semantics.                                                                | Translate a `document.write` call into Python and observe the unresolved call. [Pinned specification](https://rosettacode.org/wiki/Special:PermanentLink/420471)                                                                                                                                                                    |
| Binary input and target-runtime validation remain incomplete.                                                    | The WebAssembly and JVM binary decoders cover a narrow instruction and runtime subset. Several native adapters lack exact-edition execution, and the GML adapter has no runner. The SQL profile implements selection queries.                | Inspect [machine coverage](../../REQUIREMENTS.md#ut-169-complete-grammar-coverage-and-language-editions), the [native runner inventory](../../../examples/programs/verify-native.mjs) and the [query case study](../issue-16/QUERIES.md).                                                                                           |
| Local Rust verification hit the container memory limit.                                                          | The `meta-language` dependency compiler was killed by the cgroup while using one job with debug symbols and incremental compilation disabled. Rust verification needs a runner with more than the local 2.92 GiB available to the container. | [Local observations](data/local-observations.txt)                                                                                                                                                                                                                                                                                   |

The pinned-source diagnostic queries historical revision IDs and verifies the returned wikitext against the revision's SHA-1. It tries every bounded code block in the language sections recognized by the historical extractor. Across 15 selected tasks, 204 of 967 blocks translated to JavaScript in strict mode and 192 reached recursive ontology equivalence. In 27 task-and-language pairs, the first equivalent block was later than the section's first block. The archive retains page IDs, revisions, checksums and candidate counts. The diagnostic only parses source and generated text. Some blocks are fragments, and the counts supply no native or task-level conformance evidence. [Diagnostic](../../../experiments/issue-57-session/rosetta-pinned-coverage.mjs) · [Selected tasks](data/2026-12-06-continuation/pinned-source-sample.jsonl.gz)

A full run of eight shards covered all 1,792 pinned pages. The archived page IDs, revisions, titles and categories match the catalog. Of these pages, 1,783 contain sections mapped to the extractor's 33 base-language identifiers. The diagnostic found 40,318 candidate blocks in 28,838 task-and-language pairs. It skipped 197 at the resource limit, translated 3,542 and found 3,190 recursively equivalent blocks across 734 tasks. In 603 of the 2,472 matching pairs, the first equivalent block was later than the first block. The remaining coverage work includes runnable independent programs, the other target identifiers and observations in both engines. [Full candidate report](data/2026-12-06-continuation/pinned-source-catalog.jsonl.gz)

Both engines now lower Python text repetition with integer and Boolean counts to existing portable functions, loops and branches. Six behavioral regressions failed before the fix; all seven shared cases pass afterward, including the numeric control. The finite native probe checks 28 observations across Python, JavaScript, C and C++. The [text repetition investigation](text-repetition.md) records operand ordering, inferred result types, Unicode and collision coverage. Full task and edition coverage remains incomplete.

The independent Python _100 doors_ program previously failed at the third `range` argument on line 3. Both readers now keep the explicit step on the recursive `CountingLoop` node, and both Python writers emit it. In the native regression, the task prints all ten squares, signed steps select the expected values, the three bound arguments are evaluated once in order, and a zero step raises `ValueError` before the body runs. Each emitted program is read back into the same ontology through the JavaScript engine. The full task still needs stepped-range lowering to other targets and both binary reader paths. [Python range semantics](https://docs.python.org/3/library/stdtypes.html#ranges) · [Native experiment](../../../experiments/issue-57-session/python-stepped-range.mjs) · [Local evidence](data/2026-12-06-continuation/python-stepped-range.log.gz)

English previously rejected the same ontology with `does not support stepped-range`. The controlled-language readers and writers now preserve the exclusive bound and explicit step in 25 profiles. Profiles with restricted vocabularies use the quoted operation name `range` within their established loop wording. The `--natural` probe checks vocabulary and ontology equivalence, then emits Python and runs all four cases for each profile. Machine targets still need their own lowering, and the original binary paths remain incomplete. [Experiment](../../../experiments/issue-57-session/python-stepped-range.mjs) · [Local verification](data/2026-12-06-continuation/natural-stepped-range.log.gz)

Both source engines emit and recognize a lazy signed integer range for ECMAScript 2015 and TypeScript. The previous writers rejected the independent Python _100 doors_ program. Node and Bun now verify all ten printed squares and six other runs covering bound evaluation order, assignment to the loop index, empty intervals, Boolean inputs, the safe integer limit, helper naming, and a zero step. This lowering implements the scoped counting-loop ontology with safe integers. Python's function-scoped loop variable, arbitrary-precision ranges and JavaScript ES5 still need lowering. The original WebAssembly and JVM inputs remain incomplete. [Native experiment](../../../experiments/issue-57-session/ecmascript-stepped-range.mjs) · [Regression log](data/2026-12-06-continuation/ecmascript-stepped-range.log.gz)

Eight additional independent _100 doors_ programs compute the squares directly. Under both Node and Bun, C++, Go, Java, Kotlin, PHP, Ruby, Swift and TypeScript each print the ten expected door numbers. The JavaScript engine also verifies recursive read-back and executes each generated translation of the reference simulation. [Native experiment](../../../experiments/issue-57-session/100-doors-squares.mjs) · [Regression log](data/2026-12-06-continuation/100-doors-squares.log.gz)

Both WebAssembly readers now recognize `env.print_integer(i32)` and lift signed `i32.const` values and typed locals alongside the existing `i64` and static text support. The earlier decoder rejected the import type at byte 15. The native regression prints zero from an untouched local, both signed 32-bit limits, a 64-bit value and static text. The generated JavaScript and Python match the native output through Node and Bun. Isolated Rust reader tests pass, and the hosted CLI check runs the same native comparison. The original _100 doors_ binary now reaches its first structured `loop` at byte 132. It also needs integer arithmetic and mutable linear memory. [Native fixture](../../../examples/programs/binary/wasm-integer-widths.wat) · [Native experiment](../../../experiments/issue-16-wasm-binary.mjs) · [Regression log](data/2026-12-06-continuation/wasm-integer-widths.log.gz)

The compiled _100 doors_ program uses `local.tee` to update its loop index and carry the value into the comparison. The earlier readers rejected this instruction. Both now preserve the value on the operand stack even when a later instruction overwrites the local. The expanded fixture exercises both widths and checks operand validation. Generated JavaScript and Python match the native WebAssembly output. [Instruction semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-local-tee) · [Regression log](data/2026-12-06-continuation/wasm-local-tee.log.gz)

Both WebAssembly readers now lift empty-signature loops and blocks that keep no values across frame boundaries. The native regression verifies nested loops, a nonzero signed backedge condition, forward conditional exits and a loop without a backedge. The generated JavaScript and Python match native execution and read back into the same recursive ontology. Branches leaving outer frames, value-producing frames and early loop backedges report unsupported control flow. The _100 doors_ binary passes its first loop marker and reaches `i32.add` at byte 138. [Control semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-br-if) · [Native fixture](../../../examples/programs/binary/wasm-structured-control.wat) · [Regression log](data/2026-12-06-continuation/wasm-structured-control.log.gz)

Both readers lower `i32.add` to an integer helper that handles positive and negative wrap without computing a signed value outside the 32-bit range. The earlier decoder rejected the opcode. The native fixture checks both wrap boundaries, equal extremes, mixed signs and ordinary addition. JavaScript and Python match native output and recursive read-back. The generated C also matches under UndefinedBehaviorSanitizer. The original _100 doors_ module reaches `i32.load` at byte 151. [Integer addition semantics](https://webassembly.github.io/spec/core/exec/numerics.html#op-iadd) · [Native fixture](../../../examples/programs/binary/wasm-i32-add.wat) · [Regression log](data/2026-12-06-continuation/wasm-i32-add.log.gz)

Both readers also lift the eleven `i32` comparison opcodes and preserve their numeric zero or one results. The native regression includes comparisons between operands with opposite signs, equal operands and both signed limits. JavaScript and Python match the native output for all 26 observations, and the readers reject an `i64` operand for `i32.eqz`. The pinned _100 doors_ binary uses `i32.eqz`, `i32.ne` and `i32.lt_u` after its first memory load. [Native fixture](../../../examples/programs/binary/wasm-i32-comparisons.wat) · [Regression log](data/2026-12-06-continuation/wasm-i32-comparisons.log.gz)

Both readers lift `i32.load` and `i32.store` in modules with fixed private memory. The native fixture verifies little-endian words, unaligned addresses, overlapping active data segments, and the last valid four-byte access. Tests compare out-of-bounds loads and stores with native traps. The pinned _100 doors_ WebAssembly binary now prints the ten expected squares when translated to JavaScript or Python through Node or Bun, and both translations pass recursive read-back. The Rust reader passes six isolated tests. Hosted Rust CLI verification and the JVM translation of the pinned program remain open. The C emitter currently requires a local handler for a translated trap. [WebAssembly load semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-load-num) · [WebAssembly store semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-store-num) · [Native fixture](../../../examples/programs/binary/wasm-i32-memory.wat) · [Regression log](data/2026-12-06-continuation/wasm-i32-memory.log.gz)

Both JVM readers lift `newarray`, reference locals, element loads and stores, and `arraylength` for straight-line integer and Boolean arrays. The earlier reader rejected the fixture's first `newarray` at byte 298. The native regression checks zero fill, assignment through an alias, a value read before a later write, reference reassignment and length. The emitted JavaScript matches the JVM output and reads back into the same ontology. Both readers also report unsupported primitive types, negative lengths, invalid indices and mismatched element instructions. The original _100 doors_ class now reaches the first loop branch, `if_icmpgt` at byte 345. [JVM array instructions](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.newarray) · [Fixture recipe](../../../examples/rosetta/README.md#100-doors-binary-fixtures) · [Regression log](data/2026-12-06-continuation/jvm-primitive-arrays.log.gz)

Both JVM readers lift narrow and wide `iinc` with signed 32-bit wraparound. The Java 8 fixture exercises increments at both immediate widths, all signed immediate limits, and the old operand carried across a postfix increment. JavaScript, Python, C and WAT match the native JVM output. JavaScript and Python also pass recursive read-back. The earlier readers stopped at the first `iinc`; they report invalid local slots and other `wide` instructions explicitly. The pinned _100 doors_ JVM class also uses `iinc` and still requires structured branching. [JVM increment instruction](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.iinc) · [Native fixture](../../../examples/programs/binary/LocalIncrement.java) · [Regression log](data/2026-12-06-continuation/jvm-local-increment.log.gz)

Both JVM readers lift forward integer conditions with empty incoming operand stacks after the comparison. They validate stack maps, support nested `if` and `else` regions, and keep a local visible after both arms initialize it. The earlier reader rejected the fixture's first `iflt`. JavaScript, Python, C and WAT match the native JVM output, and JavaScript and Python pass recursive read-back. The pinned _100 doors_ JVM class still needs loop backedges and branches carrying operands. [JVM comparison instructions](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.if_cond) · [Native fixture](../../../examples/programs/binary/IntegerBranches.java) · [Regression log](data/2026-12-06-continuation/jvm-forward-branches.log.gz)

Both JVM readers lift nested pre-tested loops with one forward exit and a trailing `goto`. They validate the backedge against its header stack map and discard numeric constants that a subsequent iteration could change. The Java 8 fixture checks a growing inner loop, a skipped body, and a loop-carried counter read after exit. JavaScript, Python, C and WAT match the native JVM output, and JavaScript and Python pass recursive read-back. The pinned _100 doors_ class reaches variable subtraction at byte 350. [JVM jump instruction](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.goto) · [Native fixture](../../../examples/programs/binary/IntegerLoops.java) · [Regression log](data/2026-12-06-continuation/jvm-pretested-loops.log.gz)

Both JVM readers lift signed 32-bit addition and subtraction with wraparound. The Java 8 fixture covers both signed boundaries, minimum-value subtraction, and operands carried through a loop. The previous readers rejected the first overflowing result. JavaScript, Python, C and WAT match the native JVM output, and JavaScript and Python pass recursive read-back. The pinned _100 doors_ class reaches a dynamic Boolean array index at byte 362. [JVM addition](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.iadd) · [JVM subtraction](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.isub) · [Native fixture](../../../examples/programs/binary/IntegerWrap.java) · [Regression log](data/2026-12-06-continuation/jvm-wrapping-arithmetic.log.gz)

Both JVM readers lift dynamic indices on fixed-length primitive arrays. The runtime checks the signed lower and upper bounds before an element access. A dynamic write clears the reader's knowledge of the elements for every alias of that array. The Java 8 fixture verifies a successful indexed store and load, a negative store index, and a load at the upper bound. Generated JavaScript and Python match the JVM's termination behavior and pass recursive read-back. The pinned _100 doors_ class now reaches the conditional that carries its destination array and index on the stack at byte 365. [JVM array load](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.iaload) · [Native fixture](../../../examples/programs/binary/ArrayBounds.java) · [Regression log](data/2026-12-06-continuation/jvm-dynamic-array-indices.log.gz)

Both JVM readers lift short constant-valued conditionals that keep earlier values on the operand stack. They validate the branch and join frames and keep the result an integer. The Java 8 fixture checks both arms, validates a corrupted join frame, and exercises arrays and an output receiver beneath the branch result. JavaScript, Python, C and WAT match the native fixture. The pinned _100 doors_ JVM and WebAssembly binaries now both print all ten squares natively and through generated JavaScript and Python in Node and Bun. Both generated programs pass recursive read-back. The hosted check runs the same comparison through the Rust CLI. [Native fixture](../../../examples/programs/binary/BranchValues.java) · [Pinned binary experiment](../../../experiments/issue-57-100-doors.mjs) · [Regression log](data/2026-12-06-continuation/jvm-conditional-stack-values.log.gz)

Both WebAssembly readers now preserve the `i32` and `i64` widths of defined functions' parameters and single results. The native fixture checks mixed parameter order, nested calls, both result widths and a write to an integer parameter. Two malformed mutations test argument and result validation. Node and Bun each matched native output through generated JavaScript and Python and passed recursive read-back. The pinned _Repeat a string_ binary moves from function signature rejection at byte 25 to a mutable global read at byte 160. [Native fixture](../../../examples/programs/binary/wasm-numeric-signatures.wat) · [Regression log](data/2026-12-06-continuation/wasm-numeric-signatures.log.gz)

Both readers lift immutable integer globals as constants and share mutable integer globals among a program's private functions when `main` is the sole function export. One array initialized in `main` preserves changes across nested calls and leaves the original bytecode's local indices addressable. The native fixture covers both widths, an operand saved before a call mutates a global, and rejected writes to an immutable global or with the wrong width. Generated JavaScript and Python match native output and pass recursive read-back. The pinned _Repeat a string_ binary now reaches `i32.mul` at byte 171. [Native fixture](../../../examples/programs/binary/wasm-globals.wat) · [Regression log](data/2026-12-06-continuation/wasm-globals.log.gz)

Both readers lift `i32.sub`, `i32.mul` and `i32.and`. The generated multiplication uses wrapping addition on at most 31 low bits and accounts for the sign bit separately. The generated bitwise AND retains each shared bit, including the sign bit. The fixture checks positive and negative wraparound and products that would lose precision if evaluated directly as JavaScript numbers. JavaScript, Python and C match native output and pass recursive read-back. The C executable also passes with the undefined-behavior sanitizer enabled. The pinned _Repeat a string_ binary now reaches `memory.copy` at byte 208. [Native fixture](../../../examples/programs/binary/wasm-i32-arithmetic.wat) · [Regression log](data/2026-12-06-continuation/wasm-i32-arithmetic.log.gz)

Both readers lift `memory.copy` in fixed linear memory. They check the full source and destination ranges before writing and choose the direction that preserves overlapping bytes. The native fixture checks both directions and a zero-length copy at the memory boundary. Separate tests check native and translated traps on out-of-bounds copies. The pinned _Repeat a string_ binary now reaches the restriction on using linear memory from a private function that calls the host text printer. [WebAssembly copy semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-memory-copy) · [Native fixture](../../../examples/programs/binary/wasm-memory-copy.wat) · [Regression log](data/2026-12-06-continuation/wasm-memory-copy.log.gz)

The readers now share fixed linear memory across private calls when `main` is the only function export. One byte array is initialized in `main` and passed separately from mutable globals. The fixture writes through one private function, copies through another and observes both locations through a third. The pinned _Repeat a string_ binary still reaches the restriction on modules that combine linear memory operations with the host text imports. [Native fixture](../../../examples/programs/binary/wasm-shared-memory.wat) · [Regression log](data/2026-12-06-continuation/wasm-shared-memory.log.gz)

Both WebAssembly readers now lift UTF-8 reads from mutable linear memory. The old reader rejected the regression fixture at byte 159 and the pinned _Repeat a string_ binary at byte 211. The fixture checks computed and literal addresses, replacement of malformed bytes, retention of a leading BOM and a NUL, and the lifetime of a decoded text value after the original bytes change. A separate mutation checks the range failure after earlier output. Node and Bun verified the pinned binary against generated JavaScript, Python and TypeScript and checked recursive ontology read-back. The Rust reader passes the fixture and the hosted check exercises the full Rust CLI. The independent JVM implementation remains open. [UTF-8 decoding](https://encoding.spec.whatwg.org/#utf-8-decoder) · [Native fixture](../../../examples/programs/binary/wasm-memory-text.wat) · [Pinned binary experiment](../../../experiments/issue-57-session/repeat-a-string-binaries.mjs) · [Regression log](data/2026-12-06-continuation/wasm-memory-text.log.gz)

Both JVM readers lift private static methods with integer or text parameters and integer, text or void returns. The Java 8 fixture exercises forward calls, overload resolution by descriptor, a two-slot `long` parameter, reassignment, a text stack map and ordered output from a void method. JavaScript and Python match the native JVM and pass recursive read-back in Node and Bun. Isolated Rust reader tests verify the resulting calls and detect corrupted invocations and returns. The pinned _Repeat a string_ class advances from the method table at byte 486 to the `new StringBuilder` instruction at byte 540. [Native fixture](../../../examples/programs/binary/PrivateCalls.java) · [Comparison](../../../experiments/issue-57-session/jvm-private-calls.mjs) · [Regression log](data/2026-12-06-continuation/jvm-private-methods.log.gz)

Both JVM readers can lower a private, default-constructed `StringBuilder` to a mutable text slot. The fixture checks independent objects, aliases, a snapshot taken before later appends, and an append argument that reads and mutates the receiver before the enclosing call. The readers verify initialization and the class and method descriptors. The pinned _Repeat a string_ JVM class and WebAssembly module now match native execution through generated JavaScript, Python and TypeScript in Node and Bun. Each translation passes recursive read-back. The Rust reader passes the builder fixtures in isolation and the hosted check runs the same native comparison through the Rust CLI. [JVM allocation](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-6.html#jvms-6.5.new) · [Java StringBuilder](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StringBuilder.html) · [Native fixture](../../../examples/programs/binary/StringBuilders.java) · [Regression log](data/2026-12-06-continuation/jvm-string-builders.log.gz)

The Java source reader previously emitted `new StringBuilder()` in JavaScript without a binding. Translating the pinned `Main.java` and running the result under Node reproduced a `ReferenceError`. Both source readers now lift an unaliased local standard builder when its uses are standalone appends of non-null text or calls to `toString()`. The rule recognizes text literals, snapshots of the same builder, and unchanged text parameters supplied as literals at every call site in the source. It preserves custom classes, escaped references, numeric overloads, and nullable parameters for ordinary source handling. The pinned Java source passes the Rosetta Code probe in Node and Bun. A second fixture compares native Java output with generated JavaScript, Python and TypeScript and checks recursive read-back for snapshots and Unicode. The hosted check repeats these comparisons through the Rust CLI. [Snapshot fixture](../../../examples/rosetta/repeat-a-string/StringBuilderSnapshots.java) · [Native comparison](../../../experiments/issue-57-session/java-string-builders.mjs) · [Regression log](data/2026-12-06-continuation/java-source-string-builders.log.gz)

The independent C implementation of _Greatest common divisor_ passed native execution. The equivalence checker still rejected its JavaScript translation because it compared the original C remainder with a JavaScript expression that adds zero to eliminate signed integer zero. Both checkers now apply the same source normalization as their writers for C, C++, and Objective-C translations to JavaScript and TypeScript. The regression accepts generated output and rejects a hand-written edit that removes the correction. Node and Bun each pass 97 focused tests. Both runtimes verify all nine results through the JavaScript engine for the independent C, Go, Python, Ruby, Rust, and TypeScript programs. The contract still lacks 116 independent source identifiers, including native WebAssembly and JVM inputs. [Fixture recipe](../../../examples/rosetta/README.md#greatest-common-divisor) · [Regression log](data/2026-12-06-continuation/rosetta-790.log.gz)

The native observer assumed `Main.class` and rejected a packaged Java class that the JVM could run. It now resolves `this_class` from the class file and writes the fixture under its declared package. The regression uses a supplementary Unicode character in the name, a lambda with an `InvokeDynamic` entry, and an argument containing a space. The native run succeeds without requiring the translator to lift the lambda. [Native experiment](../../../experiments/issue-57-session/jvm-entry-class.mjs) · [Regression log](data/2026-12-06-continuation/jvm-entry-class.log.gz)

The upstream Tree-sitter grammar required `RETURNS` even when PostgreSQL derives a function's result type from `OUT` or `INOUT` parameters. The Links importer now makes the whole result clause optional. It still requires a type after an explicit `RETURNS`. Like PostgreSQL's raw parser, the grammar accepts omission before DDL validates the result type. The differential regression checks explicit and implicit result types, SQL and PL/pgSQL bodies, and concrete source reconstruction. [PostgreSQL function parameters](https://www.postgresql.org/docs/17/sql-createfunction.html#SQL-CREATEFUNCTION-PARAMETERS) · [Tree-sitter SQL report](https://github.com/derekstride/tree-sitter-sql/issues/437) · [Regression log](data/2026-12-06-continuation/sql-implicit-result.log.gz)

The checks-only Rust run at `d8d5fe0c` failed with `E0308` at line 8608 during Clippy because the Lean regression passed `Options` to `Translator::translate`, which expects `Mode`. The same call pattern appeared in the CIL and Jasmin regressions. All three tests now pass `Mode::default()` to the convenience method. [Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47731838761/job/146363122076) · [Compiler diagnostic](data/2026-12-06-continuation/rust-fixture-mode.log.gz)

The checks-only Rust run at `a908b12a` reached the all-targets Clippy check and failed with `E0061` on lines 8617–8678 of the job log. The stepped range tests called `Translator::from_meta` without its source-language argument. All six affected calls now pass the Python source language, including the two ECMAScript regressions added after that run. [Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47743674038/job/146392446396) · [Compiler diagnostics](data/ci/47743674038-rust-range-tests.txt.gz)

_Hello world/Text_ and _Empty program_ now have independent sources in all 71 advertised controlled-language profiles. Node and Bun each verified the vocabulary and recursive ontology and ran 284 JavaScript programs, covering the independently written and generated paths. Both contracts still lack sources in some formal targets and editions. [Fixture recipe](../../../examples/rosetta/README.md#controlled-language-fixtures) · [Local verification](data/2026-12-06-continuation/rosetta-controlled-text.log.gz)

An independent Rocq greeting previously failed on its literal line ending. Single-line string evaluations were silently skipped. Both readers now accept multiline Rocq literals and preserve the text of literal `Eval compute` and `Eval vm_compute` commands as output statements. The native observer collects the evaluated strings in order. The regression checks doubled quotes, a literal backslash, UTF-8, multiple evaluations, empty output and a result without a final newline. [Fixture recipe](../../../examples/rosetta/README.md#independent-rocq-fixtures) · [Regression log](data/2026-12-06-continuation/rocq-literal-output.log.gz)

The independent Objective-C greeting and empty program run under Clang. Each task also passes the generated Objective-C run and recursive ontology read-back through the JavaScript engine in Node and Bun. [Fixture recipe](../../../examples/rosetta/README.md#independent-objective-c-fixtures) · [Native checks](data/2026-12-06-continuation/rosetta-objc.log.gz)

The _File input/output_ task requires writing a file. The current SQL target supports top-level selection queries, and strict translation of `examples/programs/write-entire-file.js` reports unavailable `readFile` and `writeFile` bindings. The same SQL profile rejects _FizzBuzz_ with `non-query-program`. A target capable of these tasks would require a specified SQL dialect or host integration with a program model and an explicit file-effect contract. These tests currently fail against the advertised query profile. [File input/output revision](https://rosettacode.org/wiki/Special:PermanentLink/420389) · [SQL target contract](../issue-16/QUERIES.md)

The native _File input/output_ reference originally failed with `ERR_MODULE_NOT_FOUND`. The observer copied the program to a temporary directory without the common-library module that the translators emit. The observer now copies those modules next to the executable source for JavaScript, TypeScript, Python, Ruby and Rust. A fixture with the same name as a module stays in the working directory. The pinned contract checks replacement of existing bytes and creation of an empty file. The JavaScript engine passes native execution and ontology read-back for all five textual paths. Both binary fixtures pass native execution. [Regression and native logs](data/2026-12-06-continuation/rosetta-file-io.log.gz) · [Task and reproductions](../../../examples/rosetta/README.md#file-inputoutput)

The original WebAssembly fixture copied files through UTF-8 text imports, which cannot preserve invalid UTF-8. Both readers initially rejected the independent byte fixture at `env.read_file_bytes`. They now distinguish file byte handles from path and text handles, execute writes in order and preserve the host's numeric zero return. The pinned contract checks all 256 octets with exact Base64 file observations. The independent program also verifies earlier bytes survive a later overwrite. Recursive read-back caught a separate Ruby discrepancy. Both readers previously used the generic line-print mapping for Ruby `print`. Ruby now maps `print` to a write without an added newline and `puts` to line output. The focused regression checks that both forms share the same line. [Before and after logs](data/2026-12-06-continuation/wasm-file-bytes.log.gz) · [Fixture source](../../../examples/programs/binary/wasm-file-bytes.wat)

WebAssembly text initially failed translation with `wat does not support file-bytes`. Its existing stack representation places integer arrays in linear memory. Both translators now use that representation for file bytes and read the matching host imports back into the existing ontology. The independent WAT source passes all three pinned copy cases. The native regression also writes a mutated input array and a literal array and verifies rejection of an integer outside the byte range. The isolated Rust harness checks the production WAT reader and emitter. [Independent WAT source](../../../examples/rosetta/file-input-output/copy.wat) · [Regression and native logs](data/2026-12-06-continuation/wat-file-bytes.log.gz)

On December 7, the independent _FizzBuzz_ programs matched the expected 100 lines. The first translation probe failed at WebAssembly opcode `0x50` at byte 132, variable JVM arithmetic at byte 380 and the ordinary WAT instruction `loop $next`. After adding numeric comparisons and remainder, the binaries reached a WebAssembly `if` and a JVM branch to its enclosing forward join. The binary readers now recover the empty-signature WebAssembly arms and recognize the exact shared JVM target when both inner arms reach it. The direct WAT readers recover nested conditions and loops with a final branch back to the innermost loop. A mutated class that jumps to a different target is rejected. Signed remainder checks cover negative operands and division by zero after earlier output. The partial contract still lacks independent programs for 117 language identifiers. [Fixture recipe](../../../examples/rosetta/README.md#fizzbuzz) · [Before and after logs](data/2026-12-06-continuation/fizzbuzz-control-flow.log.gz)

The expanded _FizzBuzz_ probe found two more failures. The Bash lexer discarded the dollar sign of a variable expansion. The reader therefore used one interpretation for bare literal words and unquoted variable expansions. Both readers now keep the sign and lift bare words to text. The conformance verifier also compared the returned program against the first JavaScript program without accounting for the intermediate language. It now checks both edges against the language each program actually uses and still checks native and returned output. The C and C++ probes exercise this distinction because the return translation normalizes integer remainder to positive zero. In total the expanded contract covers 23 targets and requires 100 further independent programs. [Focused regressions and probe logs](data/2026-12-06-continuation/fizzbuzz-editions.log.gz)

The original independent Go program used an expressionless switch. The reader attempted to parse it as an expression statement and failed at the opening brace. Both implementations now lift the cases in source order, short-circuit comma-separated tests, and defer the default until every test fails. The Go and generated JavaScript executions agree on the order of observable case tests, and both FizzBuzz translations match the pinned output. Explicit control transfers inside the switch still produce an unsupported statement diagnostic. [Go specification](https://go.dev/ref/spec#Expression_switches) · [Before and after logs](data/2026-12-06-continuation/go-switch.log.gz)

The independent Pascal greeting exposed a case-sensitive lookup of standard output procedures in an otherwise case-insensitive language. The earlier translation emitted unresolved JavaScript calls for lower-case and mixed-case spellings of `Write` and `WriteLn`. Both ontology readers now match the dialect's output procedures according to its case rules. The contracts have fixtures for 116 target IDs for _Hello world/Text_ and 117 for _Empty program_ after adding Ada, D, Groovy, Nim, Pascal, Scala 3 and Zig. The native probes execute each independent source, run generated translations and compare recursive ontology in both directions. [Before and after logs](data/2026-12-06-continuation/hello-empty-seven.log.gz)

Dart 3.6.0, Julia 1.11.2 and GNU Octave 8.4.0 pass the two native task probes with the JavaScript engine under Node and Bun. The Octave run verifies the advertised MATLAB/Octave profile using its configured native runner. The greeting now has 119 of 123 target sources and the empty program has 120. [Native execution and read-back logs](data/2026-12-06-continuation/hello-empty-dart-julia-octave.log.gz)

_Hello world/Text_ exposed a gap between the SQL relation reader and SQLite's batch output. The reader required `FROM` even though SQLite evaluates a source-free selection against one implicit row. Both engines now map literal text rows in the headerless script profile to portable line output. The focused checks cover quoted apostrophes, path separators, Unicode, tabs, embedded line feeds and an empty string. The profile refuses controls that SQLite can escape or truncate, and leaves table queries as relation operations. Node and Bun run the independent SQL source and generated translations, bringing both task contracts to 120 source targets each. [SQLite selection rules](https://sqlite.org/lang_select.html) · [Regression and native logs](data/2026-12-06-continuation/sqlite-literal-output.log.gz)

The pinned OpenGML source build failed because its custom SCons decider tried to compare a timestamp on a node where SCons did not provide one. SCons's `timestamp-match` decider restored the build. The resulting interpreter chose version mode whenever stdin was redirected, even when it received a script path, and the CLI discarded execution's status. The headless installer patches those paths. The original CLI fails the piped-input regression, and the patched runner checks empty output, exact UTF-8 and a nonzero exit on a script error. _Hello world/Text_ and _Empty program_ each advance to 121 source targets with their standalone GML scripts. [Build report](https://github.com/maiple/opengml/issues/14) · [CLI report](https://github.com/maiple/opengml/issues/15) · [Regression and native logs](data/2026-12-06-continuation/opengml-headless.log.gz)

The _Leap year_ reference exposed Rust compiler error E0106 in a generated function that returned `&str` and took only an integer. Both emitters now use their owned-text handling when an output borrow has zero or multiple possible input lifetimes. The focused regression checks both signatures and borrowing at call sites. Node and Bun verified independent source, JVM and WebAssembly execution and recursive read-back for the partial _Leap year_ and _Even or odd_ contracts. The original Java fixture with early void returns exposed a separate JVM reader error at opcode `0xb1`. The initial fixtures used a single return and covered the same inputs. [Fixture recipe](../../../examples/rosetta/README.md#leap-year-and-even-or-odd) · [Regression and native logs](data/2026-12-06-continuation/rust-text-lifetimes-and-classification.log.gz)

The JVM regressions reproduced the early void return failure at byte 552. Both readers now lift an early return at a conditional region boundary, verify its descriptor and stack operand, and exclude returning paths when merging live locals. The native Java 8 fixture exercises `return`, `ireturn`, `lreturn` and `areturn`. Its JavaScript and Python translations match all nine native output lines in both Node and Bun. The isolated production Rust reader passes 50 tests. The two classification fixtures now use early returns, and their native and recursive read-back probes pass in Node and Bun. A broader native experiment also exposed a C translation failure for integer division in the existing `StackArithmetic` fixture. [JVM return specification](https://docs.oracle.com/javase/specs/jvms/se26/html/jvms-6.html#jvms-6.5.return) · [Regression and native logs](data/2026-12-06-continuation/jvm-early-returns.log.gz)

`StackArithmetic` failed to translate to C because the JVM reader inserted a helper with a trap even when it could prove that the divisor was nonzero and the operation could not overflow. Both readers now lift proven-safe quotients and remainders directly and normalize zero for ECMAScript output. The signed wraparound and zero-divisor regressions still exercise the checked helper. The native JVM suite passes all 40 comparisons under each of Node and Bun, including the C translations of the Java 8 and Java 17 fixtures. The isolated production Rust reader passes 51 tests. [Regression and native logs](data/2026-12-06-continuation/jvm-safe-division.log.gz) · [Hosted inventory failure](https://github.com/link-foundation/universal-translator/actions/runs/47787055142/job/146519771366#step:8:240)

_Sum of squares_ adds five vectors covering zero length, a negative singleton, integers, fractions and mixed signed values. Python, Ruby and Lua can spell integer-valued results with a decimal point. The contract uses exact decimal-line comparisons to allow those spellings without rounding the observed values. The probe in Node and Bun finds only the missing JVM and WebAssembly fixtures among the eight selected source targets. The exploratory run also shows that the C emitter produces scalar parameters for arrays, the WebAssembly emitter rejects array parameters, and C++ rounds `17.828125` to `17.8281` with the default stream precision. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/419113) · [Probe logs](data/2026-12-06-continuation/sum-of-squares-initial.log.gz)

The WebAssembly binary readers previously rejected the `f64` function signature in a native real-arithmetic fixture at byte 14. They now lift finite `f64.const` literals, typed parameters and results, zero-initialized real locals, negation, addition, subtraction, multiplication and the real-output host call. The machine lifters normalize negated real literals to match source read-back. The fixture prints `21.0625` and `-2.625` natively and through generated JavaScript and Python. Floating-point memory operations and JVM double arrays are still needed for the corresponding native _Sum of squares_ implementations. [Regression logs](data/2026-12-06-continuation/wasm-real-arithmetic.log.gz)

The WebAssembly text writer rejected the real-array parameter in _Sum of squares_. Both engines now pass integer and real arrays through the existing length-and-data layout and check that arguments use the parameter's element type. An empty numeric allocation reads back as an empty literal when its fill is a numeric literal. A computed fill is still evaluated even when the array is empty. The standalone and generated WebAssembly text versions print all five expected results. The Node and Bun probes cover nine source targets and still report the two missing binary fixtures. [Regression and native logs](data/2026-12-06-continuation/wasm-array-parameters.log.gz) · [Task and reproductions](../../../examples/rosetta/README.md#sum-of-squares)

The compiled Java _Sum of squares_ source stopped at JVM constant pool tag 6. Both readers now handle scalar doubles, including the reserved constant pool entry and second local slot, typed method parameters and results, negation, addition, subtraction, multiplication and output. They reject nonfinite and negative-zero constants whose values the portable literal writers cannot consistently preserve. The scalar regression `RealArithmetic.class` prints the same results natively and through generated JavaScript and Python, with recursive ontology read-back. The compiled task still requires real array parameters and bounds-checked real element accesses. [Regression logs](data/2026-12-06-continuation/jvm-real-arithmetic.log.gz) · [JVM constant format](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-4.html#jvms-4.4.5) · [JVM double load](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-6.html#jvms-6.5.dload)

After scalar support, the compiled _Sum of squares_ stopped at byte 424 on `squaredNorm([D)D`. Both readers now pass primitive arrays into private static methods. Double loads and stores check dynamic indices against the actual array length, and calls invalidate cached element values that a callee can mutate. The five native JVM results match generated JavaScript and Python, including the empty vector, and both generated sources preserve recursive ontology read-back. A modified array index traps after the first result. Focused JVM tests pass 32 cases each under Node and Bun, and isolated Rust production readers pass 59 cases. The task probe still reports a missing independent WebAssembly binary. [Regression evidence](data/2026-12-06-continuation/jvm-array-parameters.log.gz)

The independent WebAssembly _Sum of squares_ binary failed at byte 115 on `f64.load`. Both binary readers now validate the alignment immediate and guard the full eight-byte slice of the existing linear memory before decoding little-endian binary64. The fixture uses an unaligned access with an offset and reads bytes written by an integer store. Node and Bun match the five native results in generated JavaScript, Python and TypeScript and check recursive ontology read-back. A separate invalid address traps after the first printed line. The contract now has both binary fixtures and nine source targets, with 114 source targets still missing. [WebAssembly load semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-load-num) · [Regression and native logs](data/2026-12-06-continuation/wasm-binary64-load.log.gz)

The floating-point store fixture first stopped at `f64.store` at byte 117. Both binary readers now require an `i32` address and a real value, guard the full destination interval, and copy eight encoded bytes into the same memory that integer loads read. The fixture checks both words of `0.1` and the sign bit of negative zero. Moving a store one byte beyond the memory boundary traps after earlier output. A signaling NaN probe reproduced a changed payload in Bun's JavaScript and TypeScript outputs. The generated encoders now report this unsupported input before writing. Preserving every NaN payload will require keeping the raw bits alongside the numeric value. [ECMAScript Number type](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-number-type) · [Native fixture](../../../examples/programs/binary/wasm-f64-memory.wat) · [NaN probe](../../../experiments/issue-57-session/wasm-binary64-nan.mjs) · [Regression and native logs](data/2026-12-06-continuation/wasm-binary64-store.log.gz)

Generated C++ rounded the last _Sum of squares_ result from `17.828125` to `17.8281` at the stream's default precision. Both engines now use the shortest round-tripping digits from C++17 `std::to_chars` for real output. The routine preserves negative zero and formats fixed and exponential values at the same boundaries as JavaScript. The readers recognize the exact emitted routine in an output stream and recover the real expression. The independent C++ source uses native decimal output and brings the contract to ten textual targets and two binary formats, with 113 textual targets still missing. [C++ conversion specification](https://eel.is/c++draft/charconv.to.chars) · [Regression and native logs](data/2026-12-06-continuation/cpp-real-output.log.gz)

The checks-only run on `0a605b97` found stale C++ snapshots at lines 660–661 of the Rust job and line 1334 of the Bun job. The real-output change also affects the `real-array` and `temperature-conversion` examples. The regenerated files pass the full JavaScript snapshot check, and both files match the Rust emitter byte for byte. [Rust job archive](data/ci/47804708355-job-146581985284.log.gz) · [Bun job archive](data/ci/47804708355-job-146581985359.log.gz)

The floating-point comparison fixture reached unsupported opcode `0x61` at byte 109. Both binary readers now accept the six `f64` comparisons and lift each to a typed predicate returning an i32 flag. Testing the predicate's false branch preserves unordered comparisons with NaN. The fixture checks equal signed zeros, NaN inequality, false ordered comparisons and finite operands. Generated JavaScript, Python and TypeScript from both engines match native execution and pass recursive read-back. [WebAssembly comparison rules](https://webassembly.github.io/spec/core/exec/numerics.html#op-feq) · [Native fixture](../../../examples/programs/binary/wasm-f64-comparisons.wat) · [Regression and native logs](data/2026-12-06-continuation/wasm-f64-comparisons.log.gz)

The checks-only native job failed in _File input/output_ on Java with `IllegalAccessError` at log line 4032. The Rust and cross-language job stopped at the same error at line 10913 during its JavaScript engine probe. The runner compiled the package-private `CommonLibrary` and started `Main.java` in source-file mode, which can load the two classes through different class loaders. Compiling the program and library together through the existing Java runner keeps both on the same application class path. A focused runner test failed with the original invocation and passes with the corrected command. [Native job log](data/ci/47796652529-job-146558394664.log.gz) · [Rust and cross-language job log](data/ci/47796652529-job-146558394714.log.gz) · [Java source-file launch semantics](https://openjdk.org/jeps/330) · [Reproduction and runner logs](data/2026-12-06-continuation/java-source-class-loader.log.gz)

The checks-only Bun job found stale expectations for the two byte-file library exports at line 383 and the Bash variable sigil at line 3423. Its natural definition test also failed at line 2568 because the byte-file fallback templates had no declared ontology rules. Both engines now ground those operations in the shared natural syntax schema and allow natural outputs to represent them. A custom English profile previously failed to compile `read-file-bytes`. The same profile now parses both operations, emits its own phrases, and reads them back. Node and Bun each passed 52 tests spanning the affected areas. The focused Rust harness passed all five tests, including a JavaScript round trip. [Hosted log](data/ci/47796652529-job-146558394612.log.gz) · [Example profile](../../../examples/natural-definitions/byte-files-english.lino) · [Regression logs](data/2026-12-06-continuation/natural-byte-file-ontology.log.gz)

The _File input/output_ probe verifies all 71 controlled natural profiles through both engines. The independent sources copy the input directly inside the write operation. The generated versions and independent sources both reproduce all three file observations, including the empty input and every byte value, after recursive read-back. Bun passed all 71 profiles and Node passed the five-profile probe. At that point the contract had 80 textual identifiers and both required binary formats, with 43 independent sources missing. [Pinned contract](../../../examples/rosetta/16.json) · [Probe logs](data/2026-12-06-continuation/natural-file-copy.log.gz)

The PHP and PHP 5 file-copy probes originally stopped at the missing byte-library bindings. Both readers now recognize the byte calls from the common PHP module, including the PHP 5 edition suffix. The library uses binary-safe file functions and checks the full byte array before writing. Native PHP and PHP 5.6 matched both engines on the pinned JVM and WebAssembly binaries and on the ordered Java, JVM and WebAssembly fixtures. The test also checks that invalid byte values, sparse arrays and incorrect types leave the destination intact. The contract has 82 textual identifiers and both binary formats, with 41 independent sources missing. [PHP I/O documentation](https://www.php.net/manual/en/function.file-get-contents.php) · [Regression and native logs](data/2026-12-06-continuation/php-byte-files.log.gz)

The native `other` job reached `No available native runner for php@5` at line 4048. The Rust job already used the pinned runtime installer, but the native job only installed current PHP. The native job now uses the same checksum-verified installer before running the file probe. The separate probe passed locally in 100 seconds with all independent sources, edition-specific interpreters and both binary formats. [Native job archive](data/ci/47804708355-job-146581985344.log.gz) · [Local regression log](data/2026-12-06-continuation/native-file-io-runtime-provision.log.gz)

C++ also needed native bindings for the byte operations. Both readers recognize the operations from the common-library header. The library uses binary streams and converts each input character to an unsigned byte before storing it in the integer vector. It validates the full vector before opening the destination. The native regression checks all 256 byte values, empty files, existing files and rejection of an invalid byte. The further comparison exercises ordered writes from JVM, Java and WebAssembly code in both engines. The contract has 83 textual identifiers and both binary formats, with 40 independent sources missing. [C++ file streams](https://eel.is/c++draft/file.streams) · [Regression and native logs](data/2026-12-06-continuation/cpp-byte-files.log.gz)

Python 2.7 failed to import the common library because its standard library lacks `concurrent.futures`. Loading `Future` inside the thread operation lets both Python versions share the file operations. Those operations use `bytearray` to preserve unsigned integer octets across Python 2 and 3, including validation before opening the destination. Python 2.7, 3.5, 3.12 and 3.13 each passed native execution and recursive read-back in both engines. The contract reaches 87 textual identifiers and two binary formats, with 36 independent sources missing. [Python 2.7 byte arrays](https://docs.python.org/2.7/library/functions.html#bytearray) · [Regression and native logs](data/2026-12-06-continuation/python-edition-file-bytes.log.gz)

A program that prints `café 🌍` failed in native Python 2.7 before execution. Python 2 treats source bytes as ASCII unless the file declares an encoding at the top. Both emitters now add a UTF-8 declaration when Python 2 output contains non-ASCII text, preserving an existing declaration and the line origins used in translation maps. Both engines match native stdout and pass recursive read-back. The additional probe verified that an existing UTF-8 declaration appears once and ASCII-only output needs no declaration. [PEP 263](https://peps.python.org/pep-0263/) · [Regression and native logs](data/2026-12-06-continuation/python2-source-encoding.log.gz)

The Bun job on `2aa544e1` still expected no declaration for translated Russian comments at lines 2602–2643. The Rust suite reported the same mismatch at lines 9695–9708. Separately, translating a script with three leading blank lines moved the declaration to line four, where Python 2.7 ignored it and rejected `café`. Partial recovery could also extract non-ASCII statements without the declaration from their temporary wrapper. Both engines now finalize the declaration after layout and fragment extraction, remap source regions, and leave the generated line without a source region. Both command-line probes execute all four cases in Python 2.7. [Bun job](data/ci/47807573200-job-146590398286.log.gz) · [Rust job](data/ci/47807573200-job-146590398198.log.gz) · [Local regression and native logs](data/2026-12-06-continuation/python2-source-layout.log.gz)

The follow-up Rust and cross-language job on `3833a84c` stopped at line 726 because the C++ snapshot updates changed checksums in the parity inventory. The Bun job reported the same mismatch at line 2641. The inventory was regenerated on `2aa544e1` and passes a local consistency check covering 4,238 items. [Rust job archive](data/ci/47807273657-job-146588745646.log.gz) · [Bun job archive](data/ci/47807273657-job-146588745582.log.gz)

The workflow audit on `2aa544e1` failed at line 271 because the native setup action added the legacy executables to the path of every later step through `GITHUB_PATH`. The installer now only extracts the runtimes. The file-I/O probe, cross-engine checks and full conformance shards each receive the runtime path where they run. Zizmor 1.30.1 reproduced the finding on the previous action and passed on the revised action and workflow. The 37 workflow tests pass in Bun and Node. [Hosted log](data/ci/47807474427-job-146589236299.log.gz) · [Local lint and regression logs](data/2026-12-06-continuation/pinned-runtime-path.log.gz)

Nim file copying originally stopped because the writers lacked byte-file bindings. A native probe also showed that `nim c -r` launched the program from the compiler working directory, where `input.bin` was absent. The native runner now compiles first and executes the binary using the fixture's working directory. Both engines recognize the byte operations when the program imports `common_library`. The library widens file bytes to integers and validates every output byte before opening the destination. Nim 1.6.14 reproduced the independent copy and generated copy for all three task fixtures. The focused probe also compared ordered effects for pinned Java, JVM and WebAssembly sources and tested that an invalid byte leaves an existing destination intact. [Nim I/O reference](https://nim-lang.org/1.6.14/io.html#readFile%2Cstring) · [Native and regression logs](data/2026-12-06-continuation/nim-byte-files.log.gz)

D writes now use Phobos `std.file.write` after checking every value in the integer array. `std.file.read` supplies the raw bytes, which the library widens without sign extension. Both readers lift the calls when the parsed imports include `common_library`. The native runner previously looked for `input.bin` outside the fixture directory. It now compiles and links the library beside the source and executes the binary in the fixture directory. The GDC 13 probe compares both engines against the independent D copy and pinned Java, JVM and WebAssembly inputs, and checks that invalid byte data preserves an existing destination. [Phobos file I/O](https://dlang.org/phobos/std_file.html#read) · [Native and regression logs](data/2026-12-06-continuation/d-byte-files.log.gz)

Dart file copying needed byte operations and the fixture working directory. Dart's byte array and file writer reduce out-of-range values modulo 256. The library copies the result of reading into an ordinary integer list and validates each value before writing. The regression assigns `256` to the list returned by the reader and checks that writing fails with the destination intact. The Rust cross-engine job provisions only the pinned Dart 3.6.0 archive through the existing checksum-verified installer. [Dart file API](https://api.dart.dev/dart-io/File/writeAsBytesSync.html) · [Native and workflow logs](data/2026-12-06-continuation/dart-byte-files.log.gz)

Julia file copying first failed on unavailable byte operations, and the independent binary read failed because the native observer ignored the fixture working directory. Both engines now recognize the file calls after the exact top-level common-library include. The Julia library widens input to an integer vector and converts the full vector to checked bytes before opening the destination. Julia 1.11.2 passed the independent source, recursive read-back, JVM and WebAssembly inputs, and a regression that rejects `256` without changing the existing file. The Rust job uses the same checksum-pinned Julia archive as the native translation job. [Julia I/O documentation](https://docs.julialang.org/en/v1.11/base/io-network/) · [Native and workflow logs](data/2026-12-06-continuation/julia-byte-files.log.gz)

The R writers initially rejected byte operations. The first implementation copied the file but printed `NULL` from the top-level write, violating the expected empty stdout. The library now reads raw chunks, widens octets to integers, validates the complete vector before writing, and returns invisibly. Generated scripts load the library from an explicit path during native observation so a fixture can contain a separate file with the same name. Both engines pass the independently authored R source, recursive read-back, and native copies of empty, all-octet and multi-chunk files. Native R also rejects an invalid byte without changing the destination. [R binary I/O](https://stat.ethz.ch/R-manual/R-devel/library/base/html/readBin.html) · [Native and regression logs](data/2026-12-06-continuation/r-byte-files.log.gz)

Both C# editions previously rejected byte-file programs with the missing runtime binding diagnostic. Both engines now read and write calls to the globally qualified byte library. The library widens input to an integer array and validates every element before replacing the output. The tests observe empty files, all octets, replacement of existing files and destination preservation after negative and out-of-range values. The native runner compiles the library alongside the program and enforces C# 5 syntax for that edition. Both editions pass the independent task source and the generated round trip in both engines. C# 5 also passes file copying and ordered I/O translated from Java source, JVM classes and WebAssembly. Task 16 still lacks 29 of 122 non-reference source identifiers. [.NET byte writes](https://learn.microsoft.com/en-us/dotnet/api/system.io.file.writeallbytes) · [Native and regression logs](data/2026-12-06-continuation/csharp-byte-files.log.gz)

The _Factorial_ JVM class reached an unsupported variable-integer multiplication at byte 342. Both JVM readers now reuse the bounded signed 32-bit multiplication routine used by WebAssembly. A separate native JVM regression checks wrapping with both signs and products that exceed JavaScript's safe integer precision. The partial task contract has 11 targets, including independent iterative WebAssembly and Java programs and native fixtures for both bytecode formats. Node and Bun check both translation directions and the four expected results. The task needs 112 further independent programs. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420406) · [Fixture recipe](../../../examples/rosetta/README.md#factorial) · [Verification logs](data/2026-12-06-continuation/factorial-jvm-integer-products.log.gz)

The _Loops/While_ JVM class failed at `idiv` at byte 319 when it divided the loop-carried integer. Both readers now lift signed 32-bit division with truncation toward zero, wraparound for the minimum integer divided by negative one, and termination on a zero divisor. The native regression detects negative zero in JavaScript and verifies the line emitted before division by zero. The partial contract verifies 15 targets, including Java and WebAssembly source and both native binaries. It needs 108 further independent programs. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420049) · [Fixture recipe](../../../examples/rosetta/README.md#loopswhile) · [Verification logs](data/2026-12-06-continuation/loops-while-jvm-integer-division.log.gz)

The _Loops/For_ Bash source first failed at `++width` and then at `printf '\n'`. The reader previously expected a postfix increment and interpreted every comparison except `<=` as `<`. Both readers now use the shared C-style parser for the condition and update and accept newline-only `printf` without operands. The regression checks an ascending loop, a descending loop that crosses zero, and an inequality loop. The task probe verifies all five lines through 15 targets, including native Java and WebAssembly binaries and source read-back in Node and Bun. The contract still needs 108 target sources and hosted Rust verification. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420054) · [Fixture recipe](../../../examples/rosetta/README.md#loopsfor) · [Verification logs](data/2026-12-06-continuation/loops-for-bash.log.gz)

The pinned Java class reads through `Files.readAllBytes` and writes through `Files.write`. The text I/O operations decode and encode UTF-8, which changes invalid UTF-8 sequences. The ontology now has byte-preserving read and write operations for JavaScript, TypeScript, Python 3 and Rust. The common-library regression copies every byte from 0 through 255 and replaces a longer file with an empty file. Each generated source passes recursive read-back. [Java file operations](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html) · [Binary copy example](../../../examples/programs/library/copy-file-bytes.js) · [Native regression](../../../experiments/issue-57-session/file-byte-operations.mjs)

The pinned file-copy class reached `anewarray` at byte 568 while building the empty varargs array for Java NIO. Both readers now validate the unused varargs arrays and the exact `Paths.get`, `Files.readAllBytes`, and `Files.write` descriptors before lifting the calls. The independent JVM fixture exercises byte array aliases, the returned path, ordered reads and writes, every byte value, and truncation to an empty file. The pinned JVM cases and the fixture match native results in generated JavaScript, TypeScript, Python and Rust and pass recursive read-back in Node and Bun. [JVM fixture](../../../examples/programs/binary/JvmFileBytes.java) · [Native comparison](../../../experiments/issue-57-session/verify-file-input-output.mjs) · [Regression log](data/2026-12-06-continuation/jvm-file-bytes.log.gz)

The pinned Java source first failed at the method's `throws IOException` suffix and then at its local `byte[]` declaration. Once both parsers accepted the syntax, translation still emitted the unresolved Java `Files` and `Paths` calls. The source rules now read a straight-line subset with explicit standard imports, single portable path literals and local byte or path aliases. Native Java and the generated JavaScript, TypeScript, Python and Rust programs produced identical files for the pinned task and the independent byte fixture. Negative cases preserve unrecognized Java 1.4 source, shadowed names, explicit open options, multiple path segments and any use that can expose signed Java byte values. [Pinned Java source](../../../examples/rosetta/file-input-output/Main.java) · [Native comparison](../../../experiments/issue-57-session/verify-file-input-output.mjs) · [Regression log](data/2026-12-06-continuation/java-source-file-io.log.gz)

The raw byte operations now also write Lua, Lua 5.1 and Ruby. Lua uses its binary strings at the file boundary and indexes the neutral byte sequence through its native array convention. Ruby uses binary file mode and validates values before packing them. The native regression passes for all 256 byte values and empty files, and both JavaScript runtimes pass recursive read-back. [Regression](../../../experiments/issue-57-session/file-byte-operations.mjs)

Generated Java calls the common library with unsigned integers in an `int[]`. The library reads through Java's binary streams and rejects out-of-range values before opening the destination. Both readers recover the common-library operations from generated source and preserve calls on a locally declared class with the same name. The native Java observer compiles the helper beside the program while keeping the fixture data in its own directory. [Java common library](../../../common-library/CommonLibrary.java) · [Native regression](../../../experiments/issue-57-session/file-byte-operations.mjs)

The JVM reader initially stopped at the file-copy method's checked exception declaration. Both readers now validate the `Exceptions` attribute and each class reference. A Java 8 fixture that declares `IOException` and prints `Ready.` verifies the translation and rejects a corrupted exception class index. Compile it with `javac --release 8 -g:none -d examples/programs/binary examples/programs/binary/DeclaredExceptions.java`. The strict task probe now reaches the unsupported JVM reference-array allocation (`anewarray`) and still reports an unsupported WebAssembly host signature. [JVM class file specification](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-4.html#jvms-4.7.5) · [Regression log](data/2026-12-06-continuation/jvm-exceptions.log.gz)

An independent LLVM _Hello world/Text_ program ran in `lli`, but translation failed with `The machine program has no entry point`. The reader used the translator's mandatory `printf` declaration to detect the start of the module. Both readers now detect ordinary definitions and globals, skip the first block name, and lift a direct `puts` call on a private immutable byte string with valid UTF-8 before the first NUL. Bun and Node each passed the Hello world and empty probes, including the native observations and ontology read-back. LLVM 18 printed `63 61 66 c3 a9 0a` for the separate NUL regression. [Fixture recipes](../../../examples/rosetta/README.md#independent-llvm-fixtures) · [Regression log](data/2026-12-06-continuation/llvm-puts-regression.log.gz)

The GNU assembler fixture exposed a similar dependence on emitted helpers. The previous reader stopped before the `puts@PLT` call at `leaq greeting(%rip), %rdi`. Both engines now recognize that pair and lift valid UTF-8 from an `.asciz` declaration in read-only storage. Function declarations missing a label or `.size` produce diagnostics. The JavaScript scanner previously restarted when `.size` was missing. Native GNU assembly prints the expected greeting and produces `63 61 66 c3 a9 0a` for the NUL regression. Both independent task probes pass in Node and Bun. [Fixture recipes](../../../examples/rosetta/README.md#independent-gnu-assembly-fixtures) · [Regression log](data/2026-12-06-continuation/gas-puts-regression.log.gz)

GNU Fortran compiled the independent _100 doors_ program and printed all ten squares. The previous reader rejected the guarded assignment on line 9 because every `IF` required `THEN`. Both readers now use the same action parser inside a logical `IF`, and the focused regressions compare the resulting ontology with an expanded block `IF`. The native source, target and ontology read-back checks passed in Node and Bun. The full task probe still reports the WebAssembly host signature and JVM `newarray` gaps. [Fixture recipe](../../../examples/rosetta/README.md#100-doors-binary-fixtures) · [Regression log](data/2026-12-06-continuation/fortran-logical-if.log.gz)

The _String length_ task requires both code point and encoded byte counts. The Python reader previously left `len(text.encode("UTF-8"))` unresolved, the Rust reader could not distinguish `text.len()` from an array member, and JavaScript's encoded length reached the emitter as an unsupported property access. Both engines now represent UTF-8 byte length separately from Unicode scalar and UTF-16 code unit length. The fixtures reproduce the counts `5/7`, `7/28`, `9/14` and `0/0`, and the focused regression adds U+0000 and the UTF-8 width boundaries. The inventory still requires 112 independent textual variants and both binary formats. The contract chooses UTF-8 and leaves the task's optional grapheme output unspecified. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420285) · [Verification logs](data/2026-12-06-continuation/string-length.log.gz)

The contract now includes all 71 controlled language profiles. The standalone programs use each profile's print syntax and quotation marks, including Polish `„”` and Japanese `「」`. Both engines read these programs recursively, generate their own controlled-language translations, and reproduce the expected output through JavaScript execution. The inventory requires 44 more textual variants and both binary formats. [Controlled language verification](data/2026-12-06-continuation/string-length-controlled.log.gz)

The standalone Java and Swift String length programs ran natively, but their string methods reached the emitters as unresolved members. Java now recognizes a proven whole-string `codePointCount` and the length of bytes explicitly encoded as UTF-8. Swift now recognizes the `unicodeScalars` and `utf8` views of a declared string. Both engines pass the four native inputs, generated outputs and read-back checks in each language. The inventory now requires 42 more textual variants and both binary formats. [Java and Swift verification](data/2026-12-06-continuation/string-length-java-swift.log.gz)

The independent WebAssembly binary produced all four length pairs natively, but both readers rejected `i32.load8_u` at byte 110. They now read unsigned bytes from the shared linear memory and check the alignment, operand type and effective address. The regression loads the last byte using a nonzero offset, and the task probe rebuilds the binary and verifies native execution and ontology read-back through JavaScript, Python and TypeScript. The inventory still requires 42 textual variants, including WAT, and a JVM binary. [WebAssembly verification](data/2026-12-06-continuation/string-length-wasm.log.gz)

The Java class ran on the JVM, but both readers rejected its `String.getBytes` call at byte 615. They now recognize the length of a string encoded with a literal UTF-8 charset, ordinary UTF-16 length, and a code point count over a verified full string range. The probe checks the two binaries natively and verifies their translations and read-back in both engines for JavaScript, Python and TypeScript. It also checks that the binary readers reject a different encoding, a nonzero range start, and a byte array used without an immediate length instruction. String length still needs 42 independent textual variants. [JVM verification](data/2026-12-06-continuation/string-length-jvm.log.gz)

Three regressions reproduced missing scalar counts after the standalone Go, Dart, and Kotlin programs had passed their native observations. Both readers now resolve the Go standard UTF-8 package, Dart's string rune view and UTF-8 codec, and Kotlin's full string range and explicit UTF-8 byte-array length. The focused checks cover unrelated imports, a Dart list receiver, a Kotlin partial range, and a non-UTF-8 charset. Both engines pass generated and independent native observations and read-back. String length now needs 39 independent textual variants. [Go UTF-8 package](https://pkg.go.dev/unicode/utf8#RuneCountInString) · [Dart rune view](https://api.dart.dev/dart-core/String/runes.html) · [Kotlin byte arrays](https://kotlinlang.org/api/core/kotlin-stdlib/kotlin.text/to-byte-array.html) · [Regression and native logs](data/2026-12-06-continuation/string-length-go-dart-kotlin.log.gz)

The hosted inventory on `c4a14d49` matched all 1,792 upstream tasks at line 253 and failed the contract check at line 240. The independent language backlog still spans both programming and draft tasks. [Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47822121045/job/146639051957) · [Archived log](data/ci/47822121045-job-146639051957.log.gz)

The checks-only Bun job on `c4a14d49` reported a meta-to-formal dependency at line 1552. At line 3727 it looked for two parity commands in the workflow after those commands moved into the cross-language script. Neutral identifier and edition parsing now live in the shared meta layer, and the test checks the workflow delegation and the delegated commands. The Rust and cross-language job stopped before compilation when the grammar download reset its connection at line 647. The materializer now uses the existing bounded retry for transient reads and still rejects digest mismatches. A simulated reset reproduces the failure and passes after the change. The subsequent automatic inventory on `7812c394` recorded the incomplete contracts at line 241 and a Cloudflare challenge to its live membership check at line 254. [Bun job log](data/ci/47822252580-job-146643776328.log.gz) · [Rust and cross-language job log](data/ci/47822252580-job-146643776354.log.gz) · [Inventory log](data/ci/47823266795-job-146642966536.log.gz) · [Focused regression logs](data/2026-12-06-continuation/string-length-ci-regressions.log.gz)

The native translation job on `c4a14d49` stopped at line 4449 because Ubuntu's WABT 1.0.34 rejected `wat2wasm -o -`. The same Ubuntu package reproduced the error locally. The binary probe now shares the example runner's temporary-file assembly and checks the resulting bytes against the committed fixture. The probe passes in Bun and Node, including Rust translation and read-back in the Bun run. [Hosted job log](data/ci/47822252580-job-146643776358.log.gz) · [Local reproduction and verification](data/2026-12-06-continuation/string-length-wabt.log.gz)

Lua, Lua 5.1, PHP, PHP 5, Perl, R, and Julia now pass independent native execution, generated execution, and read-back in both translators. The earlier readers retained ordinary calls for text length. The new bindings distinguish Lua's UTF-8 library from the Lua 5.1 leading-byte pattern, PHP's Unicode dot-all matching from raw byte matches, explicit UTF-8 encoding in Perl and R from other encodings or measurement modes, and Julia's character and code-unit counts. The Lua tests also cover local rebinding and direct writes to the library tables. String length needs 32 more independent textual variants. [Lua UTF-8 library](https://www.lua.org/manual/5.3/manual.html#pdf-utf8.len) · [PHP pattern matching](https://www.php.net/manual/en/function.preg-match-all.php) · [Perl encoding](https://perldoc.perl.org/Encode#encode) · [Julia code units](https://docs.julialang.org/en/v1/base/strings/#Base.ncodeunits) · [Native and regression logs](data/2026-12-06-continuation/string-length-library-functions.log.gz)

The checks-only run on `9e97e8ee` passed the Bun suite. Its Docker build failed at line 830 because the build stage omitted `scripts/github-api.mjs`, which the grammar downloader now imports. A local staging reproduction caught the same error with the old copy list and verified all pinned files with the corrected list. The corrected image built and translated a JavaScript print statement to Python. The inventory job still failed at line 228 with 1,792 incomplete contracts. Cloudflare rejected its live membership request at line 241. [Docker job log](data/ci/47825407517-job-146650331236.log.gz) · [Local reproduction and build](data/2026-12-06-continuation/docker-grammar-context.log.gz) · [Inventory job log](data/ci/47825407517-job-146650330345.log.gz)

C#, C# 5, Visual Basic, Scala, Scala 2.9, and Groovy pass independent native execution, generated execution, and read-back in both translators. In the baseline trace the JVM string calls and .NET byte count expressions remained unresolved. Both readers now recognize the full JVM code point range and explicit UTF-8 byte-array length. The .NET readers recognize UTF-8 byte counts and a UTF-32 byte count divided by four using integer division. Tests exercise qualified encoding names, namespace aliases, and a real divisor. String length needs 26 more independent textual variants. [Java String API](https://docs.oracle.com/javase/8/docs/api/java/lang/String.html#codePointCount-int-int-) · [.NET Encoding API](https://learn.microsoft.com/en-us/dotnet/api/system.text.encoding.getbytecount) · [Native and regression logs](data/2026-12-06-continuation/string-length-managed.log.gz)

The pinned Python 2.7.16 interpreter printed all four length pairs. Both readers previously left `len` unresolved around the explicit decoding and encoding, and the writers refused Python 2. The readers now distinguish a count of re-encoded UTF-8 bytes from a BOM-free UTF-32 byte count divided by four. They leave bare Python 2 string lengths unresolved where the source does not establish a representation. Both translators generate Python 2, execute the independent program, and pass native and recursive read-back checks. String length needs 25 more independent textual variants. [Python 2.7 regression and native logs](data/2026-12-06-continuation/string-length-python27.log.gz)

The independent ES5 program uses global replacements to count surrogate pairs as one and to account for each UTF-8 width. The baseline preserved these expressions as ordinary method calls, which prevented portable emission. Both readers now recognize the length only when the replacement order, ranges, widths, string receiver and standard `RegExp` binding match. The pinned Node 0.10.48 engine verifies the original and both generated programs. The regression adds the UTF-8 width boundaries and tests altered ranges, flags, replacement tokens and binding scope. String length has 98 verified textual sources and both binaries, with 24 textual sources missing. [ES5 trace, regression and native logs](data/2026-12-06-continuation/string-length-es5.log.gz)

The checks-only run on `9e97e8ee` passed the Rust test suite and then failed in the cross-language probe at log lines 11312–11313. Ubuntu WABT interpreted the `-` after `-o` as a missing output argument. The same failure reached the independent native job at lines 4446–4455. Commit `12b4eb10` now assembles to an ordinary file and reads it back in both callers. The CI run on `b1a27ce1` still fails the strict inventory at line 228 with 1,792 incomplete contracts across 123 target IDs. [Rust and cross-language job](data/ci/47825407517-job-146653752733.log.gz) · [Native job](data/ci/47825407517-job-146653752858.log.gz) · [Inventory job](data/ci/47831431799-job-146671054468.log.gz)

Nim and D independently report the same four string length pairs. Nim's `len` and D's `string.length` count UTF-8 bytes, while `unicode.runeLen` and `std.utf.count` count code points. The baseline left the calls unresolved, and both readers now require a standard module import and a text argument for scalar counts. Both engines also generate and read back the native functions. String length now has 100 verified textual sources and both binaries, with 22 textual sources missing. [Nim Unicode API](https://nim-lang.org/docs/unicode.html#runeLen%2Cstring) · [D UTF API](https://dlang.org/phobos/std_utf.html#count) · [Nim and D trace, regression and native logs](data/2026-12-06-continuation/string-length-nim-d.log.gz)

Free Pascal 3.2.2 reports the scalar count from its UCS4 conversion after subtracting the terminating element. It counts bytes by measuring the explicit UTF-8 string produced after decoding and re-encoding. Both readers check the qualified `System` calls, text operand and terminator adjustment before lowering. Both writers use the UTF-8 codepage directive and `UTF8String` declarations where these operations require them. The 301-byte sample with an embedded NUL checks that generated routines preserve the whole string. The independent program and both translators pass native execution and read-back, bringing string length to 101 verified textual sources and both binaries, with 21 textual sources missing. [Free Pascal UCS4 conversion](https://www.freepascal.org/docs-html/rtl/system/unicodestringtoucs4string.html) · [Free Pascal UTF-8 decoding](https://www.freepascal.org/docs-html/rtl/system/utf8decode.html) · [Free Pascal trace, regression and native logs](data/2026-12-06-continuation/string-length-pascal.log.gz)

The checks-only run on `b1a27ce1` passed lint and the Docker build. Its Rust job stopped before compiling at lines 668–672, where the generated-example check found missing Scala, Julia, Groovy and Visual Basic files. Generating the examples at the current revision also adds Nim, D, Free Pascal and Ada. Both engines match all eight checked-in outputs. The same Ubuntu 1.0.34 WABT build that previously rejected the stdout argument now passes the WASM and JVM binary probe. [Hosted Rust job](data/ci/47831431799-job-146679477308.log.gz) · [Hosted Docker job](data/ci/47831431799-job-146671056777.log.gz)

GNAT independently reports all four Ada length pairs. The baseline stopped at the length attribute of a function result. Both readers now parse that prefix and recognize a qualified wide-string UTF-8 decode, with an explicit re-encode for the byte count. The leading ASCII space keeps the decoder from discarding a byte-order mark in the input, and the subtraction removes that space from the count. The independent program and both generated Ada programs pass the native and read-back checks, including a leading mark counted as one scalar and three bytes. String length has 102 verified textual sources and both binaries, with 20 textual sources missing. [GNAT UTF-8 package](https://github.com/gcc-mirror/gcc/blob/releases/gcc-13.3.0/gcc/ada/libgnat/a-suezst.ads) · [Ada trace, regression and native logs](data/2026-12-06-continuation/string-length-ada.log.gz)

The hosted Bun job also found two version round-trip failures on String length. Both checks passed generated Python 2 to the default Python reader, which uses the Python 3 runtime definitions. The generated Python 2 scalar length helper decodes UTF-8 bytes and measures UTF-32LE code units. The regression checks now read the exact edition they write. Both Rust round-trip checks and 141 Bun tests passed, including the requirements and generated example checks that had also failed in the hosted job. [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47831431799/job/146679477186) · [Hosted log](data/ci/47831431799-job-146679477186.log.gz) · [Local regression results](data/2026-12-06-continuation/string-length-edition-read-back.log.gz)

The independent C++17 program measures `std::string::size()` for bytes and the size of its decoded UTF-32 string for scalars. The baseline preserved the template and its calls without assigning either length operation. Both readers now recognize the full byte range and the qualified standard converter. Both writers preserve the native result type when writing a C++ `size()` call back to C++. The regression covers a sized string with an embedded NUL, a shorter counted string, and the NUL-terminated constructor. The independent program and both translators pass native execution and recursive read-back. String length has 103 verified textual sources and both binaries, with 19 textual sources missing. [C++ byte-range conversion](https://en.cppreference.com/w/cpp/locale/wstring_convert/from_bytes) · [C++ trace, regression and native logs](data/2026-12-06-continuation/string-length-cpp.log.gz)

The independent GNU Fortran program counts UTF-8 bytes with `len` and counts leading bytes with `iachar` on a one-character substring. The baseline stopped at the substring colon. Both readers now lower these operations for explicitly intrinsic calls on default-kind, assumed-length character arguments. Both writers generate native UTF-8 operations and recover them from the exact runtime definitions. The independent program and both translators pass native execution and recursive read-back, including a leading byte-order mark and a trailing blank. String length has 104 verified textual sources and both binaries, with 18 textual sources missing. [GNU Fortran LEN](https://gcc.gnu.org/onlinedocs/gfortran/LEN.html) · [GNU Fortran IACHAR](https://gcc.gnu.org/onlinedocs/gfortran/IACHAR.html) · [Fortran trace, regression and native logs](data/2026-12-06-continuation/string-length-fortran.log.gz)

GNU Fortran discarded a raw NUL byte inside a generated character literal. The final sample then reported three scalars and eight bytes. Both writers now start the program with an intrinsic `iso_c_binding` import and concatenate the named NUL constant with ordinary character literals. Both readers verify the import and respect local bindings that shadow it. The same source now reports four scalars and nine bytes through independent execution and both translators, with recursive read-back. [GNU Fortran C interoperability constants](https://gcc.gnu.org/onlinedocs/gfortran/ISO_005fC_005fBINDING.html) · [Fortran NUL regression and native logs](data/2026-12-06-continuation/fortran-nul.log.gz)

The independent Bash program uses `${#sample}` with a locale set inside each command substitution. The baseline stopped at the locale assignment. Both readers now recognize this form for unchanged scalar arguments, and their quote scanners keep nested substitutions intact. Both writers generate localized helpers for the scalar and byte counts. The independent program and both translators pass native execution and recursive read-back under both parent locales. The regression exercises quotes, parentheses, backslashes and a newline, and rejects an array assignment to the measured variable. String length has 105 verified textual sources and both binaries, with 17 textual sources missing. [Bash manual](https://manpages.debian.org/bookworm/bash/bash.1.en.html) · [Bash trace, regression and native logs](data/2026-12-06-continuation/string-length-bash.log.gz)

The independent Lean program counts scalars with `String.length` and UTF-8 bytes with `sample.utf8ByteSize`. The baseline preserved both spellings as unresolved expressions and rejected strict output to Lean. The shared library rules now recognize the qualified and typed member forms. Both writers convert Lean's natural-number results to `Int` and escape embedded NUL as `\x00`. The native and recursive read-back checks include a leading byte-order mark, an embedded NUL, a non-BMP character and a trailing blank. String length has 106 verified textual sources and both binaries, with 16 textual sources missing. [Lean String reference](https://lean-lang.org/doc/reference/latest/Basic-Types/Strings/#String___length) · [Lean trace, regression and native logs](data/2026-12-06-continuation/string-length-lean.log.gz)

The independent Zig program uses `std.unicode.utf8CountCodepoints(sample) catch unreachable` for valid UTF-8 and reads the byte slice length through `sample.len`. The baseline stopped at `catch` and rejected strict output to Zig. Both readers verify the standard import for the scalar count and decode hex escapes as bytes before checking UTF-8. Both writers generate native helpers and spell NUL as `\x00`. The native and recursive read-back probes mix a leading byte-order mark, an embedded NUL, an escaped multibyte sequence, a non-BMP character and a trailing blank. String length has 107 verified textual sources and both binaries, with 15 textual sources missing. [Zig standard library](https://github.com/ziglang/zig/blob/master/lib/std/unicode.zig#L196-L198) · [Zig trace, regression and native logs](data/2026-12-06-continuation/string-length-zig.log.gz)

The Bash revision reached the pinned inventory check. Line 240 listed incomplete contracts for all 1,792 tasks. The live task-category check also recorded a Cloudflare HTTP 403 at line 253. [Hosted log](data/ci/47845592928-job-146720424886.log.gz)

The independent MATLAB/Octave program converts character vectors to UTF-8 and counts either all bytes or the bytes that begin Unicode scalars. The baseline rejected `numel` during strict translation and lacked a writer for both counts. Both readers now check the encoding, the byte mask and lexical bindings before assigning portable meaning. Both writers use a zero-valued `%c` format argument to preserve NUL in a character vector. GNU Octave 8.4.0 executed the independent program and the output of each translator, including a leading BOM, a NUL adjacent to digits, a non-BMP character and a trailing space. Recursive read-back passed in both translators. String length has 108 verified textual sources and both binaries, with 14 textual sources missing. [MathWorks encoding reference](https://www.mathworks.com/help/matlab/ref/unicode2native.html) · [Octave trace, regression and native logs](data/2026-12-06-continuation/string-length-matlab.log.gz)

The machine writers previously rejected text length because their length instruction only read arrays. They now call the machine text host for scalar, UTF-8 byte and UTF-16 code unit counts. Both engines pass native generated execution and recursive read-back in NASM, GNU assembly, AArch64, LLVM, CIL, JVM and WAT, including BOM, embedded NUL, combining marks, non-BMP text and a trailing blank. The generated WebAssembly binary also reads back in both engines, which reject a raw integer passed to the text length operation. An independently written WAT program passes the same four task observations and reads back in both engines. String length now has 109 verified textual sources and both binaries, with 13 textual sources missing. The six other machine targets still need independent sources. [Baseline, native runs and focused tests](data/2026-12-06-continuation/string-length-machine.log.gz)

Six more independently written machine programs pass native execution, generated execution and recursive read-back in both engines. The CIL reader now recognizes `WriteLine(int64)`, and the JVM reader recognizes `println(J)` after the same stack rearrangement used for `print(J)`. LLVM accepts unquoted named and numbered SSA results in supported instructions. The fixture loads each scalar operand at its point of use because general scalar reuse remains outside the supported lifting subset. The GNU assembly runner now links the text host for a tail jump to a host symbol. String length has 115 verified textual sources and both binaries, with C, Objective-C, Rocq, GML, SQL, Java 1.4 and Swift 1 still missing. [Baseline, native runs and machine reader tests](data/2026-12-06-continuation/string-length-machine-independent.log.gz)

OpenGML's pinned interpreter reports six characters for two scalars that occupy six bytes. Its byte-length operation also reports one byte for a nine-byte string containing embedded NUL. The scalar implementation returns the stored byte size. The byte implementation reconstructs a C string from the view's pointer and stops at NUL. The upstream report includes an indexed workaround for NUL-free UTF-8 and a length-aware repair for both operations. [OpenGML report](https://github.com/maiple/opengml/issues/16) · [Reproduction output](data/2026-12-06-continuation/string-length-opengml-before.log.gz)

OpenGML also compiled a named function declaration as a statement and discarded its value, leaving the function name unset. Assigning a function expression to a local variable works on the pinned version. The headless runner now patches named declarations to store the function on the current instance and measures text through a bounded UTF-8 view. Both readers lower the native length operations for text, and both writers use `chr(0)` to preserve NUL in generated literals. The independent program and both translators pass native execution and recursive read-back, including a leading BOM, an embedded NUL, a non-BMP character and a trailing space. String length has 116 verified textual sources and both binaries, with six textual sources missing. The native evidence covers the patched OpenGML interpreter. [Named declaration report](https://github.com/maiple/opengml/issues/17) · [OpenGML and translator regressions](data/2026-12-06-continuation/string-length-gml.log.gz)

The independent C and Objective-C programs count UTF-8 bytes through an explicit unsigned cast. Both readers previously stopped at that cast and now resolve byte access for a text receiver and integer index. The Objective-C program uses ObjPak's native string object and passes its C representation to the byte traversal. The ObjPak build also runs for programs that import the library without the I/O adapters. Native and recursive read-back checks pass for both languages and both engines, including a leading byte-order mark and a trailing space. The native C string representation is NUL-terminated. String length has 118 verified textual sources and both binaries, with four textual sources missing. [C and Objective-C regressions](data/2026-12-06-continuation/string-length-c-objc.log.gz)

The automatic machine-reader revision verified all 1,792 task identities at line 255 of the inventory job. The same job reported 1,792 incomplete contracts at line 242. The separate workflow audit stopped at lines 295–300 when GitHub's advisory API request failed. The retry reported no findings at line 293 and exited successfully at line 295. [Inventory job log](data/ci/47857945329-job-146763910372.log.gz) · [Workflow audit log](data/ci/47857945312-job-146764158011.log.gz) · [Workflow audit retry](data/ci/47857945312-job-146769417322.log.gz)

The independent Rocq program uses the standard library's string length for bytes and filters the byte list for UTF-8 scalar starts. Both readers accept the pure definitions, the predicate's lambda and the explicitly integer-valued evaluation commands. Both writers have native length helpers whose bodies are checked on read-back. The native and recursive checks include a leading byte-order mark, an embedded NUL, a non-BMP character and a trailing space. The existing ordered literal output probe also passes in both engines. String length has 119 verified textual sources and both binaries, with three textual sources missing. [Rocq native and read-back regressions](data/2026-12-06-continuation/string-length-rocq.log.gz)

The inventory jobs for the GameMaker and C revisions both verified current membership at line 253 and reported 1,792 incomplete task contracts at line 240. [GameMaker inventory job](data/ci/47859879815-job-146770798692.log.gz) · [C and Objective-C inventory job](data/ci/47862010901-job-146778400474.log.gz)

The SQLite script counts scalars with the built-in text length and derives UTF-8 byte length from the hexadecimal representation. Both engines previously refused the canonical program because SQLite only supported relational queries and literal output. Both engines now specialize ordered output procedures called with literal text and preserve both length operations when they read back the generated script. SQLite's text length stops at an embedded NUL. The boundary test includes three consecutive NULs, a leading byte-order mark and all four UTF-8 widths. The native script and both translators pass, with 120 verified textual sources and both binaries for String length. Java 1.4 and Swift 1 still need native and semantic evidence. [SQLite native and read-back regressions](data/2026-12-06-continuation/string-length-sql.log.gz)

The inventory job for the Rocq revision reported 1,792 incomplete task contracts at line 241 and verified current membership at line 254. Hosted Bun passed. Pipeline Status identified the inventory as its sole failed dependency at lines 283–285. [Rocq revision inventory job](data/ci/47864871879-job-146788486639.log.gz) · [Pipeline Status](data/ci/47864871879-job-146795539289.log.gz)

The Java 1.4 fixture recodes UTF-8 bytes to Latin-1 and deletes continuation bytes to count scalars. Both readers match the operation for a typed text receiver and the exact encodings and regular expression. Both writers compute the length with paired UTF-16 code units. The pinned Kaffe VM reports Java specification 1.4. The Eclipse compiler uses Java 1.4 syntax, emits class-file major version 48 and rejects a Java 5 enhanced for loop. GNU Classpath exposes some newer APIs, so these checks establish native execution for the tested programs and do not establish an API whitelist. The Java 1.4 probe also covers argument, standard input and file handling. Both translators pass native execution and recursive read-back for String length, which now has 121 verified textual sources and both binaries. Swift 1 remains open for String length. [Debian packages index](https://archive.debian.org/debian/dists/lenny/main/binary-amd64/Packages.gz) · [Java 1.4 native and read-back regressions](data/2026-12-06-continuation/string-length-java14.log.gz)

The SQLite revision's inventory job reported 1,792 incomplete contracts at line 240 and verified current membership at line 253. Hosted Bun passed. The pipeline summary records the inventory as the sole failed dependency at lines 283–285. [SQLite revision inventory job](data/ci/47867498749-job-146797684624.log.gz) · [Pipeline Status](data/ci/47867498749-job-146805048715.log.gz)

Independent Java and WebAssembly programs extend the Greatest common divisor contract. The JVM readers rejected `ineg` when its operand came from a parameter. They now reuse wrapping subtraction and preserve the signed minimum when it is negated. WebAssembly text functions now return an implicit stack result. The contract checks native execution and recursive read-back for nine independent source variants and two binaries through both translators. The separate integer regression covers the signed minimum, signed maximum, a negative value and zero. [Before and after evidence](data/2026-12-06-continuation/gcd-machine-inputs.log.gz)

The checks-only Rust job on `670dee96` finished its test suite in 310 seconds (line 10366), then ran cross-language comparisons for 26 minutes before the job backstop cancelled it while it was verifying the second WebAssembly file case (lines 10908 and 11931–11939). Pipeline Status reported the cancellation at line 267. The Rust build and tests now produce one executable for four independent CLI comparison groups covering native Rosetta tasks, controlled prose, file I/O and portable examples. Each group checks its source tree against the build artifact and has its own execution budget. Both release paths and the pipeline gate require the cross-language results. [Cancelled Rust job](data/ci/47862134926-job-146783801416.log.gz) · [Pipeline Status](data/ci/47862134926-job-146813438112.log.gz)

The independent Euclidean division loop exercises all 71 controlled profiles for Greatest common divisor. The fixture builder uses each profile's checked-in grammar phrases and lexicon identifiers. Both engines verify the recursive meaning and all nine results for the independent source and the translation. Including native text inputs, 80 independent source variants pass. The contract still lacks 42 textual sources. [Controlled profile evidence](data/2026-12-06-continuation/gcd-controlled.log.gz)

Fifteen more Greatest common divisor programs pass native execution, generated execution and recursive read-back in both implementations. The probes cover C++, C# and C# 5, Fortran, JavaScript ES5, Lua and Lua 5.1, Perl, PHP and PHP 5, four explicit Python editions, and R. The contract now has 95 independent textual sources and both binaries. Twenty-seven textual sources remain. [Native edition evidence](data/2026-12-06-continuation/gcd-native-editions.log.gz)

The checks-only Bun run on `408616d9` found four assertions for the previous job layout at lines 315, 1979, 2664 and 3132. The assertions now follow the reusable workflow and check its four comparison jobs and shared Rust artifact. All 77 focused workflow tests pass. The inventory run reported 1,792 incomplete contracts at line 230 and confirmed live membership at line 243. [Bun job](data/ci/47874843906-job-146824163468.log.gz) · [Inventory job](data/ci/47874843906-job-146823664664.log.gz)

The same run built and tested the Rust executable, then skipped the CLI comparisons. The workflow now evaluates the direct build dependency's result even when conditional jobs upstream were skipped. The regression checks that explicit condition before the reusable workflow call. [Successful Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47874843906/job/146824163568) · [Skipped comparison job](https://github.com/link-foundation/universal-translator/actions/runs/47874843906/job/146831514263)

Thirteen more Greatest common divisor programs pass in both engines, bringing the contract to 108 independent textual sources and both binaries. Fourteen textual sources remain. The Bash readers now retain ordered positional bindings across separate `local` commands and preserve comments between them. The Ada readers now evaluate supported object initializers in declaration order before `begin`, both in nested routines and the main procedure. The regressions compare the recursive meaning against independent JavaScript programs. [Native evidence](data/2026-12-06-continuation/gcd-native-more.log.gz) · [Reader regression evidence](data/2026-12-06-continuation/gcd-bash-ada-readers.log.gz)

Pascal, Lean, Jasmin, MATLAB, LLVM IR, Zig and CIL add seven independent textual sources for Greatest common divisor. Free Pascal confirmed that assigning to the function name stores a value that the function can read, overwrite or return with a bare `Exit`. Both Pascal readers preserve that behavior. Both machine lifters now preserve an early return immediately before a conditional's forward target. Lean, Jasmin, LLVM IR, Zig and CIL use recursive Euclidean division. GNU Octave executes the MATLAB program. Both engines verified all seven sources, their generated translations and recursive read-back. The contract still needs seven independent textual sources. [Native and regression evidence](data/2026-12-06-continuation/gcd-native-recursion.log.gz)

The checks-only run on the preceding native-edition revision reported 1,792 incomplete contracts at line 228 and verified live membership at line 241. [Inventory job](data/ci/47877124580-job-146831711712.log.gz)

The independent NASM, GNU assembly and AArch64 programs now pass all nine Greatest common divisor cases through both engines. In the GNU assembly program, the native machine computes the remainder and stacks it before overwriting an operand. Both lifters had delayed the expression until after the write. They now save the affected stack values in order before changing the slot. The regression lifts a native result of 42 that both engines previously translated to 102, and checks that the saved name survives recursive read-back without shadowing a parameter. Four independent textual sources remain. [Assembly regression](../../../experiments/issue-57-session/gas-stacked-value.s) · [Native and regression evidence](data/2026-12-06-continuation/gcd-native-assembly.log.gz)

OpenGML confirmed that `mod` and `%` are synonyms and that both bind less tightly than `div`, `*` and `/`. The shared reader and writer now preserve the native arithmetic grouping. Both Rocq readers can lift conditional results in pure definitions and fixpoints, including nested branches and an ordinary parameter named `value`. The independent programs pass native execution, generated execution and recursive ontology read-back in both engines for all nine cases. SQL and Swift 1 still lack verified independent textual programs for this contract. [OpenGML precedence table](https://github.com/maiple/opengml/blob/8c128dcccb03beadfa0e5a11230adb2fd301594b/src/ast/Parser.cpp#L56-L72) · [Native and regression evidence](data/2026-12-06-continuation/gcd-native-gml-rocq.log.gz)

The inventory gate on `4bbedecd` again reported 1,792 incomplete contracts at line 240. A Cloudflare HTTP 403 blocked live membership verification at line 253. The aggregate reported the inventory as the sole failing job at line 285. [Inventory job](data/ci/47873085077-job-146817520241.log.gz) · [Pipeline Status](data/ci/47873085077-job-146820552593.log.gz)

The Java 1.4 revision's inventory job reports 1,792 incomplete contracts at line 242 and verifies their membership at line 255. [Java 1.4 revision inventory job](data/ci/47870523524-job-146808418948.log.gz)

The Lean inventory run failed at line 241 with 1,792 incomplete contracts and logged a live verification challenge at line 254. The checks-only run on the Zig revision reported the same failures at lines 230 and 243. [Lean inventory log](data/ci/47847195003-job-146729553493.log.gz) · [Zig inventory log](data/ci/47848871636-job-146731923981.log.gz)

The Zig checks-only run also found a stale Bash capability expectation in Rust at lines 10067–10068 and Bun at line 1829. The updated case still checks the first of two unsupported features while Bash accepts scalar length. Bun also found that the nested call region omitted the callee at lines 1586–1593, an outdated workflow expectation at lines 1775–1784, and ShellCheck warnings for the two Bash String length programs at line 2365. The call production now owns its full span, the workflow test checks the conditional upload, and the Bash files use explicit output formats and separate local declarations. The native job rejected an unconstrained Ada string variable at lines 2934–2937. Both Ada writers now use unbounded text storage for declarations. The native regression assigns two differently sized strings to the same variable and checks scalar and byte counts after each assignment. [Rust job log](data/ci/47848871636-job-146739916942.log.gz) · [Bun job log](data/ci/47848871636-job-146739916959.log.gz) · [Native job log](data/ci/47848871636-job-146739916992.log.gz)

The automatic Octave run reproduced the four Bun failures at lines 1619, 1810, 1862 and 2398. Its inventory gate reported 1,792 incomplete contracts at line 240 and a live verification challenge at line 253. [Bun job log](data/ci/47851239940-job-146747559587.log.gz) · [Inventory job log](data/ci/47851239940-job-146740217141.log.gz)

The automatic inventory job on `b589aa8f` verified membership of all 1,792 pinned tasks at line 253. It failed the completeness gate at line 240, with all 1,792 contracts still incomplete across 123 target IDs. [Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47836591639/job/146689076052) · [Hosted log](data/ci/47836591639-job-146689076052.log.gz)

The next inventory run, on `b0139df7`, still failed the completeness gate at line 240. A Cloudflare HTTP 403 blocked live membership verification at line 253, so this run used the pinned inventory. [Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47839955918/job/146700721725) · [Hosted log](data/ci/47839955918-job-146700721725.log.gz)

The automatic inventory job on `b04ddf56` failed the strict gate at line 241. The live membership check encountered another HTTP 403 at line 254. [Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47843535433/job/146713319647) · [Hosted log](data/ci/47843535433-job-146713319647.log.gz)

The checks on `194704fe` confirm membership of all 1,792 pinned tasks at line 250. The completeness gate reports 1,792 incomplete contracts across 123 target IDs at line 234. [Hosted inventory job](data/ci/47887602988-job-146868831741.log.gz)

The Workflows run on that revision reports a zizmor self-repository finding at line 909 and propagates it to Pipeline Status at line 1324. The local action reference uses the spelling understood by actionlint. A suppression on that reference applies only to the syntax audit. [Hosted Workflows log](data/ci/47887612754-workflows.log.gz)

_Greatest common divisor_ needs recursive SQLite queries and portable integer output. Both engines previously rejected even `SELECT 9007199254740991;` as a standalone projection. They now preserve the recursive expression tree for single-column output with safe integers, exact arithmetic intermediates and observable line output. The native probe compares six lines in both directions. The regressions also cover refusal of real values, unsafe intermediate results, a zero divisor and JavaScript's negative zero. [Before and after logs](data/2026-12-06-continuation/sqlite-integer-output.log.gz)

The assembly and Rocq runs both found outdated parity inventory digests. The assembly logs identify the failures at lines 732, 1436 and 2763. The Rocq logs report them at lines 719, 1481 and 3251. The regenerated inventory resolves those digests. [Assembly Rust log](data/ci/47885760484-job-146867318792.log.gz) · [Assembly Bun log](data/ci/47885760484-job-146867318838.log.gz) · [Rocq Rust log](data/ci/47887602988-job-146872277170.log.gz) · [Rocq Bun log](data/ci/47887602988-job-146872277167.log.gz)

The checks on `4d0c7781` found two Bun fixtures expecting SQL integer output to fail at lines 546 and 1670. The SQL refusal cases now use a real number, which retains the refusal under both engines. The inventory run reported 1,792 incomplete contracts at line 228 and verified membership at line 241. [Hosted Bun log](data/ci/47889517848-job-146877202763.log.gz) · [Hosted inventory log](data/ci/47889517848-job-146875675562.log.gz)

Both translators now lift the independent SQLite Greatest common divisor query and preserve its recursive meaning when translating it to JavaScript. They check that each input row has a unique key, update all state columns from the previous row and emit terminal results in key order. The analysis bounds the number of transitions and rejects unsafe intermediate results. SQLite and the translated programs agree on all nine GCD results and a separate regression for simultaneous updates. [Native and regression evidence](data/2026-12-06-continuation/sqlite-recursive-query.log.gz)

The hosted Rust suite on `4d0c7781` also expected an integer output refusal at lines 10165 and 10179. The focused Rust test passes with the corrected input. The checks on `07d7cec5` pass Bun and flag an unnecessary borrow in the SQLite lifter at line 9313. [Rust test log](data/ci/47889517848-job-146877202654.log.gz) · [Rust lint log](data/ci/47891782582-job-146884351995.log.gz)

The hosted Rust job on `606c8af4` stopped on a stale parity digest at line 719. Bun found the same stale digest at lines 1416 and 2646. The regenerated inventory passes locally under Node and Bun. The inventory job reported 1,792 incomplete contracts at line 228 and a Cloudflare HTTP 403 at line 241. [Rust job](data/ci/47893112485-job-146890889573.log.gz) · [Bun job](data/ci/47893112485-job-146890889665.log.gz) · [Inventory job](data/ci/47893112485-job-146888378718.log.gz)

The native job on the same commit stopped when the archived OpenJDK 7 download returned a curl HTTP/2 stream error at line 1556. The installer retries this curl error over HTTP/1.1 and still verifies the pinned SHA-256 digest. The transport experiment reproduces exit 92 on the previous installer and verifies the fallback, rejection of a bad digest and propagation of HTTP failures. [Native job](data/ci/47893112485-job-146890889856.log.gz) · [Transport experiment](../../../experiments/issue-57-session/legacy-download-transport.sh)

The hosted arithmetic job on `270cd276` stopped during legacy Python 3.5 setup after curl reported a connection reset at line 1870. The installer now retries receive failures over HTTP/1.1 with the same bounded retry count and checks the pinned digest before extraction. The setup test reproduces exit 56 with a partial download and also verifies recovery from exit 92, digest rejection, and propagation of an HTTP error. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/48096360456/job/147604504181) · [Before and after logs](data/2026-12-07-continuation/legacy-download-reset.log.gz)

The checks on `0415a820` found four stale D and R translations of _Temperature conversion_ and _Real array_. The Rust parity job listed all four at lines 667–670, and the Bun golden test rejected the R example at line 1146. The regenerated examples use the same decimal formatting as the two translators. Both golden tests pass in Bun, the Rust command line emits all four files byte for byte, and both engines pass the four native comparisons. [Rust parity job](https://github.com/link-foundation/universal-translator/actions/runs/48099489775/job/147608649588) · [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48099489775/job/147608649592) · [Verification logs](data/2026-12-07-continuation/real-format-golden.log.gz)

Both translators now compile the JavaScript Greatest common divisor contract to a recursive SQLite query. The query carries the current instruction and integer registers in each row. SQLite `CASE` preserves conditional evaluation and each seed runs to its own terminal result. The recursive ontology regression detects a changed output projection. Both engines verify the nine expected results for generated SQL and the independently written modulo query. The contract now covers 121 textual targets and both binary inputs. Swift 1 still needs a verified Xcode 6 runner. [Generation and native execution evidence](data/2026-12-06-continuation/gcd-native-sql.log.gz)

The LLVM reader used the textual block order for the false branch and discarded the second label. Both engines now read both successors and invert the comparison when the true block appears first. The native regression checks both layouts and the behavior of an ordered comparison when the input is NaN. Layouts with neither successor immediately following the branch still require control-flow reconstruction. [LLVM regression and native evidence](data/2026-12-06-continuation/llvm-branch-layout.log.gz)

On `370779c5`, the shared SQLite recurrence analysis was inside the formal syntax layer. That required the ontology to depend on its own consumer, which failed the source-layout checks in Bun at line 1123 and Rust at lines 9218–9219. Both engines now share the analysis in the meta layer, where the SQL reader, writer and ontology can use it. SQLite-specific syntax stays with the formal dialect. The same run failed the completeness gate at line 228 and used the pinned inventory after a Cloudflare HTTP 403 at line 241. [Bun job](data/ci/47896483013-job-146903508100.log.gz) · [Rust job](data/ci/47896483013-job-146903508218.log.gz) · [Inventory job](data/ci/47896483013-job-146900322281.log.gz)

The LLVM readers previously took the format type from the symbol name. Four valid calls using independently named formats translated into four blank lines. Both engines now read the actual NUL-terminated constant and validate the print arguments. The native regression covers signed decimal output, UTF-8 text through the first NUL, literal output and line termination. The pinned _String length_ LLVM source now prints with a single decimal-and-newline format. [Native and regression evidence](data/2026-12-06-continuation/llvm-printf-formats.log.gz)

The _Loops/Foreach_ WebAssembly oracle traverses four signed 32-bit words. Its native output passed, but both readers rejected `i64.extend_i32_s` at byte 95. Both now preserve the signed value, update the operand type to `i64`, and reject an empty stack or an `i64` input. Both engines verified the pinned task against 14 textual targets and two independent binaries. The C++ source uses a mutable vector because the reader rejects list initialization of a `const` vector. The remaining targets still need independent fixtures. [Native and regression evidence](data/2026-12-07-continuation/loops-foreach.log.gz)

_Loops/While_ adds independent sources for 71 controlled profiles and 35 formal targets. The native probes exercise signed division in LLVM, CIL, Jasmin and three assembly dialects. The Ada program uses positional integer-output arguments and the R program uses integer division over positive values. This run verified 121 textual targets and both binary fixtures in both engines. [Native and controlled-language evidence](data/2026-12-07-continuation/loops-while.log.gz)

A Rocq loop body that returned `pure (Z.quot remaining 2)` previously lost the new state during parsing. The regression checks for the assignment in generated JavaScript first, so a failed read cannot run an infinite loop. Both readers now apply the returned expression when the loop's binder, state parameter and initial state share a name. The independent Rocq fixture verifies the finite countdown in the native runtime and in both engines. Distinct scalar binders and tuple state expressions remain outside this lowering. [Before and after logs](data/2026-12-07-continuation/rocq-loop-result.log.gz)

Both translators now read and write a closed recursive SQLite query with output on each iteration. A separate ordinal starts at zero and increases by one, so result rows retain iteration order even when projected values repeat. The recursive guard also filters the result rows, excluding the terminal state. The proof checks each reached quotient and output, and declines ambiguous order, unsafe arithmetic and loops that exceed its termination budget. Both engines match native SQLite for the independent _Loops/While_ query, a negative seed with repeated output, and a seed that produces no rows. The contract now verifies 122 of 123 textual targets and both binary fixtures. Swift 1 still needs native execution. [SQL fixture](../../../examples/rosetta/loops-while/loops-while.sql) · [Verification logs](data/2026-12-07-continuation/sqlite-while.log.gz)

The _Loops/For_ probes reproduced two output errors. Both readers applied the shared line-output spelling to Kotlin's `print`, and both left Dart's `stdout.writeln` as an unresolved call. Both now recognize the output calls with their language-specific line breaks. The focused regression compares their recursive ontology with an open write followed by an empty line. [Before and after logs](data/2026-12-07-continuation/loops-for-print.log.gz)

The independent Zig program uses a bounded integer range for each loop. Both readers lift ordered portable integer bounds and a zero-based inner range whose end is an immutable enclosing capture. The regressions cover a discarded capture, an existing name that collides with its generated name, reversed bounds and an unproven bound. The writers still emit a counted `while` with a continuation expression. Both translations and the independently authored range program pass native execution and recursive read-back. [Zig example](../../../examples/rosetta/loops-for/triangle.zig) · [Native and regression evidence](data/2026-12-07-continuation/loops-for-zig.log.gz)

The _Loops/For_ contract now verifies 120 of 123 textual targets and both binary inputs. The 71 controlled fixtures each select a profile's own grammar and vocabulary for a pair of nested loops. The 49 formal targets include separately executed legacy editions, original machine sources and the JavaScript reference. The assembly loops use the runtime's text data naming convention. GML needs a whole-line lowering for the inner print loop, SQL needs a nested ordered output query, and Swift 1 needs a runnable Xcode 6 toolchain. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420054) · [Fixture recipe](../../../examples/rosetta/README.md#loopsfor) · [Both engines' probe results](data/2026-12-07-continuation/loops-for-expanded.log.gz)

At commit `5247e261`, the inventory job recorded 1,792 incomplete contracts at line 240 with a live membership HTTP 403 warning at line 253. The previous push's pipeline status identifies the inventory as its failing dependency at line 287. Checks on `b6e76ac3` passed Rust parity and both native translation groups in the manual run. [Current inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47908899216/job/146940715132) · [Earlier pipeline status](https://github.com/link-foundation/universal-translator/actions/runs/47905973792/job/146939640848) · [Manual check run](https://github.com/link-foundation/universal-translator/actions/runs/47904384424)

OpenGML's output procedure writes whole lines. Both engines now buffer the inner loop's literal writes when the loop bound limits buffer size and an adjacent output statement ends the line. The writers allocate a fresh local name, and the readers reconstruct the writes only when they can account for every reference to that local. The regressions cover name collisions, accumulator reuse, oversized buffers, calls within the loop and missing line endings. The independent program and both translators print the expected five lines and agree on recursive read-back. The _Loops/For_ contract now verifies 121 textual targets and both binary inputs. [GameMaker source](../../../examples/rosetta/loops-for/triangle.gml) · [Native and regression evidence](data/2026-12-07-continuation/loops-for-gml.log.gz)

The hosted Bun job on `fecb7bef` reported mismatched Zig file hashes in the synchronization check and regenerated parity inventory. Regenerating the inventory and committing its shard hashes fixes both assertions. The focused synchronization and parity suites passed 17 tests. The hosted task inventory separately reported 1,792 incomplete contracts at line 241. [Synchronization and parity job](https://github.com/link-foundation/universal-translator/actions/runs/47910420173/job/146946867547#step:7:1452) · [Task inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47910420173/job/146946060175#step:5:241)

The independent SQLite _Loops/For_ query uses one recursive relation to enumerate widths and a second to append text until each row reaches its bound. Both engines previously rejected the input and could not emit the task as SQL. The readers now check the seed, unit increments, terminal filter and row order before reconstructing the nested loops. Both translators match SQLite on the task, an empty outer range, blank rows followed by ordered Unicode rows and repeated rows from a constant inner bound. _Loops/For_ verifies 122 of 123 textual targets and both binary inputs. Swift 1 still needs native execution. [SQL fixture](../../../examples/rosetta/loops-for/triangle.sql) · [Native and regression evidence](data/2026-12-07-continuation/loops-for-sql.log.gz)

In the checks-only run on `b6e76ac3`, the combined Rosetta CLI comparison hit its 1,380-second budget at line 2482 while native comparisons were still passing. The pipeline reported separate failures for that job and the incomplete inventory at line 270. The workflow now distributes the original 25 comparison commands across two groups, each with the existing budget. A local routing check confirmed that the two groups run the same commands in the same order as the combined invocation. The SQLite nullable-operator tests also run separately per language after the combined test exceeded Bun's five-second deadline locally. All 32 tests in the SQLite suite passed after the split. [Comparison job](https://github.com/link-foundation/universal-translator/actions/runs/47904384424/job/146934738549) · [Pipeline status](https://github.com/link-foundation/universal-translator/actions/runs/47904384424/job/146954053880)

_Loops/For with a specified step_ now has a contract for two progressions. Stride 3 crosses zero and stops short of the bound. Stride 5 reaches its bound. The Java and WebAssembly binaries agree on seven lines, and both translators preserve each source's recursive meaning and output for seven textual targets and the two binaries. The rest of the matrix remains open for this task. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/420056) · [Before and after logs](data/2026-12-07-continuation/loops-for-step.log.gz)

Both readers previously rejected the optional Lua stride, and the writers rejected the stepped-range concept. The Lua and Lua 5.1 translators now convert the inclusive boundary in the direction of a nonzero literal integer stride. They check the cursor before the initial test and at termination to preserve exact Lua 5.1 arithmetic. The focused probe compares native executions and recursive read-back for both signs, empty intervals, mutations to the loop variable and a progression near the safe integer limit. The task now verifies nine textual targets and both binary formats. Dynamic Lua bounds and strides still need semantic lifting. [Lua 5.1 loop implementation](https://www.lua.org/source/5.1/lvm.c.html) · [Before and after logs](data/2026-12-07-continuation/lua-stepped-range.log.gz)

Both translators now verify independently authored _Factorial_ and _FizzBuzz_ programs in all 71 controlled profiles. The factorial variants multiply ascending factors and check 0, 1, 5 and 10. The FizzBuzz variants branch on the two individual remainders and verify all 100 lines. The contracts cover 82 and 94 textual targets respectively, plus both binaries. The first hosted Bun test after the Rosetta CI split still expected the old matrix name at line 762. The updated assertion covers both Rosetta shards and the new controlled arithmetic shard and checks their time budgets. [Fixture recipe](../../../examples/rosetta/README.md#factorial) · [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47914936406/job/146965819994) · [Before and after logs](data/2026-12-07-continuation/controlled-arithmetic.log.gz)

Both translators now read and write stepped loops in all 71 controlled profiles. Profiles with a step template keep it. The others use their ordinary loop wording around a quoted range operation that carries the start, exclusive end and step. Before this change, the all-profile regression stopped at the first missing template in Arabic. All profiles now pass both translation directions in the pinned stepped-loop contract, which covers 80 textual targets and two binaries. The native Python regression also verifies 284 round trips across the same profiles. [Fixture recipe](../../../examples/rosetta/README.md#loopsfor-with-a-specified-step) · [Before and after logs](data/2026-12-07-continuation/controlled-stepped-range.log.gz)

The stepped-loop contract gained 16 independent formal sources, including legacy Java, ECMAScript, PHP and Python editions. It now verifies 96 textual targets and both binary formats. The candidate probe also records the current reader gaps for Fortran's third DO control, Julia and MATLAB strides, Kotlin and Scala stepped ranges, Ruby and Rust step methods, and named arguments in R and Swift. The hosted probe runs in the binary comparison group, which has more time available for the extra native compilers. [Candidate probe](../../../experiments/issue-57-session/stepped-loop-targets.mjs) · [Candidate and full probe results](data/2026-12-07-continuation/stepped-formal-targets.log.gz)

Both Fortran readers treated the comma before the stride as the start of a statement. They now read the third DO control and preserve the cursor that Fortran exposes after the loop. The translator initializes the cursor before testing the range and applies the increment after each normal iteration. The verified subset uses top-level main-program loops with default integer variables, consistent identifier spelling and literal controls whose iteration arithmetic fits in 32 bits. Nested explicit-step loops, dynamic controls and variables shared with the existing ordinary DO lowering still need coverage. Native gfortran and both translators agree on positive and negative strides, empty ranges and post-loop output. The pinned task now verifies 97 textual targets and both binaries. [Fortran 2018 draft, §11.1.7.4](https://j3-fortran.org/doc/year/18/18-007r1.pdf) · [Source fixture](../../../examples/rosetta/loops-for-step/progression.f90) · [Before and after logs](data/2026-12-07-continuation/fortran-stepped-do.log.gz)

Both Julia readers previously stopped at the second colon, and both writers rejected stepped ranges. They now convert signed literal integer ranges between Julia's inclusive endpoint and the ontology's exclusive endpoint. Bounds, strides and the shifted endpoint must fit the portable safe-integer range. Native Julia and both translators agree with Python on ascending and descending ranges, empty ranges, assignment to the loop variable in the body and a short range near the safe-integer limit. The pinned task now verifies 98 textual targets and both binaries. [Julia iteration semantics](https://docs.julialang.org/en/v1/manual/control-flow/#man-loops) · [Julia StepRange](https://github.com/JuliaLang/julia/blob/v1.11.2/base/range.jl#L320-L381) · [Before and after logs](data/2026-12-07-continuation/julia-stepped-range.log.gz)

Both Kotlin readers previously expected the closing parenthesis before `step`. The readers now take direction from the progression operator and verify a positive literal step magnitude. The Kotlin writers select `downTo` for a negative ontology step and keep `until` at the minimum Int boundary when an inclusive endpoint cannot represent the same interval. Both translators agree with native Kotlin and Python on ascending, descending and empty ranges, including the signed Int endpoints. The pinned task now verifies 99 textual targets and both binaries. [Kotlin ranges and progressions](https://kotlinlang.org/docs/ranges.html) · [Before and after logs](data/2026-12-07-continuation/kotlin-stepped-range.log.gz)

The Scala readers previously rejected `by`, and the writers omitted the Long suffix on integer literals in the loop body. Both engines now read signed literal `to` and `until` ranges with `by` and emit an exclusive Long range. The readers and writers check the safe integer bounds and Scala's Int limit on the number of terms. Both Scala versions and Python agree on ascending, descending and empty ranges and a short range near the safe integer limit. The pinned task verifies 101 textual targets and both binaries. [Scala 2.9 range length](https://github.com/scala/scala/blob/v2.9.3/src/library/scala/collection/immutable/NumericRange.scala#L194-L231) · [Scala 2.13 range length](https://github.com/scala/scala/blob/v2.13.15/src/library/scala/collection/immutable/NumericRange.scala#L389-L431) · [Before and after logs](data/2026-12-07-continuation/scala-stepped-range.log.gz)

The Swift readers initially left the labeled stride arguments as generic call arguments. Both engines now lift the qualified standard-library `Swift.stride` calls with literal integer controls and emit the half-open `to` overload. Native Swift and Python agree on both signs, empty ranges and a short range near the portable safe integer limit. The pinned task verifies 102 textual targets and both binaries. Unqualified calls still need resolution, and Swift 1 still needs native execution. [Swift iterators](https://github.com/swiftlang/swift/blob/swift-6.2-RELEASE/stdlib/public/core/Stride.swift#L293-L329) · [Before and after logs](data/2026-12-07-continuation/swift-stepped-range.log.gz)

The Ruby readers previously stopped at the first range operator in a `step` block. Both engines now accept positive strides on literal integer ranges and signed strides on literal integer receivers. The writers use `Numeric#step` for both signs so their output uses the same standard-library method on older Ruby versions. The independent program mixes inclusive, exclusive, ascending, descending and empty ranges, with one short range near the safe integer limit. The pinned task verifies 103 textual targets and both binaries. [Ruby 3.2 range step](https://github.com/ruby/ruby/blob/v3_2_3/range.c#L365-L385) · [Numeric step](https://github.com/ruby/ruby/blob/v3_2_3/numeric.c#L3035-L3083) · [Before and after logs](data/2026-12-07-continuation/ruby-stepped-range.log.gz)

The Rust readers stopped at the first range operator inside `step_by` because the range was parenthesized. Both engines now read literal integer ranges with `step_by` and with `rev()` followed by `step_by`. The writers use i64 bounds and a stride that fits a 32-bit `usize`. The native regression checks inclusive, exclusive, reversed and empty ranges, including a short progression near the portable safe integer limit. The pinned task verifies 104 textual targets and both binaries. [Rust iterator source](https://github.com/rust-lang/rust/blob/1.94.0/library/core/src/iter/traits/iterator.rs#L369-L437) · [Before and after logs](data/2026-12-07-continuation/rust-stepped-range.log.gz)

Both MATLAB/Octave readers previously stopped at the second colon in a stepped loop. They now read and write literal signed 32-bit controls, converting the inclusive colon bound to the ontology’s direction-aware exclusive bound. Native Octave 8.4 and Python agree on forward, descending and empty ranges, including short ranges that reach both signed 32-bit endpoints. Both engines match native output and recursive meaning for these fixtures. The pinned task verifies 105 textual targets and both binary formats. Dynamic controls and the value of the loop variable after exit remain open. [Octave range semantics](https://docs.octave.org/v8.4.0/Ranges.html) · [Before and after logs](data/2026-12-07-continuation/matlab-stepped-range.log.gz)

Both R readers previously treated `seq.int` as a generic call, which left an unsupported named argument when emitting Python. They now lift qualified `base::seq.int` loops with signed literal controls. R raises an error when the stride points away from the limit, so an empty ontology range uses an explicit empty integer vector. The native regression verifies both signs, empty ranges and a three-term progression across R's integer range. The pinned task verifies 106 textual targets and both binaries. Dynamic sequences and the value of the cursor after exit remain open. [R sequence reference](https://stat.ethz.ch/R-manual/R-devel/library/base/html/seq.html) · [R 4.3 sequence implementation](https://github.com/wch/r-source/blob/R-4-3-branch/src/main/seq.c#L886-L932) · [Before and after logs](data/2026-12-07-continuation/r-stepped-range.log.gz)

In the checks-only run on `696b73c7`, the inventory recorded 1,792 incomplete contracts at line 228 and a Cloudflare HTTP 403 challenge at line 241. The Bun suite and Rust translation and parity job passed. [Inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47924109560/job/146994713590) · [Archived log](data/2026-12-07-continuation/47924109560-inventory.log.gz)

The checks-only run on `9016badf` also recorded 1,792 incomplete contracts at line 228. The live membership check completed successfully at line 241 and matched the pinned list of 1,792 tasks. [Inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47926990922/job/147004892796) · [Archived log](data/2026-12-07-continuation/47926990922-inventory.log.gz)

The checks-only run on `08dbad68` again recorded 1,792 incomplete contracts at line 228. The live membership check on that run received a Cloudflare HTTP 403 challenge at line 241. [Inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47930267058/job/147016507672) · [Archived log](data/2026-12-07-continuation/47930267058-inventory.log.gz)

The checks-only run on `3cf6eb3c` failed at lines 9571–9582 because Clippy required fixed-size statement pairs in the SQLite recurrence reader. The library Clippy check passes with `as_chunks::<2>()`. The app build on `532ffdda` failed at lines 479 and 486 because the shared machine range module created a circular dependency between the machine and formal chunks. Moving that module into the formal chunk passes both the focused chunk graph test and the production build. [Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47939022971) · [Hosted web build](https://github.com/link-foundation/universal-translator/actions/runs/47941570090/job/147056322737) · [Before and after logs](data/2026-12-07-continuation/machine-range-ci.log.gz)

The checks-only Rust job on `532ffdda` rejected a stale parity inventory at line 723. Bun reported the same SQLite reader hash at line 1445 and the web chunk cycle at line 1297. Regenerating the inventory incorporates the SQLite Clippy change, and the focused synchronization tests pass with the revised web chunk. [Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47941565810/job/147059707789) · [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47941565810/job/147059707809)

Classes produced by Jasmin use class-file version 46.0. Both JVM readers initially rejected this header. Changing the header to 52.0 in a diagnostic copy exposed the unsupported `dup_x2` instruction used immediately before integer output. Both engines now read the original version 46 class and validate the category 2 operand width and the declared stack limit. The full stepped-range class still reaches a loop without a stack map. [Independent Jasmin source](../../../examples/programs/binary/JasminLongOutput.j) · [Bytecode semantics](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-6.html#jvms-6.5.dup_x2) · [Before and after logs](data/2026-12-07-continuation/jasmin-version-46.log.gz)

The JVM readers also rejected `lcmp` with ordinary javac output. When its next instruction compares the result with zero, the readers can retain the two long operands and branch directly on their relation. The independent class exercises an if statement, both arms of an if/else, and a selected value with a live output receiver. Both readers also reject incorrect operand types and uses of the raw comparison result. [Independent Java source](../../../examples/programs/binary/LongBranches.java) · [Before and after logs](data/2026-12-07-continuation/jvm-long-branches.log.gz)

The JVM readers can now infer integer local types at the header and backedge of a pre-tested loop in a class older than version 50. They require a stack map for the same loop in a newer class and reject loads of locals initialized only within the body. The native regression covers nested loops, a descending cursor, and an untaken loop. The assembler-generated signed range class now reaches the first long addition with variable operands. [Independent Jasmin source](../../../examples/programs/binary/JasminIntegerLoops.j) · [JVM type inference](https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html#jvms-4.10.2) · [Before and after logs](data/2026-12-07-continuation/jasmin-integer-loops.log.gz)

The JVM readers previously applied the signed 32-bit limit to every long constant and arithmetic result. They now preserve exact integer inputs and results through 9,007,199,254,740,991 in either direction and diagnose overflow before conversion. The independent Jasmin fixture tests addition, negation, multiplication, and signed division and remainder. Native JVM, JavaScript and Python observations agree in both engines, including recursive read-back. [Independent Jasmin source](../../../examples/programs/binary/JasminSafeLongOperations.j) · [Before and after logs](data/2026-12-07-continuation/jasmin-safe-long.log.gz)

Pre-tested loops formerly discarded all known integer values at the header. The bytecode scan now records local writes, including `iinc`, so both readers retain a known long across an unwritten slot. Replacing a no-op increment with a write to that long slot causes the reader to reject the now-variable addition. The original Jasmin source agrees with the emitted JavaScript and Python in both engines. [Independent Jasmin source](../../../examples/programs/binary/JasminLoopInvariant.j) · [Before and after logs](data/2026-12-07-continuation/jasmin-loop-invariant.log.gz)

Both readers reconstruct signed counting loops when a legacy class uses a private cursor, a separate local for the term, literal controls and a matching signed exit test. The regression checks ascending and descending ranges and a final cursor update outside the portable range. JVM, Python and JavaScript agree on each printed term in both engines. A changed exit condition or a read of the private cursor in the body prevents this lowering. [Independent Jasmin source](../../../examples/programs/binary/JasminLongRanges.j) · [Before and after logs](data/2026-12-07-continuation/jasmin-long-ranges.log.gz)

Both readers derive the first and last possible terms from the literal start, stop and stride. They propagate the interval through locals and use it to prove that long addition stays exact. The overflow mutant adds a constant that moves the sum beyond the portable limit. The assembled Python example passes native JVM and Python observations and recursive read-back from the decoded class in all four pairings of writers and readers. The original Python ontology still differs from the decoded class in local names and temporary declarations introduced by bytecode lifting. [Native matrix probe](../../../experiments/issue-57-session/machine-stepped-jvm-binary.mjs) · [Before and after logs](data/2026-12-07-continuation/jasmin-bounded-long.log.gz)

The example app build on `08dbad68` crossed its minified bundle size limit at line 481 and failed on the resulting warning at line 485. The formal language and ontology modules shared one chunk. The ontology modules depend on shared source records and data, so they can be bundled separately without adding a dependency cycle. The production build passes the existing limit, and the built app loaded both chunks and translated a JavaScript statement to Python in Chromium. [Example app run](https://github.com/link-foundation/universal-translator/actions/runs/47930226173) · [Hosted log](data/2026-12-07-continuation/47930226173-example-app.log.gz) · [Local regression results](data/2026-12-07-continuation/web-formal-chunk.log.gz)

The hosted controlled-language comparison reached the `Loops/For` fixture check at line 764 and exhausted its 660-second budget at line 765. String length and Greatest common divisor had already passed. The loop probes now have a separate CI job and the original job keeps its existing budget. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47914936406/job/146971099681) · [Archived log](data/2026-12-07-continuation/47914936406-controlled-timeout.log.gz)

Both translators now verify independent _100 doors_ programs in all 71 controlled profiles. Each fixture resets one door's state, toggles it on each matching pass and prints it only when the final state is open. The probe ran the reference, both binaries and all controlled sources through native execution and recursive ontology read-back. The contract now has 84 textual targets. [Fixture recipe](../../../examples/rosetta/README.md#100-doors-binary-fixtures) · [Before and after logs](data/2026-12-07-continuation/controlled-doors.log.gz)

The hosted file I/O comparison finished its source fixtures by line 1334 and both pinned binary fixtures by line 1657. Its 1,200-second budget expired at line 1833 during the supplemental WebAssembly-to-native comparisons. Compilation and native execution recur for each target, engine and binary case. Separate source and binary jobs now each have the same budget. With Python selected as the native target, concatenating both groups reproduced all 32 result lines of the combined run byte for byte. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47914936406/job/146971099634) · [Hosted log excerpt](data/2026-12-07-continuation/47914936406-file-io-timeout.log.gz) · [Local comparison](data/2026-12-07-continuation/file-io-split.log.gz)

A paired Rust debug benchmark tested deferring controlled profile initialization until first use. Median formal translation took 832 ms before and 880 ms with the proposed change. Controlled translation took 903 ms and 909 ms, and listing the catalog took 882 ms and 868 ms. The command outputs were identical. The existing initialization stays in place. [Benchmark](../../../experiments/issue-57-session/catalog-startup.mjs) · [Measurements](data/2026-12-07-continuation/catalog-startup.log.gz)

The hosted inventory on `1290bb56` reports 1,792 incomplete contracts at line 241. The live membership request encountered a Cloudflare HTTP 403 challenge at line 254. The preceding run on `b6e76ac3` confirmed membership of all 1,792 tasks on line 255. [SQLite commit inventory](https://github.com/link-foundation/universal-translator/actions/runs/47905973792/job/146930670080) · [Rocq commit inventory](https://github.com/link-foundation/universal-translator/actions/runs/47904385508/job/146925219314)

On `b3377a29`, GitHub recorded `startup_failure` with no jobs or downloadable logs for the automatic Checks and release, Security and Example app runs. The Workflows run also reports `startup_failure`, while its six jobs and its aggregate log report success. The direct Checks and release dispatch was queued with no jobs at the time of collection. [Archived workflow statuses and logs](data/2026-12-07-continuation/llvm-head-workflow-runs.log.gz) · [Automatic checks](https://github.com/link-foundation/universal-translator/actions/runs/47900234065) · [Workflows](https://github.com/link-foundation/universal-translator/actions/runs/47900009666) · [Direct dispatch](https://github.com/link-foundation/universal-translator/actions/runs/47900001970)

The checks-only run on `26b66184` reported `startup_failure` before creating a job. GitHub returned no run log or check-run annotation. The workflow files match the preceding revision. [Run metadata](https://github.com/link-foundation/universal-translator/actions/runs/47899723573) · [CLI output](data/ci/47899723573-startup.txt)

Assembly, LLVM IR, CIL and Jasmin each add an independent program for the stepped-loop contract. Both Jasmin readers previously stopped at the `getstatic` instruction in the output sequence. They now read the usual `getstatic`, `lload`, and integer `print` or `println` sequence while preserving the previous stack-arrangement form. Both engines verified the six sources through recursive read-back and native output, bringing the pinned contract to 112 textual targets and both binary formats. [Independent programs](../../../examples/rosetta/loops-for-step) · [Reader regression and native evidence](data/2026-12-07-continuation/machine-stepped-loop.log.gz)

The machine writers previously rejected the `stepped-range` concept. Both engines now lower literal signed ranges with local iteration bindings using a private cursor and a distinct slot for the current term. The readers only recover the counting loop when the cursor and term accesses stay within the recognized instructions and body. Both engines pass native execution and recursive read-back for NASM, GNU assembly, AArch64 assembly, CIL, Jasmin, LLVM IR and WebAssembly text. The regression checks both signs, nesting, empty ranges, explicit unit strides, reassignment and safe-integer boundaries. Dynamic controls and externally shared iteration variables still need lowering. [Python fixture](../../../experiments/issue-57-session/machine-stepped-range.py) · [Before and after logs](data/2026-12-07-continuation/machine-signed-loop.log.gz)

Assembling either writer’s WebAssembly text exposed a second gap. Both binary readers rejected `br_table` at byte 154. They now recover forward jumps and back edges from the writer’s numbered empty blocks and private selector. The reader retains implicit zero initialization when a reachable path reads a local before its first assignment. The signed-range fixture converts back into recursive counting-loop nodes. Both writers and both readers reproduce native output through JavaScript, Python and TypeScript. Other branch-table layouts and branches with live operand values remain unsupported. [WebAssembly branch-table semantics](https://webassembly.github.io/spec/core/exec/instructions.html#exec-br-table) · [Independent binary fixture](../../../examples/programs/binary/wasm-dispatched-range.wat) · [Before and after logs](data/2026-12-07-continuation/wasm-dispatched-range.log.gz)

The hosted Rust check for `58d2ad3b` failed at line 720 of its job log because moving the Kotlin emitter helper changed its parity hash. The same drift failed both Bun parity tests at lines 1432 and 2953. The local inventory check reproduced the stale inventory and passed after regenerating it. [Hosted Rust check](https://github.com/link-foundation/universal-translator/actions/runs/47936110765/job/147037673960) · [Hosted Bun check](https://github.com/link-foundation/universal-translator/actions/runs/47936110765/job/147037673912) · [Before and after logs](data/2026-12-07-continuation/parity-58d2ad3b.log.gz)

Ada, GameMaker, Lean, Nim, Pascal, Perl, Rocq, Visual Basic and Zig each add an independent scalar-loop program. Both engines verified native output and recursive read-back for all nine. The stepped-loop contract now has 121 of 123 textual targets and both binary formats. SQLite needs consecutive closed recurrences and Swift 1 still needs its native toolchain. [Independent programs](../../../examples/rosetta/loops-for-step) · [Native verification log](data/2026-12-07-continuation/conventional-stepped-loops.log.gz)

The SQLite writers previously required one initialized scalar loop per script. Both engines now handle consecutive loops with independent literal initializers, ordinal output before each iteration update, and validated termination and portable integer arithmetic. The regression distinguishes the order of the two loops and rejects a second initializer that uses the first loop’s state. The independent program uses two recursive queries with the same SQL-local names. Native SQLite and recursive read-back in both translators bring the pinned contract to 122 textual targets and two binaries. Swift 1 still needs native verification. [Independent SQLite program](../../../examples/rosetta/loops-for-step/progression.sql) · [Before and after logs](data/2026-12-07-continuation/sqlite-sequence.log.gz)

On `0ddad970`, the hosted native Rosetta comparison reached its 1,380-second step budget. The stepped-loop matrix passed at log line 2482 and the legacy greeting matrix passed at line 2527. Line 2528 records exit from the budget wrapper while the last legacy probe was still running. The workflow now gives the native loop checks their own matrix job with the same step budget and runner backstop. The strict acceptance check still requires the complete inventory. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47944179222/job/147069910683) · [Archived log](data/2026-12-07-continuation/ci-47944179222-rosetta-binaries.log.gz)

The _100 doors_ native probe now passes for 26 additional textual targets with both engines. It executes each independently authored source and the pinned binary fixtures, translates each authored source to JavaScript, and runs each generated target after comparing its recursive read-back with the original simulation. This brings the task to 110 of 123 textual targets and both binary formats. The SQLite candidate runs and translates to JavaScript in both engines. The SQLite writer still rejects the canonical simulation because its SQL lowering covers scalar recurrences. The ECMAScript 5 candidate also runs and reads back independently, but the generated fill loop loses its filled-array meaning. [Candidate and contract logs](data/2026-12-07-continuation/100-doors-formal-targets.log.gz)

Both engines now raise the ECMAScript 5 writer’s complete literal fill loop to a filled array when its counter is private. Regression checks retain sparse and partial arrays, effectful fill expressions, observed cursors and shadowed constructors. A separate ECMAScript 5 square loop and the generated simulation both run on Node.js 0.10. The full contract reached 111 textual targets and two binaries. [Baseline, regressions and full contract](data/2026-12-07-continuation/es5-filled-arrays.log.gz)

The pinned OpenGML runtime initialized every element of `array_create(length, value)` with `length`, even when the caller supplied a fill value. The generated _100 doors_ simulation therefore printed no door numbers. The upstream report includes a four-line reproduction and an array-literal workaround. The runner patch copies the requested fill value, and installation verifies both the default and explicit fills. The generated simulation then printed all ten squares in both engines. [Upstream OpenGML issue](https://github.com/maiple/opengml/issues/18) · [Before and after logs](data/2026-12-07-continuation/opengml-array-create.log.gz)

Independent square loops and generated simulations pass native execution and recursive read-back for AArch64 assembly, CIL, GameMaker, GNU assembly, Jasmin, Lean, LLVM IR, NASM, Rocq and WebAssembly text in both engines. The _100 doors_ contract reaches 121 of 123 textual targets and two binaries. SQLite still needs to emit the canonical simulation, and Swift 1 still needs native execution. [Independent programs](../../../examples/rosetta/100-doors) · [Native verification logs](data/2026-12-07-continuation/100-doors-machine-targets.log.gz)

Both SQL writers previously rejected the canonical simulation as a `non-query-program` even though SQLite executed the independent square-number query. The new lowering keeps the array fill, indexed assignments, nested loop control and ordered output in a recursive SQLite query. Both readers reconstruct those operations from the query and check the repeated branch guards. The regression also executes an array that has a different initial value, update expression and output guard. Tests reject out-of-range access, integer overflow, unbounded updates and dependence on an array write within the same SQL row. The _100 doors_ contract now verifies 122 of 123 textual targets and both binary formats. Swift 1 requires its archived native toolchain. [Independent SQL program](../../../examples/rosetta/100-doors/squares.sql) · [Before and after logs](data/2026-12-07-continuation/sqlite-indexed-array.log.gz)

Both translators now verify 33 additional independent and edition-compatible _Factorial_ sources. Native runs cover the reference and candidate implementations, their translations to JavaScript, and each target generated from the reference. The probes check the four results for 0, 1, 5 and 10 and compare recursive ontology in each direction. The contract reaches 115 of 123 textual targets and both binary formats. The candidate SQLite program executes and reads back, and the canonical recursive product still needs a lowering. [Candidate builder](../../../experiments/issue-57-session/factorial-candidates/build.py) · [Native logs](data/2026-12-07-continuation/factorial-formal-targets.log.gz)

Both SQL writers now recognize a closed recursive call on the preceding integer as part of a sum or product with a fixed base case. The bounded analysis proves that each step stays in the safe integer range, which allows the query to keep a running sum or product. The function previously reached the integer-expression checker, which rejected the recursive call. An independent native SQLite query checks Factorial, and a separate recursive sum checks a nondefault base, reversed operands and repeated inputs. Both engines pass native execution and recursive read-back. The _Factorial_ contract now verifies 116 textual targets and both binary formats. [Independent SQLite program](../../../examples/rosetta/factorial/factorial.sql) · [Before and after logs](data/2026-12-07-continuation/sqlite-recursive-fold.log.gz)

Independent product loops in AArch64, GNU and NASM assembly, LLVM IR, CIL and Jasmin now pass native and recursive checks with both engines. The assembly and managed fixtures use each reader's existing label and class conventions. The LLVM loop reloads the factor where it is used, which keeps the machine reader's lifted operand stack empty between blocks. Native execution also verifies the output emitted from the recursive reference. _Factorial_ now verifies 122 of 123 textual targets and both binary formats. Swift 1 still needs native execution. [Independent programs](../../../examples/rosetta/factorial/) · [Before and after logs](data/2026-12-07-continuation/factorial-machine-targets.log.gz)

The _FizzBuzz_ reference reached SQLite's `non-query-program` diagnostic because its loop prints conditional text and numbers. Both translators now represent bounded loops with exactly one full-line print per branch as ordered SQLite range queries. Their readers recover the loop and the ordered conditions. Native regressions verify mixed output types, apostrophes, Unicode, empty ranges and branch-local remainder. The independent SQLite solution and 21 additional independent textual sources pass native and recursive checks with both engines. The _FizzBuzz_ contract verifies 116 of 123 textual targets and both binary formats. [Fixture recipe](../../../examples/rosetta/README.md#fizzbuzz) · [Before and after logs](data/2026-12-07-continuation/fizzbuzz-conditional-sql.log.gz) · [Native target logs](data/2026-12-07-continuation/fizzbuzz-native-targets.log.gz)

The independent machine _FizzBuzz_ programs print the 100 expected lines natively. Three assembly readers initially rejected the label `combined` because their print rules required symbols named `text_<number>`. Both implementations accept names from a decoded read-only string declaration, diagnose missing symbols, and require matching page and offset references in AArch64. The regression replaces one half of a generated string address with another string's symbol. CIL, Jasmin and LLVM IR also pass native execution and recursive read-back. The _FizzBuzz_ contract verifies 122 of 123 textual targets and both binaries. Swift 1 requires its archived native toolchain. [Independent machine fixtures](../../../examples/rosetta/fizzbuzz/) · [Before and after logs](data/2026-12-07-continuation/fizzbuzz-machine-targets.log.gz)

_Fibonacci sequence_ checks seven pinned terms from index 0 through index 40. The ascending JavaScript reference and independent implementations include recursive and countdown variants. The JVM readers rejected addition of two variable `long` operands at byte 350 of the initial Java class. The pinned Java fixture uses signed 32-bit operands, which cover the observed range. General `long` recurrence lifting still needs proof of exact arithmetic. Both engines verify 90 textual IDs, including 71 controlled profiles, and both binary formats. [Fixture recipe](../../../examples/rosetta/README.md#fibonacci-sequence) · [Verification logs](data/2026-12-07-continuation/fibonacci.log.gz)

The next 25 Fibonacci sources advance two terms per iteration and select the result using the remaining parity. Both engines verify 115 textual IDs and both binaries. Generated code and its recursive read-back also pass in AArch64, NASM, GNU assembly, CIL, Jasmin and LLVM. Those six targets still need independent sources. Both engines reject the counting-loop function for SQLite with `non-query-program`. Swift 1 still needs native execution. [Verification logs](data/2026-12-07-continuation/fibonacci-two-step.log.gz)

The SQLite planners can now translate one counted loop in a closed integer function. They use a separate state slot for each binding and verify scope, the fixed loop bound, and every reached state transition. The independent query uses simultaneous pair updates and an ordered row for each requested term. Both programs and recursive read-back pass with native SQLite, bringing coverage to 116 textual IDs and both binaries. The full local Cargo build reached the container memory limit while compiling `meta-language`. The 32 SQL integration tests and native comparisons ran through the focused Rust build. [Verification logs](data/2026-12-07-continuation/fibonacci-sqlite-counted.log.gz)

Independent AArch64, NASM, GNU assembly, CIL, Jasmin and LLVM fixtures bring Fibonacci to 122 textual IDs and both binaries. The six programs advance two terms per loop and select the result arithmetically when zero or one step remains. The initial Jasmin source used a category-2 stack layout that the readers could not recover. The checked source uses the category-2 print sequence already supported in both readers. The initial LLVM source reused mutable state through cached SSA values across blocks. The checked source loads each updated value in its own block. The independent sources and both engines' generated programs passed native execution and recursive read-back. Swift 1 still needs native execution. [Verification logs](data/2026-12-07-continuation/fibonacci-machine-targets.log.gz)

_Integer comparison_ exercises two real standard-input reads per case and checks the three comparisons in separate branches. Both engines verify the JavaScript reference and independently authored Python, TypeScript and Ruby sources across all six cases. The preliminary Rust target emitted the digit table as `Vec<i64>` despite text literals and then compared a `String` with an `i64`. Both binaries and other targets still need coverage. [Fixture recipe](../../../examples/rosetta/README.md#integer-comparison) · [Verification logs](data/2026-12-07-continuation/integer-comparison.log.gz)

The pinned JavaScript reference now uses Unicode scalar operations for the ASCII digit table. Both engines verify generated code and recursive read-back in all seven machine dialects and Rust. The independent Rust program scans digits in descending order and uses a direct `use common_library::read_line;` import. Both readers now recognize that single-member Rust import. JavaScript, Python, TypeScript, Ruby and Rust have source evidence, and the machine dialects still need independent sources. The text-array Rust error remains reproducible with the original digit table. [Verification logs](data/2026-12-07-continuation/integer-comparison-scalars.log.gz)

_Palindrome detection_ exposed missing Unicode scalar indexing and ordering in all seven machine dialects. Both translators now preserve these operations through native execution and recursive read-back. The boundary cases include embedded NUL, supplementary scalars, combining characters, out-of-range indices and prefix ordering. Both WebAssembly binary readers validate the operation signatures and recover straight-line uses in `main`. The binary reader still rejects the generated palindrome function's result-bearing `br_table` dispatcher at opcode `0x0e`. [Regression](../../../experiments/issue-57-session/machine-text-scalars.mjs) · [Verification logs](data/2026-12-07-continuation/machine-text-scalars.log.gz)

Both WebAssembly binary readers now recover the result-bearing branch-table layout for numeric functions. A counted loop with an early return verifies native execution and read-back for all four combinations of writer and reader. An unexpected instruction in the dispatcher epilogue is rejected. The generated palindrome binary now reaches the Unicode scalar host call. Both readers stop at byte 254 because the WebAssembly `i64` function parameter has yet to be identified as a text handle. [Regression](../../../experiments/issue-57-session/wasm-dispatch-returns.mjs) · [Verification logs](data/2026-12-07-continuation/wasm-dispatch-returns.log.gz)

Both writers now annotate private text parameters and results with stack-neutral instructions that survive standard WebAssembly assembly. Both readers verify the annotation and check that every reachable path initializes text locals before reading them. The palindrome example passes native execution and recursive read-back for all four writer–reader pairings. The regression rejects a numeric text argument, a duplicate signature slot and an uninitialized text local. Separate task contracts and independent source coverage remain open. [Regression](../../../experiments/issue-57-session/wasm-text-signatures.mjs) · [Verification logs](data/2026-12-07-continuation/wasm-text-signatures.log.gz)

_Integer comparison_ then reproduced two binary reader gaps. At byte 365, a scalar lookup evaluated alongside another comparison operand. At byte 494, a forward branch skipped only two empty block ends. Both readers now recover the scalar expression and verify that the branch and fall-through agree. Both generated binaries pass all six stdin cases and recursive read-back in all four pairings. A branch that skips an instruction still fails. Independent WebAssembly and JVM class fixtures remain open. [Regression](../../../experiments/issue-57-session/integer-comparison-wasm.mjs) · [Verification logs](data/2026-12-07-continuation/integer-comparison-wasm.log.gz)

An independently authored WebAssembly program for _Integer comparison_ counts the number of smaller ASCII digits to recover each digit's value. Both unmodified binary readers stopped at its first text-handle comparison at byte 285. Both can now lift equality and inequality between two interned text handles inside structured control. They reject comparisons between a text handle and an integer and reject numeric ordering of text handles. The assembled fixture passes all six stdin cases and recursive verification in both readers. JVM class coverage remains open. [Independent WebAssembly text](../../../examples/rosetta/integer-comparison/compare.wat) · [Before and after logs](data/2026-12-07-continuation/integer-comparison-independent-wasm.log.gz)

The _Palindrome detection_ contract checks exact Unicode scalar equality using eight stdin cases. Ruby's implicit final expression originally reached the translated method as an evaluated statement and returned `undefined`. Both readers now preserve the value of a direct final expression in a Ruby method. The native regression verifies the Python two-pointer scan, the Ruby full scan and the WebAssembly mismatch count through both engines. Other textual targets, JVM class inputs and the task's optional inexact comparison remain open. [Fixture recipe](../../../examples/rosetta/README.md#palindrome-detection) · [Before and after logs](data/2026-12-07-continuation/palindrome.log.gz)

Both JVM class readers stopped at byte 487 on an independent program's call to `MachineHostIO.read_line`. They now distinguish two-slot text handles from numeric JVM longs and lift the supported scalar and I/O calls. Four native inputs and both recursive read-backs cover embedded NUL, supplementary scalars, CRLF and an out-of-range index. Two bytecode variants verify rejection of numerical text handles and text indices. [Regression](../../../experiments/issue-57-session/jvm-text-host.mjs) · [Before and after logs](data/2026-12-07-continuation/jvm-text-host.log.gz)

The hosted inventory failed for `6e6526b2` at line 240 with 1,792 incomplete contracts. Rosetta Code returned a Cloudflare 403 during the live membership comparison at line 253. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47972537657/job/147161929430) · [Archived log](data/2026-12-07-continuation/47972537657-inventory.log.gz)

The hosted inventory on `c2f3c874` reports 1,792 incomplete contracts at line 240 and a Rosetta Code HTTP 403 challenge at line 253. The run on `8742d765` reports the same incomplete count at line 241 and verifies membership of all 1,792 tasks at line 254. [Fibonacci inventory log](data/2026-12-07-continuation/47966665355-inventory.log.gz) · [Scalar operation inventory log](data/2026-12-07-continuation/47967879181-inventory.log.gz)

The inventory on `6a04b1ed` still reports 1,792 incomplete contracts at line 240 and verifies all 1,792 live task memberships at line 253. [Hosted inventory log](data/2026-12-07-continuation/47971303127-inventory.log.gz)

On `e0589fae`, Bun found 12 failures. The goldens lacked 14 newly supported machine translations and retained an older WebAssembly text signature for _Repeat a string_. Ruby's implicit-result change also made the final recursive call in _Towers of Hanoi_ appear as a return. Both Ruby writers now emit a final `nil` for a discarded tail expression, and both readers recognize that as a void result. The refreshed goldens and Ruby changes pass 269 focused Bun tests and the native test with both engines. The hosted inventory still reports 1,792 incomplete contracts at line 241 and verifies membership at line 254. [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47973780356/job/147166535688) · [Inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47973780356/job/147166054093) · [Evidence](data/2026-12-07-continuation/47973780356-checks.log.gz)

The _Palindrome detection_ JVM program uses integer indices for the scalar scan. Both readers rejected `l2i` at byte 432 in the first probe. The previous JavaScript reader rejects the pinned `javac` class at byte 567. Both readers now preserve `i2l` sign extension and accept `l2i` when the source fits in a signed 32-bit value. `MachineHostIO.text_scalar_length` supplies that bound. The final fixture uses `javac` stack maps for the conditional inside the scan. Native execution and both readers match all eight pinned cases. A second class adds `2147483648` to the input length before converting it, which wraps on the JVM and is rejected by both translators. The conservative reader still needs general wrapping `l2i` support. [Regression](../../../experiments/issue-57-session/palindrome.mjs) · [Before and after logs](data/2026-12-07-continuation/jvm-palindrome.log.gz)

Hosted Bun passed on `845f88c8`. The inventory still reports 1,792 incomplete contracts at line 22 of the downloaded failed-job log, and the aggregate reports `rosetta-inventory` as its sole failing job at line 136. [Hosted run](https://github.com/link-foundation/universal-translator/actions/runs/47975373526) · [Failed-job log](data/2026-12-07-continuation/47975373526-failures.log.gz)

The independent Jasmin program for _Palindrome detection_ uses the JVM's short long-constant instructions. Both text readers originally failed on `lconst_0`. After adding `lconst_0` and `lconst_1`, both engines translate the source, execute the native Jasmin program and verify recursive read-back for all eight pinned inputs. [Regression](../../../experiments/issue-57-session/palindrome.mjs) · [Before and after logs](data/2026-12-07-continuation/jasmin-palindrome.log.gz)

The independent JVM class for _Integer comparison_ compares signs, significant digit counts and digits directly. Both readers match native JVM execution on all six pinned stdin cases. Two additional regression inputs check negative order with leading zeros and a pair of adjacent negative numbers beyond JavaScript's safe integer range. The JVM and WebAssembly binaries now both have independent fixtures. [Regression](../../../experiments/issue-57-session/integer-comparison-jvm.mjs) · [Verification logs](data/2026-12-07-continuation/jasmin-palindrome.log.gz)

The pinned _Loops/Do-while_ task starts at zero and prints one through six before stopping at the first positive multiple of six. Both source readers failed before the opening brace at line two. The readers now lower the loop using a private first-entry flag that skips the first condition evaluation. Both class readers originally rejected the `javac` conditional backedge at byte 320. They now recover the post-tested region, check the loop's stack and locals, and update the loop guard after the body. The initial Boolean flag did not survive WebAssembly text read-back. Using an integer comparison preserves the short-circuit guard. The task has independent programs for eight textual targets and both binary formats. [Pinned task](https://rosettacode.org/wiki/Special:PermanentLink/419876) · [Archived task](data/2026-12-07-continuation/rosetta-revision-419876.wikitext.gz) · [Reproduction and fix](data/2026-12-07-continuation/do-while.log.gz)

Hosted Bun passed on `ac677f72`. The inventory still reports 1,792 incomplete contracts at line 22, and the aggregate reports only `rosetta-inventory` failing at line 136. [Hosted run](https://github.com/link-foundation/universal-translator/actions/runs/47977379673) · [Failed-job log](data/2026-12-07-continuation/47977379673-failures.log.gz)

The checks-only binary shard then reached the Ruby string-length example and stopped at line 2277, where it recovered a value return for the final `puts`. Native Ruby returns `nil` from `puts` and `print`. Both readers now recover the direct output effect while preserving ordinary implicit value returns. The focused Ruby regression and generated and independent string-length checks pass locally in both engines. [Ruby Kernel documentation](https://docs.ruby-lang.org/en/master/Kernel.html#method-i-puts) · [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47976476793/job/147178324447) · [Hosted log](data/2026-12-07-continuation/147178324447.log.gz) · [Local regression](data/2026-12-07-continuation/ruby-tail-output.log.gz)

The checks-only controlled-language shard exhausted its 660-second budget at line 739. The 395 recorded result lines show successive generated and independent checks, including completed string-length checks for all 71 profiles and JavaScript's final GCD profile. Generated translation and read-back plus the independent source require six Rust CLI invocations per profile. Running both tasks in one shard puts 852 serial invocations under one deadline. Separate string-length and GCD jobs each retain the 660-second budget and all profiles. [Hosted job](https://github.com/link-foundation/universal-translator/actions/runs/47976476793/job/147178324522) · [Hosted log](data/2026-12-07-continuation/147178324522.log.gz)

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
