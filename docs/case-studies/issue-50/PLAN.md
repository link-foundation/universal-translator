# Issue 50 work plan

Objective: deliver every requirement of issue 50 in PR 51, preserve existing
features, verify the current commit in CI, address review feedback, and leave
the PR ready and unmerged. The issue has no comments or required sub-issues at
the initial snapshot; the PR initially has no conversation, inline comments,
or reviews (see `data/`).

## Requirements and verification

| Requirement                                                                            | Implementation / investigation                                                                                                      | Verification                                                                                                   |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Replace opaque sentence templates with recursively defined ontology terms              | Inspect both natural language engines; introduce executable link definitions with explicit references, literals, and typed captures | Regression for a recursive definition and previously unseen composition; existing language/profile round trips |
| Apply the definitions throughout the codebase                                          | Inventory natural and formal syntax, inherited profiles, queries, collection operations, custom rules, and both runtimes            | Definition closure validation; JavaScript/Rust parity; existing CI                                             |
| Use meta-ontology and meta-language ideas, preferably libraries                        | Compare current upstream APIs, releases, parser and bootstrap networks                                                              | Pin sources and record primary-source research and actual integration boundaries                               |
| Keep only dependency patches in this repository when a library cannot be installed     | Replace the committed meta-language source copy with reproducible dependency hydration and digest checks                            | Clean checkout/package/browser/CLI checks; tamper and failed-download tests                                    |
| Report upstream integration problems with reproductions, workarounds, code suggestions | Verify npm package availability and existing reports before creating duplicates                                                     | Archive reports and link them in the case study and PR                                                         |
| Archive issue-related logs/data and provide deep case study                            | Save full issue, PR, comments/reviews, upstream evidence, timeline, requirements, root causes, alternatives, and outcomes           | Review against issue body; no undocumented deferred acceptance criteria                                        |
| Add tracing if root-cause evidence is insufficient                                     | Inspect existing tracing; make definition resolution failures and optional trace actionable                                         | Focused diagnostics checks; normal operation remains quiet                                                     |
| Prepare release and PR                                                                 | Add Changeset, atomic commits, push only prepared branch, update description with reproduction/tests and Fixes #50                  | Clean tree, base ancestry, review gh pr diff, passing latest-SHA CI, ready PR, wait for review apps            |

## Sequence

1. Research and archive current behavior, upstream components, and requirements.
2. Draft the dependency and recursive-definition changes in both engines.
3. Run focused regressions and inexpensive generators/lint; commit atomic units.
4. Push, inspect latest-SHA CI (download every non-passing run's logs), fix failures.
5. Update evidence and PR, mark ready, wait up to 15 minutes for review apps,
   address findings, and verify the final clean tree and current checks.

## Initial findings

- `data/ontology/concepts.lino` already defines node kinds, fields, operators,
  library bindings, and capability refusals through `is` links.
- Natural grammar rules are expanded to placeholder strings before parsing.
  Cyclic definitions are rejected; this is macro expansion rather than an
  executable recursive grammar.
- JavaScript currently commits 198 upstream meta-language files. The Rust
  engine already depends on the published `meta-language` crate.
- npm still publishes `meta-language@0.46.0`, without the required grammar
  APIs; upstream issue 230 records this. `meta-ontology-kernel` returns npm
  E404. Direct registry installation is not presently a complete solution.
- The prepared branch contains the current default branch at research time.

## Progress and CI investigation protocol

Implementation and focused regression checks are complete in both engines.
The pinned dependency is generated rather than committed. All shipped natural
profiles, shared query/operation composition, ontology capture schemas, custom
rule serialization, browser imports, Deno setup, and Docker setup are covered.
Upstream artifact problems have concrete reports and workarounds. The case study
records evidence for each requirement and the first complete CI findings.

For each CI round:

1. List recent branch runs with timestamps and head SHAs; compare with the latest
   pushed commit rather than trusting a stale status.
2. Download full logs for non-passing completed runs. While a run is active,
   archive each completed failing job through the Actions job-log API.
3. Read the actual failure sections, record exact errors and line numbers in the
   case study, then fix causes without weakening unrelated gates.
4. Re-run the focused regressions affected by the fixes; use CI for full runtime,
   native translation, browser, artifact, lint, and security coverage.
5. Finish only after the current commit passes CI, the PR matches the final code,
   current main is merged, all review sources are checked, and the tree is clean.

Source acceptance is verified at `cb4a2dea`: all five workflows pass, including
the full Rust suite (559 passing tests), the four new grammar regressions, CLI
parity, every JavaScript runtime, both native groups, and browser/security checks.
All 27 workflow runs through that snapshot have complete archived logs with
head-SHA provenance. The 15-minute review window produced no findings across
all three comment/review sources or review threads. Main's automatic
`0.30.0` release commit is merged, and the parity check still passes.

The final evidence/release-merge revision is checked separately through the
[current PR checks](https://github.com/link-foundation/universal-translator/pull/51/checks)
and final PR verification notes. It preserves the verified implementation.
Historical blocked requirements in older case studies are not sub-issues of
issue 50; no criterion is considered complete merely because an older report
calls something blocked. The source acceptance evidence above covers every
requirement inventoried here, with no deferred issue 50 implementation work.

## CI restart investigation

- [x] Re-read issue 50, its comments and sub-issue inventory, and all three PR
      comment/review sources plus review threads; no implementation feedback
      or required sub-issues were added.
- [x] Fetch the default branch and verify `origin/main` is already an ancestor
      of the prepared branch.
- [x] Compare current-SHA runs and preserve the failed Example app attempt's
      complete logs, job metadata, and check annotations.
- [x] Establish the failure: GitHub could not acquire a hosted macOS ARM runner;
      the Safari job had no runner and no executed steps. A failed-job retry
      also remained queued in that pool.
- [x] Try the documented macOS 26 Intel pool, preserve its continued queueing
      evidence, then select macOS 15 Intel with the same Safari 26.6 version;
      retain the required scenario, assertions, and aggregate failure gate.
- [x] Re-run the 45 focused definition, wording, rule, and dependency tests.
- [x] Validate workflow policy and status-gate coverage; all 74 workflow/gate
      regressions pass. The fresh full runtime/native/Rust workflow at
      `3835cafa` also passes, including 559 Rust tests and CLI parity.
- [x] Archive all 44 intervening workflow runs, update the PR evidence, mark
      ready, and check review sources after the 15-minute source review window.

After the final runner/evidence push, verify every current-head CI check and
wait for review apps again before finishing with a clean working tree. Record
those final integration outcomes in the PR verification notes, as above; the
archival commit cannot contain its own subsequent CI logs.
