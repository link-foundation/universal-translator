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
