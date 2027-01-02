# Why a preview update stopped the January 1 release

[Issue 104](https://github.com/link-foundation/universal-translator/issues/104) ·
[PR 105](https://github.com/link-foundation/universal-translator/pull/105) ·
[Run archive](evidence/README.md) · [Earlier discussions](history/README.md) ·
[Requirements](../../../../../../docs/REQUIREMENTS.md)

The January 1 release reached versioning. Its input was a validated
commit on main. By the time the versioner fetched main, the preview job
had refreshed the five generated screenshots. The versioner interpreted
**any** advance as a possible completed version bump. The screenshot
commit failed the release metadata check and versioning stopped before
npm. There were independent failures in the coverage and link reports.

## Timeline

Times are UTC. Line numbers refer to the [decompressed logs](evidence/README.md).

| When | Evidence | Consequence |
| --- | --- | --- |
| December 30, 2026 | Runs 52712512566 line 411 and 52749559737 line 1788 report 912 incomplete contracts for 1,793 tasks. | Coverage already failed before the preview race. |
| December 30 | 52712512317 lines 6211–6215 and 52749559475 lines 6447–6451 report three shell invocation findings in test helpers and a stale accepted finding. 52749559589 line 642 reports an unpinned Nix action. 52712512523 lines 1689–1701 find an old rule in the editor. | The [next security](https://github.com/link-foundation/universal-translator/actions/runs/53142379558), [workflow](https://github.com/link-foundation/universal-translator/actions/runs/53142379544) and [app](https://github.com/link-foundation/universal-translator/actions/runs/53142379542) runs passed. These earlier failures do not explain the January 1 versioning error. |
| January 1, 2027, 13:03:49 | [PR 102](https://github.com/link-foundation/universal-translator/pull/102) merged at `afa4803e6`. | [Run 53142379525](https://github.com/link-foundation/universal-translator/actions/runs/53142379525) started at 13:04:01. Release preflight passed at 13:04:54. |
| 13:04:39–47 | Lines 190927 and 194369 report 577 absent and 291 partial contracts, 868 incomplete out of 1,794. | Both inventory shards failed. There were no stale contracts. |
| 13:05:30 | [Preview commit](https://github.com/link-foundation/universal-translator/commit/e948e157e9113407e99c2aa8aca24317e142b77c) advanced main. | The writer lock serializes writes. It cannot freeze main between checkout and versioning. |
| 13:07:03 | Line 193624 enumerates 62 unchecked parity items under the previous policy. | The historical tracker also left publication and investigation outside that count. |
| 13:12:25 | [Link check](links.md), 53142379710 lines 533–535, reports 48 distinct URLs blocked by an API challenge. | Live membership and link availability require an independent recheck. |
| 15:23:10–52 | [Release job](https://github.com/link-foundation/universal-translator/actions/runs/53142379525/job/164610771359), lines 621–631. Git found the preview commit directly above the validated SHA. | At 15:23:49 the script raised “Remote main changed after validation”. Publication and downstream deployments had no new version. |
| 22:49:10 | [Original request](evidence/issue-104.json.gz) opened. | Prioritize publication while keeping incomplete requirements visible. No child issues were linked in the [snapshot](evidence/issues-104-sub_issues.json.gz). |
| 23:24–31 | 53215889871 lines 6510 and 7490 and 53215886983 line 1101 identify a 1,503-line file and two new changesets. The [proof job](https://github.com/link-foundation/universal-translator/actions/runs/53215886983/job/164795106396) passed. | Shortened the Rattle module and consolidated the release notes in one minor changeset. |
| 23:30–37 | 53216514511 lines 21952–21974 and 46953–46960 show missing discussion data and omitted Cargo inputs. | Included the exact gzip fixture in sparse checkouts and declared both integration targets and their three data files. The [offline package check](evidence/cargo.log.gz) found all 530 fixtures. |
| 23:38:49 | [Release smoke job](https://github.com/link-foundation/universal-translator/actions/runs/53217387228/job/164799971370) [log](evidence/164799971370.log.gz), lines 555–558. The offline replay blocked Git’s lazy HTTPS fetch during archive creation. | The fixture now copies materialized files from the sparse checkout. The file-only transport restriction stays in place. |
| January 2, 00:01:28 | [Review](https://github.com/link-foundation/universal-translator/pull/105#issuecomment-8294181413) questioned a green PR comparison. | At `48c5fca35`, 954 of 1,794 pages had all inputs. The draft compared against existing gaps. Restored strict checks for both branches and retained the separate regression test. |
| 00:21–27 | Run 53221781179 lines 1273–1275 flagged SC2016 in the proof stub. [Rust build](evidence/164817071206.log.gz) lines 16009–16024 reported E0624 for `packed_read`. | Documented the literal shell substitution inside the fixture and exposed the Rust helper to the sibling module. |
| 00:35–37 | [PR inventory](evidence/164820109436.log.gz) lines 320, 338–339 and 437 counted 166,265 inputs and 825 incomplete contracts. Line 495 records an HTTP 403 challenge. | Of 1,794 tasks, 969 had complete inputs (54.0%). The [earlier live check](evidence/164814008670.log.gz) at line 489 confirmed membership. That result cannot establish the state of a later revision. |
| 00:36–41 | [Rattle job](evidence/164820100145.log.gz) lines 298–305 and 306–338. Both claims binaries returned 42, the invalid proof was rejected, and the API and block proofs passed. | The MIR checks explicitly identify unproved cases. |
| 00:37 | [Parity](evidence/164820109571.log.gz) lines 2304–2319 and 2347–2349 reported 13 open groups and 36 of 779 files round-tripped. | Preserved the [source-by-source results](self-translation.md) independently of the smoke gate. |
| 00:37 | Run 53223680982 lines 822, 828, 834 and 840 identified four paths resolving under `dev/`. | Corrected the directory depth and checked [all 244 links](evidence/links-after.log.gz) present at that point. |
| 00:42 | [Bun tests](evidence/164821620350.log.gz) lines 7487–7494 rejected a Node invocation in the workflow. | Switched the whole-file audit to Bun. [53 tests passed](evidence/runtime-after.log.gz). The [audit](evidence/bun-self.log.gz) still fails on 745 of 781 files after adding the word-order modules. |
| 00:53–55 | [Inventory](evidence/164826373891.log.gz) lines 329–330, 428 and 486 counted 974 complete contracts and a live HTTP 403. [Source parity](evidence/164826373772.log.gz) lines 2304–2319 recorded 13 open groups and 36 of 781 source files. | Added [nested field questions](questions.md), a check for [empty and malformed fixtures](evidence/blank-focused.log.gz) and [native Bash loop comparisons](bash-loops.md). |
| 00:54–55 | [Link checker](evidence/53225573798.log.gz) lines 850–852 and 871–895 recorded 48 challenged pinned links and two broken task links. [Lint](evidence/164826693329.log.gz) lines 502–503 rejected an unnecessary string concatenation. | Linked the two descriptions to their verified source mirrors and used a template literal. The [next link check](https://github.com/link-foundation/universal-translator/actions/runs/53226387153) passed. Live inventory needs its own confirmation. |
| 01:01–03 | [Inventory](evidence/164828928693.log.gz) lines 357–358, 456 and 514 still counted 820 incomplete contracts and an HTTP 403. [Rust](evidence/164829931087.log.gz) lines 16071–16073 reported that Cargo omitted inputs 10225 and 13300. | A [local replay](evidence/cargo-535-before.log.gz) also identified 18628. The package [includes all 535](evidence/cargo-535-after.log.gz) referenced fixtures after listing the three paths. |
| 01:12–15 | [Inventory](evidence/164833458203.log.gz) lines 336–337, 435 and 493 and [source audit](evidence/164833458267.log.gz) lines 2304–2318 at `4d87ddc40`. | [Prime searches](prime-searches.md) and a [checked SQLite frequency table](sql-frequency.md) brought coverage to 977 of 1,794. The live check received HTTP 403. The [source audit](self-translation.md) round-tripped 37 of 782 files. |
| 01:25–35 | The [proof run](evidence/164837099093.log.gz) lines 315–322 verified the block and rejected both uses of `Fn`. The [inventory](evidence/164837204860.log.gz) lines 335–336 and 492 counted 977 complete inputs and received HTTP 403. | Supplied the pinned core dependency and separated executable verdicts from MIR checks. The [source audit](evidence/164837205054.log.gz) lines 2325 and 2339 still counted 13 open groups and 745 files without whole-file round trips. |
| 01:36–51 | Run 53230869347 lines 3081 and 5386 and the [local replay](evidence/inv-machine.log.gz) lost an initializer in the WebAssembly renderer. | Restored the initializer, checked [25 machine inputs per profile](machine-inputs.md) and added two [SQLite contracts](sql-frequency.md#other-mutable-cursors). At `7a073b749`, [979 of 1,794](evidence/inv-machine-after.log.gz) had complete inputs. |
| 01:49–02:02 | [Rattle](evidence/164843396532.log.gz) lines 326–331 and 488. Verified claim and app returned 7 and lists passed. The subsequent dialect check ran out of job time. | Separated [the three suites](rattle/README.md#proof-inputs-and-executable-verdicts). Sibling checks reuse the core theorem without importing each other. |
| 01:59–02:05 | [Hosted inventory](evidence/164848179062.log.gz) lines 309–310, 328–329, 427 and 485. [Engine results](evidence/164848179159.log.gz) lines 2304 and 2318. | 167,163 independent inputs, up from 161,190. The 815 incomplete contracts, live HTTP 403, 13 open groups and 745 blocked files still fail their checks. |
| 02:14–24 | [Proof jobs](rattle/README.md#entry-points-proofs-and-diagnostics) passed independently. The [golden check](evidence/164856630089.log.gz) line 844 caught a stale WAT file after adding real signatures. | Updated both affected signatures in the temperature example and [rechecked the assembled program](evidence/goldens-after.log.gz). |
| 02:25–45 | [PR inventory](evidence/164864663670.log.gz) lines 318–319, 338–339 and 495 at `46d6965ac`. [Source check](evidence/164864663878.log.gz) lines 2310 and 2323. | [Three additional inputs](calendars.md) raised coverage to 982/1,794 tasks and 167,562 independent inputs. The live API returned 403. Thirteen requirement groups and 745 engine files still failed. |
| 02:50–58 | [Entry point](evidence/164864667865.log.gz) line 405 and Bun [first](evidence/164866554233.log.gz) and [second](evidence/164866554299.log.gz) partitions. | Moved two programs that need the prelude into the core job. Restored portable returned closures while retaining native nullary blocks. See [proof and reader checks](rattle/README.md#entry-points-proofs-and-diagnostics). |
| 03:05–16 | [Inventory](evidence/164871825406.log.gz) lines 337, 356–357 and 523. [Source comparison](evidence/164871825565.log.gz) lines 2306–2320. [Core proofs](evidence/164871834118.log.gz) lines 312–323. | At `d53a7fdf2`, 982 of 1,794 tasks had complete inputs. The live API returned 403. Thirteen requirement groups and 745 source files still failed. Core provided abort for both entry points and unit returned 0. |
| 03:18–25 | [Numbers and character scans](numbers-and-scans.md) | Added two numeric contracts and two independent SQLite inputs. Eight guessing sessions matched after keeping repeated reads in the outer query. |
| 03:33–38 | [Three-valued logic and two more games](numbers-and-scans.md#three-valued-logic) | Added all nine pairs of trits and six game sessions. |
| 03:40 | At `d53a7fdf2`, the [Rust job](evidence/164873742070.log.gz) passed the procedure pointer regression on line 16601. Lines 20627–20634 show four shards. | Both engines checked 10,939 typed inputs across 573 pages. |
| 03:41 | [Rattle unions](rattle/README.md#union-declarations) | The JavaScript reader retained one more pinned program. The compiler still rejects the feature. |
| 03:43–58 | [Inventory](evidence/164884516196.log.gz) lines 356–358, 455 and 513. [Parity](evidence/164884516095.log.gz) lines 2328 and 2341. | At `c86c434b4`, 989 of 1,794 tasks had complete inputs. The live API returned 403. Thirteen requirement groups and 745 source files still failed. |
| 03:46–59 | [Native compiler comparison](rattle/README.md#preserving-compiler-errors) and [SQLite helper replay](numbers-and-scans.md#three-valued-logic) | The new compiler check caught seven changed outcomes. All 54 values matched after scoping repeated conditional calls. |
| 04:01–12 | [Rosetta comparison](evidence/164890192862.log.gz) lines 317, 335–336, 434 and 485. [Engine checks](evidence/164890192848.log.gz) lines 2304 and 2317. | At `e390d4e23` the live catalog confirmed 1,794 pages. The 167,965 independent sources covered 989 complete tasks. The other 805 tasks, thirteen requirement groups and 745 engine files still failed. |
| 04:04–16 | [Compiler comparison and browser reproduction](rattle/README.md#standalone-statements) | All seven compiler verdicts now agree. The same change broke two fragment tests. Restricting the statement reading to fragment mode restored both. |
| 04:16 | [Grouped powers](numbers-and-scans.md#grouped-powers) | Two more pages passed the focused translation and independent source checks locally. |
| 04:19–25 | [Engel and Goodstein](numbers-and-scans.md#exact-sequences). [Ten focused checks](evidence/exact-suite.log.gz). | The six rationals round-tripped exactly. All 17 entries of the published Goodstein diagonal agreed. |
| 04:26–33 | [Egyptian fractions](numbers-and-scans.md#egyptian-fractions) and [native scheduling](evidence/egypt-checks.log.gz) | Added page 10075 and redistributed work after the algebra group exceeded its budget. |
| 04:33–38 | At `39657e76e`, [inventory](evidence/164900893882.log.gz) lines 318, 336–337, 435 and 486 counted 168,630 independent sources. [Source audit](evidence/164900893886.log.gz) lines 2310 and 2323. | 994 of 1,794 tasks had complete inputs. 523 were absent and 277 partial. The PR confirmed live membership. The [native job](evidence/164900872164.log.gz) received a challenge at line 498. Thirteen groups and 745 engine files still failed. |
| 04:33–47 | [Smoke](evidence/164901060150.log.gz), [Docker](evidence/164901060170.log.gz), [Bun first](evidence/164902342516.log.gz) and [second](evidence/164902342537.log.gz) partitions, [AnTT and compiler](rattle/README.md#checking-the-language-programs) | Smoke and Docker passed independently. The two Bun partitions passed 4,393 and 5,518 tests. The compiler rejected the changed proof. |
| 04:43–51 | [Kotlin](evidence/164901614187.log.gz) lines 625 and 628 and [local reproduction](evidence/kotlin-before.log.gz) lines 1 and 4 | Translating hailstone sequences to Kotlin with the common library passed a `Long` to an `Int` writer. Added an overload and checked all ten lines of [Kotlin](evidence/position-kt.txt.gz) against [JavaScript](evidence/position-js.txt.gz). [Ten common-library tests](evidence/kotlin-suite.log.gz) passed. |
| 04:45–05:09 | [Language test runner and reproductions](rattle/README.md#checking-the-language-programs) | Preserved observable source positions, ignored launcher text during token scans, passed library layouts and preserved grouping when invoking a function field. Added independent executable checks. |
| 04:56–05:03 | [Link checker](evidence/53251058567.log.gz) lines 720, 849 and 872–884 | The editable Goodstein URL returned HTTP 403. Cited the catalog revision 420446 for the example, so the same page, revision and content validation applies as for other pinned links. [25 retry tests](evidence/goodstein-link.log.gz) passed. |
| 05:11 | [Compiler sources](evidence/164909868135.log.gz) lines 5636–5637 | Both engines reproduced all 5,200 stable translations and the expected rejection at `39657e76e`. This check does not execute those programs. |
| 05:16–18 | [Native regex](evidence/164901614183.log.gz) lines 7557 and 7633 | The JavaScript and Rust jobs both require a Swift 1 compiler. The hosted runner lacks `swiftc-1`. |
| 05:19–30 | [Permutation examples and SQLite guard checks](array-guards.md) | Verified two additional input sets and preserved conditional array reads. Full inventory and the two large vector programs still fail. |
| 06:38–07:55 | [PR checks](evidence/53261246925.log.gz) lines 690–691, 4782 and 4796 | 998 complete input sets, 519 absent, 277 partial. The audit blocked 747 files and left 13 requirement groups open. |
| 06:44–09:11 | [Native rechecks](native-rechecks.md) | Fixed SQLite early returns and loop conditions, truncation on C# and Kotlin and the scope of descending loop variables. Added Jacobsthal and Pell programs. Rechecked the shrinking Fibonacci bound and regenerated parity. |
| 08:29–09:10 | [First hosted proof run with all variants](rattle/README.md#standard-library-inputs) | Executed 228 verified variants. Review found that the standard library inputs came from the original checkout. |
| 09:13–17 | [Superseded PR run](evidence/53276717097.log.gz) lines 316–317, 434, 2824 and 2838 | Both inventory jobs failed. There were 1,000 complete inputs out of 1,794, with 169,428 independent sources. Unfinished requirements and self-translation remained red. |
| 09:14–18 | [Fixed records, Markov and paraffins](native-rechecks.md#sqlite-integer-calls) and [library staging](rattle/README.md#standard-library-inputs) | Guarded indexing and two smaller algorithms restored SQL execution. Both Rattle runners now translate standard dependencies before compilation. |
| 09:18–36 | [Package check](evidence/fixtures-next-before.log.gz) and [proof diagnostics](rattle/README.md#proof-goals-and-trait-objects) | Included 12109.json for the Rust regression, bringing the [fixture count](evidence/fixtures-next-after.log.gz) to 544. The translated standard library compiled but its proof obligations had changed. |
| 09:30–49 | [Both engines](evidence/53278717449.log.gz) lines 11482, 11760 and 15309 | Preserved branch values and unsafe blocks in both readers and separated the words of trait object types inside Rust arrays. |
| 09:43–50 | [Inventory](evidence/165000479009.log.gz) lines 314–315, 333–335 and 490 | The SQL scanner for page 6833 passed [five pinned runs](evidence/next-line-native.log.gz). Page 7796 [already supplied SQL](evidence/next-input-checks.log.gz). The hosted count reached 1,001 complete inputs and 169,429 independent sources. Live verification failed with HTTP 403. |
| 09:57–10:15 | [Demo fragments](fragment-effects.md#every-demo-selection) and [program parity](evidence/165004660608.log.gz) lines 2308–2323 | Added the 1,072 app selections to the Rust suite. The earlier hosted revision still reports 13 open groups and 747 blocked self-translations. |
| 10:05–18 | [Inventory](evidence/165004660698.log.gz) line 325 and [two sequences](native-rechecks.md#two-sequences-within-the-sqlite-limits) | Hosted inventory had 793 missing or partial contracts before the two new SQLite inputs. The local replays check page 10451 and page 13068 separately. |

## Release policy and reproduction

Run the following at the repository root after installing dependencies.
The replay creates a temporary local Git remote, restricts the transport
to files, uses offline npm and removes the repository on exit. It runs
the actual versioner twice for each mode. It never invokes publication.

```sh
npm ci
bash experiments/issue-104/release-race.sh
node --test --test-concurrency=1 js/tests/{release-publication,version-and-commit,workflow-reliability}.test.js
node scripts/smoke-test-release.mjs
```

The [failing test](evidence/preview-before.log.gz), [passing tests](evidence/preview-after.log.gz),
[real commit diff](evidence/main-replay.log.gz) and
[versioner replay](evidence/release-race.log.gz) cover different boundaries.
The replay moved 0.33.0 to 0.34.0 and then to 0.34.1 in instant mode.
Both retries recovered the exact existing release. These are local versions.
The published package, tag, image and Pages deployment still require verification.

The [shared pipeline template](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/blob/aebec09f5ea1d372ef7b4802e9919c60d636d438/scripts/release-metadata.mjs)
also checks for an intervening preview. This repository binds the exception
to its five tracked PNG paths. [Git's raw diff format](https://git-scm.com/docs/git-diff#_raw_output_format)
provides modes, status and NUL-terminated paths. Require ancestry, at least
one modification, unchanged regular-file modes and no other path. Advance
to the inspected SHA with a fast-forward, then version. Recheck the same
parent rule during release attestation and preserve dependency and lock
validation. Reject additions, deletions, renames, symlinks and changed code.
A retry of a previous version still requires an actual version bump.

Moving preview writes to another branch would change how tracked screenshots
reach the README. Blindly rebasing could publish code that never ran the
checks. Serializing the entire test matrix with the preview would hold a
write lock throughout unrelated work. The bounded exception keeps preview
delivery and rejects unknown changes. Use the logged SHAs and the raw diff
to inspect the next refusal. Existing opt-in flags include `CI_CHANGE_DEBUG`
for change detection and `ROSETTA_VERBOSE=1` for per-task audit detail.

[GitHub Actions job dependencies](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds)
determine which results a job waits for. Both publication paths share
one dependency list. Release preflight, lint, the product checks and the
Docker build and execution must succeed. The product checks translate via
the package export, stdin, HTTP and a worker, test a packed installation
including the corrected Anygram example, replay versioning and build Pages.
The aggregate status still includes Bun, Rust, cross-language, parity,
priority input and Rosetta checks. No release step depends on that aggregate.
GitHub Releases and Pages use the published version. Container publication
also depends on registry configuration.

## Acceptance and remaining work

| Requested outcome | Implementation, evidence and next verification |
| --- | --- |
| Unblock releases first and keep smoke failures blocking | [Workflow](../../../../../../.github/workflows/release.yml), [gate tests](../../../../../../js/tests/workflow-reliability.test.js) and [smoke evidence](evidence/smoke.log.gz). Check npm, the tag, GitHub release, published container and Pages digest together after a real release. This PR cannot run a main push in isolation. |
| Preserve strict completeness checks independently | Both PRs and main fail on unfinished groups, absent or incomplete contracts, missing live confirmation and translation errors. PRs additionally compare page IDs and individual independent inputs with the base. See [policy](../../../../../../docs/parity.md) and [SQL replay](sql.md). The [workflow comparison](comparison/README.md) covers fixture paths and first-open events. |
| Cover every Rosetta task and edition | The [modular](rosetta-modular.md), [numeric](rosetta-numeric.md) and [graphics](rosetta-mesh.md) batches add 15 contracts. Further [integer](rosetta-growth.md), [mixed](rosetta-new.md), [scientific](rosetta-more.md) and [prime](rosetta-continued.md) batches include independent checks. After [calendars and a counter](calendars.md) and [additional numeric cases](numbers-and-scans.md), [528 pages lacked contracts and 277 were partial](evidence/164890192862.log.gz) at `e390d4e23`. See [Bash readback](bash-next.md), [ordered SQLite words](sql-next.md) and [nested integer calls](sql-eager.md) and [native batch timings](native-batches.md). The [partial inventory](rosetta-partial.md) distinguishes missing independent inputs from missing writers. Each new case needs an authored source per profile, observable results, paired readback and native execution. At `bebe3242a` the [inventory](evidence/165000479009.log.gz) counted 517 absent contracts and 276 partial contracts. Live API access is intermittent. |
| Finish language parity and recheck earlier delivery | The [53 issue and 40 PR records](history/index.md) include inline reviews and their [image evidence](history/screenshots.md). The [discussion audit](history/README.md) maps refinements to H rows. [Historical process evidence](history/process-notes.md), [grouped audits](history-audits.md), [browser replay](web.md), [saved standards](ui-history.md), [grammar imports](grammar.md), [comment delimiters](trivia.md), [questions](questions.md), [argument selection](question-inputs.md), [Links Notation](links-notation.md), [fragment failures](fragments.md), [mutation and typo recovery](fragment-effects.md), [regex](regex.md), [native Elixir](regex-readback.md), [Linux packaging](history/100.md) and the [tracker](../../../../../../docs/REQUIREMENTS.md) separate verified results from open items. A matched checksum establishes inventory coverage only. Verify each open behavior in both translators and its target runtime before archiving the item. |
| Demonstrate real Rattle support | The [compiler and corpus checks](rattle/README.md) distinguish stable translation, compiler diagnostics, MIR acceptance and AnTT proof checking. The hosted compiler verified claims, Even, API and the upstream labeled block. The [verified binaries](rattle/README.md#entry-points-proofs-and-diagnostics) cover claim, app, alias and doubled. The [nested comment tests](rattle/nesting.md) exercise both scanners. The [proof obligation audit](rattle/obligations.md) covers comment-only claims. Remaining unsupported cases need independent compiler checks. |
| Research dependencies and report reproducible upstream failures | [Meta Language investigation](upstream-meta.md) and [upstream report 285](https://github.com/link-foundation/meta-language/issues/285). Keep the verified pinned source until the npm tarball exists. Recheck the precise registry version independently of the Git release. [Link evidence](links.md) records the administrator action needed for the live wiki. |
| Keep one PR, use parallel investigation and retain evidence | Work is on [PR 105](https://github.com/link-foundation/universal-translator/pull/105). Parallel investigations covered release smoke tests, historical discussions, Rosetta, Rattle, Bash, SQLite, Nix and dependencies. [Capture script](../../../../../../experiments/issue-104/archive.py) preserves job metadata and redacted failure logs. The [archive index](evidence/README.md) identifies captured runs, including superseded drafts. It does not establish what ran during unrecorded earlier work. |

Reproduce the coverage reports below. The strict commands return nonzero
while the tracker or catalog is incomplete. Keep those outcomes visible.

```sh
node scripts/check-merged-discussions.mjs
node scripts/check-active-requirements.mjs --parity
BASE_SHA="$(git rev-parse origin/main)" node scripts/check-language-parity.mjs
node scripts/check-rosetta-regressions.mjs origin/main
bun scripts/check-rosetta.mjs inventory
```
