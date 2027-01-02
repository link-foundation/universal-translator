# Pipeline comparison for #10, #56 and #59

On January 2, 2027, the eight default branch trees requested by
[#10](https://github.com/link-foundation/universal-translator/issues/10)
contained 3,219 blobs including 54 workflows. [Pins](pins.json) identify
the trees. [Inventory](inventory.json.gz) maps each path to its verified
Git blob ID and same-path comparison with the working tree. A missing
path may reflect another project layout. The local section covers all
nine workflows and 182 files under scripts.

| Template | Blobs | Workflows | Scripts | Identical paths and bytes | Same path, different bytes | Workflow to compare |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| JS | 597 | 9 | 88 | 174 | 114 | npm-lock-audit |
| Rust | 398 | 9 | 70 | 1 | 29 | desktop-release |
| Python | 359 | 8 | 38 | 2 | 19 | dependabot-health |
| C++ | 582 | 7 | 86 | 2 | 19 | rerun-infrastructure-failures |
| Java | 218 | 4 | 18 | 1 | 17 | rerun-unacquired |
| C# | 381 | 6 | 86 | 1 | 23 | docs |
| Go | 43 | 4 | 24 | 1 | 14 | dependency-audit |
| PHP | 641 | 7 | 46 | 1 | 13 | templates |

Reproduce from the project root with GitHub CLI access and a fresh cache.
The script reads complete recursive trees, streams archives and falls back
to individual blobs when archive bytes differ. For example, Java's
`mvnw.cmd` needed a separate fetch. No template code runs. The markers
are one-based line numbers for lexical matches in workflows, scripts,
other GitHub configuration and differing same-path files. They help
locate decisions for review. This is a byte comparison with selected
semantic checks, without executing the upstream pipelines.

```sh
python3 experiments/issue-104/workflows.py "$(mktemp -d)"
cd dev/log/issues/104/pulls/105/comparison
gzip -dc inventory.json.gz | jq '.local[".github/workflows/release.yml"], .js["scripts/release-metadata.mjs"]'
gzip -dc inventory.json.gz | jq -r 'to_entries[] | .key as $repo | .value | keys[] | select(startswith(".github/workflows/")) | [$repo,.] | @tsv'
```

## Checks against the [CI guidance](https://github.com/link-assistant/hive-mind/blob/2d8499940bd2ad0c64cee934f79ffe0fbd0c54c5/docs/CI-CD-BEST-PRACTICES.md)

- **Inputs and cost (1, 5, 7, 10).** All eight template release files
  lack a standalone `paths:` or `paths-ignore:` line. Keep the local
  event filters plus the suite selection in
  `scripts/detect-code-changes.mjs` (allSuites and following functions).
  Seven local workflows contain path filters. Check the two reusable
  workflows through their callers. Draft synchronization cancels older validation.
  The release writer queues on main. Verify both PR merge parents before
  accepting a diff. A ready event exercises a wider tier than draft updates.
- **Selection gaps.** At inspection the blanket release exclusion
  `!dev/log/**` also covered `dev/log/issues/56/pulls/68/main.rs`,
  read directly at `js/tests/rust-python.test.js:15`, and the required
  compressed discussion fixture explicitly included in sparse checkout.
  Single-file PR tests reproduced 12 missed inputs, including the
  issue snapshots, historical merge inventory, task catalog, published
  examples and requirements. Both the release trigger and suite selector
  now recognize these files while the neighboring notes stay inert.
  The app, security, workflow lint and links jobs also listen on initial
  opening and reopening so a ready PR can receive checks without a push.
  Before the change, 14 tests failed. Afterward, 150 tests passed in
  `detect-code-changes`, `workflow-reliability` and `workflows-lint`.
  ShellCheck was unavailable locally and runs in the hosted workflow.
- **Platform and coverage.** All 57 local runner declarations resolve to
  Ubuntu 24.04 including the Arm entries in Nix and Docker. Retain the
  Safari driver in `experiments/issue-16-gutter-safari.mjs` and Windows
  guards in `js/tests/bash-real.test.js`. Bun partitions and coverage
  are configured in `scripts/test-bun.sh`. Rust uses locked Cargo tests
  with no-fail-fast. Node still runs tooling. The
  [earlier assessment](../../../../../../../docs/case-studies/issue-59/README.md)
  distinguishes Bun line/function coverage and local branch checks.
  No platform execution outside Linux was verified.
- **Quality (2–4, 8, 11, 12, 14, 15).** Keep line limits, formatting,
  lint, Secretlint and validate-docs in release, actionlint with ShellCheck
  in workflows and dependency audits in security. Compare these with JS's
  separate lock audit and Go's dependency audit before splitting jobs.
  Verify hooks on a fresh install and compare scheduled audits against
  both npm locks and Cargo.lock. PHP's templates job and Rust's desktop
  publishing serve package-specific purposes. Preserve local Nix and
  grammar checks. Ordinary Markdown edits skip the release filter.
- **Release (6, 9, 13, 16).** Preflight, changesets, release smoke and
  Docker validation are separate dependencies. Native image runners use
  amd64 and arm64. Compare the [JS parent check](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/blob/aebec09f5ea1d372ef7b4802e9919c60d636d438/scripts/release-metadata.mjs)
  with local `scripts/release-metadata.mjs:3–37`. Upstream uses a shared
  preview set, local uses an anchored expression for five paths. Both
  check the intervening change. A successful preflight cannot establish
  that the remote parent stayed fixed.
- **Infrastructure (17).** JS, Java, Python and Go have unacquired-runner
  workflows. Rust, C++ and C# have infrastructure reruns. Local workflows
  have eight continue-on-error lines, all on initial checkouts. Inspect
  the fallback conditions, for example release lines 1389–1400. Before
  adding automation, test a failed second checkout, genuine test failure,
  timeout and intentionally superseded draft separately. Restrict any
  retry to confirmed infrastructure failure and bound attempts.

## Diagnostic decisions

[PR 11](https://github.com/link-foundation/universal-translator/pull/11#issuecomment-7168938380)
and [PR 64](https://github.com/link-foundation/universal-translator/pull/64#issuecomment-7428103262)
record successful earlier revisions. The [#10 analysis](../../../../10/pulls/11/README.md)
records JS template reports 319–321 on dismissed alerts, empty versioning
and syntax checks. The #59 assessment records JS 346 and 347 and Rust
298 on release ordering and selection. Reuse these reports when checking
upstream fixes. No new report was sent.

The [#56 follow-up](https://github.com/link-foundation/universal-translator/issues/56#issuecomment-7925118197)
also asks for #65. Replayed its Rust input and imported module locally.
[Node](native.log.gz) passed eight tests including Python execution, checksum
638491 and timing ordering. [Bun](bun.log.gz) passed eight translation-only
checks. A [low-memory Bun run](rust-python.log.gz) with native execution hit
the default five-second per-test limit. CI uses 30 seconds. These runs
differ in execution mode and cannot isolate a performance cause.

```sh
node --test js/tests/rust-python.test.js
UT_TRANSLATION_ONLY=1 bun test js/tests/rust-python.test.js
bun --smol test js/tests/rust-python.test.js
```

Use the [timeline](../README.md) and [archived jobs](../evidence/README.md)
to separate prior failures.

- Run 53142379525 lines 621–631 shows a real parent mismatch caused by
  generated previews. Refusing all such advances blocked safe publication.
  Require a validated descendant with only allowed image modifications.
- Runs 52712512317 and 52749559475 recorded shell findings and a stale
  allowance. 52749559589 recorded a floating Nix action. 52712512523 found
  stale editor state. Later green jobs on another revision are useful
  regression evidence. Check annotations again on the release candidate.
- Run 53216514511 lines 21952–21974 and 46953–46960 and job 164799971370
  lines 555–558 expose genuine checkout, package and offline fixture defects.
  Recheck sparse inputs and packaged fixtures with network access disabled.
- A passing comparison against an incomplete baseline can hide missing
  contracts. The [review](https://github.com/link-foundation/universal-translator/pull/105#issuecomment-8294181413)
  requires absolute inventory alongside regression checks. Keep both.
  A challenged live catalog request leaves freshness unknown. Retry
  independently. Preserve failures for unsupported translations.
- Release lines 923–955 select publication dependencies independently
  of Pipeline Status lines 1353–1437. Inventory failures remain blocking
  for overall acceptance. Verify npm, tag, container and Pages against a
  single published revision before declaring release readiness. This
  comparison does not establish hosted success or complete warning removal.
