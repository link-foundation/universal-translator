# December 20 plan and evidence

[Issue 57](https://github.com/link-foundation/universal-translator/issues/57)
requires all tasks in all supported languages in [one PR](https://github.com/link-foundation/universal-translator/pull/58).
Keep the release gate red until both engines pass every required check.
There are no linked sub-issues. The [December 19 requirement map](december-19.md)
covers the first six requests. The [seventh request](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7879230367)
prioritizes Python, JavaScript, Rust and Go and asks for progress by language.

## Work plan

- [x] Read the issue and all discussions, compare the recovery patch,
      verify the base and identify failures by commit and log line.
- [x] Fix checkout credential detection and distinguish unavailable live
      verification from a broken permalink. Test actual failures and controls.
- [x] Quantify each language separately, including the four priority readers.
      Separate published source coverage, semantic readings, contract
      completeness and executed comparisons. Show gaps in the CLI and CI.
- [ ] Group the pinned task statements by behavior. Draft families in parallel
      with independent algorithms, test vectors and expected observations.
      Verify every task across all 123 textual profiles and both binary
      readers. Run both engines, recursive equivalence and native checks.
- [ ] Address shared parsing and generation failures first across the four
      languages, then verify every affected reader and writer. Keep the
      nested grammar conversions, substitutions, round trips, notices and
      upstream integration checks in scope. Verify whole modules and the
      entire repository through the meta language in both directions.
- [ ] Archive evidence, compare related implementations and upstream reports,
      reproduce unresolved failures and update this plan with verification.
      Check fresh CI, review findings, branch history and release metadata.

## Why change the order

The previous session added 32 contracts. At that rate the remaining
1,558 would take another 49 equally productive batches. A fixture count
alone cannot tell us whether the same language construct blocks hundreds
of published programs or just one. Sampling a convenient program for each
page can hide regressions in a second language. Track each language against
its own available source set and the entire catalog. Use the first failing
stage to select shared fixes. Keep the production comparison independent
of these diagnostics. Use hosted runners for compilers and full matrices.

## Timeline and acceptance evidence

The [issue](data/2026-12-20/issue.txt.gz) and [47 conversation entries](data/2026-12-20/conversation.jsonl.gz)
have a [chronological index](data/2026-12-20/discussion.tsv).
The [previous requirement map](december-19.md#what-changed-the-plan)
retains the original discussions and outstanding conditions. The additional
[worker session](data/2026-12-20/recent-sessions.json) records a digest,
timestamps and event counts. Its four error records alone do not establish
a cause of termination. No recovery files were missing. The same 14 paths
at recovery commit `74b41e20` already match `f8b3240c` byte for byte.

1. December 19, 07:33 UTC. [Workflow 50460370943](data/2026-12-20/checks-50460370943.log.gz)
   at `4a3e5621` showed 235 ready inputs and 1,558 missing at lines
   261–272. The two credential tests failed at lines 12189–12211 and
   the final job summarized the failures at line 13456. The text scanner
   missed checkout inputs inherited through anchored YAML mappings.
   [GitHub documents aliases](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations).
   The tests now parse YAML first and check every checkout in each job,
   including retries, missing keys and unsafe implicit defaults. Compare
   the [failure](data/2026-12-20/checkout-before.log.gz) and
   [27 passing checks](data/2026-12-20/checkout-after.log.gz).
2. The [link checker](data/2026-12-20/checks-50460370539.log.gz)
   reported 20 inaccessible revision URLs at lines 765–861. The API
   fallback also met a Cloudflare challenge. Lines 1139 onward show the
   aggregate failure. The [27 link tests](data/2026-12-20/links-full.log.gz)
   distinguish a specifically identified challenge from other HTTP errors,
   a wrong page ID or mixed failures. A challenged live check is reported
   on PRs. The default branch still requires live verification.
3. December 20, 02:46 UTC. The request to work in depth on four languages
   changed the unit of analysis. A reader can parse a module yet lack the
   semantics to translate it. A native executable can disagree with the
   interpreter. A fully populated file can fail every execution. Track each
   separately and preserve each nonzero exit.
4. At 03:03 UTC [PR run 50573573929](data/2026-12-20/pipeline-50573573929.log.gz)
   exercised `73f3f07c`. Lines 256 and 329 show 265 populated contracts
   and 1,528 absent. The runner saw a challenge at line 370. The separate
   [live check](data/2026-12-20/live.log.gz) verified membership in both
   categories, 1,364 tasks and 429 drafts. All 1,793 requested revisions
   were [retrieved with digests](data/2026-12-20/cache.log.gz). Bun had
   3,667 passes, two skips and zero failures. The release gate failed
   solely on inventory at line 13584. The [manual job](data/2026-12-20/manual-inventory-156050794220.log.gz)
   confirmed all twelve 265/265 directions at lines 334–345. This result
   concerns recursive read-back in the JavaScript engine only.

## Why direct translation found more defects

All twelve directions use a source in its own language. The first
[244-contract scan](data/2026-12-20/directions.log.gz) failed in nine
of 2,928 comparisons. Going through the JavaScript reference had hidden
the combination of a particular reader and a particular writer.

| Reproducer      | Root cause, repair and evidence                                                                                                                                                                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 564, 1181, 2331 | Six paths needed captured signed strides. Rust used literal unsigned bounds for its native iterator. Go had no lowering. Use lazy iterators with captured arguments, preserving early exits and rejecting a zero step. Keep the existing static Rust lowering. [Stepped range tests](data/2026-12-20/stepped-tests.log.gz)                           |
| 780             | An initial empty Python array inferred an integer parameter. Later decimal elements and the earlier calls disagreed. Promote the parameter and earlier array literals together unless its declaration fixes the type. The Rust vector problem survived semantic read-back until compilation. [Type regressions](data/2026-12-20/types-before.log.gz) |
| 5330, 8088      | Removing storage qualifiers first damaged the Rust lifetime in a static string borrow. Recognize it before qualifier removal. [46 passing type checks](data/2026-12-20/types-after.log.gz)                                                                                                                                                           |
| 2641            | An LLVM reader mistook every address beginning with `%stack.` for a temporary reload. Stores only recognized numbered slots. Share the precise spill pattern. [Failure](data/2026-12-20/llvm-before.log.gz), [six focused tests](data/2026-12-20/llvm-after.log.gz), [original LLVM run and lifted result](data/2026-12-20/llvm-2641.log.gz)         |

The [focused native replay](data/2026-12-20/direct-native.log.gz) checks
the nine regressions and the additional vector case. The next
[3,180 comparisons](data/2026-12-20/directions-now.log.gz) all passed.
The native verifier now checks the six directed pairs that previously
needed the JavaScript intermediary. Both native probe groups and the
release verifier use these checks. A [deliberately wrong observation](data/2026-12-20/native-before.log.gz)
initially escaped comparison. [The regression suite](data/2026-12-20/native-after.log.gz)
checks the exact affected direction.

## Published programs and reviewed contracts

[Reader measurements](data/2026-12-20/readers.md) cover all 8,665 blocks
for the four languages. The [Go pass](data/2026-12-20/readers-go.json)
adds 21 readings across 15 previously unread pages. Both lexers now
recognize [Go rune literals](https://go.dev/ref/spec#Rune_literals)
as scalar integers and strip carriage returns from raw strings.
[Before](data/2026-12-20/go-rune-before.log.gz) and
[after](data/2026-12-20/go-rune-after.log.gz) include malformed inputs.
[Python parallel assignment](data/2026-12-20/readers-python.json)
adds another 23 readings across 15 pages. It evaluates a list of expressions
before writing distinct plain names. Starred, nested and iterator unpacking
remain separate gaps.

The [bulk draft pass](data/2026-12-20/published-directions.jsonl.gz)
groups duplicate programs by language and exact published output, then
compares each program with translations into the other three languages.
The bounded interpreter can reject a program even when read-back succeeds.
It never runs downloaded code in a shell or compiler. Only a nonempty,
paired output with identical observations in all three targets enters
the review queue. A duplicated program cannot add a second language.
[Tests](data/2026-12-20/pubdir-tests.log.gz) cover a wrong paired answer,
a missing pairing and multiple candidates. Seven tasks reached this stage,
each in only one source language. Six already had contracts. Page 7361
requires a delta character in a variable name and documentation of identifier
rules. Observing the value 2 alone cannot prove that requirement.

| Independent source | Distinct programs within groups | Equivalent in Python | Equivalent in JavaScript | Equivalent in Rust | Equivalent in Go |
| ------------------ | ------------------------------: | -------------------: | -----------------------: | -----------------: | ---------------: |
| Python             |                            3097 |                    — |                      287 |                210 |              196 |
| JavaScript         |                            1980 |                  249 |                        — |                210 |              195 |
| Rust               |                            1480 |                   90 |                       93 |                  — |               91 |
| Go                 |                            2086 |                  138 |                      139 |                129 |                — |

These are source-block measurements during the bulk draft run. Repeated
blocks within an output group are counted once. The dated CI table instead
counts distinct page IDs for the earlier published audit. Neither dataset
replaces a verified contract. The original expectations may depend on
unrecorded input, a host library or an output-format convention.

## What the second batch exposed

At 03:26 UTC, `661352ac` had [304 populated contracts](data/2026-12-20/next-inventory.log.gz)
and 1,489 absent. There were no stale or structurally incomplete inputs.
The difference from the original 235 is 69 distinct page IDs. The additions
include 50 [integer tasks](../../../examples/rosetta/integer-search/README.md),
11 [Unicode scalar tasks](../../../examples/rosetta/integer-search/text-scalars.md)
and eight terminal cases. The new families share generators and native
test groups. Review the [geometry](data/2026-12-20/tests-geo.gz),
[array](data/2026-12-20/tests-arrays.gz) and [text](data/2026-12-20/text-tests.log.gz)
checks, including [URL decoding](data/2026-12-20/url-audit.log.gz).
The [registry test](data/2026-12-20/schedules.log.gz) checks that each
integer program occurs once. The [updated inventory](data/2026-12-20/parity2.log.gz)
has 4,496 parity entries and 33 known gaps. [206 focused checks](data/2026-12-20/parity2-tests.log.gz)
passed. The [hosted matrix](https://github.com/link-foundation/universal-translator/actions/runs/50575631704)
uses the same commit.

Some task statements ask for more than the displayed examples. Page
2820 checks the first 20 and the 1,691st Hamming numbers. The millionth
is conditional on support for arbitrary precision, available in some
individual languages. A common signed 32-bit search does not cover that
case. The polygon examples assume convex polygons and include touching
corners. The centroid fixtures test the five published data sets with
integer scaling. The reverse-text tests use Unicode scalars and leave
the optional combining-character extension open. Keep these limitations
visible when evaluating coverage.

### Why checking the emitted programs matters

1. Python can initialize a local inside one of several independent branches.
   A [native run](data/2026-12-20/native-three.log.gz) on page 2641 raised
   Rust E0425 and Go reported an undefined name, even after both read-backs
   passed. Neither compiler could see `packed` outside its block.
   [22 inputs](data/2026-12-20/shared.log.gz) showed the same scope pattern.
   For an integer that crosses a block boundary, emit a function-local empty
   vector. Store one element at the original assignment point. An unbound
   read fails the index check. Do not initialize a missing value to zero.
   This rule excludes loop bindings, captures, parameters and mixed types.
   Compare the [original](data/2026-12-20/shared-before.log.gz) and
   [corrected](data/2026-12-20/shared-after.log.gz) tests. The
   [14 native comparisons](data/2026-12-20/shared-native.log.gz) include
   pages 2641 and 13596, the latter with two locals.
2. A lexical JavaScript counter and another local shared a machine slot.
   The reader now distinguishes declaration from assignment and chooses
   a fresh name for a conflicting counter. Two [123-profile round trips](data/2026-12-20/lex-all.log.gz)
   passed. A [full directional scan](data/2026-12-20/final-directions.log.gz)
   then found four failures on the reverse path. The checker compared
   the source name with the fresh name introduced by the JavaScript reader.
   Resolve only the bound uses before comparison. The [negative control](data/2026-12-20/lex-final-after.log.gz)
   still rejects a changed output. Compare the [first failure](data/2026-12-20/lex-final-before.log.gz)
   and the [four successful replays](data/2026-12-20/lex-four.log.gz).

### Reader progress and work order

[Latest full trace summary](data/2026-12-20/readers-chars-final.json)

| Language   | Read blocks before | Read blocks after | All blocks | Pages with a reading | Pages available |
| ---------- | -----------------: | ----------------: | ---------: | -------------------: | --------------: |
| Python     |                512 |               535 |      3,099 |                  369 |           1,678 |
| JavaScript |                481 |               551 |      2,000 |                  349 |           1,094 |
| Rust       |                164 |               191 |      1,480 |                  165 |           1,221 |
| Go         |                284 |               305 |      2,086 |                  255 |           1,600 |

The additional eight Rust readings since the import pass cover five
new pages. The lexer validates Unicode scalar literals and the parser
keeps explicit numeric conversions. Lifetime parameters and casts on
nonliteral expressions in programs with character literals still need
attention. The overall reading count rose from 1,441 to 1,582.
The most frequent diagnostics include a word after a statement in Go
(593), Python (330) and Rust (264), and a brace in a JavaScript
expression (229). A diagnostic groups different constructs. Inspect a
sample in each group before assuming one grammar production can fix it.

Use this sequence for the next comparisons in this PR.

1. Reproduce the pinned inputs with `cache-pinned-revisions.mjs`.
   Inspect the task statement with `task-briefs.mjs PAGE`. For each
   candidate record external effects, mandatory outputs, optional
   extensions, numeric bounds, dependencies and applicable editions.
   Compare examples sharing a digest in `published-directions.mjs`.
   The strongest evidence is a paired output and three successful direct
   observations. Review all seven such tasks first.
2. For the 911 absent tasks whose strongest dated result was a translation
   failure, trace the first unsupported production using
   `published-readers.mjs --trace`. Separate prompt transcripts from Python
   code, declaration lists from Go tuple returns, JavaScript object syntax
   from statement blocks, and Rust attributes from ordinary expressions.
   Require a rejecting input as well as an accepted one in each reader.
   Compare the full trace by page, revision and ordinal to detect losses.
3. For the 389 failed observations, distinguish unsupported operations in
   the bounded interpreter from missing inputs and real native effects.
   Give input and output files independent byte oracles, fix clock and
   random inputs when the task allows it, and check diagnostic streams
   separately. Desktop, external services and physical devices still need
   observation mechanisms. A generated transcript cannot verify them.
4. Of the other 189, 122 lack a matching published output, 35 failed
   equivalence, 12 disagree on output, nine lack recognized examples,
   four exceeded the earlier size bound, three matched, two differ by one
   newline and two have an unpaired possible match. For each disagreement
   preserve the first differing statement or byte. Review edition and
   input assumptions before accepting a new oracle. For missing programs
   write the independent source and reference separately.
5. Check twelve direct translations for each reviewed input. Compare
   original and generated programs natively against the same expectations
   using both engines. Expand by common operation across the other profiles,
   checking collisions, mutation, errors, byte widths and output formatting
   on each new target. For each binary input verify original execution,
   decode, compare the recovered ontology and execute the generated code.
   Keep the all-task gate and the native verifier mandatory. The restricted
   cryptanalysis task recorded in [the earlier inventory](december-19.md)
   remains uncovered.
6. Re-run the [repository audit](data/2026-12-20/self-audit.jsonl.gz)
   after each change to module semantics. It surveyed 457 inputs. Five
   JavaScript and four Rust modules passed. 217 JavaScript and 218 Rust
   inputs stopped at source reading, plus 13 TypeScript declarations.
   The obligations overlap. For example, 206 inputs mention dynamic
   properties and 181 mention binding patterns. Check imported names and
   re-exports before introducing object fields and destructuring, then
   compare calls, mutable module state and failure behavior. Preserve
   nested Links through both directions and compare actual module behavior.
   Concrete grammar import alone cannot satisfy this check.
7. Recheck all 47 imported grammars against pinned originals, including the
   528 previously bounded parser readings. Compare scanner spans and
   substitutions before checking semantic lowering. The upstream
   [meta-language translation issue](https://github.com/link-foundation/meta-language/issues/227)
   tracks related work. Reproduce any dependency-specific defect with a
   minimal standalone case and check existing reports before filing another.
   Keep notices for imported material and the Unlicense for original work.

These counts describe different populations and dates. The December 18
diagnoses rank the best evidence for each still-absent page. The December
20 trace counts every published block in four languages. The inventory
counts pinned inputs and the native jobs count successful executions.

## Checking the second batch

At 03:27 UTC, `661352ac` reached 304 contracts. The
[PR pipeline](data/2026-12-20/pipeline-50575639060.log.gz) reported 1,489
absent inputs at lines 535–536. All 3,648 direct JavaScript-engine checks
passed in the [inventory log](data/2026-12-20/inventory-156057282171.log.gz).
The [hosted Rust suite](data/2026-12-20/rust-156059411821.log.gz) passed.
Line 791 verifies the parity inventory and lines 12116–12124 cover Go
runes. Rust retained the full single-declaration range at line 12274.

The Bun suite found one regression at line 10415. Extracting a helper for
comma-separated declarations also recorded the inner variable span for
a single declaration. The concrete parser kept the first span for the
returned object. Its parent could no longer include the keyword or the
semicolon. Compare the [failure](data/2026-12-20/same-line.log.gz) with
[nine passing region tests](data/2026-12-20/same-line-after.log.gz).
Single declarations now own the statement. In both readers a list gives
each variable and its initializer a separate span.

The first [priority job](data/2026-12-20/manual-priority-156054495882.log.gz)
at `73f3f07c` ran out of time at lines 2126–2129. It ran a separate
Rust CLI pass for every combination before the native probes started.
Meanwhile [the vector job](data/2026-12-20/manual-vectors-156054495927.log.gz)
verified six pages including native execution in three minutes, line 2146.
Count all twelve directions per engine during the native checks themselves.
Keep the JavaScript inventory scan independent. Divide the remaining pages
across three jobs using the existing time limits. The
[115 focused checks](data/2026-12-20/direction-groups.log.gz) cover pair
accounting and sharding. Confirm the elapsed time in hosted runs.

## Six additional four-language cases

- Page 7361 was the uncovered exact pair in the published comparison.
  Its capital delta lost its case. Page 6667 exposed collisions among three
  names with the same spelling after case folding. Preserve distinct source
  spellings during word normalization. Compare the [six failures](data/2026-12-20/identifiers-before.log.gz)
  with [19 passes](data/2026-12-20/identifiers-after.log.gz).
- Page 10805 uses an array of fruit names. The writer inferred integer
  elements. Track text through initialization, reads and replacement.
  The Rust writer owns the elements and copies a read that must survive a
  write. See [the failing assertion](data/2026-12-20/elements-before.log.gz),
  [17 passing tests](data/2026-12-20/elements-after.log.gz) and
  [the generated native programs](data/2026-12-20/indextext-native.log.gz).
- Pages 552, 1180 and 1595 check a two-argument function, the position
  of the last separator in a loop and the original and concatenated strings.
  Replay all six with the following command.

```sh
ROSETTA_VERBOSE=1 bun experiments/issue-57-session/priority-probes.mjs - 552 1180 1595 10805 6667 7361
```

[All 102 native checks](data/2026-12-20/priority6.log.gz) passed with the
JavaScript engine, including 72 direct translations. Use the Rust CLI
path in place of the dash for both engines. The
[inventory](data/2026-12-20/third-inventory.log.gz) counts 310 sources
in each priority language and 304 in every other profile. Six contracts
remain incomplete and 1,483 are absent. The
[147 focused tests](data/2026-12-20/parity3-tests.log.gz) exercised the
revised readers, type inference, inventory and progress checks.

## Third hosted run and terminal timing

The [PR run at fa399387](data/2026-12-20/pipeline-50577587367.log.gz)
verified all 310 available programs per direction at lines 477–488.
The 3,768 Bun tests passed at lines 13622–13624. The remaining failure
was the incomplete inventory at line 13939. In the corresponding
[Rust run](data/2026-12-20/rust-156065624996.log.gz), lines 11153–11168
show Clippy rejecting an array type check. The suggested simplification
drops the selection inside the pattern. It would return the plain text
tag for a scalar where the emitter expects an array. The
[standalone reproduction](../../../experiments/issue-57-session/clippy-at-pattern.rs)
checks both accepted tags, a scalar and the missing case. The
[diagnostic](data/2026-12-20/clippy-before.log.gz) and
[comparison](data/2026-12-20/clippy-results.log.gz) support the explicit
filter. The upstream report is [rust-clippy #18267](https://github.com/rust-lang/rust-clippy/issues/18267).

The earlier [terminal job](data/2026-12-20/manual-terminal-156054496271.log.gz)
spent 244–247 seconds per page and reached its 1,200 second limit after
four of six pages at lines 380–387. A [second job](data/2026-12-20/manual-colour-156054496160.log.gz)
finished five pages in 921 seconds at lines 382–389. Each page had 123
forward translations, 123 reverse translations and 122 independent inputs.
Every Rust text translation started a fresh process. Move the commands
into bounded batches of 16 per process. That requires at most 24 text
processes per page. Reuse an identical translation only when all three
of source bytes, input language and output language match. Continue to
observe each independent and round-trip result and check binary sources
separately. Keep the existing time budget. Verify elapsed time on the
hosted runners.

The [initial CLI test](data/2026-12-20/batch-before.log.gz) and
[passing tests](data/2026-12-20/batch-after.log.gz) exercise a malformed
program between valid inputs. The [group tests](data/2026-12-20/batch-groups.log.gz)
cover result count, invalid envelopes, per-direction errors and chunk sizes.
To check each implementation with the same task, pass the built Rust
translator to the following command.

```sh
ROSETTA_TIMINGS=1 bun experiments/issue-57-session/audit-contracts.mjs target/debug/universal-translator 5908
```

## From native function failures to reusable readers

[Quickselect](../../../examples/rosetta/integer-search/quickselect.mjs)
checks every rank with two partition methods. The [source audit](data/2026-12-20/select-audit.log.gz)
covers the 123 textual profiles and both binary decoders in the JavaScript
engine. The [native probe](data/2026-12-20/select-native.log.gz) includes
both binary inputs and a subset of the native toolchains.

The [nine new four-language functions](../../../examples/rosetta/README.md#four-language-functions)
exposed two independent bugs.

- Go trial division used the loop counter inside its upper bound. Capturing
  the bound before the loop referenced the counter before it existed, as
  shown by the [Python and Rust failures](data/2026-12-20/functions2.log.gz)
  at lines 123 and 143. Keep a test at every iteration if a bound reads
  the counter or a value changed in the loop. Compare the
  [failing assertion](data/2026-12-20/dynamic-before.log.gz) with the
  [passing tests](data/2026-12-20/dynamic-after.log.gz).
- The maximum triangle path updates a vector argument. The
  [native errors](data/2026-12-20/seq-before.log.gz) include Rust E0596 at
  line 11 and an unreadable mutable parameter at line 29. Read the
  parameter and determine which bindings need mutability from assignments
  and indexed writes. These fixtures pass a fresh vector on every call.
  Caller-visible mutations through aliases still require distinct tests.

After those changes [153 native checks](data/2026-12-20/priority9.log.gz)
passed for all nine functions in the JavaScript engine. The
[direct comparison](data/2026-12-20/directions5.log.gz) covered 320 tasks
in each of twelve directions. The [focused suite](data/2026-12-20/parity5-tests.log.gz)
passed 222 tests. The [complete inventory](data/2026-12-20/fifth-inventory.log.gz)
still fails with 305 populated contracts, 15 incomplete ones and 1,473
absent. Page 7215 requires cryptanalysis and remains blocked. It stays
in the denominator and fails inventory just like any other missing task.

## Fourth hosted run and the next 18 programs

At `63d77c50` the [pull request checks](data/2026-12-20/pipeline-50579478794.log.gz)
reported 305 populated contracts at line 281, a missing expected exception
at line 9379, 3,775 passing tests at line 13649 and the two failed checks
at line 13963. The [manual Rust run](data/2026-12-20/manual-156070237297.log.gz)
at lines 12456–12460 and [Bun](data/2026-12-20/manual-156070237300.log.gz)
at line 681 both identify the same case. The nested loop changes its
own upper bound. The re-evaluated condition can now terminate safely,
so the old test for refusal failed. Compare the [SQL](data/2026-12-20/sqlite-moving.sql.gz)
with [SQLite output](data/2026-12-20/sqlite-moving.stdout.gz).
The loop prints 0, 1, 0, 1, 0. Capturing the initial limit instead
would add a 2 before the last zero. Test this result and continue
rejecting the opposite update that prevents termination. The
[focused tests](data/2026-12-20/sqlite-moving-after.log.gz) passed.
The [manual inventory](data/2026-12-20/manual-156069184395.log.gz)
at lines 258–264 and 457 still fails on missing coverage.

Two earlier hosted jobs also finished. The [first manual run](data/2026-12-20/manual-50573570372.log.gz)
exceeded the CLI limit in the [cursor check](data/2026-12-20/manual-156054496181.log.gz)
on line 396 after five pages, the same repeated process cost as the
terminal check. The archived job logs come from the workflow ZIP because
the CLI exceeded its per-run request limit. The [third manual run](data/2026-12-20/pipeline-50577581522.log.gz)
includes the Clippy failure discussed above.

### Separate parsing, translation and execution

A [reader comparison](data/2026-12-20/return-diff.log.gz) found that
lowering a Python conditional return into two lazy branches accepted 19
more examples on 17 pages. Comparing the complete trace to the earlier
character-literal snapshot also exposed two intervening losses in JavaScript,
on pages 1185 and 13666. A function-scoped counter uses a while loop and
`continue` used to bypass its update. The reader refused the transfer.
Reuse the existing update insertion for the current loop, leaving nested
loops alone. Keep the refusal when an intervening construct could change
the order of effects. The [original failure](data/2026-12-20/restart-before.log.gz)
and [regression](data/2026-12-20/restart-after.log.gz) use a bounded case.
The [new scan](data/2026-12-20/readers6.json.gz) covers 8,665 blocks.
[Comparing keys](data/2026-12-20/readers6-diff.log.gz) gives Python 554,
JavaScript 552, Go 305 and Rust 194 successful readings, 23 gains with
zero losses from the previous character-literal snapshot. This scan does
not execute wiki code.

The [new integer families](data/2026-12-20/bulk-audit6.log.gz) exercise
non-continuous subsequences, a four-bit adder, set and range consolidation,
negative bases, the Cantor set and the last list item. The other four
contracts cover [look-and-say and Zeckendorf](data/2026-12-20/say-audit.log.gz),
[coin counts](data/2026-12-20/change-audit.log.gz) and
[patience sorting](data/2026-12-20/patience-audit.log.gz). The six-coin
extension uses separate high and low words to represent 13398445413854501
exactly. Compare [the old SQLite rejection](data/2026-12-20/patience-audit-before.log.gz)
with [21 native checks](data/2026-12-20/patience-native-9698.log.gz).
The ordered search needs more than sixteen integer bindings. Share the
limit of 32 between the writer and reader in both engines, test 32 and
33 columns and keep depth, transition and row limits unchanged.

The [first Stern–Brocot run](data/2026-12-20/stern.log.gz) failed four
checks. Go must rebind the destination of append. Rust needs parentheses
around the cast before a less-than comparison. Further testing exposed a
[captured length](data/2026-12-20/slice-loop-before.log.gz) that skipped an
appended item. Keep the original condition when the array grows or a
limit read through an index changes. The [second run](data/2026-12-20/stern-after.log.gz)
passed all 17 checks. The [string helper failure](data/2026-12-20/priority-strings-5982-before.log.gz)
was a provisional integer type surviving later calls with text. Propagate
the wrapper argument types and the expected element type of an empty list.
This removes the need to manufacture an empty array through a text helper.
Compare Go's [three errors](data/2026-12-20/empty-before.log.gz) with
[the rerun](data/2026-12-20/empty-after.log.gz).

All seven new four-language contracts passed [119 native checks](data/2026-12-20/priority7.log.gz)
through the JavaScript engine. The [direction scan](data/2026-12-20/directions6.log.gz)
covered 338 programs in each of twelve directions. The [focused checks](data/2026-12-20/parity6c-tests.log.gz)
passed 192 tests. The [inventory](data/2026-12-20/sixth-inventory.log.gz)
still reports 316 populated tasks, 22 partial and 1,455 absent. The
[reproduction commands](../../../examples/rosetta/README.md#four-language-functions)
distinguish four-language-only probes from the all-profile gate. Rust
execution, remaining native profiles and recursive self-translation
still require independent evidence.

## Fifth hosted run and the next 32 programs

The [complete fourth log](data/2026-12-20/pipeline-50579472282.log.gz)
confirms the two obsolete SQLite assertions at lines 27617 and 28371.
At `cf26b21e` the [Rust suite](data/2026-12-20/manual-156077883465.log.gz)
passed. The [PR pipeline](data/2026-12-20/pipeline-50581494709.log.gz)
reports 3,797 Bun passes, two skips and zero failures at lines 13692–13695.
The aggregate step logged the inventory failure at 14008 and GitHub
recorded the superseded run as cancelled. The older checks at `661352ac`
also exhausted the 1,200-second budget for [colour](data/2026-12-20/manual-colour-156063144946.log.gz)
and [cursor motion](data/2026-12-20/manual-156063144937.log.gz) at lines
387 and 406 respectively. These runs precede the checked batches. Compare
the number of completed pages and elapsed time on the same inputs before
changing either budget.

The [fifth link check](data/2026-12-20/checks-50581494634.log.gz) returned
403 for 31 URLs at lines 566–596. Lines 678–679 accounted for just 20
permalinks. The remaining 11 point to the same pinned revisions using
`/w/index.php?oldid=`. Keep every URL for a revision and require the API
to match both page and revision. Parsing the individual report lines
also keeps a [second bare failure](data/2026-12-20/bare404-before.log.gz)
from disappearing into the preceding diagnostic. Compare the
[initial tests](data/2026-12-20/oldid-before.log.gz) with the
[45 passes](data/2026-12-20/oldid-final.log.gz). A [live replay](data/2026-12-20/oldid-replay.log.gz)
verified all 31 URLs. No challenge exception was needed in that replay.

At `c12b05b5` the [published reader scan](data/2026-12-20/ternary.json.gz)
reached 1,670 of 8,665 blocks. The [per-block trace](data/2026-12-20/ternary.log.gz)
and [delta](data/2026-12-20/ternary-diff.log.gz) show 48 more JavaScript
and 17 more Go blocks, with no lost readings. The totals are 600 JavaScript
blocks on 362 pages, 322 Go on 266, 554 Python on 379 and 194 Rust on 167.
These are syntax and translation inputs. They do not prove execution.

- [Go list assignment tests](data/2026-12-20/next-reader-tests.log.gz)
  require all right sides to be captured before any writes. Accept fresh
  short declarations separately. Mixed declarations, repeated targets
  and implicit multi-result calls still need lexical binding and arity analysis.
- [Conditional return failures](data/2026-12-20/ternary-before.log.gz)
  included JavaScript and TypeScript arrow expressions. Build nested lazy
  branches in both readers, retain the depth guard and execute only the
  chosen arm. The [focused tests](data/2026-12-20/ternary-extended.log.gz)
  and [native probes](data/2026-12-20/ternary-native.log.gz) exercise these paths.
- Page 13607 exposed an unconditional loop whose only exit returns a value.
  Both compilers [rejected](data/2026-12-20/next-infinite-before.log.gz)
  the emitted conditional form. Use Go `for` and Rust `loop` for the
  literal true case. The [countdown](data/2026-12-20/next-infinite-after.log.gz)
  now prints zero in both languages.
- The [self-translation audit](data/2026-12-20/self-audit7.jsonl.gz)
  round-trips six JavaScript and five Rust modules. The other 446 inputs
  still need work, including 13 declaration files. For text constants,
  preserve documentation, binding and exact contents through nested Links.
  The [original failures](data/2026-12-20/module-text-before.log.gz),
  [regressions](data/2026-12-20/module-text-after.log.gz) and
  [native checks](data/2026-12-20/module-text-native.log.gz) cover the
  complete vocabulary and Objpak helpers, delimiter collisions, added
  effects and invalid Unicode.

The [new integer tasks](../../../examples/rosetta/integer-search/README.md)
cover finite searches, graphs, collections and exact arithmetic.
The [first fourteen](data/2026-12-20/bulk-audit7.log.gz) and
[remaining three](data/2026-12-20/bulk-audit7b.log.gz) passed JavaScript
engine round trips for 123 source profiles, independent translations and
two binary inputs. They require separate native evidence. The
[15 four-language tasks](data/2026-12-20/priority15.log.gz) passed 255
native checks through the JavaScript engine. Reproduce the separate
[14,641-pair oracle checks](data/2026-12-20/next-priority-exhaustive.log.gz)
with `node experiments/issue-57-session/priority-exhaustive.mjs`.
[Python agreed](data/2026-12-20/next-priority-python-exhaustive.log.gz)
on ten algorithms. The [577 focused checks](data/2026-12-20/parity7-tests.log.gz)
and [4,440 direct comparisons](data/2026-12-20/directions7.log.gz) pass.
The [strict inventory](data/2026-12-20/seventh-inventory.log.gz) still
fails with 333 populated, 37 incomplete and 1,423 absent tasks.

## Sixth hosted run and 42 more programs

[PR run 50583125542](data/2026-12-20/pipeline-50583125542.log.gz)
at `c12b05b5` recorded 3,834 Bun passes, two skips and no failures
at lines 13810–13812. Only the required inventory failed at line 14126.
[Link verification](data/2026-12-20/checks-50583125460.log.gz) passed.
The corresponding [Rust job](data/2026-12-20/manual-156082135553.log.gz)
finished in 291 seconds at line 12536. The [inventory job](data/2026-12-20/inventory-156080474803.log.gz)
used 94 of 150 seconds on 370 programs at lines 492–507. Four hosted
workers now split those comparisons by source. If a worker fails, the
other results are still collected and the overall step fails. The
[partition tests](data/2026-12-20/direction-split-tests.log.gz) cover
every direction and three simultaneous failures.

The [complete second manual run](data/2026-12-20/manual-50575631704.log.gz)
finished at 05:07 UTC. Lines 10047, 10452, 20556 and 107362 show the four
timeouts before batching and splitting. Line 111427 shows the statement
mapping regression before the span fix. In the fifth run the batched
[cursor](data/2026-12-20/manual-156080437891.log.gz) and
[terminal](data/2026-12-20/manual-156080437905.log.gz) probes took
108 and 129 seconds respectively under the same 1,200-second budget.

Two other checks in that run caught problems hidden by aggregate progress.

- [Page 8088](data/2026-12-20/manual-priority-156080437564.log.gz)
  failed in both engines at lines 2135–2165. Python tests a remainder
  for nonzero. Read-back accepted the bare number in Go and Rust,
  whose compilers require a boolean. Reproduce at `c12b05b5` with
  `bun scripts/check-rosetta.mjs probe-priority target/debug/universal-translator 1/3`.
  Alternatively run `bun experiments/issue-57-session/direct-native.mjs`
  with the new Python inputs. Reuse the Objective-C numeric test after
  inference for Python, JavaScript and TypeScript integers. Limit the
  rewrite to truth tests, including operands of logical expressions in
  conditions. The [regression](data/2026-12-20/truth-before.log.gz)
  now [passes](data/2026-12-20/truth-after.log.gz) and
  [16 native comparisons](data/2026-12-20/truth-native.log.gz) agree.
- The [loop probe](data/2026-12-20/manual-loop-156080437819.log.gz)
  still expected rejection of a modified counter at line 2167. The
  reader now emits a while loop and increments the variable before
  continuing. The [WebAssembly experiment](data/2026-12-20/loop-mutation.log.gz)
  prints 0, 3 and 6 after both updates. Check those values directly and
  retain a separate rejection for nonliteral counted-loop restarts.

### New reader and translation evidence

- Compared with the [last reader scan](data/2026-12-20/round8-reader-diff.log.gz),
  sole generator arguments add 34 Python blocks and absolute dotted imports
  add 11. The [new results](data/2026-12-20/round8-reader-final.json.gz)
  have 599 Python, 600 JavaScript, 322 Go and 194 Rust readings out of 8,665
  published examples. Import metadata alone does not resolve dependencies.
- Incrementing a numerical string exposed [quoted arguments inside
  f-strings](data/2026-12-20/fstring-emit-before.log.gz). Use concatenation
  when a nested literal would break the emitted syntax. Both readers now
  skip quoted braces and escapes when finding the closing delimiter.
  Check the [original delimiter failure](data/2026-12-20/interpolation-before.log.gz),
  [300 passing tests](data/2026-12-20/interpolation-extended.log.gz) and
  [native output](data/2026-12-20/fstring-424-after.log.gz).
- The [closed-module audit](data/2026-12-20/self-audit8.jsonl.gz)
  round-trips seven JavaScript and five Rust inputs out of 457. The
  [Rust executable](data/2026-12-20/table-native.log.gz) now checks the
  ontology table contents and mutations. The rule only recognizes ordered
  tables with literal text entries. Dynamic objects, effectful initializers
  and computed keys still require further semantics.
- [17 additional integer tasks](../../../examples/rosetta/integer-search/README.md)
  passed the JavaScript engine audits across all 123 textual profiles and
  two binary formats in [three](data/2026-12-20/round8-audit1.log.gz)
  [separate](data/2026-12-20/round8-audit2.log.gz)
  [groups](data/2026-12-20/round8-audit3.log.gz). The [25 new text tasks](data/2026-12-20/round8-priority-summary.log.gz)
  passed 425 native checks with the JavaScript engine. The
  [additional tests](data/2026-12-20/round8-priority-supplement.log.gz)
  include every canonical Roman numeral from 1 through 3,999.
  [673 focused checks](data/2026-12-20/parity8-tests.log.gz) and
  [4,944 direct comparisons](data/2026-12-20/directions8.log.gz) pass.
  The [required inventory](data/2026-12-20/eighth-inventory.log.gz)
  still reports 350 populated, 62 incomplete and 1,381 absent contracts.
  Native conformance for both engines and every profile remains unverified.

## Seventh hosted run and 450 priority inputs

The [complete fifth run](data/2026-12-20/manual-50581486899.log.gz)
finished at 05:34 UTC. Lines 43046–43063 and 99061 identify the two
failures outside the inventory. The sixth run reproduced both the
[obsolete exception](data/2026-12-20/manual-loop-156084720024.log.gz)
at line 2151 and [integer truth tests](data/2026-12-20/manual-priority-156084719987.log.gz)
at lines 2145–2175. The seventh revision includes both corrections.
Its [link checks](data/2026-12-20/checks-50584966724.log.gz) passed.
The [inventory](data/2026-12-20/inventory-156086109445.log.gz)
at lines 260 and 460 failed with 350 populated inputs. Lines 474–491
report all 412 inputs passing each of the 12 direct comparisons in
39 seconds with the four independent workers.

The [seventh PR run](data/2026-12-20/pipeline-50584966783.log.gz)
at lines 11011–11018 and 13948 had one failure among 3,864 executed
tests. The same failure occurred in the manually dispatched
[Bun job](data/2026-12-20/manual-bun-156087322831.log.gz) at lines
1134–1141 and [Rust job](data/2026-12-20/manual-rust-156087322867.log.gz)
at lines 12530–12567. To reproduce at `eb593e72`, run
`bun test js/tests/text-repetition.test.js`. An untyped parameter
passed through a wrapper was provisionally an integer. When the caller
supplied a boolean, inference retained the integer and the numeric test
rewrite changed a name to a binary comparison. The [smaller reproducer](data/2026-12-20/bool-wrapper-before.log.gz)
isolates inference from string repetition. Let a known boolean
replace the provisional type before normalizing the condition.
Both the [original case](data/2026-12-20/bool-before.log.gz) and wrapper
[pass locally in JavaScript](data/2026-12-20/bool-after.log.gz).

### Further inputs and failure isolation

- The [reader comparison](data/2026-12-20/round9-reader-diff.log.gz)
  shows ten more Go and five more Rust examples from scalar constant
  declarations. No earlier successes disappeared. The [complete scan](data/2026-12-20/round9-reader-final.json.gz)
  now reads 332 Go, 199 Rust, 599 Python and 600 JavaScript blocks,
  or 1,730 of 8,665. These counts measure reading alone.
- Ordered template tables now preserve insertion order in a Rust vector
  behind a lock. Reject substitutions, duplicate fields and prototype
  keys. [Round trips](data/2026-12-20/template-after.log.gz) and the
  [compiled program](data/2026-12-20/template-native.log.gz) check the
  runtime text. The [module audit](data/2026-12-20/self-audit9.jsonl.gz)
  reconstructs eight JavaScript and five Rust modules. Reading 214
  JavaScript files, 217 Rust files and 13 declarations remains unresolved.
- Page 5321 [shadowed Python’s range](data/2026-12-20/round9-priority-red-5321.log.gz).
  Reserve the suffix family to distinguish the built-in and the Go keyword
  from user names. Page 377 [allocated integers for text](data/2026-12-20/round9-priority-red-377.log.gz).
  Infer the element from the fill value and retain Go zero values and
  Rust ownership. Reproduce with `bun experiments/issue-57-session/priority-probes.mjs - 5321 377`.
  [Identifier](data/2026-12-20/range-after.log.gz) and
  [array tests](data/2026-12-20/dynamic-text-after.log.gz) cover each
  regression. Report one source reproduction test per task to isolate
  [timeouts](data/2026-12-20/dynamic-text-suite.log.gz) while keeping
  the same time limit. The [split suite](data/2026-12-20/dynamic-text-suite2.log.gz)
  passes.
- [Twenty numerical programs](../../../examples/rosetta/integer-search/README.md)
  passed the JavaScript engine audits across all textual and binary targets
  in [two](data/2026-12-20/round9-audit1.log.gz)
  [groups](data/2026-12-20/round9-audit2.log.gz).
  [Eighteen four-language programs](data/2026-12-20/round9-priority-summary.log.gz)
  passed all 306 native probes through the JavaScript engine.
  Extension matching uses ASCII case folding and literal multipart suffixes.
  [981 focused tests](data/2026-12-20/parity9-tests.log.gz) and
  [5,400 direct comparisons](data/2026-12-20/directions9.log.gz) pass.
  The [inventory](data/2026-12-20/ninth-inventory.log.gz) still fails
  with 370 populated, 80 incomplete and 1,343 absent contracts.

## Eighth hosted run and 477 priority inputs

### Which checks can contradict the input count

The [sixth manual run](data/2026-12-20/manual-50583118556.log.gz)
finished at 05:47 UTC. The priority job reproduced the
[integer condition](data/2026-12-20/manual-priority-156084719987.log.gz)
at lines 2143–2175 on page 8088. The [loop job](data/2026-12-20/manual-loop-156084720024.log.gz)
reported the obsolete assertion at lines 2155–2166. Those fixes were
already in the branch. A third failure explains why a successful
translation back to JavaScript cannot establish correctness in C.

1. In [the recurrence job](data/2026-12-20/manual-recurrences-156084720030.log.gz)
   lines 2146–2166, both engines printed −2,146,782,659 for the high
   word of a win count instead of 700,989. The other seven words matched.
   The independent C program gave the right result.
2. Run `bun experiments/issue-57-session/check-c-arithmetic.mjs 10496`
   against the fixture at `2b158d0c`. The [sanitizer](data/2026-12-20/dice-sanitize-before.log.gz)
   stops on 62,891,499 times 40 in a binomial numerator. Although nine
   four-sided dice can score at most 36, the first game evaluated terms
   up to the second game's maximum of 50. Cancellation hid overflow
   in JavaScript. No change to the expected counts was necessary.
3. Skip impossible point totals before constructing the coefficients.
   The recurrence job now runs this [sanitizer check](data/2026-12-20/dice-sanitize-after.log.gz)
   on both C programs. The [target audit](data/2026-12-20/dice-audit.log.gz)
   and [native probe](data/2026-12-20/dice-native.log.gz) also pass.
   Use bounded target arithmetic checks on intermediates when adding
   further combinatorial programs.

The [seventh manual run](data/2026-12-20/manual-50584976592.log.gz)
recorded the boolean count failures at lines 16491 and 32932.
At `2b158d0c` the [eighth automated run](data/2026-12-20/pipeline-50586947845.log.gz)
reports 3,974 passing Bun tests, two skips and zero failures at lines
13993–13996. Only inventory failed at line 14310. Both [Rust](https://github.com/link-foundation/universal-translator/actions/runs/50586942235/job/156093264062)
and [Bun](https://github.com/link-foundation/universal-translator/actions/runs/50586942235/job/156093264097)
passed on the manual run. All three [link jobs](data/2026-12-20/checks-50586947767.log.gz)
passed. The [PR inventory](data/2026-12-20/inventory-156092204548.log.gz)
at lines 263–264 and 477–494 and the [manual job](data/2026-12-20/inventory-156092190147.log.gz)
at lines 251–252 and 465–482 show 370 populated inputs, 80 incomplete
and 1,343 missing. All 450 inputs passed in each direct direction.
The eighth run predates the dice correction.

### What changed the drafting plan

Run `node --max-old-space-size=120 experiments/issue-57-session/published-readers.mjs --queue --trace`
after populating the pinned revision cache. Redirect standard output and
standard error to separate files. The [queue](data/2026-12-20/queue10.jsonl.gz)
records one row per revision with four reader counts, error categories,
observed agreement and input status. The [trace](data/2026-12-20/round10-reader-final.log.gz)
matches the separate reader scan byte for byte. [Tests](data/2026-12-20/queue-tests.log.gz)
exclude examples and comments when extracting header metadata and
distinguish missing, stale and incomplete inputs.

- Of 1,316 missing inputs, 684 have explicit topic labels. The remaining
  632 need statement review even to group them by behavior. Topics overlap.
  Group related tasks first, then split by observable behavior and by the
  first reader failure. Never infer a task contract from a topic.
- Only three missing pages have identical labeled output adjacent to
  readable programs in at least two priority languages. Different
  examples often use different data. An exact match helps rank a page
  for inspection but cannot establish agreement on other inputs. Requiring
  matches to draft any program would exclude 1,313 missing pages.
- Python enumeration adds three readable blocks, bounded JavaScript
  index spreads add four and [no prior reading was lost](data/2026-12-20/round10-reader-diff.log.gz).
  The [scan](data/2026-12-20/round10-reader-final.json.gz) now reads 602 Python,
  604 JavaScript, 332 Go and 199 Rust examples, or 1,737 of 8,665.
  A reader success may still be missing types, effects or an emitter.
- Batch failures previously [aborted remaining comparisons](data/2026-12-20/chunk-before.log.gz).
  A failed CLI invocation now counts against each affected source
  and verification continues with later batches. The [17-source test](data/2026-12-20/chunk-after.log.gz)
  injects failure in the first 16 and checks that the last still runs.

### Behavior and module checks

[Link records](data/2026-12-20/round10-audit1.log.gz),
[edits](data/2026-12-20/round10-audit2.log.gz),
[queues](data/2026-12-20/round10-audit3.log.gz) and
[trees](data/2026-12-20/round10-audit4.log.gz) contribute 15 complete
sets of source inputs. All passed the JavaScript engine's recursive
comparisons for 123 textual profiles and both binary formats, executing
the translated JavaScript. Their [bounds](../../../examples/rosetta/integer-search/README.md)
include distinct priorities and a nine-node tree. Twelve additional
four-language tasks and an expanded extension test passed [221 native
checks](data/2026-12-20/round10-priority-summary.log.gz) in the JavaScript
engine. Two failures during drafting required changes to both engines.

- Page 11753 lost the [conversion to text](data/2026-12-20/round10-priority-red-11753.log.gz)
  in a one-value formatter. Rust tried to construct a string from an integer.
  Keep the conversion for computed arguments in formatting and joining.
  [The native probe](data/2026-12-20/single-11753.log.gz) passes.
- Page 11965 [copied a Rust type into Go](data/2026-12-20/slice-before.log.gz)
  because a shared slice was classified as an unknown application type.
  Check shared slices and vector references before stripping qualifiers.
  Recognize integer, text and real element types. The [paired cases](data/2026-12-20/slice-after.log.gz)
  and [native probe](data/2026-12-20/slice-native.log.gz) retain the
  original borrowed Rust parameter. An independent Python program captures
  a changing array element before using it as a range bound. The [initial
  failure](data/2026-12-20/round10-priority-red-11965.log.gz) also shows
  why a translated loop cannot reevaluate that expression after writing
  to the array.

The [closed-module audit](data/2026-12-20/self-audit10.jsonl.gz) now
reconstructs nine JavaScript and five Rust inputs out of 457. The added
module exports fresh records of nested literal arrays. The [tests](data/2026-12-20/record-after.log.gz)
verify the JVM array index procedure through nested Links and reject
unsupported constructs. The [compiled check](data/2026-12-20/record-native.log.gz)
compares the Rust values to the JavaScript exports, including fresh
allocation on each call. There are still 213 JavaScript and 217 Rust
source failures and 13 unsupported declarations.

[895 focused checks](data/2026-12-20/parity10-tests.log.gz) passed.
The [5,724 direct comparisons](data/2026-12-20/directions10.log.gz)
passed through the JavaScript engine. The [inventory](data/2026-12-20/tenth-inventory.log.gz)
still fails with 385 populated inputs, 92 incomplete and 1,316 absent.

## Ninth hosted run and 518 priority inputs

At `2b158d0c` both generated C programs still printed a negative first
value for dice probabilities. The [eighth matrix log](data/2026-12-20/manual-50586942235.log.gz)
records the two outputs at lines 78892–78912 and the remaining coverage
failure at 149235–149236. All three native priority groups and the Rust
suite passed. The dice bound correction and sanitizer probe in the next
commit group address that failure.

At `05a8187c` the [automatic run](data/2026-12-20/pipeline-50588788675.log.gz)
reported 385 populated inputs, 1,316 absent and 92 partial at lines
260–261. All 5,724 direct comparisons passed at 474–491. Bun reported
4,019 passes, two skips and zero failures at 14117–14119. The inventory
failed at 460 and the pipeline propagated it at 14434. The
[links check](data/2026-12-20/checks-50588788470.log.gz) passed.
The [full matrix inventory](data/2026-12-20/job-156097861139.log.gz)
reported the same gaps. The three priority jobs passed.

### Bulk drafting and failures during verification

Twenty-two more all-profile inputs cover [maps](data/2026-12-20/round11-audit1.log.gz),
[simulations](data/2026-12-20/round11-audit2.log.gz),
[permutations, numerical methods and logic](data/2026-12-20/round11-audit3.log.gz)
and [automata](data/2026-12-20/round11-audit4.log.gz). The JavaScript
engine passed the recursive checks for 123 textual profiles and both binary
formats. Both C programs on each page also passed [44 checks under
UBSan](data/2026-12-20/round11-integer-c.gz). See the [independent
algorithms and finite inputs](../../../examples/rosetta/integer-search/README.md).

The next [19 priority programs](../../../examples/rosetta/README.md#four-language-functions)
passed [323 native checks](data/2026-12-20/round11-priority-summary.log.gz)
through the JavaScript engine. The [extended colorful number check](data/2026-12-20/colorful-native.log.gz)
enumerates permutations of the digits 2 through 9 for lengths 2 through 8.
A repeated digit repeats a one-digit product. A zero or one in a longer
number repeats a product when combined with an adjacent digit. With all
ten one-digit cases included, each implementation finds 57,256 values
and a maximum of 98,746,253. The undulating number examples cover both
decimal and base seven.

- Page 10079 [failed with Rust E0308](data/2026-12-20/round11-priority-10079-red.log.gz).
  A first return that called the enclosing function propagated a provisional
  integer type even after the caller supplied text. Exclude direct self-calls
  from result evidence so the base case can determine the type. The
  [paired regression](data/2026-12-20/recursive-text-after.log.gz)
  and [17 checks of the original recursive program](data/2026-12-20/recursive-text-native.log.gz)
  pass. Mutually recursive signatures still require separate analysis.
- On page 11965 both readers now capture changing range arguments in source
  order. The [native check](data/2026-12-20/snapshot-native.log.gz) passes
  with the original indexed Python bound. The [first sweep](data/2026-12-20/directions11.log.gz)
  found one regression on page 9408. A mutable parameter copy delays
  resolution of Rust's overloaded length call until typing. The inner
  length read [looked like a resizing method](data/2026-12-20/range-trace-before.log.gz)
  and added a spurious declaration. Recognize nullary Rust length calls
  from the ontology while still checking writes, appends and unknown methods.
  The [same trace](data/2026-12-20/range-trace-after.log.gz) shows stable
  bounds on both loops. Run `bun experiments/issue-57-session/trace-range-bound.mjs`.
  [All 1,554 JavaScript-source comparisons](data/2026-12-20/directions11b.log.gz)
  passed on rerun.
- [948 checks passed and two failed](data/2026-12-20/parity11-tests.log.gz)
  after an edit to a comment changed the recorded digest. Regenerating
  parity restored [191 checks in six affected suites](data/2026-12-20/parity11b-tests.log.gz).
  Regenerate after all lint corrections, including prose changes.

### Reader and self-translation limits

The [reader comparison](data/2026-12-20/round11-reader-diff.log.gz)
adds 13 Rust blocks without losing a previous success. The
[scan](data/2026-12-20/round11-reader-final.json.gz) recognizes 212 Rust,
332 Go, 602 Python and 604 JavaScript blocks, or 1,750 of 8,665. Both
readers keep Rust iterator calls distinct from eager queries. Closure
parameters and explicit return types are checked. Mutable captures
and destructuring remain outside this subset.

The [repository audit](data/2026-12-20/self-audit11.jsonl.gz) reconstructs
nine JavaScript and five Rust modules plus three TypeScript declarations
out of 457 inputs. The declarations describe API shapes only. The
[declaration reader](../../../experiments/issue-57-session/declaration-exports.mjs)
maps records, index signatures, dictionaries, discriminants, lists,
optional fields and functions into nested Links. Rust structs, enums and
trait signatures must reconstruct the same graph and exact TypeScript
source. [Tests](data/2026-12-20/api-after.log.gz) also change a Rust tag
and remove optionality. The [native probe](data/2026-12-20/api-native.log.gz)
compiles all three APIs and constructs representative values. It cannot
establish runtime implementations for declarations. Unresolved references,
self-recursive layouts and unsupported modifiers stay blocked.
Ten declarations, 213 JavaScript inputs and 217 Rust inputs still fail.

The [strict inventory](data/2026-12-20/eleventh-inventory.log.gz)
now records 407 populated inputs, 111 partial and 1,275 absent.
The larger direct sweep caught a failure outside the newly added tasks.
Keep it alongside each focused native reproduction. Continue grouping
missing tasks by shared operations, checking the four source languages
first, and testing full-profile promotions in the native matrix. The
entire catalog and both engines remain mandatory.

## Tenth hosted run and 551 priority inputs

The [ninth full run](data/2026-12-20/manual-50588780488.log.gz)
finished with only the inventory failing (lines 275 and 149579).
On `9dc9fbc5`, the [automatic workflow](data/2026-12-20/pipeline-50590736573.log.gz)
passed 4,078 Bun tests and skipped two (lines 14239–14241). The final
job reported the inventory failure at lines 14553–14555. The
[links check](data/2026-12-20/checks-50590736447.log.gz) passed.
The [PR inventory](data/2026-12-20/job-156103899258.log.gz) has
407 populated, 111 partial and 1,275 absent inputs at lines 268–269.
Lines 482–499 show all 6,216 priority directions equivalent.
The [manual inventory](data/2026-12-20/job-156103882622.log.gz)
agrees at lines 248–249 and 462–479.

### New programs and failures found by native execution

The [17 new integer contracts](../../../examples/rosetta/integer-search/README.md)
exercised 123 textual profiles through the JavaScript engine. The
[first sweep](data/2026-12-20/round12-audit1.log.gz) exposed the
[six-argument limit](data/2026-12-20/round12-audit1.err.gz)
in the NASM and GAS backends. Passing vector components or point
coordinates together restored the [two programs](data/2026-12-20/round12-audit2.log.gz).
The [last pair](data/2026-12-20/round12-audit3.log.gz) also passed.
[Thirty C checks](data/2026-12-20/round12-integer-c.gz) and
[four additional checks](data/2026-12-20/round12-integer-extra-c.gz)
ran under UBSan. General support for arguments passed on the stack
still needs work.

The [16 new four-language tasks](../../../examples/rosetta/README.md#four-language-functions)
passed [272 native checks](data/2026-12-20/round12-priority-summary.log.gz)
through the JavaScript engine. [Additional comparisons](data/2026-12-20/round12-priority-additional.log.gz)
covered 5,913 permutation ranks, 12,000 interval edits and 9,999
calendar years.

- Page 12118 [failed on an indexed increment](data/2026-12-20/round12-priority-12118-red.log.gz).
  Both readers now expand postfix updates when the index is safe to
  evaluate twice. Reject an index with calls or other side effects.
  The [regression](data/2026-12-20/index-step-after.log.gz) and the
  [original program](data/2026-12-20/index-step-native.log.gz) pass.
- Page 13091 [lost a Python binding](data/2026-12-20/round12-priority-13091-red.log.gz).
  A first independent assignment after a loop can require a new
  declaration in Go and Rust. Both engines now distinguish that assignment
  from an update of an outer variable. The [original interval edits](data/2026-12-20/rebind-native.log.gz)
  pass. General reads of a loop variable after zero iterations still need
  definite-assignment analysis.
- On page 7029 the [single-integer program](data/2026-12-20/round12-priority-7029-red.log.gz)
  lost precision converting 895014631192902121 to a JavaScript Number.
  Keeping high and low decimal parts preserves all digits in the four
  sources. Arbitrary-precision integers remain a separate language feature.

### Screening additional targets

Run `node experiments/issue-57-session/priority-readback.mjs sql wat jvm c ruby java`.
The [762 comparisons](data/2026-12-20/readback12.jsonl.gz) cover every
partial fixture in both directions via JavaScript. They separate emission,
target reading, reverse translation and equivalence from native behavior.
Only one SQLite target matched. WAT and JVM each matched 79, Java 124,
C 81 and Ruby 114. Substrings, arrays of text, query limits and variable
names still block groups of programs.

- In 23 C round trips the correction for negative integer zero changed
  the body of a generated floor division helper. Its algorithm already
  handles zero. Limit that rewrite to source operations and keep strict
  algorithm recognition. See the [failure](data/2026-12-20/helper-before.log.gz),
  [12 passing tests](data/2026-12-20/helper-after.log.gz) and
  [native output](data/2026-12-20/helper-native.log.gz).
- Eleven Ruby programs included quoted strings inside interpolation.
  The outer lexer [closed the string early](data/2026-12-20/ruby-nested-before.log.gz).
  The lexer and expression reader now use the same stack of expected
  delimiters and skip escaped characters. The [test](data/2026-12-20/ruby-nested-after.log.gz)
  covers embedded braces and quotes and rejects an unclosed expression.
- [Repeating the scan](data/2026-12-20/readback12-after.jsonl.gz)
  gives 104 equivalent C programs and 125 Ruby programs. [Native checks](data/2026-12-20/readback12-native.log.gz)
  passed for all 11 newly readable Ruby programs and 20 of the 23 C
  programs. C declared text arrays as integers on page 10666 (line 27).
  Generate arrays of pointers to constant characters, preserve the
  element type on input and reject omitted entries that would mean
  null pointers. [Six cases](data/2026-12-20/c-array-after.log.gz)
  and [the formatter and fill loop](data/2026-12-20/c-array-native.log.gz)
  pass. Page 7029 still overflows a 32-bit intermediate (line 8).
  Page 18712 passes 9007199254740991 to an int parameter (line 68).
  Follow width through declarations, calls and formatting, then check
  the native output and intermediate arithmetic before claiming coverage.

### Reader progress and repository round trips

[Scoped Go initializers and scalar declarations](data/2026-12-20/round12-reader-diff.log.gz)
added 14 blocks. [Indexed updates](data/2026-12-20/index-step-diff.log.gz)
added one more. The [scan](data/2026-12-20/index-step-reader.json.gz)
recognizes 1,765 of 8,665 blocks with no lost successes. Go has 347,
Python 602, JavaScript 604 and Rust 212. These are parser observations.

The [repository audit](data/2026-12-20/self-audit12.jsonl.gz) now
reconstructs ten JavaScript modules, five Rust modules and three TypeScript
declarations out of 457. The new record export retains the order of the
keys captured by Object.keys and separate live membership checks against
the key array. The [Rust probe](data/2026-12-20/keys-native.log.gz)
mutates the record and key list independently. Computed keys, dynamic
expressions and integer property reordering remain outside this rule.

The [inventory](data/2026-12-20/twelfth-inventory.log.gz) counts 424
populated inputs, 127 partial and 1,242 absent. The
[focused suites](data/2026-12-20/parity12-tests.log.gz) passed 823 checks.
After the C and Ruby changes [249 checks passed](data/2026-12-20/parity12b-tests.log.gz).
A refactor to meet the parser complexity limits put a newline after
a return. [Lint](data/2026-12-20/round12d-lint.log.gz) and the
[null pointer test](data/2026-12-20/parity12d-tests.log.gz) caught it.
Keeping the expression with its return restored [61 checks](data/2026-12-20/parity12e-tests.log.gz)
and [parity](data/2026-12-20/parity12e.log.gz). Keep native execution
after each bulk comparison. Structural equivalence alone missed all three
C defects.

## Eleventh hosted run and 581 priority inputs

At `609ee902` the [PR run](https://github.com/link-foundation/universal-translator/actions/runs/50593321740)
reported 4,128 passing Bun tests and zero failures
([lines 14384–14386](data/2026-12-20/pipeline-50593321740.log.gz)).
The aggregate failure at line 14701 names the inventory alone.
The [link check](data/2026-12-20/checks-50593321669.log.gz) passed.
The [PR inventory](data/2026-12-20/job-156111792126.log.gz) at lines
283–284 shows 424 populated, 127 partial and 1,242 absent. The
[manual run](data/2026-12-20/job-156111774926.log.gz) at lines 462–479
records the same 551 inputs for each of the 12 direct comparisons.
All 6,612 passed in the JavaScript engine. The hosted Rust translation
suite also passed. The native matrix runs separately.

### Additional programs and readers

- The [15 additional all-profile inputs](data/2026-12-20/round13-audit1.log.gz)
  cover callbacks and records, raster operations, price bands, shuffles,
  exact sums, contour segments, polynomial regression and enclosing
  geometry. See the [domains and independent methods](../../../examples/rosetta/integer-search/README.md#records-and-callbacks).
  The JavaScript engine read and returned all 123 textual profiles and
  checked both binary sources against the examples. The
  [30 C runs](data/2026-12-20/round13-integer-c.gz) check each independent
  and translated program. Other native targets still need their own runs.
- The [additional four-language programs](data/2026-12-20/round13-priority-summary.log.gz)
  passed 255 local native checks. The [first multisplit comparison](data/2026-12-20/round13-priority-6730-red.log.gz)
  caught differences in the independent examples. Keep overlapping
  delimiters and character positions in the oracle. The
  [focused tests](data/2026-12-20/round13-priority-test.log.gz) also
  cover spelling comparisons and expression stacks.
- Go now reads bounded fixed-array literals with zero padding and
  checks for copying. A tagged switch evaluates its tag once and
  retains the original order of comparisons. The
  [scan](data/2026-12-20/round13-reader-final.json.gz) and
  [page differences](data/2026-12-20/round13-reader-diff.log.gz)
  show nine additional Go blocks and no losses. The total is
  1,774 of 8,665 with Go 356, JavaScript 604, Python 602 and Rust 212.
  See the [array](data/2026-12-20/round13-reader-go-tests.log.gz) and
  [switch tests](data/2026-12-20/round13-reader-go-switch.log.gz).

### Two distinct failures in the C derangements program

Run `bun experiments/issue-57-session/check-c-arithmetic.mjs 7029 18712 10496`.
The recurrence job supplies the Rust CLI with `--rust` as a second engine.
Each execution compares the complete standard output and stops on
undefined arithmetic. Reproducing the first defect alone hid the second.

1. With zero input, the C variable length array has
   [a nonpositive bound](data/2026-12-20/wide13-7029-before.log.gz)
   at line 2. Reserve an extra physical element for dynamic lengths,
   evaluate the bound once and subtract the padding from the logical
   length. [Integer, real and text arrays](data/2026-12-20/vla13-native.log.gz)
   returned lengths zero and two.
2. On the next run [176214841 times 13](data/2026-12-20/wide13-7029-vla.log.gz)
   overflowed a signed int. Page 18712 also
   [converted 9007199254740991 to −1](data/2026-12-20/wide13-18712-before.log.gz)
   at lines 3–4. A wide result alone cannot prevent an earlier overflow.
   Use long long across integer parameters, literals, scalar temporaries,
   loops and arithmetic helpers for out-of-range literals or integer
   products with a literal magnitude over 46,340 in the program.
   Variadic format arguments also need the correct width, including
   text construction. Reject casts that would silently truncate a real.
   This conservative trigger cannot establish bounds for arbitrary
   runtime inputs, array elements or products beyond signed 64 bits.
   See the [regression](data/2026-12-20/wide13-before.log.gz),
   [paired cases](data/2026-12-20/wide13-scalar.log.gz) and
   [sanitized results](data/2026-12-20/wide13-ubsan2.log.gz).

The [C round trips](data/2026-12-20/round13-check-c.log.gz) succeeded
for all 439 populated programs. The [compiler](data/2026-12-20/round13-compile-c.log.gz)
accepted all 151 outputs containing a wide literal under C11 with
format, overflow and incompatible pointer diagnostics treated as errors.
Among the [142 partial contracts](data/2026-12-20/readback13-c.jsonl.gz)
113 read back in C, retaining every earlier match. Of 29 failures,
26 involve compound arrays, two involve names and one needs array growth.
Start with shared support for text parameters, including empty inputs
and repeated calls. Check native execution after structural comparison.
The [inventory](data/2026-12-20/thirteenth-inventory.log.gz) and
[profile summary](data/2026-12-20/thirteenthsummary.md.gz) show
439 populated, 142 partial, 1,212 missing and zero stale.
[341 focused tests](data/2026-12-20/parity13-tests.log.gz) passed.
The [parity index](data/2026-12-20/parity13.log.gz) retains 33 known gaps.

The [tenth manual run](data/2026-12-20/manual-50590728987.log.gz)
finished at 07:08 UTC. Its final job lists only the inventory at
line 275. The three priority groups and all scheduled native groups
passed. Full native conformance still requires a complete inventory.

## Twelfth hosted run and 617 priority inputs

At dfe6f89d the [PR run](data/2026-12-20/pipeline-50594956205.log.gz)
recorded the incomplete inventory at lines 263–264, all 6,972 direct
comparisons passing at lines 477–494 and a generated sieve mismatch
in js/tests/grammar.test.js at lines 10749–10756. Lines 14508–14510
record 4,171 tests passing and one failing. The
[Rust job](data/2026-12-20/job-156118021396.log.gz) failed **before
compilation** at lines 749–751. The extra slot for variable length
arrays changed the generated C and Objective-C sources. Regenerate
both with `bun examples/programs/write-translations.mjs`, repeat with
`--check` and run the [two golden tests](data/2026-12-20/sieve14-tests.log.gz).
The [link check](data/2026-12-20/checks-50594956114.log.gz) still reports
31 Cloudflare challenges at lines 706–708. Live verification remains open.

### Reading, comparison and native output

Rust literal and decimal support gained [36 reads](data/2026-12-20/round14-reader-diff.log.gz).
Python line joining and string literals gained
[23 more](data/2026-12-20/round15-reader-diff.log.gz). No earlier
success was lost. Of 8,665 pinned blocks, Python now reads 635,
JavaScript 605, Go 370 and Rust 223. These 1,833 successful reads do
not establish behavioral equivalence. Python byte strings, raw
formatted strings and named Unicode escapes remain outside this reader.

The C reader and writer now carry text array lengths across calls,
including empty compound literals. The [26 affected outputs](data/2026-12-20/compound14-native.log.gz)
ran successfully. Case-sensitive names and single mathematical
letters now survive six more targets. [C, C++ and Java](data/2026-12-20/symbol14-native.log.gz)
produced the expected results on both identifier cases.
A [broader native sweep](data/2026-12-20/round14-c-native.log.gz)
passed 151 of the 154 priority programs present during the sweep.
Page 10451 needs array growth. Page 13386 passes an array returned
from another function, which requires storage with sufficient lifetime
and a logical length. Page 9408 passed structural comparison but
[overflowed](data/2026-12-20/round14-9408-before.log.gz) at line 2
when multiplying 99,876,454 by 100. Small digits can accumulate to a
large integer. Recognize such folds over integer arrays and promote
the C scalars together. The [sanitized rerun](data/2026-12-20/round14-fold-native.log.gz)
returned 998764543431 and 6054854654 as required. The recurrence
job now includes 9408 in both engines.

### An independent check for an apparently correct plot

[Sixteen graphics inputs](../../../examples/rosetta/integer-search/graphics.md)
and [five more geometry and motion inputs](data/2026-12-20/round15-audit1.log.gz)
passed the JavaScript engine audits across textual profiles and both
binary formats. The [first](data/2026-12-20/round14-audit1.log.gz)
and [second](data/2026-12-20/round14-audit2.log.gz) groups included an
incorrect order-three arrowhead. Both programs and their reference
assumed that a child exits at its entry heading. The browser rendering
revealed repeated segments in the upper right.

![Plots before correcting the turn](rosetta-plots-before.png)

At ac7b4a35, pipe the output of the JavaScript source in 12767.json
to `node examples/rosetta/integer-search/render-plot.mjs 12767`.
The [new regression](data/2026-12-20/round14-arrow-before.log.gz) checks
28 distinct vertices inside the bounding triangle and an endpoint
8,000 units from the start. The reference now accumulates relative
turns, while the programs compose centered ternary offsets in opposing
directions. The [geometry test](data/2026-12-20/round14-arrow-after.log.gz)
and [repeated audit](data/2026-12-20/round14-audit4.log.gz) passed.
Add independent invariants when several implementations share a
mathematical assumption.

![Plots after correcting the turn](rosetta-plots.png)

The [15 new four-language programs](data/2026-12-20/round14-priority-summary.log.gz)
passed all 255 probes. The [focused tests](data/2026-12-20/parity14-tests.log.gz)
passed 357 cases. At 106f8867 the [inventory](data/2026-12-20/fourteenth-inventory.log.gz)
and [per-profile summary](data/2026-12-20/fourteenthsummary.md.gz) record
460 populated, 157 partial, 1,176 absent and zero stale contracts.
Shared [parity](data/2026-12-20/parity14.log.gz) records 33 known gaps.

## Thirteenth hosted run and 685 priority inputs

On December 20 the [eleventh manual run](data/2026-12-20/manual-50593314648.log.gz)
finished with only the inventory failing (line 275). The [twelfth](data/2026-12-20/manual-50594948539.log.gz)
also caught the obsolete Sieve translations in the previous section (lines
11,543 and 16,070–16,072). At 04c2b709 the [pull request log](data/2026-12-20/pipeline-50596483370.log.gz)
records 4,230 Bun passes without a failure (14,667–14,669) and the missing
contracts as the remaining failure (478 and 14,983). Both the [pull request](data/2026-12-20/job-156121589636.log.gz)
and [manual inventory](data/2026-12-20/job-156121571407.log.gz) ran 7,404
direct comparisons successfully with 1,176 absent and 157 incomplete tasks.
The [link check](data/2026-12-20/checks-50596483364.log.gz) passed.
The [manual run](https://github.com/link-foundation/universal-translator/actions/runs/50596476738)
validated Rust, all three native priority groups and the recurrence probes.

### Distinguishing C array lifetimes and widths

Run `bun experiments/issue-57-session/check-c-arithmetic.mjs 10451 13386 10580 21012 3859`
before and after the changes below. The probe checks native output and
fails on compiler diagnostics and undefined arithmetic. The same
[combined checks](data/2026-12-20/round16-all-ubsan.log.gz) run in the
recurrence job for both translators.

- [10451](data/2026-12-20/grow15-before.log.gz) appends two terms at a time.
  The loop has a fixed trip count. Track the number of initialized elements
  separately from capacity and verify every write on readback. The
  [tests](data/2026-12-20/grow15-tests.log.gz) include changed bounds.
- [13386](data/2026-12-20/return15-before.log.gz) passes a fresh array result
  directly to a consumer. C needs storage that outlives the producer.
  Allocate at the call site for proven shapes and pass an output parameter.
  [10580](data/2026-12-20/round16-shuffle-before.log.gz) replaces private
  array storage after a shuffle. Preserve all original reads before copying
  the new values back. Require a matching [copy loop](data/2026-12-20/round16-shuffle-tests.log.gz)
  on the return trip.
- The [first broader pass](data/2026-12-20/round15-c-native.log.gz) identified
  two independent narrowing errors. On [21012](data/2026-12-20/round15-21012-before.log.gz)
  line 2, multiplying 1,000,000,000 by 10 overflows a signed integer.
  On [3859](data/2026-12-20/round15-3859-before.log.gz) lines 12–19, storing
  a wide gain in a narrow array silently changes the knapsack selection.
  Carry the integer width through compound literals, parameters and storage,
  and widen repeated place-value multiplication. Both [reproductions](data/2026-12-20/round15-products-before.log.gz)
  and [native results](data/2026-12-20/round15-products-native2.log.gz) are recorded.
- The [next native sweep](data/2026-12-20/round16-final-c-native.log.gz) passed
  187 of 188 four-language inputs. Page 18610 at line 115 returns its input
  after changing it. Preserving that alias calls for a different check than
  verifying a fresh allocation.

### Program and reader evidence

The [reader comparison](data/2026-12-20/round16-reader-diff.log.gz) and
[next scan](data/2026-12-20/round17-reader-final.json.gz) added 62 published
blocks without losses. Of 8,665 blocks, 651 Python, 645 JavaScript, 370 Go
and 229 Rust reach the shared representation. Check both lazy branches and
keep a return inside a nested callable local to it. Reading 1,895 blocks
does not establish that each runs or translates.
For SQLite, the [complex arithmetic input](data/2026-12-20/round16-integer-1043-original.txt.gz)
revealed that [separate helpers](data/2026-12-20/round16-sql-before.log.gz)
were rejected. Inline bounded pure integer expressions only with safe
arguments and keep the [negative cases](data/2026-12-20/round16-sql-suite.log.gz).

The [first](data/2026-12-20/round15-priority-summary.log.gz) and
[second](data/2026-12-20/round16-priority-summary.log.gz) groups added 33
four-language tasks and an eight-puzzle case to A\*. All 578 probes passed.
The [local chess check](data/2026-12-20/round16-priority-chess.log.gz)
exhausts 65,536 seeds in each JavaScript generator. Native programs use a
sample. See the [catalog](../../../examples/rosetta/priority.md) for inputs.
The 35 additional all-profile inputs include [rendered motion](data/2026-12-20/round15-audit2.log.gz),
[numerical algorithms](data/2026-12-20/round16-audit1.log.gz),
[complex and quaternion arithmetic](data/2026-12-20/round17-audit1.log.gz),
[filters and polynomials](data/2026-12-20/round17-audit2.log.gz) and
[time and angle calculations](data/2026-12-20/round17-audit3.log.gz).
The JavaScript translator checked 123 textual profiles and both binary
formats. Use the plots to inspect behavior in addition to comparing output.

![Geometry and motion from executable programs](rosetta-motion.png)

At fe62abeb the [inventory](data/2026-12-20/fifteenth-inventory.log.gz)
and [profile counts](data/2026-12-20/fifteenthsummary.md.gz) show 495
populated, 190 partial, 1,108 absent and zero stale contracts. The
[focused run](data/2026-12-20/parity15-tests.log.gz) passed 460 tests
including the complete query suite. The [parity check](data/2026-12-20/parity15.log.gz)
still lists 33 known gaps.

## Fourteenth hosted run and 752 priority inputs

At 04c2b709 the complete [manual log](data/2026-12-20/manual-50596476738.log.gz)
reports the inventory failure at line 275. At 389bdef3 the
[pull request log](data/2026-12-20/pipeline-50599209751.log.gz) records
the inventory failure at 779, 4,323 Bun passes at 14,827–14,829 and
the aggregate failure at 15,143. The [link check](data/2026-12-20/checks-50599209772.log.gz)
passed. The [pull request inventory](data/2026-12-20/job-156130089130.log.gz)
and [manual inventory](data/2026-12-20/job-156130071892.log.gz) show the
same gaps. The first log counts 495 populated, 190 partial and 1,108
absent inputs at lines 285–286 and 8,220 successful direct checks at
498–517. Rust and the three priority shards in the
[manual run](https://github.com/link-foundation/universal-translator/actions/runs/50599202274)
passed.

### Testing output away from the original four languages

We used the same independent JavaScript source and expected output twice
more. For both C and Ruby, each engine must emit a program, recover its
ontology, execute it and execute the recovered JavaScript. These checks
are now part of the hosted priority jobs. A generated program cannot
supply an independent source. Several programs that passed all twelve
directions exposed new failures here.

- In the binomial transform an array alias took the result of a function
  that returned its first argument. The [original C reader](data/2026-12-20/round17-alias-red.log.gz)
  lost track of the count at the first return. Both engines now check the
  identity of the input on every return path, preserve its pointer width
  and reject different inputs or lengths. The [native check](data/2026-12-20/round17-alias-native.log.gz)
  exercises page 18610 with undefined behavior detection.
- The [next C run](data/2026-12-20/round18-final-c-native.log.gz) failed
  only at line 35. An empty array argument on page 12448 looked like
  a single zero when no length query appeared. Carry the logical count
  even for unused lengths. The [retest](data/2026-12-20/round18-empty-native.log.gz)
  includes all 9,408 reduced Latin squares of order six.
- Ruby treated uppercase locals as constants and suppressed a second
  newline after a string already ending in LF. The [five discrepancies](data/2026-12-20/round17-final-ruby-native.log.gz)
  at lines 19, 41, 137, 175 and 216 led to reversible local names and
  explicit output terminators for text. The [repeat run](data/2026-12-20/round18-final-ruby-native.log.gz)
  passed all 205 programs.
- The [C++ comparison](data/2026-12-20/round21-reader-diff.log.gz)
  improved from 116 to 205 matching programs. The readers distinguish
  integer decimal conversion from floating-point formatting and
  distinguish list initialization of a string vector from its count and
  fill constructor. [Four native examples](data/2026-12-20/round21-reader-native.log.gz)
  independently exercised those spellings.
- The [100 prisoners compiler error](data/2026-12-20/round18-priority-12623-red.log.gz)
  at line 2 exposed an incomplete keyword table. Both writers now
  include the [Rust reserved keywords](https://doc.rust-lang.org/reference/keywords.html#reserved-keywords)
  and keep `box` distinct from `box_`. The
  [original input](data/2026-12-20/round18-priority-12623-red.json.gz)
  passed [all 19 checks](data/2026-12-20/keywords19-native.log.gz).

### Machine text and the next failures

In a [205-program comparison](data/2026-12-20/readback18.jsonl.gz)
44 cases stopped at substring extraction in both JVM and WebAssembly.
Both engines now lower the three-operand operation to the host runtime,
including its argument register on native targets. The runtime clamps
the exclusive end by Unicode scalar count. We tested negative and
oversized bounds, embedded NUL, combining marks, supplementary characters
and invalid handles. See [native checks](data/2026-12-20/slice18-native.log.gz)
and the [independently assembled class](data/2026-12-20/slice18-jvm.log.gz).

Of those 44, [33 ran in WebAssembly](data/2026-12-20/slice18-drafts.log.gz).
Ten more stopped at text array parameters. The machine representations
already stored the handles and the type annotations. The lowering
pass restricted parameters to numeric arrays. After accepting text
arrays in both the call and signature checks, [seven readers](data/2026-12-20/arrays19-tests.log.gz)
and [four native paths](data/2026-12-20/arrays19-native.log.gz) passed
a case with an emoji and an empty array. A [retest of the 77 failures](data/2026-12-20/arrays19-drafts.log.gz)
passed 67. The remaining ten divide into two identifier collisions, three
boolean recoveries, a loop, one growing array and three array returns.
This separation makes it possible to test each cause with a smaller
program before repeating the entire group.

### Contracts, readers and outstanding work

The [inventory](data/2026-12-20/sixteenth-inventory.log.gz) and [summary](data/2026-12-20/sixteenthsummary.md.gz)
now show 531 populated, 221 partial, 1,041 absent and zero stale inputs.
The [first](data/2026-12-20/round17-priority-summary.log.gz) and
[second](data/2026-12-20/round18-priority-summary.log.gz) sets of 31
four-language programs passed 527 probes. The [task list](../../../examples/rosetta/priority.md)
records what each checks. Thirty-six further programs have inputs for
all profiles. The final fifteen passed [39 focused tests](data/2026-12-20/round19-integer-final.gz),
[45 C and SQLite executions](data/2026-12-20/round19-integer-native.gz)
and [regeneration](data/2026-12-20/round19-integer-regen.gz). The
[bitmap adapter](../../../examples/rosetta/integer-search/algorithms.md#small-portable-pixmaps)
uses packed channels. Run `node experiments/issue-57-session/render-tiles.mjs`
to compare each program with its expected pixels and render the P3 output.

![Input pixels, median threshold, interpolation and antialiasing](rosetta-pixels.png)

Grouped Go constants, literal Python defaults and simultaneous assignments
raised the count of readable published blocks to 1,911 of 8,665. The
[three](data/2026-12-20/round18-reader-diff.log.gz) [reader](data/2026-12-20/round19-reader-diff.log.gz)
[comparisons](data/2026-12-20/round20-reader-diff.log.gz) show no losses.
The count splits into 663 Python, 645 JavaScript, 373 Go and 230 Rust.
The [parity inventory](data/2026-12-20/parity19.log.gz) has 4,513 entries
including 33 gaps. The [whole-module audit](data/2026-12-20/self-audit19.jsonl.gz)
still recovers only ten JavaScript, five Rust and three declaration files
among 465 inputs. Module forwarding, live bindings and executable
initializers need separate checks. All missing inputs and semantic
obligations remain open.
