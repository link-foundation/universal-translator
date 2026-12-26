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
