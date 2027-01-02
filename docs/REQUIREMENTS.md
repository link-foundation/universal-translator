# Open requirements

The Issue 16 acceptance inventory records the original wording, implemented
subsets and historical references. Each item below needs executable evidence
before it can be checked off. Completed groups are stored in
[the requirements archive](requirements-archive).
[Issue 16 acceptance inventory](case-studies/issue-16/REQUIREMENTS.md)

## UT-16.2 Complete concrete layout and comment coverage

- [ ] Audit grammar productions that carry comments and trivia across formal, natural, query and machine grammars. The [registry audit](../dev/log/issues/89/pulls/91/trivia.md) exercises five layouts per profile and four more in each of the 138 non-query profiles, including repeated comments and simultaneous file, declaration and main statement comments. Further grammar-specific cases remain open.
- [ ] Verify lossless source bytes around translated comments in every applicable production and edition.
- [ ] Verify terminology, grammatical agreement and distinct source regions for comments split or reordered by a target.

## UT-16.3 Complete semantic line and region mapping

- [ ] Audit alignment through formal, natural and machine expansion, including declaration references, argument order, ambiguity and partial recovery. The [region audit](../dev/log/issues/89/pulls/91/regions.md) distinguishes precise argument positions from statement-level mappings.
- [x] Reproduce and fix the reported Monaco gutter highlight below the last source line. [WebKit reproduction and pixel regression](case-studies/issue-16/GUTTER-INVESTIGATION.md#page-selection-in-webkit) cover page-wide selection. The original Safari gesture is unknown.

## UT-16.5 Compose controlled prose and comment agreement

- [ ] Generalize recursive expressions and clauses beyond the verified Russian grammatical cases while preserving referent identity. The words of each wording govern the case of the slot after them, so profiles inflect by their own wordings. [Agreement case study](case-studies/issue-16/AGREEMENT.md)
- [ ] Compose natural and formal terms from a recursive ontology and grammar, replacing the task-specific patterns in the natural standards.
- [ ] Audit qualified terms, inflection and ambiguous clause boundaries in both translation engines and every applicable edition.

## UT-16.7 Preserve operators and runtime contracts

- [ ] Inventory operators by source grammar, target grammar, operand type and edition. The [directed matrix](../dev/log/issues/89/pulls/91/operators.md) enumerates typed scalar signatures. Other operator families and native behavior need separate verification.
- [ ] Preserve integer widths, overflow, zero divisors, signed zero, evaluation order and real arithmetic, with native comparisons at contract boundaries.
- [ ] Verify every operator and supported lowering with cross-language round trips and observable-effect tests.
- [ ] Audit mutable container bindings, element mutation and aliases across languages. The [mutation tests](../dev/log/issues/89/pulls/91/container-mutations.md) cover local growth and rebinding across 66 formal profiles. Up to three successive conditional rebindings to known arrays or scalar array literals preserve the order of reads and writes. Longer loop-free chains over local integer arrays use offsets when all accesses are known to stay in bounds. Escaping aliases and more general control flow remain open.

## UT-16.8 Complete framework and exception translation

- [ ] Verify framework-independent translation for annotated parameters, nested generics and chained member calls across targets.
- [ ] Preserve exception values, matching, rethrow and cleanup across the remaining formal, controlled-natural and machine targets. [Local C++ integer handlers](../dev/log/issues/89/pulls/91/follow-up.md#local-c-integer-handlers) cover branching, typed dispatch, bounded status returns and rethrows.
- [ ] Expand class, constructor and object-instance representations and fragment round trips. [JavaScript–Rust record constructor fragments](case-studies/issue-16/RECORDS.md) and [linear read-only instance programs](case-studies/issue-16/RECORDS.md#complete-programs) are covered in both engines.

## UT-16.9 Complete grammar coverage and language editions

- [ ] Extend the executable grammar workspace to full upstream productions and semantically faithful adapters with lossless CSTs.
- [ ] Implement and verify the missing top-50 language grammars and editions, including controlled natural grammar variants. The [regex edition audit](../dev/log/issues/89/pulls/91/regex.md) checks 139 profiles by readback. Native Swift 1 verification still requires a historical compiler.
- [ ] Preserve scoped source declarations, calls and imports when translating standard and other libraries.
- [ ] Read binary machine formats and implement supported machine and bytecode editions with finite native fixtures. Straight-line WebAssembly 1.0 and JVM class files from Java 8 through 21 are covered.

## UT-16.12 Complete questions and query contracts

- [ ] Preserve introspection across remaining programming, natural, SQL and LINQ targets.
- [ ] Implement runtime-equivalent schema and dialect behavior, including nulls, typing, coercion and broader query clauses. The verified nullable subset now includes inclusive and negated range predicates and explicit membership lists. [Query case study](case-studies/issue-16/QUERIES.md)
- [ ] Verify composition of questions with scoped predicates, multiple clauses and projections. The [query checks](../dev/log/issues/89/pulls/91/questions.md) cover successive filters, LINQ continuations and limits on reflection.

## UT-16.18 Expand inherited program coverage

- [x] Increase verified Rosetta Code coverage by more than 100 distinct task types against the existing baseline. The [paired native comparisons](../dev/log/issues/89/pulls/91/rosetta-originals.md) cover 101 distinct pages, including 46 additional published JavaScript solutions. [Task list and output evidence](case-studies/issue-16/ROSETTA-CODE.md#verified-rosetta-tasks-beyond-the-baseline)
- [ ] Extend original-source round trips and behavioral equivalence through all 1,758 historical Rosetta Code tasks, including strings, data structures, I/O, objects and concurrency.
- [ ] Finish native Portable Object Compiler collection translations through the remaining target families.
- [x] Deliver the verified portable Meta Language commands in the default JavaScript package. The npm artifact includes the pinned 1.0.0 engine, and the JavaScript, Rust, Lean and Rocq fixtures pass direct and CST-mediated interoperability checks.
- [ ] Recheck previously delivered historical criteria using the sources indexed in the Issue 16 acceptance inventory.

## UT-16.18.1 Track external package availability

- [ ] Install the standalone Meta Language 1.0 npm release once upstream publishes it. [Meta Language issue 230](https://github.com/link-foundation/meta-language/issues/230) closed on 2026-12-29. The [registry check](../dev/log/issues/89/pulls/91/follow-up.md#standalone-meta-language) still returned npm E404 for that version.

## UT-16.22 Maintain issue evidence and verification

- [ ] Update the case study with current investigation evidence, requirement decisions, exact reproductions and final-commit CI.
- [ ] Verify that the default-branch pipeline exposes required human actions explicitly and that all checks pass at the final issue-branch commit.

## UT-57.1 Complete Rosetta Code conformance

- [ ] Complete reviewed behavioral contracts for every programming and draft task in the pinned catalog and verify live membership.
- [ ] Verify strict recursive ontology round trips and independent behavior across all supported languages, editions and binary input formats in both implementations.
- [ ] Record passing full conformance and reviewed evidence on the issue branch. [Issue 57 case study](case-studies/issue-57/README.md)

## UT-99.1 Recheck requirements from every issue closed by a merge

The [merge inventory](../dev/log/issues/99/pulls/102/history/README.md)
binds each H number below to an issue, its complete wording, its comments
and its closing pull request. A box tracks the current verification of that
scope. An unchecked box can include previously delivered behavior that
still needs a regression check. The [inherited criteria](case-studies/issue-16/data/inherited-requirements-readable.txt)
and [issue 16 inventory](case-studies/issue-16/REQUIREMENTS.md) retain
the earlier breakdowns. Keep the original qualifications, options and
counterexamples when testing each item. Link evidence for every check.

### Foundational requirements

- [ ] H1.1 Verify dependent readings, ambiguity, referent identity, narrowing types, quantified uncertainty and corpus frequencies in formal and natural language.
- [ ] H1.2 Round-trip the original examples through the shared meta language, including Portable Object Compiler, library source, machine and bytecode forms, and popular programming languages.
- [ ] H1.3 Check the default context-dependent mode, same-effect alternatives, comment and identifier adaptation, common libraries and layered project, organization and style rules.
- [ ] H1.4 Check the paired JavaScript and Rust implementations, portable Meta Language integration, associative architecture and original distribution requirements against the inherited evidence.
- [x] H2.1 Reconcile the original unscoped npm request with the later ownership directive. Verify the package, executable, examples, docs, tests, pack and release checks contain no template identity. [Evidence](../dev/log/issues/99/pulls/102/README.md#published-package-identity)
- [x] H2.2 Verify the bootstrap release, OIDC trusted publisher, registry lookup and executable version on the approved package name. [Evidence](../dev/log/issues/99/pulls/102/README.md#published-package-identity)
- [x] H6.1 Check both meta views, editable fragments and random algorithms, languages, functions and statements, including the ordering and removal of the redundant sentence action. [Evidence](../dev/log/issues/99/pulls/102/README.md#random-actions-and-pane-alignment)
- [ ] H6.2 Verify semantic primes, dialect and edition selection, UI languages, skins and themes. Edit, save and reuse standards, dictionaries and custom variants.
- [ ] H6.3 Preserve CST layout and independently selected comment languages. Recheck the inherited issue 1 requirements.
- [x] H8.1 Test Russian comparison variants, default detection, partial translation with visible gaps and configurable rules at every stage. [Evidence](../dev/log/issues/99/pulls/102/russian-audit.md)
- [ ] H8.2 Verify published Rosetta solutions through the full finished task dataset.
- [ ] H10.1 Compare complete workflow trees with the requested language templates and CI guidance. Resolve warnings, errors and both kinds of false result.
- [x] H12.1 Exercise varying input sizes, aligned editors and controls, wrapping, custom Monaco highlighting, standards tabs, skin changes and placement of explanatory text. [Evidence](../dev/log/issues/99/pulls/102/README.md#random-actions-and-pane-alignment)
- [x] H12.2 Check Links Notation defaults for rules, standards and settings, with unique named definitions and correct repeated relations. Reassess inherited gaps and upstream UI defects. [Evidence](../dev/log/issues/104/pulls/105/links-notation.md)
- [ ] H14.1 Verify default lossless CSTs, whitespace, comment translation, synchronized Monaco folding, selection, cursors, scrolling and settings placement.
- [ ] H14.2 Check deeper recursive dictionaries, parsed comment meanings, questions, readable generalized meta forms, assembly dialects, Rosetta coverage, prior art and inherited work.
- [ ] H16.1 Recheck acceptance rows 16.1–16.8 for roles, trivia, mappings, Java interpolation, inflection, comment vocabulary, operators and Spring syntax.
- [ ] H16.2 Recheck 16.9–16.17 for grammar transformations, detection, mutation, introspection, exceptions, source correction, compositional translation, reports and gutter behavior.
- [ ] H16.3 Recheck 16.18–16.24 and the archived follow-ups for inherited work, prior art, CSTs, architecture, investigation, tracing and upstream reports.
- [ ] H18.1 Verify formal recursive ontology definitions, grammar import and architectural changes against all inherited issue and PR requirements.
- [ ] H18.2 Reconcile the 80% milestone with full Rosetta coverage. Verify successor issues, self-translation, multirepository synchronization, custom rules, styles and CI evidence.

### Language capabilities and verification

- [x] H20.1 Check function types, arguments and results, closures and target-specific capture or explicit lowering limits. Run the four named tasks natively and compare both engines and goldens. [Evidence](../dev/log/issues/99/pulls/102/README.md#native-callable-and-real-programs)
- [x] H21.1 Check typed record declaration, construction, field reads and writes, map ordering, stacks, queues, declared support and the four named native programs. [Evidence](../js/tests/records.test.js)
- [x] H21.2 Verify append and push in both fragments and whole programs, with one growth concept and declared fixed-size limits. [Evidence](../js/tests/array-growth.test.js)
- [x] H22.1 Check real arithmetic and shortest printing in machine languages, Bash precision or declared limits, Rocq printing, typed real array inference and readback, support data and goldens. [Evidence](../dev/log/issues/99/pulls/102/follow-up.md#real-number-verification-for-issue-22)
- [x] H23.1 Check shortest round trips or the documented normalization in Fortran, Pascal, Ada and Lean. Preserve whole-real source conventions and natural-language type identity. Verify support data and goldens. [Evidence](../js/tests/real-printing.test.js)
- [x] H24.1 Verify safe growing text outside print in C, Objective-C, Pascal, Fortran, Ada and Zig, including capacity, repeat-a-string readback, support data and goldens. [Evidence](../experiments/issue-99/history.mjs)
- [x] H25.1 Verify Rust owned text inference, concatenation, borrowed arguments, readback, support data and the repeat-a-string golden. [Evidence](../js/tests/rust-texts.test.js)
- [x] H26.1 Test Unicode scalar length, indexing, substring, iteration and comparison, UTF-8 decoding, declared capabilities and all six named native tasks. [Evidence](../js/tests/text-operations.test.js)
- [x] H27.1 Check stdin, file reads and writes, argv and platform lowerings. Compare stdout and output files against fixed inputs for all four named examples. [Evidence](../js/tests/io.test.js)
- [x] H28.1 Resolve standard library members by ontology across Rosetta examples and name the exact unresolved member in diagnostics. [Evidence](../dev/log/issues/99/pulls/102/README.md#library-members-methods-and-concurrency)
- [x] H29.1 Check query, record and native entry capabilities from typed terms in both engines. Compare unsupportedConcepts with actual refusal for every example and target. [Evidence](../js/tests/ontology.test.js)
- [x] H30.1 Verify objects, methods, thread and network operations, per-target support decisions and the four native examples for classes, polymorphism, concurrency and sockets. [Evidence](../dev/log/issues/99/pulls/102/README.md#library-members-methods-and-concurrency)
- [x] H31.1 Import tree-sitter grammars and node types to Links Notation, map concepts and surface syntax, report uncovered productions, and test generated readers and writers against CST regressions starting with JS, Python and Rust. Audit upstream licenses. [Evidence](../dev/log/issues/104/pulls/105/grammar.md)
- [ ] H32.1 Translate all engine JavaScript sources to Rust, record per-file diffs and missing capabilities, then enforce regeneration for every derived module. [Per-file audits](../dev/log/issues/104/pulls/105/self-translation.md)
- [x] H33.1 Check the parity inventory against each public function, rule set, golden and support declaration, both engines against shared files, and reusable sync diagnostics against other repositories. [Evidence](../dev/log/issues/104/pulls/105/history-audits.md)
- [x] H34.1 Measure slow JVM and .NET compilation on ordinary and slow runners. Verify the chosen batching, sharding or compiler reuse preserves native checks within budget. [Evidence](../dev/log/issues/99/pulls/102/README.md#native-compiler-budgets)
- [ ] H50.1 Verify recursively defined meanings for formal and natural languages, without hardcoded string templates. Check Meta Ontology and Meta Language integration, documented upstream blockers and any temporary download and patch mechanism.

### Reproductions, releases and user interfaces

- [x] H52.1 Auto-detect Lean rather than Pascal for the supplied sumTo fragment, then translate its recursive match to Rust. [Evidence](../js/tests/fragments.test.js)
- [x] H53.1 Translate the explicit Lean sumTo example to Rust without losing multiline match arms or inventing a do block. [Evidence](../js/tests/fragments.test.js)
- [x] H54.1 Preserve 1000111222333444555 plus one from English to Python without rounding the literal. [Evidence](../js/tests/integer-arithmetic.test.js)
- [x] H55.1 Detect the Russian arithmetic fragment and preserve its 1000111222333444555 operand in Python. [Evidence](../js/tests/natural-wordings.test.js)
- [x] H56.1 Preserve Python integer 1000111222333444544 in C and verify the resulting type and value. [Evidence](../js/tests/integer-arithmetic.test.js)
- [ ] H56.2 Recheck issue 65, release readiness and the CI diagnostics listed in the follow-up, accounting for later stricter inventory rules.
- [ ] H57.1 Verify every Rosetta task with deep recursive ontology and behavior before completion. Keep the full UT-57.1 gate. [Machine inputs](../dev/log/issues/104/pulls/105/machine-inputs.md)
- [ ] H59.1 Verify change-aware Linux CI, Bun and Rust coverage, preserved platform code, best practices, warning and failure classification and upstream template reports.
- [x] H65.1 Translate the supplied Rust file to Python in project context, preserving imports, modules, unresolved dependencies, sort semantics and the maximum valid surrounding code. [Evidence](../js/tests/rust-python.test.js)
- [ ] H66.1 Translate questions into parameterized answering functions and explain the expanded meaning on return. Test simple idiomatic answers across languages, data models, query formats and APIs. [Question arguments](../dev/log/issues/104/pulls/105/question-inputs.md)
- [ ] H66.2 Verify target context discovery with public examples, libraries and Formal AI experiments before relying on proposed answers.
- [ ] H67.1 Compare the listed predecessor projects and their PRs, assess SQL and GraphQL simplifications, and preserve equivalent failure states, empty input and the smallest untranslated region.
- [ ] H67.2 Verify continuous two-way editing, language changes, exact selection, context-sensitive language names, nested Links Notation, recursive rules and CLI, API and Docker parity.
- [x] H67.3 Verify the four panes, worker execution, WebAssembly preference, JavaScript fallback, configurable ten-second timeout, diagnostics, console and graphics, and previous output during recomputation. [Evidence](../dev/log/issues/99/pulls/102/follow-up.md#preserving-output-during-execution)
- [ ] H69.1 Recheck Pages deployment and visible release identity. Test modern UI components, tabs, controls, themes, skins, locales and upstream issue workarounds.
- [ ] H71.1 Reproduce the Pages release path, audit all CI failures and diagnostics, and preserve the later mandatory Rosetta checks despite the earlier warning exception.
- [x] H75.1 Test the site documentation tab, concise README, linked feature details and a manual installation and testing quick start. [Evidence](../examples/universal-app/e2e/responsive.e2e.mjs)
- [x] H76.1 Verify Elixir, Crystal, Hebrew, Rattle and Agda and alphabetical ordering inside every language group. [Evidence](../js/tests/scalar-languages.test.js)
- [x] H77.1 Verify Blood and Kova support and branded, discoverable landing pages for each language with shared UI, four panes and locked targets. [Evidence](../js/tests/universal-app-targets.test.js)
- [x] H78.1 Check the original C to C++ recursive key search, parser callbacks, pointer updates, static and dynamic paths and failure behavior. [Evidence](../experiments/issue-81/check.cpp)
- [ ] H79.1 Test the supplied main, malformed-call, module and mutation examples, preserving argument passing and effects in programs, functions, statements and expressions across the random demo set.
- [x] H79.2 Verify real meta translation, dictionary and sequence representations, nested layout with comments, CST default and optional AST. Reproduce the linked screenshots and assess image input. [Evidence](../dev/log/issues/99/pulls/102/README.md#screenshot-and-concrete-syntax-replay)
- [x] H80.1 Test font controls, mobile and tablet Monaco, pane alignment and viewport stability under swipe and zoom. Track shared defects with the UI project. [Evidence](../examples/universal-app/e2e/responsive.e2e.mjs)
- [x] H81.1 Reconcile the full sub-issue and comment scope of PR 82 against its delivery, including the original exclusion of new Rosetta coverage. [Evidence](../dev/log/issues/104/pulls/105/history-audits.md)
- [x] H85.1 Test whole-document Links Notation ownership with two implementation records, duplicate definitions and grammar escapes. Verify checker availability and severity choices. [Evidence](../js/tests/link-definitions.test.js)
- [ ] H88.1 Check Rattle support against the reported feedback, upstream dependency, grammar source and real test execution. [Compiler runs](../dev/log/issues/104/pulls/105/rattle/README.md) [Verdicts and diagnostics](../dev/log/issues/104/pulls/105/rattle/README.md#entry-points-proofs-and-diagnostics)
- [ ] H89.1 Check full feature, bug fix, grammar import, merge and override parity across languages, docs and UI locales. Recheck historic discussions, default-branch diagnostics, CI enforcement and every WebAssembly demo.
- [ ] H97.1 Test strict TypeScript regex and test-call translation to Elixir, self-readback, all five example strings, source locations for unsupported constructs and matching semantics in every programming language.
- [x] H98.1 Verify the original C macro in C++, including configurable preservation and X-macro conversion to a constexpr array. [Evidence](../js/tests/c-macros.test.js)

### Historical verification

- [ ] H99.1 For all 49 issues, reconcile applicable process requirements for research, contemporaneous logs, timelines, reproductions, alternatives, debugging, upstream reports, work limits and delivery in the requested PR. Record missing historical evidence explicitly. [Merge-time evidence and limits](../dev/log/issues/104/pulls/105/history/process-notes.md)

## UT-104.1 Account for later merges and publication

The [extended audit](../dev/log/issues/104/pulls/105/history/README.md)
records the full conversations, inline reviews and additional conditions
on the H rows above. The four additional issue closures all came from
PR 102. Issue 104 requests delivery of every outstanding item above.

- [ ] H83.1 Check every current task and draft in every language, including independent sources, translation, round trips and native results. Follow UT-57.1. [Inventory](../dev/log/issues/104/pulls/105/README.md#acceptance-and-remaining-work) [Calendars and counters](../dev/log/issues/104/pulls/105/calendars.md)
- [ ] H99.2 Verify many-to-many editor mappings, implicit definitions and strings, symbol contrast, context, custom highlighting, names, layouts and folding through every random example. Check pane resizing, switching during execution, cold and warm loading, labels, inheritance, whitespace, code style and release identity.
- [ ] H100.1 Exercise offline Nix package installation, the installed CLI and contributor shell across the supported platform matrix. Verify the documented commands against the pinned inputs.
- [ ] H103.1 Verify the corrected Anygram example, indented groups and all three rule stages in the first published package containing the changes. Check the registry and Git versions separately.
- [ ] Verify automatic and instant publication from a validated tree, including an intervening preview refresh. Confirm npm, GitHub, container and Pages artifacts agree with the release and smoke checks while incomplete parity and Rosetta reports remain visible.
- [ ] Verify the full Rattle reader, emitter and proofs against the pinned upstream corpus. Include compiled output and independent native proof evidence.
