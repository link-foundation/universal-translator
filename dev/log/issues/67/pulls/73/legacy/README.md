# Legacy survey for issue 67

Each JSON file is named after a linksplatform repository. It records the GitHub REST tree revision, source paths sampled via the contents API and open pull request titles, URLs and head revisions returned by the pulls API. All lists fit on the first page (maximum 20). PR titles were screened for relevance. The Hasura PR descriptions linked below were also reviewed. These are proposals, independent of the default branch code.

## What carried over

[HasuraSQLSimplifier](https://github.com/linksplatform/RegularExpressions.Transformer.HasuraSQLSimplifier) strips HTML spans, simplifies Boolean predicates, removes parentheses and compacts LIMIT. The standalone query mode borrows [whitespace compaction](https://github.com/linksplatform/RegularExpressions.Transformer.HasuraSQLSimplifier/pull/32), [minification](https://github.com/linksplatform/RegularExpressions.Transformer.HasuraSQLSimplifier/pull/34) and [OR false elimination](https://github.com/linksplatform/RegularExpressions.Transformer.HasuraSQLSimplifier/pull/33). Removing parentheses around quoted strings could damage [function calls](https://github.com/linksplatform/RegularExpressions.Transformer.HasuraSQLSimplifier/pull/30). The new scanner preserves parentheses, SQL comments and literal contents. It removes simple trailing AND true and OR false terms, skipping BETWEEN and avoiding rewrites before casts or further operators. It leaves HTML untouched because markup can be query data.

GraphQL uses its own lexical rules for ignored commas, comments and block strings. The inspected Hasura transformer targets SQL. GraphQL support here comes from the issue request. Both operations are text simplifications for review. They do not validate schemas, optimize execution plans or guarantee equivalence across SQL dialects. See js/tests/simplify.test.js for reproducible examples.

## Other source and PR findings

| Repository | Observation and decision |
| --- | --- |
| CSharpToCppTranslatorTestSolution | The project links source from adjacent checkouts. PR 2 proposes parallel branches. Keep self-contained regression inputs so the tests run without sibling checkouts. |
| CSharpToCppTranslator | Custom rules rewrite Platform-specific calls. PR 99 reports regex timeouts. Avoid applying project conventions globally and keep the query scanner moving forward on incomplete input. |
| RegularExpressions.Transformer | File transformation and debug output tests separate traversal from individual rules. PR 57 proposes terminating rules. Query processing uses bounded passes and needs no repeat-until-stable engine. |
| RegularExpressions.Transformer.CSharpToCpp | Staged rules and an empty-line test highlight the importance of empty input. PRs 87, 88 and 95 address const, includes and standard output. Target-specific declarations belong in language emitters. |
| RegularExpressions.Transformer.CSharpToPython | Comment and newline rewrites depend on literal boundaries. Test comment markers inside quoted query arguments separately. |
| RegularExpressions.Transformer.CppToJava | The cout rule handles quoted text. PRs 5 and 6 expand and consolidate output handling. Preserve the shared output operation to avoid duplicating rules for each language pair. |
| java2cpp | Print-to-stream substitutions need to distinguish line termination. Preserve that distinction in the meta representation. |
| cs2py | Loop substitutions suggest testing bounds and steps independently. A syntactic range rewrite alone cannot establish that the induction variable stays unchanged. |
| RegularExpressions.Transformer.PythonToNim | Multiple range forms reinforce the loop concern. Keep target range syntax separate from bound semantics. |
| CodeNetJavaToPythonTranslationExperiment | Sample s000327579 uses scanner input, buffered output, indexed updates and nested arrays. Useful future end-to-end fixture once those runtime operations are supported together. No bulk dataset import. |

The language-pair observations are design and test recommendations. This survey adds query coverage and does not introduce new pairwise converters.
