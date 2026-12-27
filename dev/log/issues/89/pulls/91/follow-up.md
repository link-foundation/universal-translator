# Acceptance audit after the second request

The [author’s follow-up](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753) adds requirements to the [original plan](README.md). The [two author comments](issues-91-comments.json) and [edited issue](issue-89.json) are the inputs to this audit. Both issues have empty comment and sub-issue lists. The first comment explicitly adds [issue 83](issue-83.json). The session-log, status and resource notifications contain no additional product requirements.

## Plan and checks

| Requirement | Implementation and verification to inspect |
| --- | --- |
| Match every feature, bug fix, check and documentation change across languages and editions | Compare the registered profiles and ontology with the executable reference, portable and native suites. Track explicit capability refusals separately. |
| Support every Rosetta Code task, including unfinished pages, in every language | Count complete revision-bound input contracts. Test readers, writers and independent execution. Fail on missing pages, missing languages or partial verification. |
| Fail CI on outstanding requirements, including on this PR | Test the failure path with a missing contract. Inspect the actual job conclusions on the current SHA. Report freshness and pinned completeness separately. |
| Import, compose and override the best available grammar sources | Check digests, conflicts, unclassified rules, negative parses and semantics against the catalog. |
| Replace text substitutions with recursive reasoning in the meta ontology | Inspect the shared operations and their typed fields. Exercise nested calls, ordinary user calls, reversed transformations and unsupported inputs. |
| Evaluate the associative data model and use Links Notation | Check whether generic traversal can derive behavior from relationships in the ontology. Check that a new relation is usable by both engines. |
| Keep rules before and after parsing and before and after emission | Test each boundary and verify the tree rules leave the original token stream intact. Preserve compatibility with existing rules. |
| Separate language-specific, generalized and target-specific forms | Follow one program through reading, normalization, target adaptation and emission. Compare the result with ordinary translation. |
| Switch both comparison panes between forms, defaulting to generalized CST | Check original source recovery including trivia, partial text, reverse editing, interface locales, browser behavior and non-execution of incomplete trees. |
| Exercise every demo control including random WebAssembly generation | Reproduce the deterministic failure and review [browser and execution evidence](demo.md). Exercise the changed controls in a browser. |
| Review the complete history, current main runs, warnings, false positives and false negatives | Preserve the historical index and failure analysis in the original plan. Compare main and branch SHAs, job logs and reviews on each push. |
| Use bulk work, preserve the case study and deliver in one PR | Use all three available parallel agent slots with the requested model and low effort. Coordinate with the main engine work. Commit and verify on PR 91 only. |

A successful check on a finite program suite establishes coverage of those programs only. Missing inventory or missing native verification cannot be credited as completed parity.
