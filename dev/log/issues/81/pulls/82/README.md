# Seven reports in one translator revision

[Issue 81](issue-81.json) asked for all seven children in [PR 82](https://github.com/link-foundation/universal-translator/pull/82) and explicitly excluded expanding Rosetta Code coverage. These are the [child records](issue-81-subs.json). Each directory includes its request, comments and sub-issue inventory. The initial [PR snapshot](pr.json), [conversation](issues-82-comments.json), [inline comments](pulls-82-comments.json) and [reviews](pulls-82-reviews.json) record the starting state. The [preceding PR](related-pr.json) introduced partial translation and live execution. A successful fragment should use those paths without producing untranslated comments.

## Timeline and requirement index

Times are UTC in December 2026. Each linked study maps the original wording, follow-up, implementation decisions, external references, dependencies and verification to the code.

| Date | Report and scope |
| --- | --- |
| 11, 11:25 | [66](../../../66/pulls/82/README.md) asks for questions as functions, model projections, standard queries and system, firmware, driver, web and program interfaces. Discover missing context from ranked public evidence, verify and explain the result on reverse translation. |
| 23, 09:11 and 09:19 | [75](../../../75/pulls/82/README.md) requests site documentation and adds the last Docs tab, short README, detailed guides and manual test path. |
| 23, 09:11 and 15:16, edited 25, 13:58 | [76](../../../76/pulls/82/README.md) adds Elixir, Crystal, Hebrew, Rattle and Agda and alphabetical language groups. |
| 23, 11:09 and 25, 13:58 | [77](../../../77/pulls/82/README.md) adds Blood and Kova, dedicated branded target pages, four panes, a lock, shared UI and search metadata. |
| 23, 15:45 and 15:50 | [78](../../../78/pulls/82/README.md) reproduces the recursive C to C++ failure. The acknowledgement adds no further example. |
| 24, 15:38 | [79](../../../79/pulls/82/README.md) covers scope, typo recovery, maps, references, all demo fragments, layout modes and screenshot input. |
| 24, 16:00 | [80](../../../80/pulls/82/README.md) covers shared settings controls, mobile input, highlighting, pane sizing, scrolling and the [upstream report](https://github.com/link-foundation/ui/issues/355). |
| 24, 17:03 and 25, 21:26 | Issue 81 groups the work and the prepared PR opens. Begin by reproducing the failures, then change readers, shared operations, writers and consumers together. |

## Investigation and verification

- Compare [before](before.txt.gz) with [after](after.txt.gz). The C reader stopped at a character literal on line 16. The C++ reader rejected the first address operator on line 7. Python lost a definition or stopped at the malformed comparison. The map update remained an unknown member and Rust passed a clone. The new trace shows which meaning reached the writer. Use DEBUG=1 node experiments/issue-81/reproduce.mjs and the [compiler commands](compile.sh) from the root with LOG set to a temporary directory.
- Check nearby behavior and investigate failed runs before widening a rule. [Run 51852197276](https://github.com/link-foundation/universal-translator/actions/runs/51852197276) exposed drift in pre-existing controlled profile digests and lint findings. [Run 51853267188](https://github.com/link-foundation/universal-translator/actions/runs/51853267188) exposed 16 Bun failures and an ownership mismatch in a Binomial transform read-back. Narrow C fallback to preserve diagnostics, model replacement separately from a shared write, and preserve the original set of Rosetta contracts. The 21 targeted regressions passed, followed by [the draft checks](https://github.com/link-foundation/universal-translator/actions/runs/51854354133).
- Test the actual registered language entries and generated pages. Compare screenshots before and after changes in the [gallery](../../../../../../docs/screenshots/issue-81/). The settings defect also reproduced in an isolated component, so the upstream report includes its own reproduction, host workaround and proposed change.
- Public search and target execution are distinct. See the [question evidence](../../../66/pulls/82/README.md) for controlled experiments and provider availability. No external snippets execute as part of discovery. The scope of each new language is explicit in the [profile matrix](../../../../../../docs/scalar-languages.md).

The diagnostic archives are gzip-compressed text. Use gzip -cd to inspect them. The case studies retain the original reports and images, experimental outputs, relevant CI excerpts and source references. CI links retain the complete job context. The changeset prepares a minor release through the existing pipeline.

## Review and second investigation

[The 25 December review at 22:05, expanded at 22:12](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077518609) asks for indented Links Notation, automatic conversion and recursive definitions in place of fixed word sequences. The reference to Simon Williams' associative model guided how we represent shared identities and the relationships between them. The algorithms can follow the same links across source languages.

| Area | Cause, change and evidence |
| --- | --- |
| Parity | One JSON line per module obscured conflicts inside a record. The inventory generator now writes a nested manifest and indented shards. The migration test reads the old commit and compares all 4,734 decoded records. The CLI still accepts a legacy file and can emit JSON for machine clients. |
| Examples and templates | Convert the scalar programs and controlled profile list automatically, verifying every character and the original order. The [question study](../../../66/pulls/82/README.md) compares 106 previous expressions to the results of composing node references, slots and literals. The same graph drives both translation directions in both engines. |
| Ontology | [Definitions](../../../../../../docs/ontology.md) now derive recursively related sets by fixed-point iteration. Check relation ranges and named source bindings. Resolve common C functions through the same members on both sides. Test missing references, types, cycles and constructors, including temporary nodes, layout and pointer forms. |
| Operations | [Operation links](../../../../../../data/definitions/operations.lino) refer to library members. Follow their meanings to the signature and result and resolve borrowed arguments by name. Generate the 28 I/O and 16 collection contracts with node scripts/build-operation-sources.mjs. The runtime import format remains byte-identical because ordered JSON imports are themselves inputs to the module translator. Test missing members, result types, parameters and invalid indices. |
| Project boundaries | Keep public JSON interfaces, manifests, dependency locks, raw evidence and pinned third-party data in their original formats. Syntax terminals, API names and prose glosses are explicit leaves. The local graphs validate references within their domains. The [upstream definition loader](upstream-meta-ontology-33.json) skips unknown neighbors and the [upstream example registry](upstream-meta-language-279.json) stores a sentence separately from its constituents. Each report includes a reproducible case and a compatible change for that repository. |

Run node experiments/issue-81/check-parity-migration.mjs ca8608543 to check the original inventory. The other importers are experiments/issue-81/convert-examples.mjs and experiments/issue-81/convert-operations.mjs. Use the build scripts for subsequent edits. See [migration and regression evidence](review-checks.txt.gz).

At 22:13 the [browser run](https://github.com/link-foundation/universal-translator/actions/runs/51855462093/job/160317937015) exposed [pointer interception](../../../80/pulls/82/README.md). At 22:15 [Cargo packaging](https://github.com/link-foundation/universal-translator/actions/runs/51855462273/job/160318729062) missed two test inputs. Register the six integration suites in the explicit test list, include the two converted files in the package and verify all 222 fixture references.

## Whole-document references

At 22:31 UTC on 25 December, [the second review](https://github.com/link-foundation/universal-translator/pull/82#issuecomment-8077977517) identified that the parity writer defined implementations repeatedly. The parser accepts a forest and the old round-trip test compared forests. The resolver, which interns each decoded name in a single document, rejected this graph. Reproduce by adding a colon after implementations in both entries of the [reference example](../../../../../../docs/link-definitions.md) and running the checker on that file. The [upstream report](https://github.com/link-foundation/links-notation/issues/519) and [snapshot](upstream-links-notation-519.json) describe both the existing resolver and the request for source locations.

- Keep unique names for actual declarations. Use anonymous links with first references for relationships. Only project a relation into fields after parsing. Check definitions on raw links during lint. The tests cover quoted spellings, nesting, cycles and repeated references.
- Check every tracked notation file, including imported Tree-sitter data, grammar mappings, question and ontology graphs, natural language definitions, parity, operations, examples, experimental modules and historical records. The migration scripts compare decoded content. The immutable [upstream input](../../../../../../docs/case-studies/issue-50/data/upstream-bootstrap.lino.txt) retains its original bytes and is labeled as an archival text.
- The [verification log](references.txt.gz) records parity and question preservation, the 19 checked grammar pairs, focused tests and independent resolution of all 402 active documents using links-notation 0.34.0. The regular check uses the pinned 0.31.8 parser. Prior named rule files and stored editor standards remain readable.

The packaging failure on [51855462273](https://github.com/link-foundation/universal-translator/actions/runs/51855462273) lists both omitted fixtures on lines 40094–40097. The subsequent [web job](https://github.com/link-foundation/universal-translator/actions/runs/51857349727) stopped at mappedColours on lines 417–421. See the [reproduction and screenshots](../../../80/pulls/82/README.md). Two further regression tests exercise translating a standalone question and preserving the explicit call following a function declaration in fragment mode.

## Verifying the emitted formats

At 22:54, [the Rust server test](https://github.com/link-foundation/universal-translator/actions/runs/51857349740/job/160325282373) found a mismatch between the two language lists. The registry knew which profiles had scalar support. The Rust JSON writer omitted the flag from both the HTTP response and the CLI. The six missing fields explain every byte of the difference. Compare the returned scalar IDs with the registry even in a Rust-only checkout and keep the full cross-server test.

[Three Bun assertions](https://github.com/link-foundation/universal-translator/actions/runs/51859244757/job/160332323398) still expected definitions for repeated fields. Check the anonymous operation heads, order and definition uniqueness while retaining execution and round trips. The [comparison and test log](listing-tests.txt.gz) includes the 38 focused passes. The [browser run](https://github.com/link-foundation/universal-translator/actions/runs/51859274818/job/160330191795) passed. A separate preview job received HTTP 503 downloading a pinned dependency. [Retrying that job](https://github.com/link-foundation/universal-translator/actions/runs/51859274818/job/160332290169) succeeded on identical code.

## Script names and generated entry points

On December 25 at 23:43 UTC, the [cross-language job](https://github.com/link-foundation/universal-translator/actions/runs/51860814683/job/160342279903) reported six differences per engine for the existing “Start from a main routine” example. Lines 2241–2246 show the wrong call in Julia, Kotlin and C#, and the wrapper's parameters in Java and both Scala versions. Preserving a script's own function exposed a collision with the generated entry point. For example, Julia emitted two functions with the same name and the second called itself.

Reserve the target entry name for functions using the target's entry point convention. The existing spelling pass handles calls and declarations together. Test that the generated text reads back with the original effect and restores the script's function name. The [before and after log](entry-points.txt.gz) includes six failures, all 14 focused passes and the [wider check](../../../../../../experiments/issue-81/entry-points.mjs) across 40 target profiles. Agda uses a pure result expression with output at the top level. The Rosetta inputs and coverage remain unchanged.

## Preview images and the release check

On December 23, [the release job](https://github.com/link-foundation/universal-translator/actions/runs/51187495563/job/158159781767) stopped when the preview job committed five files on main during validation. Its [log and changed paths](previews.txt.gz) show the rejected update on line 393. Keep the release check intact. Include the five CI-rendered previews in this PR so that the release and preview jobs can validate the same files.

On December 26 the [browser suite](https://github.com/link-foundation/universal-translator/actions/runs/51868722311/job/160360456333) passed on the updated localized controls. The [pinned Chromium render](https://github.com/link-foundation/universal-translator/actions/runs/51868722311/job/160360456652) shows the whole Russian language label in light and dark themes. The default preview is an exact copy of English light. Compare the next preview run to the recorded hashes to check for drift.

## Terminal fixture verification

On December 26 the [colour check](https://github.com/link-foundation/universal-translator/actions/runs/51860814683/job/160342284974) at lines 465–469, [terminal check](https://github.com/link-foundation/universal-translator/actions/runs/51860814683/job/160342284946) at 439–444 and [cursor check](https://github.com/link-foundation/universal-translator/actions/runs/51860814683/job/160342284940) at 441–446 reported eight missing source files per task. Both engines succeeded on the actual executions. The terminal script validated the growing list of live profiles against the original 123-profile contract.

Reproduce with `bun experiments/issue-57-session/audit-contracts.mjs - 6078 5908 5909`. The [reports and focused checks](terminal-probes.txt.gz) show the three groups passing with the shared probe list. The regression test compares that list to the independent sources, removes French and both binary fixtures in turn, and verifies that the full 131-profile inventory continues to show the eight gaps. No Rosetta coverage was added.

## CLI parity for the six new programming languages

The [portable syntax job](https://github.com/link-foundation/universal-translator/actions/runs/51860814683/job/160342284949) checks that every language outside the native source fixtures has dedicated CLI comparisons. On December 26 at 00:49 UTC, lines 1351–1366 showed that six new languages lacked these cases. The native fixtures include mutual recursion, outside the scalar subset. Keep the existing checks and add comparisons using the independent [addition examples](../../../../../../examples/scalar/functions.lino).

Run `bun experiments/verify-syntax-exchange.mjs --scalar-only` with the debug CLI available. Check both readers on handwritten sources, compare both writers byte for byte, compare both readers on generated sources and execute the resulting JavaScript. The [focused checks](scalar-parity.txt.gz) passed for all six languages with the [tested Rust artifact](https://github.com/link-foundation/universal-translator/actions/runs/51868722245/job/160372624963). The [loader wrapper](../../../../../../experiments/issue-81/run-ci-cli.sh) lets a compatible host use extracted x86-64 libraries without changing its system installation.

The same archive records a separate checkout cancellation on lines 895–896 of the Security log. The [npm audit](https://github.com/link-foundation/universal-translator/actions/runs/51868696663/job/160369577742) passed on retry in 22 seconds with no change to the commit or job budget.
