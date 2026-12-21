# December 19 work plan and retrospective

The acceptance criterion for [issue 57](https://github.com/link-foundation/universal-translator/issues/57)
is complete recursive understanding and behavioral verification for every
task, language and supported edition in both engines. Keep [PR 58](https://github.com/link-foundation/universal-translator/pull/58)
unmerged until the whole matrix passes. There are no linked sub-issues,
issue comments, inline reviews or submitted reviews at the start of this check.

## Why progress stalled

At 34d387fd the 727 commits since main populated 203 of 1,793 contracts.
Individual scanner fixes repeatedly exercised the same small sample while
1,590 tasks still lacked programs and oracles. The inventory failure prevents
the native shards from exercising even the populated tasks. An interrupted
Rocq change then introduced three failing tests. Replaying all changes from
the older recovery branch would overwrite later fixes.

## Work and evidence required in this PR

- [x] Compare recovery by file, reproduce the Rocq failure, test positive
      and negative CST examples, regenerate parity and verify both inventories.
- [ ] Bulk draft task families from pinned specifications. Require independent
      algorithms and expected results. Exercise original, translated and recovered
      programs, binary input and recursive ontology equivalence in both engines.
- [ ] Inventory external sources, remove bundled upstream originals where
      reproducible acquisition is possible and retain provenance and required
      notices. Use nested Links, common terminology, grammar substitutions,
      and round trips for each supported language. Check the meta-language
      and meta-ontology integration and upstream reports.
- [ ] Audit both directions of repository JavaScript and Rust translation,
      preserving source behavior through the shared meta language.
- [x] Separate CI feedback on implemented tasks from the mandatory complete
      inventory and execution gates. Show a single progress bar, exact missing
      cases and reproducible failures. Keep release and merge blocked on gaps.
- [ ] Preserve logs, analyses, test commands, comparison data and external
      reproductions here. Compare results with the latest head, review the
      full change, verify main ancestry and address review findings.

Run independent grammar, source acquisition and contract work concurrently.
Run focused checks locally and use CI for memory-intensive validation.
For each failure, group by the earliest failing stage and shared feature,
then replay that group across all affected tasks before claiming coverage.

## What changed the plan

[Issue 57](data/2026-12-19/issue.txt.gz) sets one release criterion. The
[conversation](data/2026-12-19/conversation.jsonl.gz) has 44 entries.
The [index](data/2026-12-19/discussion.tsv) lists dates and permanent links.
The following six requests add detail to the issue. The remaining entries
record execution, recovery and status. Recheck all four empty endpoints
(issue comments, sub-issues, inline comments and reviews) before release.

| Request                                                                                                                                                                                                           | Implementation and outstanding work                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [December 5](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7437656278) bulk import, transform and merge grammars                                                                   | [47 pinned conversions](data/2026-12-19/report.json.gz), concrete reading, shared substitutions and native Links. Semantics remain unverified across the complete corpus.                                             |
| [December 6](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7464673519) continue in this PR                                                                                         | Checked the recovery branch and retained the later work on the issue branch. The execution history spans several interrupted sessions.                                                                                |
| [December 16](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7763469256) automate both directions, prefer concrete grammar, check upstream components and translate this repository | [Concrete replay](grammar-roundtrip.md) and [self-translation](self-translation.md) exercise different properties. Four whole module pairs pass.                                                                      |
| [December 16](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7778637854) common nested format, substitutions and licensing                                                          | [Workspace rules and provenance](../../../data/grammars/README.md) cover original contributions and pinned imports. A format change alone cannot establish independent authorship.                                    |
| [December 18](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7825274938) readable progress and automated coverage                                                                   | [Inventory](data/2026-12-19/inventory.log.gz) has a single progress bar. Each missing task has a dated diagnostic in verbose output and the CI summary. Fixture completeness and native verification remain separate. |
| [December 18](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7856480077) parallel batches, remove originals, diagnose blockers and validate consistently                            | Grammar input management, Rocq recursion and eight contracts were drafted concurrently. Shared checks follow the registry. Added 32 contracts, including 30 integer cases. Full coverage and passing CI remain open.  |

### Recovery and CI sequence

- The [earlier manifest](data/2026-12-16-continuation/historical-sessions.json)
  and [four more downloads](data/2026-12-19/recent-sessions.json) account
  for twelve linked Gists and the public log. Two new uploads end with
  code 137 at the same timestamp. Treat them as overlapping evidence.
  That code alone cannot establish an out-of-memory kill. The indexer
  retains hashes and exit events without publishing worker internals.
- The fourteen paths in recovery commit `74b41e20` already match
  `f8b3240c` byte for byte. Restoring the older tree would undo later
  edits. Compare with
  `git diff 74b41e20 f8b3240c -- $(git diff-tree --no-commit-id --name-only -r 74b41e20)`.
- [December 18 run 50217558765](data/2026-12-19/pipeline-50217558765.log.gz)
  on `34d387fd` reports 1,590 absent at lines 497–512. At lines
  9564–9571 the Rocq grammar rejects page 13343. Lines 9731 and 11292–11379
  describe a stale shared file list and generated parity records.
  See [Rocq](rocq.md) for the concrete counterexample. Inlining the
  silent choice brought maximum depth down to 238 under the existing
  256 limit. The [regenerated inventory](data/2026-12-19/parity-final.log.gz)
  has 4,496 entries with 33 recorded gaps. All [17 sync and inventory
  tests](data/2026-12-19/parity-tests-final.log.gz) passed.
- [First push](data/2026-12-19/pipeline-50416037237.log.gz) on
  `2fa18286` reached 211 contracts. Line 5229 flags checklist formatting.
  The formatter fixed the document. The live category request received
  an HTTP 403 challenge. A later [live check](data/2026-12-19/catalog-retry.log.gz)
  and line 538 of the next run both verify all 1,793 members.
- [Draft run 50417707001](data/2026-12-19/pipeline-50417707001.log.gz)
  on `9498f0b8` shows 214 contracts at lines 499–500, 3,558 Bun tests
  passing at lines 12813–12815 and only the inventory job failing at
  line 13130. The [manual checks](https://github.com/link-foundation/universal-translator/actions/runs/50417710002)
  on the same SHA exercise the [Rust suite](data/2026-12-19/rust-ci.log.gz).
  Its documentation job stalled in [git fetch](data/2026-12-19/docs-checkout.log.gz)
  at lines 90–92, before invoking the checker. The matching PR job took
  11 seconds. The [sparse checkout](data/2026-12-19/docs-sparse.log.gz)
  limits the transfer to the five files this job consumes. A regression
  compares those paths with the checker's own requirement list.
- The [complete manual run](data/2026-12-19/pipeline-50417710002.log.gz)
  has 66 job logs, concatenated by filename from the Actions archive.
  All 55 cross-language jobs, including the 19 integer groups, and
  both native jobs passed. Lines 77147–77151 show a separate TLS
  timeout and successful retry. Lines 270–275 report the cancelled
  documentation checkout and the failed inventory, detailed at
  lines 118212–118213. The runner checked the 214 contracts available
  at that commit.
- [Run 50420964058](data/2026-12-19/pipeline-50420964058.log.gz)
  on `a83b6bf2` and [run 50423375210](data/2026-12-19/pipeline-50423375210.log.gz)
  on `2addbd9e` report 226 populated and 1,567 absent at lines 239–240
  and 230–231 respectively. The sparse documentation check passed
  on both runs at lines 4011 and 4477. Lines 816 and 807 show a new
  failure. The checkout configuration increased `release.yml` to 1,503
  lines, three above the limit. Run `bash scripts/check-file-line-limits.sh`
  to compare [before](data/2026-12-19/length-before.log.gz) and
  [after](data/2026-12-19/length-after.log.gz). Shortening comments
  brought the file to 1,486 lines without changing executable content.
  All 1,376 files passed, with 14 warnings above the 1,350-line threshold.
  All [39 workflow checks](data/2026-12-19/workflow-after.log.gz)
  passed with `bun test js/tests/workflow-reliability.test.js`.
- [Run 50424247717](data/2026-12-19/pipeline-50424247717.log.gz)
  on `51d98f1b` passed both documentation and line limits. The restored
  Bun job surfaced a stale digest for the JavaScript re-export samples
  added in `2ca67777`. See lines 9781 and 11375–11381. Regenerating
  the inventory after the NASM correction included both new digests.
  The [161 focused tests](data/2026-12-19/nasm-suite.log.gz) include
  the two that failed in this job. Run `node scripts/build-parity-inventory.mjs`
  after editing grammar samples as well as after translator changes.
- [Run 50425148427](data/2026-12-19/pipeline-50425148427.log.gz)
  on `60c6ccdb` passed 3,584 Bun tests at lines 12879–12881. Lines
  506–507 report 231 populated, 1,562 absent, zero incomplete and zero
  stale. The upstream membership check encountered a Cloudflare challenge
  at line 545. The mandatory inventory failed at line 13191.

### Rate limiting and offline installation

The [app build](data/2026-12-19/example-50425148374.log.gz) at the same
revision failed before bundling. Lines 458–470 show an HTTP 429 on the
second file of a cold grammar install. The three attempts had only
500 ms and 1,000 ms between them. The log does not include the response
headers. The [two regressions](data/2026-12-19/before-429.log.gz)
model both a requested delay and a rate limit without one.
The installer and grammar cache now respect HTTP delay seconds or a
date, fail if the delay exceeds one minute, and back off for 10 then 20
seconds when a 429 omits the header. Use `--trace` to see retry delays.

A cold install requires up to 200 source requests plus the license if
absent. Repeating those reads across 55 comparison jobs alone costs up
to 11,000 source requests. The lint job caches generated files under
the digest of `SOURCE.json`. App and translation checks can restore those
files and still run the installer to verify each digest. A miss or
changed file takes the original verified download path. See the [missing
cache check](data/2026-12-19/before-grammar-cache.log.gz) and [40 passing
workflow checks](data/2026-12-19/after-grammar-cache.log.gz).

The checkout had the HTTP helper that the published install script
imports. The npm file list excluded it. Run the following in a prepared
checkout to reproduce the [missing import](data/2026-12-19/pack-before.log.gz)
at `60c6ccdb` or verify [all 201 digests](data/2026-12-19/pack-after.log.gz)
offline after the fix.

```sh
out=$(mktemp -d)
npm pack --ignore-scripts --pack-destination "$out"
tar -xzf "$out"/*.tgz -C "$out"
node "$out/package/scripts/update-meta-grammar.mjs" --check
bun test js/tests/meta-dependency.test.js js/tests/package-metadata.test.js
```

See the file list check [before](data/2026-12-19/before-packtest.log.gz)
and [after](data/2026-12-19/after-packtest.log.gz), [14 Node tests](data/2026-12-19/node-download.log.gz)
and [33 Bun checks](data/2026-12-19/download-bun.log.gz), including
the deployment client and a transient failure during catalog conversion.

### Where time went

At the starting revision a single missing contract blocked all 64
full conformance shards. Individual probes still ran, but hand-written
lists omitted 19 registered tasks. Every new fixture could therefore
move the inventory bar without being scheduled for either engine's
native comparison. The integer generator, tests and 19 native groups now
derive their inputs from one registry. The scheduling test rejects missing
pages, duplicate groups and absent workflow entries. The narrower probes
cover 12 textual profiles and both binary formats. The full gate still
requires every profile.

The [published](data/2026-12-18/published.jsonl.gz) and
[unpaired](data/2026-12-18/unpaired.jsonl.gz) audits measure what the
reader, translator and observer could do on December 18. Each absent page
contributes once, using its best observed example. The report checks page
and revision against the catalog and compares both audit digests. A changed
pin gets no diagnosis from the old observation. The ranks prioritize exact
published output over a newline difference or an unpaired candidate.
No observation adds a fixture or counts as independent verification.

| Remaining tasks | Best evidence from the audit | Required work and check                                                                                                                                                     |
| --------------: | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|             941 | Translation failed           | Group first unsupported constructs by source grammar and reader. Exercise both acceptance and rejection, reconstruct source bytes, then compare the effect in both engines. |
|             415 | Observation failed           | Model the needed input, files, clock, output or other effects. Supply deterministic fixtures and compare with native execution in isolation.                                |
|             133 | No matching output           | Recover input conditions from the pinned specification. Write independent programs and compute the oracle separately.                                                       |
|              35 | Equivalence failed           | Compare bindings, control flow and typed values on each translation leg before changing the reader or writer.                                                               |
|              14 | Published output mismatch    | Check edition, examples and presentation against the revision. Preserve true discrepancies.                                                                                 |
|               9 | No recognized example        | Check headings, language aliases and absent examples. Supply original cases when necessary.                                                                                 |
|               3 | Published output matched     | Verify task semantics, independent programs, negative cases and native runs for all profiles.                                                                               |
|               4 | Probe size limit             | Split observations at complete program boundaries or run a separately bounded parser.                                                                                       |
|               2 | One extra newline            | Check the specified output stream byte for byte.                                                                                                                            |
|               2 | Possible unpaired match      | Establish the input and the actual output owner.                                                                                                                            |

The [new count](data/2026-12-19/expand-count.log.gz) is 235 populated and 1,558 absent. None are stale or partial.
Page 7215, Vigenère cipher/Cryptanalysis, is outside the work I can
implement. Its absence remains visible in the same mandatory inventory.
No allowlist or alternative success threshold applies.

### Reusable solutions and evidence

- The [matrix and digit batch](integer-batch.md) and [integer examples](../../../examples/rosetta/integer-search/README.md)
  describe the bounded input choices. The JavaScript program and a separately
  written Python algorithm are checked against an independent oracle. A
  test renderer expands that Python algorithm into the other fixture
  dialects. This avoids using the production translator as its own oracle.
  It does not establish that arbitrary published code in those dialects
  will translate.
- When a helper took the same parameter names as its caller's loop
  counters, both SQLite implementations rejected the closed expression.
  Renaming only bindings inside the helper preserves argument evaluation
  in caller scope. See the [failure](data/2026-12-19/before-sqlite.log.gz),
  [regression](data/2026-12-19/after-sqlite.log.gz), [SQL suite](data/2026-12-19/sqlite.log.gz)
  and Rust line 12208. The calendar batch then exposed the 16-column
  flow limit and the single call site restriction. Page 22193 uses
  15 columns and a single call inside the input loop. The general
  translator still rejects multiple helper call sites on that path.
- The [eleven tasks](data/2026-12-19/batch.jsonl.gz) and [seven calendar
  tasks](data/2026-12-19/calendar.jsonl.gz) and [five more cases](data/2026-12-19/rows.jsonl.gz) pass all 123 textual profile
  round trips plus two binary inputs with the JavaScript engine. The
  audit observed 338 distinct JavaScript executions across those cases.
  The [first](data/2026-12-19/batch-native.log.gz) and
  [second](data/2026-12-19/calendar-native.log.gz) native probes cover
  JavaScript, Python, C, Ruby, SQL, WAT and the binaries. Using the
  Rust CLI artifact from 50417710002, the [calendar probes](data/2026-12-19/calendar-rust.log.gz)
  and [last batch](data/2026-12-19/rows-native.log.gz) passed with both engines.
  [ARM64 and LLVM](data/2026-12-19/arm-llvm.log.gz) and
  [NASM, GNU as, CIL and Jasmin](data/2026-12-19/x86-cil-jvm.log.gz)
  also passed in both engines on all twelve cases. These probes use the Rust CLI from before
  the fixture-only additions. The
  [display tests](data/2026-12-19/rows-tests.log.gz) also check alignment,
  thousands separators, leading zeroes, century boundaries and positions
  in the removal order. The integer root example stops at 7¹¹ under the
  task's allowance for targets with bounded integers. The gap between
  those checks and the complete two-engine native matrix remains open.
- [Five further tasks](data/2026-12-19/tri-final.jsonl.gz) exercise
  Conway's rule, the order-four Sierpiński triangle, multiplication,
  prime decomposition and a signed area test on 121 grid points. The
  last of these required eight coordinates. Both x86 targets [reject
  more than six parameters](data/2026-12-19/tri-before.log.gz).
  Translating the first vertex to the origin reduces the input to
  three vectors and preserves all signs. The six-parameter form exposed
  an independent defect in the JavaScript NASM reader.
- After the sixth register, looking up the next register in an array
  produced `undefined`. A failed match against the first instruction
  also returned `undefined`. Equality therefore allowed the prologue
  scan to consume the calculation until the first matching store,
  or continue beyond the end of the function. The [dot product](data/2026-12-19/nasm-before.log.gz)
  reproduces the lost instructions. Stop scanning at the register count,
  as the GNU as and Rust readers already do. The [regression](data/2026-12-19/nasm-after.log.gz)
  checks the first load and the complete ontology comparison.
  The [five native probes](data/2026-12-19/tri-native.log.gz)
  passed on twelve profiles and both binary inputs in both engines.
  The [point-in-triangle audit](data/2026-12-19/point-both.jsonl.gz)
  also passed all 123 textual round trips and both binary recoveries
  under each translator with 11 distinct JavaScript executions per engine.
  Run `bun experiments/issue-57-session/audit-contracts.mjs target/debug/universal-translator 13240`.
  [Rechecking the changed reader](data/2026-12-19/point-self.jsonl.gz)
  still finds a regular expression at line 117 and two syntax step limits.
  The [display and behavior tests](data/2026-12-19/tri-tests.log.gz)
  check the edges and vertices of the triangle, all table entries,
  81 lit pixels, repeated factors, weekdays and malformed inputs.
- [Download checks](data/2026-12-19/downloads.log.gz) distinguish cached
  success, bad digests, temporary failures and permanent rejection.
  Eleven raw upstream files were removed. Five historical archives keep
  116 reports and supporting files and replace 304 inputs with digest and
  length records. The shared [notice](../../../data/grammars/NOTICE)
  groups identical terms for the pinned imports, including the
  [MIT notice condition](https://opensource.org/license/mit). Original
  work uses the repository's [Unlicense](../../../data/grammars/LICENSE).
  No change of terms for the upstream contributions is assumed.
- [Meta Language PR 272](https://github.com/link-foundation/meta-language/pull/272)
  merged on December 17. Both readers use indented Links by default.
  The [Meta Language grammar snapshot](https://github.com/link-foundation/meta-language/blob/main/js/scripts/morphology-source/meta-ontology-russian-grammar.lino)
  and [Meta Ontology network](https://github.com/link-foundation/meta-ontology/blob/main/networks/grammar/ru.lino)
  share Git blob `a8b4d34c6d493987459931bb8657b2b76c0568dd`. This is
  source reuse. Runtime integration across all grammars remains unverified.
  See [previous upstream reports](bulk-grammar-conversion.md) and
  [the whitespace reproducer](README.md#december-18-native-grammar-whitespace).
  The local binding, scheduling and depth defects have local reproductions.
  A separate source-grammar defect is described below.
- [Two-page replay](data/2026-12-19/greeting-pyramid.jsonl.gz) records
  94 successful readings by 47 grammars. All 82 merged results reconstruct
  the reviewed source and pass the JS meaning check. This corrects the
  four rejected readings in the previous sample. All 47 conversions
  still require independent semantic verification.

### Reproduction

Use the repository dependencies, the pinned grammar bootstrap, WABT,
a JDK and the native toolchains from the workflows. The inventory and
self-translation audits intentionally return nonzero on unfinished work.

```sh
pages="900 1058 1581 2957 3941 4575 6046 6475 6970 8020 8788 9045 9083 9224 9457 11611 12692 12720 12963 13240 13476 13560 13654 14030 18546 21058 21609 22193"
node experiments/issue-57-session/build-integer-search.mjs --check $pages
bun experiments/issue-57-session/audit-contracts.mjs - $pages
bun test js/tests/sqlite-flow.test.js js/tests/rosetta-conformance.test.js
bun test js/tests/grammar-catalog.test.js -t 'reads Rocq|uses context-specific'
bun test js/tests/machine-dialects.test.js -t 'ends the NASM prologue'
bun test js/tests/rosetta-integer-search.test.js -t 'schedules|Gregorian|Floyd|Josephus|gasket|half-unit|page (1058|2957|6475|13240|13654|22193)$'
node scripts/import-grammar-catalog.mjs data/grammars/catalog.json .cache/grammars
node experiments/issue-57-session/ecmascript-scanners.mjs .cache/grammars
node experiments/issue-57-session/replay-catalog.mjs .cache/grammars --steps=4000000 19 1122
for page in $pages; do
  bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,sql,wat,arm64,llvm,nasm,gas,cil,jvm target/debug/universal-translator
done
ROSETTA_VERBOSE=1 bun scripts/check-rosetta.mjs inventory
node experiments/issue-57-session/audit-self-translation.mjs 1/1 .cache/grammars
```

### Repository translation and concrete grammar evidence

The [whole-source audit](data/2026-12-19/self-syntax.jsonl.gz) records two
independent measurements per JavaScript and Rust module. The translator
reads and round trips three modules in each direction through the meta
language. For each language 219 modules still fail at the semantic reader.
The [summary](data/2026-12-19/self-syntax.log.gz) also lists 13 declaration
files requiring an API mapping. No executable syntax coverage is assigned
to those declarations.

The separate grammar pass attempted 888 readings of 444 implementation
modules at a limit of one million steps per executor pass. Before the attribute
correction both grammars reconstructed 50 JavaScript and 60 Rust modules.
Another 12 Rust files passed one grammar. Of the 656 unsuccessful readings,
654 reached the step bound. That outcome gives no evidence that the file
has invalid syntax. Both remaining failures point to line 93 of
[rocq-runtime.js](../../../js/src/formal/rocq-runtime.js). The module
re-exports a JSON asset with an explicit type.

[ECMAScript module syntax](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-exports)
permits an attribute clause on exports with a module source. The upstream
rules reserve a slot for imports only. [Tree-sitter JavaScript issue 396](https://github.com/tree-sitter/tree-sitter-javascript/issues/396),
[TypeScript issue 389](https://github.com/tree-sitter/tree-sitter-typescript/issues/389)
and [Meta Language issue 275](https://github.com/link-foundation/meta-language/issues/275)
include reproductions, workarounds and suggested changes. The
[upstream readings](data/2026-12-19/upstream-attributes.log.gz) use both
released Tree-sitter packages and Meta Language data at `1510a751`.

Substitute the source clause only within re-exports. Share the restricted
key and string value grammar with imports. Preserve the word boundary
and the TypeScript keyword alternatives. All three [failing unit cases](data/2026-12-19/attr-before.log.gz)
now [pass](data/2026-12-19/attr-after.log.gz). The [module syntax comparison](data/2026-12-19/attr-oracle.log.gz)
covers both variants of both languages and the Node parser. The [targeted
replay](data/2026-12-19/attr-module.jsonl.gz) reconstructs all 657 source
fragments with both JavaScript grammars. The semantic reader still fails
on the first exported constant. The same two-page replay produced
byte-identical results after this change.

### Repeated contextual words

The [initial trace](data/2026-12-19/source-trace.jsonl.gz) counts evaluator
steps under the innermost active grammar rule. On the 2,237 bytes of
`js/src/grammar/roundtrip.js`, both JavaScript grammars ran out of steps.
The primary expression alone accounted for 279,540 and 297,767 steps.
The Rust grammars also spent heavily on names in expressions and paths.
Recursive rules retry an inline list of contextual words at the same
position on each attempt. A named rule lets the existing executor reuse
the result for that position and scanner state.

Extract the repeated identifier alias as one silent rule per grammar.
Require structurally identical choices. Keep the alias inside the rule
to preserve the original token. Factoring Rust's primitive type too
changed the classification of `bool` to a type identifier. A regression
now checks that classification explicitly. Four [failing examples](data/2026-12-19/before-contextual.log.gz)
now pass along with the second Rust variant in [five tests](data/2026-12-19/after-contextual.log.gz).
Comparing the two catalog versions produced [158 identical trees](data/2026-12-19/trees.jsonl.gz)
and matching acceptance decisions across JavaScript, TypeScript and Rust.
All [47 conversions](data/2026-12-19/report-contextual.json.gz) completed.
The 82 merged replay records again matched the two-page baseline byte for byte.

The [new trace](data/2026-12-19/after-trace.jsonl.gz) separates each
executor pass, including the second parsing of reconstructed bytes.
The JavaScript example now takes 891,861 and 894,895 steps per pass.
Both Rust readers finish `rust/src/formal/rust_print.rs` within 687,000
steps per pass. Both still stop on `rust/src/natural/lines.rs`.

| Whole modules | Both grammars before | Both after | Just one after | Neither after |
| ------------- | -------------------: | ---------: | -------------: | ------------: |
| JavaScript    |                   50 |         71 |              2 |           149 |
| Rust          |                   60 |        101 |              1 |           120 |

Across both fixes the [new audit](data/2026-12-19/self-after.jsonl.gz)
gained 115 readings without losing any accepted reading. All previous
fragment counts were stable. The remaining 541 rejections hit the same
step bound. The [semantic summary](data/2026-12-19/self-after.log.gz)
is unchanged. The [438 first failures](data/2026-12-19/source-lines.jsonl.gz)
now include the half-open UTF-8 byte interval of the reported source line.
All intervals were checked against the original bytes. See the [failure](data/2026-12-19/line-before.log.gz)
and [regression test](data/2026-12-19/line-after.log.gz) for Unicode,
CRLF and the exclusion of target-side failures.

The first errors in 150 Rust modules involve a single quote. For example,
`rust/src/meta/io.rs` line 32 uses a character literal. Lifetime annotations
also use that punctuation. In 86 JavaScript modules the first error is a
caret, including the regular expression in `js/src/formal/array-growth.js`
line 91. Classify each use by its owning production before deciding how
to express its meaning. Counting these errors as a single missing operator
would mix unrelated semantics.

To compare revisions, save an import from `ef67f9ff` in
`.cache/grammars-before` and import the current catalog in `.cache/grammars`
using the reproduction commands above. Then run the focused checks.

```sh
bun test js/tests/grammar-catalog.test.js -t 'uses context-specific|Rust'
bun test js/tests/source-roundtrip.test.js
node experiments/issue-57-session/compare-contextual.mjs .cache/grammars-before .cache/grammars
node experiments/issue-57-session/trace-source-grammar.mjs .cache/grammars js/src/grammar/roundtrip.js
node experiments/issue-57-session/trace-source-grammar.mjs .cache/grammars rust/src/formal/rust_print.rs
```

### Replaying all 28 new searches

The [initial run](data/2026-12-19/28-replay.jsonl.gz) compared every
independent program in these pages with the 41 matching catalog targets.
There were 1,148 comparisons and 1,316 grammar readings. All three
rejections belonged to page 13476, a nested search for prime triplets.
[The regression tests](data/2026-12-19/before-13476.log.gz) and
[Julia test](data/2026-12-19/before-julia.log.gz) reproduce these failures
with the same four-million-step bound as the replay.

| Reader | First failure                                    | Steps per successful pass after the change |
| ------ | ------------------------------------------------ | -----------------------------------------: |
| C++    | Step limit, furthest call at byte 2,431 of 2,833 |                                  1,445,824 |
| C#     | Assignment to `partial` at line 54, column 41    |                                    819,291 |
| Julia  | Step limit despite reaching byte 2,435 of 2,435  |                                  1,067,104 |

The [first trace](data/2026-12-19/before-operators.jsonl.gz) attributed
708,368 steps to C++ assignments. Sharing the assignment operator rule
still exhausted the budget at byte 2,821. The real cost was a discriminator
inside the lexer. It tried the raw-string payload at each ordinary literal
when looking for a longer token. Make the payload an atomic rule, keeping
the inner token and delimiter check. Only the raw-string production now
requests it. All 13 raw-string cases kept their previous trees.

In C# the pinned grammar recognizes `partial`, `required` and `async`
as modifiers at the start of a statement. Allow their identifier readings at
lower dynamic precedence, with the original identifier token name. This keeps
the field in `partial class Program { int partial; }` distinct from the modifier.
[Upstream issue 276](https://github.com/tree-sitter/tree-sitter-c-sharp/issues/276#issuecomment-7193752609)
already records the tradeoff for async lambdas. The [released parser](data/2026-12-19/csharp-native.jsonl.gz)
also rejects assignment to a variable named `async`. The [Links check](data/2026-12-19/csharp-decision.jsonl.gz)
covers both kinds of use and rejects `static = 1;`. [Roslyn](data/2026-12-19/cs-oracle.jsonl.gz)
agreed with all 67 samples and accepted all 231 independent programs as syntax.

Julia tried hundreds of alternatives for a single operator. Group single
scalars into a character class within the token, leaving longer spellings
in the same choice. The [comparison](data/2026-12-19/operators.jsonl.gz)
includes 599 distinct operator spellings, each with and without a dot.
Across the three languages, 707 trees were identical and two previously
rejected C# samples passed. See the [final traces](data/2026-12-19/after-operators.jsonl.gz),
[tests](data/2026-12-19/after-13476.log.gz),
[47 imports](data/2026-12-19/report-operators.json.gz)
and [parity checks](data/2026-12-19/ops-sync.log.gz).

Rerunning the [84 affected comparisons](data/2026-12-19/28-final.jsonl.gz)
resolved the three rejections. The other 81 records matched exactly.
Together with the 1,064 unchanged comparisons, all 1,148 reconstructed
the original bytes and passed JavaScript ontology read-back. The separate
native checks remain necessary. The replay does not verify how each
grammar production maps to a semantic concept.

Use `pages` from the reproduction section. Save the baseline grammar
import at `792468a7` as `.cache/grammars-before` for the tree comparison.

```sh
node experiments/issue-57-session/replay-catalog.mjs .cache/grammars --steps=4000000 $pages
node experiments/issue-57-session/replay-catalog.mjs .cache/grammars --steps=4000000 --targets=cpp,csharp,julia $pages
for lang in cpp csharp julia; do
  node experiments/issue-57-session/trace-source-grammar.mjs .cache/grammars examples/rosetta/13476.json "$lang"
done
node experiments/issue-57-session/compare-operators.mjs .cache/grammars-before .cache/grammars
bash experiments/issue-57-session/csharp-scanner-oracle.sh
VERIFY_GRAMMAR_SOURCES=1 bun test js/tests/grammar-catalog.test.js -t 'C# raw|pinned C\+\+ raw|Julia comment'
```

[Run 50426316461](https://github.com/link-foundation/universal-translator/actions/runs/50426316461)
on the baseline passed all 3,587 Bun tests, including the package checks.
The [log](data/2026-12-19/pipeline-50426316461.log.gz) records cache
save and restore at lines 8010 and 8508, the live catalog HTTP 403 at
line 282 and the sole failing job at line 13241. Lines 243–244 put the
missing contract count at 1,562.

### Exact terminal output and digit streams

[Run 50428217377](https://github.com/link-foundation/universal-translator/actions/runs/50428217377)
checked `3cab03ed`. The [log](data/2026-12-19/pipeline-50428217377.log.gz)
records 231 fixtures and 1,562 missing contracts at lines 516–517.
The first documentation fetch failed at line 4704 and recovered by 4777. All 3,587 Bun tests passed at 12977–12979. The required inventory
failed at line 13289. The upstream membership request met a Cloudflare
challenge at line 555. A [fresh local request](data/2026-12-19/live-new.log.gz)
verified 1,793 members.

Two of the previously matching published examples now have independent
[terminal programs](../../../examples/rosetta/README.md#terminal-control).
Page 7349 distinguishes two canonically equivalent spellings and checks a
supplementary character. Page 6452 draws Go using leading spaces, hashes
and line endings. These inputs exposed two independent reader failures.

1. The [first translation](data/2026-12-19/terminal-audit-before.log.gz)
   of the independent Jasmin program printed backslash and n. The CIL
   reader rejected a quoted `ldstr`. Both [assemblers and runtimes](data/2026-12-19/escape-native.jsonl.gz)
   recognized LF, tab, CR, a quoted backslash and a quoted double quote.
   Decode them in one pass so a literal backslash followed by n stays
   literal. See the [failure](data/2026-12-19/escape-before.log.gz),
   [regression](data/2026-12-19/escape-after.log.gz) and [163 checks](data/2026-12-19/escape-full.log.gz).
2. The [first grammar replay](data/2026-12-19/terminal-replay-before.jsonl.gz)
   failed on R and PHP. A hash at the start of quoted content could
   consume the rest of the line as a comment. Give the text higher lexical
   precedence as the parser enters string content, before consuming
   extras. This applies to both R quote forms, PHP interpolation,
   backticks and heredoc content. The [R parser](data/2026-12-19/hash-r.jsonl.gz)
   and [PHP syntax check](data/2026-12-19/hash-php.jsonl.gz) agreed on
   their respective 91 and 97 examples. Neither evaluates these examples.
   See the [missing spans](data/2026-12-19/hash-before.log.gz) and
   [corrected checks](data/2026-12-19/hash-after.log.gz). Only the two
   rejected records changed in the [64 affected comparisons](data/2026-12-19/hash-replay.jsonl.gz).

The [next two tasks](../../../examples/rosetta/integer-search/README.md)
exercise multiword population counts and decimal division. The display
step [groups each list and prints the period](data/2026-12-19/expand-display.log.gz).
The tests verify all 148 digits of the repetend of 1/149 independently
using the quotient of 10¹⁴⁸ − 1 by 149. Both the reference and the
independent search stream digits until the remainder cycle repeats.

The [SQL translation](data/2026-12-19/expand-before.log.gz) rejected
the helper that prints digits and returns the period. Specialize that
helper at a variable declaration where the call is the entire initializer.
A containing loop or guard still controls argument evaluation and every
emitted row. Keep rejecting a call with output nested in a larger expression
because hoisting it may change evaluation order. See the [minimal failure](data/2026-12-19/print-before.log.gz),
[55 checks](data/2026-12-19/print-after.log.gz) and [five fixture tests](data/2026-12-19/expand-tests.log.gz).
The [four updated source modules](data/2026-12-19/escape-self.jsonl.gz)
[still fail](data/2026-12-19/expand-self.jsonl.gz) the self-translation
audit at the same reader stage.

For the [terminal](data/2026-12-19/terminal-check.jsonl.gz) and
[integer](data/2026-12-19/expand-check.jsonl.gz) cases, the JavaScript
engine passed all 123 textual profiles and both binary recoveries with
42 distinct output executions across the four cases. The native probes
cover twelve textual targets for [terminal output](data/2026-12-19/terminal-native.log.gz)
and [arithmetic](data/2026-12-19/expand-native.log.gz). The [47 conversions](data/2026-12-19/report-strings.json.gz)
produced 188 readings for these four cases. With the two corrections
above, the [second pair](data/2026-12-19/expand-replay.jsonl.gz) brings
the total to 164 successful byte reconstructions and JavaScript meaning
comparisons. The individual grammar productions still require semantic
verification.

```sh
node scripts/rosetta-catalog.mjs check
node experiments/issue-57-session/build-terminal-programs.mjs --check
node experiments/issue-57-session/build-integer-search.mjs --check 10001 13882
bun test js/tests/machine-dialects.test.js -t 'decodes line escapes'
bun test js/tests/rosetta-conformance.test.js -t 'ASCII lettering|supplementary character'
bun test js/tests/grammar-catalog.test.js -t 'PHP tags|R layout'
node experiments/issue-57-session/php-scanner-oracle.mjs
node experiments/issue-57-session/r-scanner-oracle.mjs
bun test js/tests/sqlite-flow.test.js -t 'direct SQLite helper'
bun test js/tests/rosetta-integer-search.test.js -t 'schedules|population counts|148-digit|page (10001|13882)$'
node scripts/import-grammar-catalog.mjs data/grammars/catalog.json .cache/grammars
node experiments/issue-57-session/replay-catalog.mjs .cache/grammars --steps=4000000 6452 7349 10001 13882
bun experiments/issue-57-session/audit-contracts.mjs - 6452 7349 10001 13882
for page in 6452 7349 10001 13882; do
  bun scripts/check-rosetta.mjs probe "$page" javascript,python,c,ruby,sql,wat,arm64,llvm,nasm,gas,cil,jvm
done
```

[Draft run 50429361219](https://github.com/link-foundation/universal-translator/actions/runs/50429361219)
checked `2961e716` before the two arithmetic cases. The
[log](data/2026-12-19/pipeline-50429361219.log.gz) shows 233 populated
and 1,560 missing contracts at lines 516–517, verified live membership
at line 555 and 3,591 passing Bun tests at lines 12948–12950. Only the
inventory failed at line 13260.

### Checking the status jobs and grammar budget

[Run 50430075689](https://github.com/link-foundation/universal-translator/actions/runs/50430075689)
at `9d1628d3` recorded 235 populated contracts, 1,558 absent, none
incomplete or stale, and 1,793 live members at
[lines 250–251 and 289](data/2026-12-19/pipeline-50430075689.log.gz).
Lines 13017–13019 show 3,596 Bun tests passed. Line 13330 names the
inventory as the only failing dependency. A separate
[workflow lint run](https://github.com/link-foundation/universal-translator/actions/runs/50430075711)
passed the lint jobs but timed out in its status job. At
[lines 1223–1225](data/2026-12-19/pipeline-50430075711.log.gz) the
checkout spent the rest of the five-minute job in a shallow fetch.

The terminal job needs the two shell scripts and the exact workflow under
test to classify cancellations. Fetch those three files in all five
workflows. Keep the Git metadata for checking merge parents and remote
heads. The [test failed before](data/2026-12-19/gate-before.log.gz)
and [passed afterward](data/2026-12-19/gate-after.log.gz) with the
existing time limit. Local ShellCheck was unavailable. The
[sparse checkout probes](data/2026-12-19/sparse-5.log.gz) accepted
success and rejected a cancellation at the current head in each checkout.
The error lines in those probes are expected.

Repeated binary alternatives evaluate the same operands for operators
of equal precedence. Adjacent contextual keywords also share a word
boundary. Factor those choices only where every other field matches,
including lexical wrapper, precedence, operand types and associativity.
Keep the original ordering of spellings such as `>>` and `>>>`.
Rust already grouped its binary operators. The word boundary change
applies to all six JavaScript, TypeScript and Rust grammars.

To compare, import the catalog at `9d1628d3` into a separate directory,
then import it at `3744eee6` into the normal grammar cache.

```sh
node experiments/issue-57-session/compare-contextual.mjs .cache/before .cache/grammars
bun test js/tests/grammar-catalog.test.js -t 'uses context-specific|binds Rust scanner|same raw delimiter'
node experiments/issue-57-session/trace-source-grammar.mjs .cache/grammars js/src/grammar/roundtrip.js
node experiments/issue-57-session/audit-self-translation.mjs 1/1 .cache/grammars
```

All [172 comparisons](data/2026-12-19/compare-ops.jsonl.gz) preserved
acceptance, rejections and complete trees. The [focused tests](data/2026-12-19/ops-tests.log.gz)
include word prefixes, shift and equality operators and the primitive
type distinction. The [trace](data/2026-12-19/ops-trace.jsonl.gz)
on `roundtrip.js` fell to 865,005 and 865,551 steps per pass.
[Across the repository](data/2026-12-19/self-next.jsonl.gz), 13 more
readings passed. Both grammar variants now read 76 JavaScript and
104 Rust modules. The 146 remaining JavaScript and 118 Rust modules
exhausted both step budgets. Every previous acceptance was preserved.

Only four pairs pass [semantic translation in both directions](self-translation.md#december-19-ordered-delimiter-scans).
The first semantic error often identified a punctuation mark with
several possible meanings. The JavaScript lexer also split a supplementary
character such as 💡 into two code units and reported just the first one.
See the [failure](data/2026-12-19/token-before.log.gz) and
[44 checks](data/2026-12-19/token-tests.log.gz). The lexer now reports
the scalar, as the Rust implementation already did. The audit uses
source ownership to record its exact UTF-8 byte interval only when the
error belongs to the original input. The replay lists the enclosing
productions in each successful grammar independently. A failed parse
receives no inferred production.

### Remaining work in this PR

1. Prioritize a complete reading of each module that fits the existing
   resource budget. Record the first unsupported construct and its source
   range. Resolve the meaning of module imports, exports and live bindings
   against the actual dependency graph. Verify assets, error handling,
   ownership and public types in both target runtimes. Reject an unresolved
   binding even when the concrete grammar reconstructs the source exactly.
2. Profile the readings that reach the step bound separately. Identify the
   repeated grammar choices, compare a minimized reproducer with the native
   parser and check that grammar substitutions preserve every source byte.
   Recheck whole modules after each change. Partial parses cannot satisfy
   the whole-module requirement.
3. For each remaining task, validate the revision and all input and output
   obligations, including exceptions, user interaction and external state.
   Group by the earliest failure in the table above. Validate each group
   against independent examples before running the production compilers.
4. Require the complete inventory, all native shards, both semantic
   directions, negative cases and the repository translation audit to pass
   before readiness. Recheck all review threads and the default branch
   before any release decision. A population count alone is insufficient.
