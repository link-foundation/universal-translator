# Language coverage and executable demos

[Issue 89](issue-89.json) and [PR 91](https://github.com/link-foundation/universal-translator/pull/91) follow the addition of six scalar dialects and two controlled Hebrew profiles in PR 82. The issue had no [children](issues-89-sub_issues.json) or [comments](issues-89-comments.json) at intake. The initial conversation, inline comments and reviews are separate snapshots.

## Plan and acceptance evidence

| Request | Approach | Check |
| --- | --- | --- |
| Match feature depth and fixes across languages | Enumerate registered profiles and editions. Exercise actual translation in both directions. Separate a typed refusal from an exception and from output which changes the program. | Compare the [baseline](profile-before.tsv) with fresh runs of `node experiments/issue-89/profile-matrix.mjs` and cross-engine tests. |
| Automate grammar conversion, composition and overrides | Pin inputs, check provenance, compose rules and apply reviewed overrides. Keep lossless parsing distinct from meaning. | Verify composition conflicts, bad digests, replay, negative syntax and equivalence. |
| Include docs and interface languages | Derive coverage from current registries and translate controls, including messages on execution paths. | Check locale keys, fallback, selectors and a language change in a browser. |
| Check the historical design | Index issues, PRs and all three kinds of feedback, including cases reported after earlier changes. | Compare the tests with the design constraints below. |
| Fix default-branch errors, warnings and misleading checks | Trace each annotation to the relevant job and retain independent failure signals. | Reproduce native command construction and review fresh runs on the PR head. |
| Enforce future parity in CI | Drive conformance from the registry and shared programs. Keep semantic evidence separate from implementation fingerprints. | Exercise new profile, new feature and changed meaning failures. |
| Make every demo control produce runnable output | Reproduce the failure with a deterministic seed. Exercise both texts with isolated fixtures before offering a program. | Browser replay, real Wasm instantiation and expected output checks. |
| Research, preserve data and execute in a single PR | Use three concurrent workstreams for grammars, Wasm and the app alongside engine and CI work. | Keep reproductions, sources, limitations and verification in this directory. |

## Design constraints from earlier work

The paginated GitHub snapshot contains 91 [issue and PR records](issues.jsonl.gz), 38 [pull requests](pulls.jsonl.gz), 279 [conversation comments](issues-comments.jsonl.gz), 18 [inline comments](pulls-comments.jsonl.gz) and 16 [reviews](reviews.jsonl.gz). Files contain selected public fields in gzip-compressed JSON Lines. Issues and pull requests share numbers. Count each thread once. [Code search](related-code.txt) also records where the newer profiles enter the existing toolchain.

- Issues 1, 6, 8, 12, 14 and 16 and PRs 5, 7, 9, 13, 15 and 17 require readable output, concrete source recovery, partial input and language selection. Testing a parser with its own generated examples alone misses hand-written idioms.
- Issues 18–31 and PRs 19, 35–46 and 51 distinguish syntax, ontology, library semantics and executable runtime support. A grammar accepting a function says nothing about how its early returns or range endpoints behave. Issue 50 rules out canned answers.
- Issues 32 and 33 and PRs 47 and 48 require an inspectable relationship between implementations. A synchronized file hash cannot establish semantic parity. Issues 52–56 and PRs 60–63 and 68 supply counterexamples involving detection, precision and meaning.
- Issues 10, 34, 57, 59, 69 and 71 and PRs 11, 49, 58, 64, 70 and 72 constrain CI cost, coverage reporting and delivery. A job that ran only part of its assigned examples is incomplete even when all executed examples passed.
- Issues 65–67, 74–81 and PRs 73 and 82 extend live execution, UI languages and fragments. Issue 85 and its review history require whole-document Links Notation checks. Issues 83–84, 86–88 and 90 are related independent threads. The inventory, self-translation, dialect and vocabulary gaps they describe are relevant tests of the broad parity claim.

## External evidence

[Tree-sitter's grammar DSL](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html) describes conflicts and external scanners. Flattening these into ordinary productions loses constraints. [ANTLR grammars-v4](https://github.com/antlr/grammars-v4) provides alternative language-specific sources. Reuse needs compatible editions, attribution and explicit rule reconciliation. [WABT](https://github.com/WebAssembly/wabt) can assemble and validate WAT. A valid binary still needs matching host imports, deterministic inputs and output comparison. These checks address different failure modes.

## Default branch findings

At `8317155e4` the Workflows, Security and Example app runs (51994554623, 51994554499, 51994554537) succeeded with no error or warning annotations. [Checks and release](https://github.com/link-foundation/universal-translator/actions/runs/51994554544) ended cancelled. See the [annotation extract](main-51994554544.txt), obtained with `python3 experiments/issue-89/annotations.py <run-logs.zip>`.

- Job 160769345279 lines 105–106 spent 27m36s fetching all history. The job was cancelled at line 2188 after 7 of 12 checks. Fetching the merge preview and parents preserves the independent fresh-tree comparison without repeating full-history downloads.
- Job 160769350469 lines 2226–2240 reported the wrong Scala output at `scala-loop-exits.mjs:33`. HotSpot failed to start a worker (EAGAIN) and wrote diagnostics ahead of the correct 7. Limit JVM processor-based parallelism. Keep the exact stdout check.
- Job 160804411635 line 298 correctly flagged the unsuperseded cancellation. Keep this guard.
- Two shards reported the same 1,793 incomplete Rosetta task contracts across 131 target identifiers. This is a real coverage gap. A separate HTTP 403 challenge prevented live membership verification. A pinned inventory cannot establish freshness. Keep explicit recovery instructions on the default branch and report the external restriction separately on PRs.

## Coverage after the changes

The [scalar matrix](profile-after.tsv) measures the same 48 reference programs and six extra probes as the baseline. The six profiles went from 12 to 324 successful comparisons out of 324. One example of a mismatch was Elixir FizzBuzz. Reading a single nested conditional inside an else arm introduced a block where the original had a chain. The Elixir readers in both engines now preserve the chain. The broader JavaScript scan measured 6,672 successes, comprising 48 reference programs times 139 registered profiles and editions. Reproduce the full scan with `node experiments/issue-89/references.mjs`. It prints failures as JSON on stdout and the counts on stderr.

| Observation | Evidence and boundary |
| --- | --- |
| Grammar conversion and overrides | [Catalog, rule counts and replay](grammars.md) cover 53 inputs for 47 formal profiles. The inventory classifies productions. Reading every valid program still requires semantic support and tests for the individual constructs. |
| Native and binary execution | [Agda](agda.md), [SQLite](sqlite.md), [collections and objects](collections-and-objects.md) and [WebAssembly and machine targets](wasm.md) list the exercised programs and execution environments. The Wasm socket tests exercise isolated loopback endpoints. |
| UI, documentation and generated examples | [Browser reproduction and screenshots](demo.md) cover seed 7, the four generators, WebAssembly imports, 31 interface languages and 196 message keys. Generator checks run before replacing editor contents. This evidence covers the tested seeds and inputs. |
| Regression enforcement | The shared contract requires every registered profile to read back each reference. The base comparison protects the source content and requires distinct cross-language examples for translator changes. The inventory checks JS and Rust module correspondence. A finite corpus can still miss defects in programs outside it. |
| Release and CI | The minor changeset describes the expanded language coverage. Checkout depth two retains the merge parents for tests. Detection and release still use history. The grammar job also covers PRs opened ready and reopened PRs. |
| All Rosetta Code tasks, including partial implementations | [The PR request](issues-91-comments.json) adds [issue 83](issue-83.json), which had no [comments](issues-83-comments.json) or [children](issues-83-sub_issues.json). Keep source fixtures independent of product translation, bind them to page revisions and verify both directions against executable observations. [Typed examples](typed-recipes.md) explain this for a subset. |

### Review regressions

The base comparison also used to credit a copy of a reference as a new portable program. The reverse move had the same effect. Run `bun test js/tests/parity-guard.test.js -t 'renamed or reformatted'` to check both directions. The regression failed before the change. The guard now compares the parsed meaning of additions with the union of both suites and still credits an existing reference when its last refusal disappears.

The [review](pulls-91-reviews.json) and [inline comments](pulls-91-comments.json) cover seven defects. The review's 419 refusals were from an earlier revision of the shared contract. The current contract has none. The native check below exercises small and wide Java collection values, encoded NUL key ordering in C, and integer and floating absolute values in C and Objective-C. C# fields and methods sharing the class name are refused before writing invalid C#. Declaration import and export now preserve the third grammar mapping variant. Substituting a greeting for the recursion example fails the parity guard. The workflow tests check the grammar trigger.

```sh
node experiments/issue-89/native-regressions.mjs
node --test --test-concurrency=1 js/tests/{language-parity,parity-guard,workflow-reliability}.test.js
node scripts/build-parity-inventory.mjs --check
```

The [first affected run](https://github.com/link-foundation/universal-translator/actions/runs/52026997932) also found an emitter ownership error, stale loop locals, outdated scalar type assertions and a Fortran identifier change. The follow-up [packaging run](https://github.com/link-foundation/universal-translator/actions/runs/52028998913) found a missing Rust package fixture for page 832. The manifest now includes it. These fixes require hosted verification. Local single-job Rust compilation with debug information disabled exceeded the available memory while compiling meta-language. Local Zig compilation also exceeded the limit.

The [app run on 21d432306](https://github.com/link-foundation/universal-translator/actions/runs/52030624809) timed out in the change detector. Lines 93–95 show an all-branches and all-tags fetch with no progress from 00:21:30 to 00:26:29 UTC. Lines 365–366 correctly reported the cancellation. Standalone detectors now request only the detector, its path helper and the possible package manifests. They retain the full commit graph to verify predecessors. Shared release checkouts request historical blobs on demand.

The [next combined run](https://github.com/link-foundation/universal-translator/actions/runs/52032791061) passed the app and standalone checks. In the downloaded Checks and release log the following failures remained.

| Log lines | Cause | Regression check |
| --- | --- | --- |
| 25238, 25297, 44544, 44552 | Two real-printing fixtures still used a Fortran intrinsic as a variable name. | Regenerate functions and positions and check the committed output in each engine. |
| 28429, 28857 | Conditional worker test registration hid the tests from one runner. The API expectation omitted the socket and thread exports. | Register worker tests unconditionally and compare the public names in the translation test. |
| 43228, 43282, 43288, 44269, 44677, 44683, 44688, 44721 | Rattle skipped Rust's borrowed primary expression when reading a value. | Both scalar extension suites read borrowed values. The Rust reader delegates the primary expression to Rust. |
| 43928, 44040 | Machine tests assumed every example had a JavaScript reference. The concurrency and socket cases use Python. | Resolve each source and its language from the example registry for translation and lifting. |
| 1500, 1831, 3274, 3304, 3351, 3825, 3856 | Seven files exceeded the warning threshold of 1,350 lines. | Extract output parsing, binary host signatures, range emission, native execution and contract checks. Share workflow steps and test helpers. All seven files are below the unchanged threshold. |

The [fragment check](https://github.com/link-foundation/universal-translator/actions/runs/52037190378/job/160898410103) at lines 742–744 of the job log caught two stale function fragments after the range fixes. The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52037190378/job/160898410110) reported the same mismatch at lines 8795–8802 in `fragments.test.js:189`. The program and fragment drift commands and the Bun regression now agree. [Typed input evidence](typed-recipes.md) covers the 401 independent programs in each of seventeen profiles, including the native Groovy and Swift regressions. The eleven automated typed input tests include the Groovy, D and Pascal regressions.

[Link check 52038438968](https://github.com/link-foundation/universal-translator/actions/runs/52038438968) reported 35 HTTP 403 responses at lines 488–490. The two links in the Hello world lesson pointed to mutable titles. The other 33 links used known revisions and the API returned a Cloudflare challenge. [Run 52038294193](https://github.com/link-foundation/universal-translator/actions/runs/52038294193) records the two titles at lines 629–630. The pinned URL regression reproduced the failure before the lesson linked to revisions 417360 and 420471. All 30 focused link and workflow tests passed after the correction. Live verification still requires read access to the API.

### Native execution and the reference matrix

[OpenGML](opengml.md) covers the loader failure, numerical regressions and independent GameMaker scripts. The pinned runner executes both the worker and socket examples.

The [Rust job in run 52039816208](https://github.com/link-foundation/universal-translator/actions/runs/52039816208/job/160909891913) reached the 720-second suite limit just after the natural-language tests passed (job log lines 14410–14416). The grammar workspace and lifting suites took 239 and 259 seconds respectively. In [run 52038439100](https://github.com/link-foundation/universal-translator/actions/runs/52038439100) they took 128 and 148 seconds. Lifting repeated the same read for seven destinations. The matrix now reads each source once for those writers and still compares every emitted program with its golden file. The JavaScript path keeps a full translation check. Both engines build extra concrete records for tracing only when a trace is active. The time budget is unchanged.

The [diagnostic run](https://github.com/link-foundation/universal-translator/actions/runs/52041524934/job/160911961201) took 559 seconds and identified nine unexpected SQL refusals (job log lines 14573–14585). The Rust test replayed a typed program as parser output and disabled inference. The formal reader then added `memberLanguage`, a temporary field normally consumed by inference. Whole-program SQL patterns correctly reject extra fields. The test now asks `unsupported_concepts_of_meta` about the original typed program and translates the original source. All nine cases remain in the reference contract. No SQL pattern was relaxed.

[Run 52043898043](https://github.com/link-foundation/universal-translator/actions/runs/52043898043) cleared the nine SQL cases. Lines 27477–27480 identified a separate support reporting mismatch. Rust to Python also has a source reader. The test now uses the source API for that route. Lines 34159–34179 showed HTTP 503 while loading the ILAsm scanner. The fallback retrieves the same file at the same commit via the GitHub contents API and requires the pinned digest. The regression tests simulate the outage and reject a corrupt response.

[Run 52043894068](https://github.com/link-foundation/universal-translator/actions/runs/52043894068) spent over eighteen minutes fetching the test checkout before Bun was cancelled at line 31207. Test checkouts now omit archived compressed logs and keep both parents. The [native job](https://github.com/link-foundation/universal-translator/actions/runs/52043894068/job/160920005476) exposed missing runtime imports in Objective-C, Fortran and Bash (job lines 2158–2168 and 3886–3890), plus headless interpreter failures in collection errors, early returns and string ordering (1975–1980, 2669–2677 and 3064–3067). Native linking now examines the emitted imports. Strict compilers also caught unused helpers and empty closure environments. All 48 targeted translations across these languages passed locally, along with 17 closure checks including reading previously generated programs.

[The Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52046789227/job/160931652423) passed after the source and diagnostic changes. The suite took 453 seconds. In the [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52046789227/job/160931652462) lines 8651–8658 reported a missing explanation of the test timeout. Lines 12772–12794 showed that the sparse checkout also excluded the compressed Rosetta audit inputs. The checkout now includes the JSON Lines files while skipping archived diagnostics. Git's sparse checkout rule check selected both audit inputs. The three focused suites passed 110 tests.

[The integer comparison job](https://github.com/link-foundation/universal-translator/actions/runs/52046789227/job/160937561153) stopped before native execution at lines 2073–2079. Adding the GameMaker input runtime introduced an override for ReadLine. The independent fixture builder selected this partial table for every operation, leaving TextLength, TextItem and TextCompare undefined. The builder now overlays individual input methods on the base definitions. Run `bun experiments/issue-57-session/build-input-programs.mjs --check` to check all 46 comparison inputs and 47 palindrome inputs. The new workflow regression reproduced the exception before the fix and passed under Bun and Node afterward.

### Native timeouts and Fortran regressions

[Arithmetic run 52046789227](https://github.com/link-foundation/universal-translator/actions/runs/52046789227/job/160937561119) reached its 1,200 second limit at lines 2056–2060. The last completed comparison used Swift. The next scheduled Scala command had no start marker. The logs establish where progress stopped but do not prove why. Running `scalac` followed by `java` now avoids the script launcher for plain output as well as stdin. The Scala entry regression failed on the previous command and passed after the change. Both Scala 2.13.18 and 3.10.1 produced the expected outputs for pages 2221 and 1658. Set `ROSETTA_VERBOSE=1` for per-stage start markers. The native arrays and core jobs finished in 849 and 972 seconds. Rebalancing three jobs preserved the same 348 page and compiler pairs and their existing budgets. A fresh full native run is still needed to measure the effect.

The [Fortran inputs](typed-recipes.md) exposed dropped array writes, a missing radix adapter and ten missing filesystem cases. The two readers now recognize the same mutable parameters and path operations. The optional POSIX submodule reuses the C implementation. Run `bun experiments/issue-57-session/radix-native.mjs fortran` for 210 signed boundary checks, and `node experiments/issue-89/native-regressions.mjs fortranArrayReturns fortranGuardedArrays fortranTextArrays` for bounds-checked execution.

To reproduce the target failures, run `ROSETTA_VERBOSE=1 bun experiments/issue-57-session/probe-rosetta-targets.mjs 889,2337,9712,9753,9920,13823 fortran -`. Initial failures included an untyped empty constructor, integer kind mismatches, the name `size` shadowing the intrinsic, and nested writes to the same unit. Even after ordinary execution passed, `gfortran -fcheck=all` detected index 10 above the upper bound 9 on 889 and index 0 below the lower bound 1 on 2337. Both writers now give literal arguments writable local storage and sequence guarded logical operands before reading a subscript. All six targets passed locally with the JavaScript writer, including bounds-checked reruns of both sorting cases. The paired tests in `array-growth.test.js` and `array_growth.rs` check that the readers preserve the original meaning.

The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52066253718/job/160991190086) reported the first of 40 mismatches at lines 1740–1747. Each difference was confined to the Fortran local `size`. The writer must reserve that name when it emits the array intrinsic. The independent scalar fixtures can keep the local because they never call the intrinsic. Both the minimal test and page 781 failed before the correction. All 40 regenerated source maps match their pinned files again.

The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52066253718/job/160991190061) reported `MakeDirectory` becoming `Call` at lines 14755–14784. The reader checked for the library import but its list of languages using snake case omitted Fortran. Run `cargo test --test ontology retains_path_operations_and_the_byte_count_in_both_directions` and `bun test js/tests/standard-input.test.js` to check both imported operations and the unrelated call without an import.

### Open scope

Run `node scripts/check-rosetta.mjs inventory` to distinguish complete contracts, drafts and missing pages. The pinned inventory currently has 640 populated contracts, 567 priority drafts, 586 missing pages and no stale contracts among 1,793 pages. The published examples and candidate matches are leads only. Even a complete fixture would still require successful translation and execution checks. The live inventory returned HTTP 403. A pinned scan cannot detect subsequent membership changes. The request for every task also includes cryptanalysis and credential attacks that are outside the implemented scope. Full catalog support and unrestricted language parity remain unverified.
