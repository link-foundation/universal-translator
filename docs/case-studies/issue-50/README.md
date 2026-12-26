# Issue 50: executable ontology definitions

[Issue 50](https://github.com/link-foundation/universal-translator/issues/50)
requested recursive, ontology-defined syntax instead of hardcoded sentence
patterns, a dependency strategy without copied upstream implementations, and a
complete investigation. The implementation is in
[PR 51](https://github.com/link-foundation/universal-translator/pull/51).
[PLAN.md](PLAN.md) tracks requirements and verification. Raw evidence is in
[data/](data/); these are research snapshots, not runtime dependencies.

## Requirements and scope

The complete issue body is preserved in [issue.json](data/issue.json).
Initial and refreshed issue comments and sub-issue responses contain no
additional requirements. The three distinct PR comment sources were downloaded:
conversation, inline review comments, and submitted reviews. Later review and
CI snapshots are kept alongside the initial responses.

| Requirement from the issue                                                          | Resolution and evidence                                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Replace hardcoded templates encoded as link references                              | All shipped natural descriptions use explicit link expressions. The graph reader executes recursive references instead of enumerating sentences. `natural-definitions.test.js` rejects legacy macro/template sections and opaque capture/reference syntax in shipped literals.                                                    |
| Every term must be recursively definable through the ontology                       | Syntax operators are concepts; every production has an ontology meaning and typed captures in `natural-syntax.lino`. Validation requires definition closure and a productive canonical derivation. Existing semantic nodes, fields, operators, library bindings, and capabilities remain recursively grounded by `concepts.lino`. |
| Parse language beyond a finite template list                                        | Left, right, mutual recursion, aliases, and inheritance are executable. A previously unseen composition is a regression fixture in both engines. Formal grammars continue to use the existing shared grammar IR and Tree-sitter data.                                                                                             |
| Consider Meta Ontology and Meta Language ideas and use libraries when possible      | Compare the parser/bootstrap networks and package contracts below. Rust retains the published Meta Language crate; JavaScript materializes the pinned compatible implementation. The Meta Ontology category/expansion and recursive-definition ideas inform the grammar graph without copying its kernel.                         |
| If installation is impossible, report issues and download dependencies with patches | Upstream publication failures are reproduced and reported. The installer downloads exact pinned files, checks original and patched SHA-256 digests, applies local patches, and caches generated files. No upstream implementation remains tracked under `vendor/`.                                                                |
| Save related logs/data and make a deep case study here                              | Preserve issue/PR/review responses, dependency research, upstream reports, baseline failure, focused checks, merge evidence, and CI logs. This document supplies timeline, root causes, alternatives, and implementation/verification mapping.                                                                                    |
| Search online and check existing components                                         | GitHub code/API research, current npm package queries, upstream readmes and networks, and Tree-sitter documentation are archived. Primary-source references appear below.                                                                                                                                                         |
| Add diagnostics if evidence cannot determine root cause                             | The original failure and macro cycle rejection establish the cause. The new installer supports opt-in `--trace`; invalid definitions and bounded parsing return contextual errors. Normal operation remains quiet. No unresolved root cause is hidden behind extra logging.                                                       |
| Report problems in related GitHub projects with repro/workaround/code suggestions   | Meta Language issue 230 receives current downstream evidence and an installation workaround; Meta Ontology issue 25 isolates the missing distributable artifact. Both reports include actionable release/test changes.                                                                                                            |
| Apply the solution throughout the codebase in this PR                               | Both engines, all shipped natural/profile definitions and notes, query/collection/reflection fallback composition, rule serialization, package lifecycle, browser build workflow, shared ontology, and parity inventory are covered. Existing formal readers and translation targets are preserved.                               |

“Any formal language” is interpreted as definable grammar and ontology terms,
using the existing grammar workspace's semantic-reader extension points. The
issue says support for all Rosetta Code examples might become possible; this is
an aspiration rather than a finite list of required tasks or a claim that every
algorithm/library has already acquired semantics. This PR implements recursive
controlled-language syntax. A new semantic operation still needs a definition
and backend implementation. Ambiguous unrestricted human language is not
silently assigned an invented executable meaning.

## Timeline

All timestamps are UTC, from archived GitHub records and commit metadata.

| Time                         | Event and implication                                                                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-02 10:00:45          | Meta Language issue 230 records that the npm release lacks current grammar APIs and the nested package cannot be installed by a root git specifier.                                                                                                                                    |
| 2026-12-04 13:30:19          | Issue 50 opened.                                                                                                                                                                                                                                                                       |
| 2026-12-04 13:35:00–13:35:16 | Prepared commit `ef87ce68` and draft PR 51 created. Checks/release succeeds without exercising the requested implementation; Security fails on the app's dependency audit.                                                                                                             |
| 2026-12-04 13:35 onward      | Read the entire issue, all comment/review endpoints and sub-issue inventory; inspect both language engines, ontology, grammar workspace, recent merged PRs, and upstream networks/package contracts.                                                                                   |
| 2026-12-04 13:45:10          | Commit `992beca3` removes 198 tracked upstream implementation files and installs the pinned dependency from verified sources and patches.                                                                                                                                              |
| 2026-12-04 14:02:29          | Meta Ontology issue 25 opened with registry E404, missing WASM artifact contract, workaround, and release/test suggestions. Meta Language issue 230 also receives the current downstream reproduction.                                                                                 |
| 2026-12-04 14:18:30          | Commit `7ed0a656` adds executable recursive definitions, migrates the shipped corpus and derived syntax, and adds both-engine regressions.                                                                                                                                             |
| 2026-12-04 14:18:59          | Commit `9287a9e9` updates the app audit dependency to DOMPurify 3.5.1.                                                                                                                                                                                                                 |
| 2026-12-04 14:19–14:22       | Ready PR has no new CI because new main-branch merges cause conflicts. Fetch and merge `origin/main`, retaining the new synchronization CLI, native verification changes, dependency hooks, and exact safe override. Refresh the parity contract and consolidate to one new Changeset. |
| 2026-12-04 14:22:53          | Full workflow set starts for current implementation commit `40660706`. Subsequent CI findings and final verification are recorded below and in `data/`.                                                                                                                                |
| 2026-12-04 14:34–14:50       | Commit `99862883` passes Node coverage, Bun, both Deno shards, both native translation groups, Docker, security, links, web/desktop builds, browser end-to-end checks, and Safari. Rust Clippy identifies one redundant borrow before executable Rust tests can run.                   |
| 2026-12-04 14:48–14:54       | Preserve the explicit dependency-update command, fix the Clippy borrow, and reject opaque placeholders hidden inside definition literals. Each correction has focused regression evidence.                                                                                             |
| 2026-12-04 15:09–15:17       | Executable Rust tests expose the empty custom-rule key representation. The isolated Links Notation probe identifies normalization to a reference; commit `cb4a2dea` repairs the reader and starts a fresh full CI round.                                                               |
| 2026-12-04 15:27             | Merge the default branch's automatic `0.30.0` release commit `8b749410`. This retains its changelog/version updates and removes consumed Changesets; the issue's new minor Changeset remains. Parity verification still passes.                                                        |
| 2026-12-04 15:35             | All five workflows for source commit `cb4a2dea` complete successfully. Archive all 27 branch workflow runs, including their complete logs and source SHA provenance. The final evidence/release-merge push receives its own current-head checks.                                       |

The main-branch updates already included a compatible DOMPurify fix and native
Rust compilation budget improvements. The merge preserves those improvements;
it does not revert other PRs to manufacture passing checks.

## Root causes and solution choices

### A link label was still an opaque sentence pattern

Before this change, profiles could use reusable `grammar` terms and productions,
but `grammar.js` / `grammar.rs` expanded references into strings containing
`{value}`-style holes. Expansion rejected cycles and bounded depth, alternatives,
and phrase length. Moving those strings to Links Notation did not turn the
macro expander into a recursive parser. Reader callbacks and writer formatting
then consumed only the finite expansion. This explains why adding another
wording never made recursive composition possible.

The reproducer is deliberately a grammar extension, not a special-case program:

```text
please please Write 1 plus 2 now again again.
```

Its definition combines a base print phrase, prefix recursion, and suffix
recursion. `experiments/issue-50-baseline.mjs` temporarily restores only the
original catalog and embedded descriptions, runs the new test, and restores
working files in `finally`. The archived
[baseline failure](data/regression-before.log) rejects the `definitions` field.
The old macro expander also explicitly rejects cyclic references.

The solution uses the five syntax operators as links. Definitions are scoped to
their original binding so a child's shadowing cannot rewrite an inherited
production. References can rename captures. The compiler checks all referenced
rules, canonical productive paths, capture closure, and production schemas.
Acyclic graphs retain the efficient finite token path; cyclic roots use memoized
seed growth over input spans. Typed semantic callbacks validate captures after
derivation. This preserves existing precedence, grammatical case, vocabulary,
source origins, normalization, and backend semantics.

The writer selects the first finite canonical derivation rather than trying to
print an infinite recursive family. Thus existing output spellings and goldens
remain stable. Legacy `templates`, macro `grammar`, JSON rules, and template
extension APIs remain compatibility inputs; shipped descriptions and newly saved
Links Notation rule files use explicit expressions.

The graph can contain infinite derivations, but each evaluation is bounded:
256 local rules; 8,192 expression links; 128 expression/reference levels; 64
canonical alternatives; 4,096 UTF-16 units per canonical phrase; 200,000
resolution/parse steps; 10,000 parse memo entries; 64 alternatives per memo
entry; 200,000 stored tokens; bounded parser call depth. Unproductive cycles and
resource exhaustion are ordinary errors rather than stack overflow or
unbounded expansion. Tests use finite small inputs.

### Hidden fallback patterns duplicated grammar outside the data

Migrating only `data/natural` would leave quoted technical operations, queries,
reflection questions, and custom rule output composing their own patterns in
JavaScript and Rust. The shared `natural-syntax.lino` now defines operation
application, argument grouping, deferred query marking, and loop/query
composition. `meta/natural-syntax.js` / `natural/schema.rs` evaluate these derivations; their bindings
supply actual lexical terminals and referenced production spellings.

The same schema names every production's semantic meaning and capture sorts.
Both readers use the declared capture sort instead of duplicate name/expression
slot lists. Shipped note prefixes also become explicit expressions. Custom rule
serializers produce literal/capture/sequence/choice links and still read old
files. Regenerating the embedded sources makes the browser use the same data as
Rust. The new parity manifest records the intentional changes to both engines.

A focused numeric-literal test found a further correctness defect: the old flat
matcher compared number token kinds without comparing their values. An explicit
`with mode 7` phrase therefore accepted mode 8. Both paths now compare number
values; punctuation equivalences and case-insensitive word matching remain.

### Upstream APIs existed, but installable packages did not provide them

Research snapshots on 2026-12-04:

| Component                                                                                                         | Available contract                                                                                                                                                                                           | Decision                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Meta Language](https://github.com/link-foundation/meta-language)                                                 | Rust crate `1.1.0` is already pinned in Cargo. Source JS package reports `2.2.0`, but npm latest remains `0.46.0` without the required grammar/program APIs. The package is nested under `js/`.              | Keep Rust's direct library dependency. Materialize the exact compatible JavaScript revision already used by this repository, with verification and existing compatibility patches. |
| [Meta Ontology](https://github.com/link-foundation/meta-ontology)                                                 | Source package `meta-ontology-kernel@0.1.0` is not published to npm (E404). Its loader needs a generated/bundled WASM binary. The Rust package couples the trust kernel to importer/schema/CLI dependencies. | Use the documented recursive definitions and category/expansion parser ideas; report the missing installable artifact. Do not copy the kernel or add a heavy unused dependency.    |
| [Tree-sitter grammar data](https://tree-sitter.github.io/tree-sitter/creating-parsers/3-writing-the-grammar.html) | Existing complete language grammars and reusable syntax constructs; CSTs require an explicit semantic interpretation.                                                                                        | Retain the existing formal-language grammar workspace and backend adapters. A CST alone cannot supply new operation semantics.                                                     |
| Existing Meta Language grammar workspace                                                                          | Imports nine grammar formats, executes shared grammar IR, tracks provenance, supports custom semantic readers and grammar transformations.                                                                   | Reuse it for formal syntax rather than introducing a second formal parser framework or per-program cases.                                                                          |

The upstream
[parser network](https://github.com/link-foundation/meta-ontology/blob/43b5a374520c5df9876f1c25a8cf614cad7669a9/networks/grammar/parser.lino)
and
[bootstrap network](https://github.com/link-foundation/meta-ontology/blob/43b5a374520c5df9876f1c25a8cf614cad7669a9/networks/kernel/bootstrap.lino)
were read and archived. The [verbatim bootstrap snapshot](data/upstream-bootstrap.lino.txt)
keeps the upstream definitions unchanged, including repeated identifiers.
Its text suffix distinguishes historical evidence from validated project networks.
The networks define grammar categories through expansion links
and recursively ground concepts, with compositional parsing/proof structure.
The consumer implements those ideas with its existing typed semantic callbacks;
it does not assert that the upstream trust kernel is executing this grammar.

Alternatives considered were adding more string variants (cannot express
recursion), moving the vendor tree to another directory (still copied source),
installing npm's old package (missing required APIs), loading only the ontology
JS wrapper (missing WASM), or building the entire ontology toolchain locally
(unnecessary dependency/build cost without a distributed artifact). The chosen
path removes the copied runtime while preserving reproducible installations.

`SOURCE.json` pins upstream revision
`a79782093cae3b33606483ac9f3e1d05faf36de0`, original and patched digests. The
installer verifies cached files, downloads missing/tampered files at the pin,
checks originals, applies local compatibility patches, checks results, then
atomically replaces each generated file. Failure preserves an existing file.
`--check` verifies without repairing; `--trace` reports dependency actions.
`npm ci`, `prepare`, `postinstall`, and `prepack` materialize as appropriate;
checkout builds using `--ignore-scripts` explicitly invoke the installer.
Published tarballs include generated runtime files for offline/script-disabled
consumers. Only the lock, license, instructions, and patches are tracked.

The concrete upstream reports are
[Meta Language 230 comment](https://github.com/link-foundation/meta-language/issues/230#issuecomment-7413748328)
and [Meta Ontology 25](https://github.com/link-foundation/meta-ontology/issues/25).
Both include reproduction, a temporary workaround, and suggested changes to
artifact publication and clean-install conformance checks. Existing broader
Meta Ontology issues 20 and 21 were read to avoid duplicating unrelated work;
they are context, not required sub-issues of this task.

### A pre-existing security failure and a moving base obscured verification

The initial failure is preserved in
[ci-initial-47345233413.log](data/ci-initial-47345233413.log). Lines 5477–5478
identify DOMPurify advisories including `GHSA-hrxw-jjj6-2g2j` and
`GHSA-qm7q-q8h9-jg8q`; line 5489 reports exit 1 and line 6137 propagates the
failed audit. The locked transitive Monaco dependency was vulnerable. The app
now resolves DOMPurify 3.5.1; package-lock-only validation reported zero
vulnerabilities. Main independently adopted a compatible override during the
investigation, and the merge retains the repaired lock.

CI results are checked by head SHA and creation time, not by an old green run.
The implementation initially had no checks because the PR was conflicting with
new default-branch work. Merging main and refreshing its synchronization
inventory restored PR event workflows. No CI gate is weakened to hide a failure.

### Full CI exposed installation and dependency-layer integration gaps

The first full run at `40660706` provided additional evidence beyond the focused
parser tests. Each failed job's original log is archived, including ANSI output
and binary test fixtures; use `rg -a` when inspecting those logs.

| Failure                                                        | Evidence                                                                                                                                       | Resolution and regression evidence                                                                                                                                                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser build reports a circular chunk                         | `ci-app-47353318401.log:221`; Bun also reports `translator-formal -> translator-natural -> translator-formal` in `ci-job-145112468164.log:424` | Meta query helpers imported the new schema from the natural layer. Move the shared schema to `js/src/meta/natural-syntax.js`; the existing chunk-cycle regression now passes. No warning budget was raised. |
| Requirements/source-layer gate                                 | `ci-job-145112468027.log:8342` identifies `collection-phrases.js` and `queries.js` depending on an outer layer                                 | The same schema move restores the intended inward dependency direction; the requirements gate passes locally.                                                                                               |
| Deno cannot resolve the generated grammar dependency           | `ci-job-145112468236.log:839` and the second shard report TS2307 for missing vendor modules                                                    | Deno does not run npm lifecycle scripts. Explicitly materialize the dependency before its test command; the installer also verifies successfully under Deno locally.                                        |
| Docker cannot load the generated grammar dependency            | `ci-job-145111819461.log:1572` reports the missing grammar module under `/app/vendor`                                                          | The image deliberately installs npm packages with scripts disabled. Copy and run the verified installer after copying its manifest and patches.                                                             |
| Prepare-script assertion expects the previous lifecycle string | `ci-job-145112468299.log:3716`                                                                                                                 | Update the existing assertion to include dependency materialization while preserving hook installation and failure propagation.                                                                             |
| Case-study link points to a file not yet committed             | `ci-links-47353318419.log:286`                                                                                                                 | Commit this study and its archived evidence with the integration fixes.                                                                                                                                     |

During self-review, an empty custom-template list was found to serialize as an
invalid empty `choice`. Both serializers preserve the existing empty-key
representation instead. A small regression in each engine verifies the round
trip. The focused integration checks pass 26 tests, including the chunk-cycle,
requirements, prepare lifecycle, recursive grammar, and rule serialization tests.

The next run reaches Rust Clippy and rejects a redundant reference in
`natural/schema.rs`: `ci-job-145119387003.log:8493–8504` identifies
`values_of(&root)` where `root` is already a reference. Passing `root` directly
fixes the warning. Local Clippy checks for the library and both affected test
targets pass with `-D warnings`; formatting and regenerated parity checks pass.
The original complete failed/cancelled workflow logs are preserved as ZIP
archives when the CLI cannot assemble a cancelled job's combined text log.

Final review also checks developer-tool compatibility: the installer retains
`update-meta-grammar.mjs FULL_COMMIT_SHA` for an explicitly reviewed dependency
update. A mocked regression verifies that this mode refreshes cached sources,
records both digests, supports subsequent offline checking, and preserves the
pin when download fails. Ordinary installation still verifies the locked pin.

A final negative test found an opaque-placeholder escape through `choice`: a
literal containing `{value}` could borrow the capture schema from a different
alternative and then be treated as an old template. The failing regression is
archived in `data/local/issue-50-opaque-before.log`. Both compilers now reject
placeholder syntax inside literal links; the matching regression passes and a
Rust twin covers the same invalid grammar. Explicit capture links remain the
only source of captures in the new syntax.

The first executable Rust run then exposes the empty-list reader path:
`ci-job-145136436670.log:8963–8985` records the failing `issue_12` regression and
the “given once per key” error. `experiments/issue-50-empty-links.rs` links only
the small existing Links Notation dependency and demonstrates that both
`print-line:` and `(print-line:)` normalize to `Ref("print-line")`, rather than
an empty named `Link`. This is the dependency's normal representation, not an
upstream parser defect. The Rust custom-rule reader now accepts that empty-key
representation while still rejecting duplicate keys. The existing reproducing
round-trip test is retained and extended with direct empty/duplicate inputs.

## Verification and reproducibility

Focused local checks avoid duplicating the full native build/test suites that
CI already owns. Logs are archived under `data/local/`.

`data/ci-workflow-history.json` inventories the branch's workflow history with
head SHAs, timestamps, conclusions, complete log archives, and SHA-256 digests.
`python3 experiments/issue-50-archive-ci.py` refreshes this evidence using the
authenticated GitHub CLI. It includes successful, failed, and superseded runs;
unfinished runs are recorded without pretending their logs are complete. ZIP
archives preserve every job's original output without expanding repeated build
logs in the checkout. The individual text logs cited above retain convenient
line-number references for each root cause.

| Check                         | Evidence                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Original limitation           | `experiments/issue-50-baseline.mjs`; baseline rejects explicit definitions; `data/regression-before.log`.                                                                                                                                                                                                                                 |
| New grammar and compatibility | 41 tests in `natural-definitions.test.js`, `natural-wordings.test.js`, `rules-notation.test.js` pass, including the empty custom-rule regression. Tests cover left/right/mutual recursion, aliases, inheritance/shadowing, canonical output, typed captures, invalid/unproductive rules, size limits, custom rules, and all shipped data. |
| Existing semantics            | 161 focused natural/query/question/ontology/collection tests pass. Earlier ontology/query checks and language migration checks are also preserved.                                                                                                                                                                                        |
| Dependency installation       | Mocked hydration/cache/offline/tamper/failure/patch-path checks, grammar and metadata checks pass (23 tests); package dry run includes the generated runtime. Existing package artifact/CLI/browser tests run in CI.                                                                                                                      |
| Rust                          | Local library/focused-target metadata and Clippy checks pass. CI executes the full suite: 559 pass, zero fail, one existing ignored test, in 311 seconds. All four new definition tests and the empty custom-rule regression execute successfully. CLI parity and native I/O comparisons also pass.                                       |
| Memory limit                  | A local executable Rust build's upstream code-generation process approached the 2.92 GiB container limit; it was interrupted before exhaustion. Metadata checks subsequently pass. No repeated heavy local build is used as a substitute for CI.                                                                                          |
| Merge/parity                  | After merging main and moving the shared schema to the meta layer, generation/check reports 4,194 entries and 25 explicit inventory gaps. The two additional records reflect different module locations between engines. The final focused definition/wording/rule/synchronization/metadata run passes 57 tests.                          |
| Release/readiness             | One new minor Changeset includes dependency hydration and recursive grammar behavior. PR description includes reproduction, tests, scope, upstream reports, and `Fixes #50`.                                                                                                                                                              |

Reproduce the focused checks from an installed checkout:

```sh
node scripts/update-meta-grammar.mjs --check
node scripts/build-natural-sources.mjs --check
node scripts/build-ontology-sources.mjs --check
node --test --test-timeout=30000 js/tests/natural-definitions.test.js js/tests/natural-wordings.test.js js/tests/rules-notation.test.js
node --test --test-timeout=30000 js/tests/meta-dependency.test.js
CARGO_BUILD_JOBS=1 CARGO_PROFILE_DEV_DEBUG=0 cargo check --locked --test natural_definitions --test issue_12
node scripts/build-parity-inventory.mjs --check
```

The source acceptance snapshot is `cb4a2dea2f12abc8c2e8e7fe8ef3dbe64569b0c6`.
All five workflows started at 2026-12-04 15:17:10 UTC and passed:

| Workflow                                                                                                | Verified coverage                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Checks and release](https://github.com/link-foundation/universal-translator/actions/runs/47363121612)  | Node coverage, Bun, both Deno shards, Docker, Rust execution and CLI parity, both native translation groups, lint, generated sources, requirements, package/release gates |
| [Example app](https://github.com/link-foundation/universal-translator/actions/runs/47363121757)         | Web and desktop builds, browser end-to-end checks, Safari gutter checks                                                                                                   |
| [Security](https://github.com/link-foundation/universal-translator/actions/runs/47363121576)            | Dependency audits, CodeQL, dependency review                                                                                                                              |
| [Workflows](https://github.com/link-foundation/universal-translator/actions/runs/47363121633)           | actionlint, zizmor, ShellCheck, aggregate status gate                                                                                                                     |
| [Broken Link Checker](https://github.com/link-foundation/universal-translator/actions/runs/47363121608) | Repository documentation links                                                                                                                                            |

The original Rust job log, `data/ci-job-145146528931.log`, records the previously
failing empty-rule test at line 8949 and all four new grammar tests at lines
9133–9140. Line 9512 confirms successful suite execution within its 540-second
budget. Lines 9760–9801 show final CLI/native I/O passes and existing explicit
capability refusals; this PR does not claim unsupported backends gained new
object/thread/socket semantics. The full log ZIPs preserve the remaining
workflow output. No issue 50 regression is ignored.

### CI restart: hosted Safari runner capacity

The later [Example app run 47372067132](https://github.com/link-foundation/universal-translator/actions/runs/47372067132)
targets head `40371666813187f59ad3a15a5c975f26e75948f1`, committed at
2026-12-04 16:05:27 UTC. Its first attempt starts at 16:05:36 UTC; the required
Safari job is cancelled at 16:24:20 UTC without receiving a runner or executing
any steps. Its [job metadata](data/ci-restart-safari-job.json) records runner ID
zero and an empty step list. The [check annotations](data/ci-restart-safari-annotations.json)
report “The job was not acquired by Runner of type hosted even after multiple
attempts” and a macOS ARM capacity constraint. This is a runner allocation
failure, with no Safari test failure or missing repository credential.

The complete original output is retained in
`data/ci-app-47372067132-attempt-1.zip`. The extracted
[aggregate log](data/ci-restart-pipeline-status.log), lines 223–226, correctly
fails on `safari-gutter`; the gate is preserved. A failed-job retry at 16:29 UTC
also remains queued in the ARM pool during investigation.

The first change tries the documented `macos-26-intel` pool. The current
[runner label table](https://github.com/actions/runner-images#available-images)
maps `macos-26` to ARM64 and `macos-26-intel` to x64; the
[Intel image](https://github.com/actions/runner-images/blob/main/images/macos/macos-26-Readme.md)
includes Safari and SafariDriver 26.6. At head `3835cafa`, the job enters the
queue at 16:35:15 UTC and still has no runner after 20 minutes. Its
[metadata](data/ci-restart-intel-26-queued-job.json) preserves that state; this
attempt is cancelled at 16:56 UTC before trying another pool.

Select `macos-15-intel` instead. The documented
[macOS 15 Intel image](https://github.com/actions/runner-images/blob/main/images/macos/macos-15-Readme.md)
also includes Safari and SafariDriver 26.6. The scenario has no OS-version or
architecture-specific inputs: it downloads the existing web artifact and drives
Safari with WebDriver. Keep its assertions, screenshots, six-minute execution
budget, and aggregate status dependency. No job is skipped or accepted on
failure. The original issue regressions also pass again: 45 focused tests, zero
failures, in `data/local/ci-restart-focused-regressions.log`. The 74 workflow and
status-gate regressions pass in `data/local/ci-restart-workflow-tests.log`.
Current-head workflow results are checked separately after pushing the runner
change.

At `3835cafa`, [Checks and release](https://github.com/link-foundation/universal-translator/actions/runs/47377268268)
passes the full JavaScript runtime matrix, 559 Rust tests, CLI parity, both
native translation groups, Docker, formatting, and release gates.
[Security](https://github.com/link-foundation/universal-translator/actions/runs/47377268261),
[Workflows](https://github.com/link-foundation/universal-translator/actions/runs/47377268333),
and [links](https://github.com/link-foundation/universal-translator/actions/runs/47377268286)
also pass. The Example app run is cancelled solely to replace the unallocated
Safari job; its web build, browser tests, desktop packaging, and preview checks
have passed. This is not recorded as successful Safari acceptance.

The original sanitized execution log linked in the PR conversation is also
preserved as `data/original-solution-session.log.gz`. Workflow archives and
`data/ci-workflow-history.json` retain all 44 successful, failed, and
cancelled runs with their exact source SHAs.

Conversation comments, inline comments, submitted reviews, and review threads
were rechecked after the source commit's 15-minute review window: no findings
were submitted. The Cursor app had a queued suite with zero check runs and no
review output; no completed Cursor review is claimed. The PR was marked ready
and stays unmerged.

The evidence snapshot precedes the final evidence/release-merge push, which
preserves the source implementation and incorporates main's release metadata.
Its live [PR checks](https://github.com/link-foundation/universal-translator/pull/51/checks)
and PR verification notes supply the final revision's outcomes. Archiving CI
logs is itself a documentation commit, so the archived source snapshot and its
subsequent integration checks are identified separately. Original failures are
retained rather than overwritten with later successes. A package's advertised
version or a green metadata-only run is not proof that acceptance cases ran.
