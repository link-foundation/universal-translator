# Issue #59 · Faster, selective Linux CI

The baseline is `21932976b3dd5c923459b00e54fc5397ba2c9afc`. This study covers
the requirements in the issue and the default-branch runs around it. The
issue had no comments or required subissues at implementation time.
The archive includes the initial PR run snapshot and the three PR feedback
feeds. [Issue #59](https://github.com/link-foundation/universal-translator/issues/59) ·
[Pull request #64](https://github.com/link-foundation/universal-translator/pull/64)

## Requirements and verification

| Requirement                                   | Change and verification                                                                                                                                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linux-only hosted CI, retain local support    | All runners are pinned Ubuntu images, including both Docker publishing architectures. Removed the macOS Safari job. Retained the local Safari experiment and Node and Deno configurations. The workflow policy guard rejects hosted Windows and macOS labels.                 |
| Bun and Rust for the language suites          | Only Bun runs the JavaScript suite in Actions. Ready and main runs enforce 94% line and 95% function coverage. Rust and the independent compiler and golden checks still run with affected inputs. Local Node coverage keeps its 91% branch floor.                            |
| Select checks from actual inputs              | The workflow event filters skip documentation, research archives and placeholders. The Git detector selects suites from the whole PR merge diff or last successful push ancestor. CI tests cover mixed changes, renames, deleted inputs, and recovery after failed runs.      |
| Preserve inputs outside source trees          | The Rust suite reads selected documentation fixtures. Bun reads the Lychee report fixture. Release metadata takes its own path through changeset checks. These paths get explicit exceptions in both filters and the Git detector.                                            |
| Apply CI/CD practices across workflows        | See the practice audit below. Status-gate tests derive the full job list from each workflow and check cancellation semantics. Git fixtures test release recovery and reject untested publication.                                                                             |
| Trace recent failures and warnings            | The incident table records failing and comparison runs with line references. The regression script reproduces the dirty versioning failure without an external Git server. Native dependency setup is tested with instrumented npm and Node commands.                         |
| Investigate templates and upstream tools      | Reviewed the JavaScript and Rust templates, GitHub workflow syntax and Bun's coverage reporter. The upstream section includes reports with reproducers, workarounds and suggested changes.                                                                                    |
| Preserve the evidence and diagnostic controls | Run metadata and full available logs are in `data/`. `CI_CHANGE_DEBUG=1` prints file classifications. `CI_INSTALL_VERBOSE=1` enables npm timing and grammar trace on the native dependency step. `PIPELINE_STATUS_VERBOSE=1` traces cancellation decisions on a local replay. |
| Keep the change in one PR                     | The changeset prepares the npm release, and PR #64 carries the closing reference for #59.                                                                                                                                                                                     |

## Timeline and root causes

All times are UTC. Each numbered log location refers to the decompressed
archive. The full snapshots report timestamps, job conclusions and tested
SHA. Successful comparison runs show whether an earlier issue persisted.

| Time                 | Run and evidence                                                                                                                                                                                                                                                     | Cause and resolution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dec 3 04:42          | [Example app 47037173897](https://github.com/link-foundation/universal-translator/actions/runs/47037173897), [job metadata](data/47037173897-jobs.json)                                                                                                              | Preview regeneration was canceled and the app pipeline gate failed. The available log contains no message identifying the canceling actor. Main runs now get independent read groups and writers use a non-canceling queue.                                                                                                                                                                                                                                                                                                           |
| Dec 4 11:45          | [Checks and release 47328121560](https://github.com/link-foundation/universal-translator/actions/runs/47328121560), lines 11606 and 11959–11960                                                                                                                      | The Rust command did cold compilation and tests under one 540s deadline. PR #49 separated the phases. The next green run still crossed the test budget warning point. Retained the split and used distinct 480s compile and 720s test budgets under a 35-minute job backstop.                                                                                                                                                                                                                                                         |
| Dec 4 11:45          | [Security 47328121637](https://github.com/link-foundation/universal-translator/actions/runs/47328121637), lines 5476–5488                                                                                                                                            | The example-app lock included a vulnerable DOMPurify version. PR #49 updated the override and lock. [Security 47399688575](https://github.com/link-foundation/universal-translator/actions/runs/47399688575) later passed with this resolution.                                                                                                                                                                                                                                                                                       |
| Dec 4 14:13          | [Checks and release 47351645039](https://github.com/link-foundation/universal-translator/actions/runs/47351645039), lines 26019–26022 and 26313–26314                                                                                                                | The workflow merged tracked changeset fragments before the versioning script rebased onto main. Git refused the dirty rebase. Versioning now validates and refreshes the clean checkout before modifying fragments, installs from the existing npm lock, and resumes only a version-only child of the tested commit.                                                                                                                                                                                                                  |
| Dec 4 14:13–14:15    | [Example app 47351644989](https://github.com/link-foundation/universal-translator/actions/runs/47351644989), line 1243, and [Security 47351645036](https://github.com/link-foundation/universal-translator/actions/runs/47351645036), lines 2097, 3991 and 4230–4233 | A second main push arrived at 14:14:32. The workflow groups permitted new main work to cancel in-flight jobs. Security's terminal gate explicitly classified CodeQL as superseded and was green. The app lost browser checks and its dependent deployment. Ready and main work use independent release groups and every writer waits in the common queue.                                                                                                                                                                             |
| Dec 4 14:14          | [Checks and release 47351837117](https://github.com/link-foundation/universal-translator/actions/runs/47351837117), lines 10650–10658, 23349 and 32139                                                                                                               | A passing run still warned that the native Rust printing fixture used a camelCase local and that Rust and Bun crossed their budget warnings. Use a snake_case local in the handwritten fixture, preserve camelCase translation coverage, and budget compilation and coverage independently of the test timeouts.                                                                                                                                                                                                                      |
| Dec 4 17:35          | [Checks and release 47388705784](https://github.com/link-foundation/universal-translator/actions/runs/47388705784), lines 3371, 3908, 3950, 7850–7868 and 29080                                                                                                      | The native install spent almost the one-minute cap fetching 198 pinned grammar files, then its prepare hook verified the same tree. npm finished within the same second as the runner timeout. Install the locked runtime dependencies with hooks off, materialize the grammar once, and use a 240s step budget with timing enabled on demand. The 1,350-line warning also fired for release.yml, the JS emitter, and its parser. Extract small helpers and keep the gate. The Deno performance warning came from the removed CI job. |
| Dec 4 18:37          | [Example app 47399688926](https://github.com/link-foundation/universal-translator/actions/runs/47399688926), lines 1991 and 2114                                                                                                                                     | Artifact download in the Safari job called the deprecated Buffer constructor. Pages' Actions client emitted a punycode deprecation. Remove the Safari job with its transport, retain the targeted warning handling on the Docker digest path, and use the JS template's direct Pages REST/OIDC deployment adapter.                                                                                                                                                                                                                    |
| Dec 4 18:37          | [Checks and release 47399688433](https://github.com/link-foundation/universal-translator/actions/runs/47399688433), lines 27713, 29689, 29826–29827 and 33567                                                                                                        | The first Deno shard exhausted its 100-second suite budget and exited 124. It was still executing ordinary tests when the wrapper terminated it. The second shard passed in 54 seconds. Remove both hosted Deno shards and retain the local Deno command.                                                                                                                                                                                                                                                                             |
| Dec 4 18:52          | [Baseline PR 47402291367](https://github.com/link-foundation/universal-translator/actions/runs/47402291367) and [47402290831](https://github.com/link-foundation/universal-translator/actions/runs/47402290831)                                                      | A commit adding only the root placeholder started Checks and release and Security. The first run passed and Security was canceled. Exclude known inert placeholders from the workflow event filters.                                                                                                                                                                                                                                                                                                                                  |
| Dec 4 implementation | [Rust audit before](data/rust-audit-before.txt) and [after](data/rust-audit-after.txt)                                                                                                                                                                               | The new committed-lock scan found `pin-project-lite 0.2.18` yanked. Updated only that lock entry to compatible `0.2.19` and configured the audit to fail on future yanked entries. [Crates.io index](https://index.crates.io/pi/n-/pin-project-lite)                                                                                                                                                                                                                                                                                  |
| Dec 4 implementation | Local Bun coverage run plus `js/tests/natural.test.js`                                                                                                                                                                                                               | Coverage made two large tests exceed 30 seconds. They held an entire corpus sweep in each test. Group by input language and representative translation target with the same fixtures, assertions and one shared cache per target.                                                                                                                                                                                                                                                                                                     |

During verification, the v0.31.0 release added `hasInstallScript` to the
root project entry in `package-lock.json`. The Bun policy test treated that
entry as an npm dependency and demanded an approval for the repository's
own postinstall. The regression fixture now checks that the project
lifecycle is skipped and nested optional dependencies are still evaluated.
Bun also runs the policy checks when `deno.json` or `deno.lock` changes.
[Failing Bun job, lines 1124–1169](data/job-145364945592.log.gz) ·
[Job metadata](data/47413927995-jobs.json) ·
[npm CLI lifecycle implementation](https://github.com/npm/cli/blob/v11.20.0/lib/commands/ci.js)

At 21:36, Rust parity and native translation both expected `42` from a
generated JavaScript fixture but received Bun's help text. The harnesses
selected Bun while retaining Node's stdin flag. All hosted parity and native
fixture commands now launch with Bun. The fixture runner uses `bun run -`
for piped source and forwards program options, including the theorem check.
`js/tests/ci-runtime.test.js` runs a piped TypeScript module and checks its
stdout and argument. [Rust parity, lines 9715–9803](data/job-145356255509.log.gz) ·
[Native translation, lines 3753–3844](data/job-145356255616.log.gz) ·
[Job metadata](data/47413075788-jobs.json) ·
[Bun stdin documentation](https://bun.com/docs/runtime#bun-run-to-pipe-code-from-stdin) ·
[Upstream reproduction](https://github.com/oven-sh/bun/pull/43068#issuecomment-7425109353)

The local coverage run exposed a second timeout in the published-package smoke test.
Tarball creation, a fresh install, and CLI and library subprocesses shared a
30-second limit. Five smaller cases now share the same installed tarball and bound each
child command. The npm install uses cached dependencies when available and can
still fetch them on a cold machine. [Before and after logs](data/bun-package-smoke.txt)

## How routing works

| Input                                                                                                              | Automatically selected work                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Prose, archived logs, inert placeholders                                                                           | None. The docs and link checks have manual dispatches.                                                                                   |
| `.changeset` fragment or config                                                                                    | Version and release checks. Main also validates the full release when a pending or unpublished version is detected.                      |
| JS tests, Bun config, or Deno lock and script policy fixtures                                                      | Bun. A JS test that CodeQL scans also selects that language in the Security workflow.                                                    |
| Rust source and tests                                                                                              | Rust. Cargo dependency metadata also selects dependency review, and a lock change selects the Rust audit.                                |
| Translator source shared with the golden verifiers, common libraries, grammar, lock or an unknown executable input | Route to direct suites and their consumers. Unclassified release inputs select all suites.                                               |
| Example application                                                                                                | Web build, selected Bun tests, ready-tier desktop and browser checks, and Pages deployment on main.                                      |
| Executable workflows or workflow tooling                                                                           | Actionlint and ShellCheck, zizmor, and pipeline-status coverage. Actions CodeQL selects changed workflow and action definitions.         |
| npm lock or manifest                                                                                               | Audit the affected npm directory and run PR dependency review. The weekly audit independently rechecks both npm locks and the Rust lock. |
| Link-checker inputs or executable HTML                                                                             | Run the link checker. Plain Markdown can be checked with a manual dispatch.                                                              |

Server-side filters prevent workflow creation on ordinary docs-only commits.
GitHub evaluates a pull request against its base, so an inert follow-up in
a mixed PR can still create a commit-tier workflow. That workflow checks
whether the immediately previous head passed the same workflow on the same
base. The prior workflow records its tested base in a successful terminal
job step. The [historical run response](data/historical-run-live-pr-link.json)
shows that Actions refreshes the linked PR head after the original checkout,
so the detector uses the prior job's recorded value from the
[workflow jobs API](https://docs.github.com/en/rest/actions/workflow-jobs#list-jobs-for-a-workflow-run).
It skips validation when
both the PR head diff and the resulting merge diff contain only inert paths.
A failed, canceled, unavailable, or different-base result keeps the full PR
selection.
Heavy PR suites require a ready-for-review event on the chosen revision.
The full Git diff inside a selected workflow handles both sides of renames
and lets an older failed run's inputs carry forward. PR selection uses the
first parent of the tested merge commit. On a main push the detector checks
that a successful run is an ancestor before using it as a base. An unavailable
base selects the whole tree.

GitHub evaluates at most the first 300 files when it applies event path
filters. GitHub can also bypass the filter for more than 1,000 commits or
when it cannot compute a diff. The complete Git classifier runs only after
the platform creates the workflow. For an unusually large change, split the
PR or dispatch the relevant workflows against the PR ref. The repository has
no required branch checks depending on a path-filtered workflow being created
for every commit. [GitHub path filtering and diff limits](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#git-diff-comparisons)

## Alternatives and upstream investigation

- GitHub path filters alone can suppress runs for inert edits. Job-level
  detection alone starts a run on every edit. Combining both keeps workflow
  creation selective and keeps the suites consistent for normal changes.
  The PR-file API used by `dorny/paths-filter` still needs a scheduled job.
  Full local Git history is already needed for fresh-merge validation and
  gives the detector the tested tree without another action dependency.
  [GitHub trigger syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#onpushpull_requestpull_request_targetpathspaths-ignore) ·
  [dorny/paths-filter](https://github.com/dorny/paths-filter)
- Both templates run Security on archive-placeholder changes. Reports include
  the one-file repro, a downstream workaround and scope for independent
  scheduled scans and last-green recovery.
  [JavaScript template #347](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/issues/347) ·
  [Rust template #298](https://github.com/link-foundation/rust-ai-driven-development-pipeline-template/issues/298)
- A general monorepo planner could read formal manifests. Several of this
  repository's edges are between fixtures and compilers that read files in
  another workspace. The small explicit ownership map records those edges
  and conservatively selects all suites when it cannot classify an input.
  [Hive-mind CI/CD guide](https://github.com/link-assistant/hive-mind/blob/463dd96448b0dbd9818bf1ac5320bd381da1ebea/docs/CI-CD-BEST-PRACTICES.md)
- Increasing the native install cap alone would retain redundant lifecycle
  work. An npm `--ignore-scripts` install plus the checked-in grammar script
  uses the same pinned packages and grammar manifest and gives the download
  its own diagnostic output. The installer regression checks the order and
  the default and verbose arguments.
- Stashing or rebasing a precomputed release could apply a version bump to
  code that never passed that run's checks. The version-only path keeps the
  tested parent, validates the lock and manifest and recovers after a push
  succeeds before npm publishing begins. The same dirty-worktree ordering
  was present in the JavaScript template. The report includes a temporary
  Git repository reproducer and a proposed ordering change.
  [JavaScript template #346](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/issues/346)
- The Pages v5 action still has a punycode report. A scoped warning filter
  is used in the Rust template. The JavaScript template already has a
  direct deployment adapter that preserves Pages' OIDC authentication,
  validates the artifact ID, and polls the resulting deployment. Reusing the
  adapter removes the deprecating client code. Artifact download's separate
  warning already has its own action issue and template resolution.
  [Pages action #434](https://github.com/actions/deploy-pages/issues/434) ·
  [Rust template #208](https://github.com/link-foundation/rust-ai-driven-development-pipeline-template/issues/208) ·
  [Artifact action #484](https://github.com/actions/download-artifact/issues/484) ·
  [JavaScript template #133](https://github.com/link-foundation/js-ai-driven-development-pipeline-template/issues/133)
- Bun's LCOV contains executable lines and functions. It currently has no
  branch records. The baseline floor for the reported dimensions is retained,
  and the existing local Node command still checks branch coverage.
  [Bun coverage docs](https://bun.com/docs/test/code-coverage) ·
  [Bun #7100 reproduction](https://github.com/oven-sh/bun/issues/7100#issuecomment-7422002915)
- `queue: max` retains pending writes when more than two publishers overlap.
  Actionlint v1.7.12 does not recognize this GitHub-supported key. The lint
  exception is specific to that diagnostic, and a Bun test checks the
  allowed queue values. [GitHub concurrency syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions#concurrency) ·
  [Actionlint #654](https://github.com/rhysd/actionlint/issues/654)

## CI/CD practice audit

| Guide practice                                                     | Universal Translator                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Relevant inputs, ready tier, workspace dependencies, last green | Event filters and the Git detector select suites. Draft work stays light, ready changes are checked at the full selected tier, and main uses an ancestry-verified successful baseline.                             |
| 2. File sizes                                                      | The existing 1,500-line gate and 1,350-line warning remain. Extracted the parser, emitter and workflow helpers identified in the warning logs.                                                                     |
| 3–4. Formatting and static checks                                  | Prettier, ESLint, Rust formatting and strict Clippy, syntax, duplication and requirements checks are preserved where applicable.                                                                                   |
| 5. Fast-fail                                                       | Changesets, syntax, lint, and file limits run ahead of dependent language suites. Native translation has two cost groups with separate time budgets.                                                               |
| 6–9. Changesets, real merge, hooks and release                     | A changeset prepares the release. PR workflows validate a fresh main merge. Existing staged-file hooks and automation remain. Version commits keep the SHA checked by the release pipeline.                        |
| 10. Concurrency                                                    | Main and ready revisions keep independent read groups. Draft synchronization can supersede eligible checks. Shared writers keep all queued work and never cancel a running writer.                                 |
| 11–12. Secrets and docs                                            | The pinned secretlint configuration remains. Prose-only automation is opt-in through link and docs dispatches. Tests continue to select executable docs fixtures.                                                  |
| 13. Container architecture                                         | Both Linux publishing platforms use their native hosted runners. The image build gets separate check-only coverage.                                                                                                |
| 14. Workflow lint                                                  | Digest-pinned actionlint, ShellCheck, the supported zizmor release and terminal status-gate inventory checks cover workflow and script changes.                                                                    |
| 15. Dependency audit                                               | The weekly and manual legs scan both npm locks and the committed Cargo lock. CodeQL and dependency review select affecting changes. CodeQL reserves TRAP caches only on PR checks and the first attempt of a push. |
| 16. Publishing eligibility                                         | Trusted-publishing preflight keeps PRs credential-free and requires available credentials for main's release path. Checks-only dispatch cannot publish.                                                            |
| 17. External failures                                              | Terminal status gates fail unknown cancellations and keep external link diagnostics. Timeout warnings show which budget ran down. Opt-in traces record the remaining routing and install variables.                |

## Reading and reproducing the evidence

`data/main-runs.json` captures the recent default-branch history and links
each conclusion to a SHA. `data/pr-baseline-runs.json` captures the original
draft head. When Actions finished processing those runs, their available
logs and final job metadata were added. Each archived
`<run>.log.gz` is the available `gh run view --log` output, compressed
without changing line numbers. [GitHub Actions runs](https://github.com/link-foundation/universal-translator/actions)

```bash
gzip -dc docs/case-studies/issue-59/data/47388705784.log.gz | sed -n '7850,7868p'
gzip -dc docs/case-studies/issue-59/data/47351645039.log.gz | sed -n '26019,26022p'
bash experiments/issue-59-dirty-version-recovery.sh
bash experiments/issue-59-bun-coverage.sh
bun test js/tests/{detect-code-changes,ci-runtime,pipeline-status,release-publication,deploy-pages}.test.js
COLLECT_COVERAGE=true bash scripts/test-bun.sh
```
