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

## Decisions and evidence

### The two Meta views

The separation in the request works if a tree can answer two different
questions. Which tokens formed this call, and what operation does it perform?
Keeping only the common operation loses comments, spellings and ambiguity.
Keeping only tokens forces every target to rediscover the meaning. The
[Roslyn syntax model](https://learn.microsoft.com/en-us/dotnet/csharp/roslyn-sdk/work-with-syntax)
provides a useful precedent for retaining nodes, tokens and trivia. The
[MLIR dialect conversion model](https://mlir.llvm.org/docs/DialectConversion/)
distinguishes partial conversion from full conversion to a target's permitted
operations. This distinction matters here when a valid source tree still
contains an unsupported target operation. Both are design references. Neither
is a runtime dependency.

[Simon Williams, The associative model of data](https://doi.org/10.1057/palgrave.jdm.3240049)
is the July 2001 publication identified through
[Crossref](https://api.crossref.org/works/10.1057/palgrave.jdm.3240049).
I could verify the bibliographic entry only. I use “omni-competent” in the
sense proposed in the PR discussion. The
[Links project’s association model](https://github.com/link-foundation/meta-theory/blob/main/drafts/0.0.3/article/09-conclusion.md)
suggests a concrete experiment. Describe an operation through relationships
and let one traversal follow those relationships instead of matching text.

The [ontology](../../../../../../data/ontology/concepts.lino) links
`library-absolute-value` to `AbsoluteValue`. Its `arguments` are expressions,
its signature expects one number and it yields a number. The library reader
can visit that operation inside another call, preserve where its argument
came from and reverse the transformation. A collection operation has one
more discriminator because several procedures share the same node kind.
The tests include ordinary user calls, invalid arities, nested operations,
standard error output and saved trees with multibyte positions. There are
still hand-written rules for individual node shapes, syntax and runtime
bindings. The full ontology and all grammar adapters remain incomplete.

Run the following in the repository root.

```sh
printf '%s\n' 'say("greeting");' | node bin/universal-translator.js translate javascript python - --rules examples/rules/meta-stages.lino
bun test js/tests/meta-forms.test.js js/tests/rules-notation.test.js
bun test js/tests/language-parity.test.js -t 'specialized CST'
```

The first command prints `print("hi", end="")`. The
[example](../../../../../../examples/rules/meta-stages.lino) changes source
text, a parsed callee, the shared output operation, a target text value and
finally emitted text. The staged greeting check exercises 139 profiles.
The [two panes](meta-forms.md) expose both readings in 31 locales. Check
[rule controls before](rules-before.png) and [after](rules-after.png).
The [WebKit regression](../../../../../../docs/case-studies/issue-16/GUTTER-INVESTIGATION.md#page-selection-in-webkit)
removed 16,560 selected pixels below the final line and retained gutter
clicks. Execution worker requests were blocked for that memory-limited
comparison. The real translator ran in both captures. The original Safari
gesture remains unknown. The [WebAssembly replay](demo.md) covers the
reported seed and generator controls. This is finite coverage.

### What the stricter gates found

The earlier successful run on `fdaa5c598` skipped 19 checks. The
[first strict run](https://github.com/link-foundation/universal-translator/actions/runs/52093360082)
failed on incomplete contracts and active requirements. The
[matrix](https://github.com/link-foundation/universal-translator/actions/runs/52093360082/job/161077111932)
reported 2,243 failing directions in 11,537 at job log line 289. The
[next run](https://github.com/link-foundation/universal-translator/actions/runs/52094364013/job/161080334903)
reported 2,232 at line 272 after record, array and Pascal fixes. Its
requirement audit at line 358 lists 30 open checks across ten parity groups.
Restoring a warning-only exit would hide both sets of gaps.

The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52094364013/job/161081315023)
found two other failures. At line 500 the sparse checkout omitted revision
418313. It now includes the three compressed wiki revisions alongside the
audit files. At line 11801 changing the R remainder spelling unexpectedly
changed output. The specialized tree retained the edition name where the
runtime helper needed the base grammar. The resulting JavaScript used
`tostring(n)`. The test now exercises the saved edition and the integer
output helper together. The old vocabulary expectation is unchanged.

Additional regressions found by actual execution include a C++ shared
integer emitted as a JavaScript constant and a Python local read before
assignment. The engines pass the previous value as an argument and keep
the result of each direct update. Calls hidden in larger expressions and
shadowed bindings remain outside this rule. Both JavaScript and Python
printed 10 then 11 for `cpp-file-scope.cpp`. The new unsigned ordering
rule uses the relative order of bounded literals. It cannot expose an
assumed machine width as the value of an unsigned result. Tuple selection
requires every element to be free of effects. The C stream examples
preserved 34 bytes including NUL, 128 and 255 in C, C++ and Objective-C.
The two Python record programs passed read-back across all six Python
profiles and executed under Python 3. Python 2 received read-back only.

```sh
bun test js/tests/rosetta-originals.test.js js/tests/workflow-reliability.test.js
bun test js/tests/vocabulary-effect.test.js -t 'R integer|own r:'
bun test js/tests/member-calls.test.js js/tests/records.test.js js/tests/evaluation-order.test.js
node scripts/check-program-parity.mjs
node scripts/check-active-requirements.mjs --parity
bun scripts/check-rosetta.mjs inventory
```

### What remains unverified

- The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52093360082/job/161077111585)
  reported 1,153 incomplete contracts at line 417. Of those, 567 are
  partially populated and 586 lack a matching contract. Coverage of
  640 pages across the target identifiers does not prove execution in
  every edition. The [1,654 additional inputs](rosetta-extension.md) cover
  377 distinct priority drafts and 2,378 observations. The initial Rust
  comparison used the hosted `fdaa5c598` executable. The
  [original-source audit](rosetta-originals.md) still counts 39 tasks
  against the historical baseline.
- Line 465 reported an HTTP 403 challenge on live category membership.
  An authorized response to the read-only MediaWiki category query is
  needed to compare live membership with the pinned catalog. This check
  is independent of completeness. The inventory also includes tasks
  involving cryptanalysis and credential attacks that cannot be supplied.
- The [historical audit](README.md) lists the default-branch checkout and
  Scala failures. Rechecking the branch returned the same latest run,
  51994554544. The earlier release run 51187495563 stopped on a changed
  main head. This protects newer changes from a stale publish attempt.
  Neither branch success nor a passing reference suite establishes that
  every production, edition, runtime and native example is covered.
