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
| Preserve strict completeness checks independently | Both PRs and main fail on unfinished groups, absent or incomplete contracts, missing live confirmation and translation errors. PRs additionally compare page IDs and individual independent inputs with the base. See [policy](../../../../../../docs/parity.md) and [SQL replay](sql.md). |
| Cover every Rosetta task and edition | The [modular](rosetta-modular.md), [numeric](rosetta-numeric.md) and [graphics](rosetta-mesh.md) batches add 15 contracts. At `c69ca40ae`, 562 pages still lack contracts. The [partial inventory](rosetta-partial.md) distinguishes missing independent inputs from missing writers. Each new case needs an authored source per profile, observable results, paired readback and native execution. The live API challenge is a separate obstacle. |
| Finish language parity and recheck earlier delivery | The [53 issue and 40 PR records](history/index.md) include inline reviews and their [image evidence](history/screenshots.md). The [discussion audit](history/README.md) maps refinements to H rows. [Historical process evidence](history/process-notes.md), [grouped audits](history-audits.md), [browser replay](web.md), [fragment failures](fragments.md), [regex](regex.md), [Linux packaging](history/100.md) and the [tracker](../../../../../../docs/REQUIREMENTS.md) separate verified results from open items. A matched checksum establishes inventory coverage only. Verify each open behavior in both translators and its target runtime before archiving the item. |
| Demonstrate real Rattle support | The [compiler and corpus checks](rattle/README.md) distinguish stable translation, compiler diagnostics, MIR acceptance and AnTT proof checking. The hosted compiler verified claims, Even, API and the upstream labeled block. Remaining unsupported cases need independent compiler checks. |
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
