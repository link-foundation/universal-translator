# Acceptance audit for the expanded request

The [author’s follow-up](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8115874753) adds requirements to the [original plan](README.md). The [scope comments and response](issues-91-comments.json) and [edited issue](issue-89.json) are the inputs to this audit. The first comment adds [issue 83](issue-83.json), and a later one adds [issue 97](issue-97.json) for every supported language. [Its author](issues-97-comments.json) confirms the scope. Issues 89 and 83 have no comments. All three have empty sub-issue lists. The session-log, status and resource notifications contain no additional product requirements.

## Plan and checks

| Requirement | Implementation and verification to inspect |
| --- | --- |
| Match every feature, bug fix, check and documentation change across languages and editions | Compare the registered profiles and ontology with the executable reference, portable and native suites. Track explicit capability refusals separately. |
| Support every Rosetta Code task, including unfinished pages, in every language | Count complete revision-bound input contracts. Test readers, writers and independent execution. Fail on missing pages, missing languages or partial verification. |
| Translate TypeScript regex literals and tests in all languages | Verify strict translation, matching behavior, source positions and native toolchains in both engines. See [issue 97 evidence](regex.md). |
| Fail CI on outstanding requirements, including on this PR | Test the failure path with a missing contract. Inspect the actual job conclusions on the current SHA. Report freshness and pinned completeness separately. |
| Import, compose and override the best available grammar sources | Check digests, conflicts, unclassified rules, negative parses and semantics against the catalog. |
| Replace text substitutions with recursive reasoning in the meta ontology | Inspect the shared operations and their typed fields. Exercise nested calls, ordinary user calls, reversed transformations and unsupported inputs. |
| Evaluate the associative data model and use Links Notation | Check whether generic traversal can derive behavior from relationships in the ontology. Check that a new relation is usable by both engines. |
| Keep rules before and after parsing and before and after emission | Test each boundary and verify the tree rules leave the original token stream intact. Preserve compatibility with existing rules. |
| Separate language-specific, generalized and target-specific forms | Follow one program through reading, normalization, target adaptation and emission. Compare the result with ordinary translation. |
| Switch both comparison panes between forms, defaulting to generalized CST | Check original source recovery including trivia, partial text, reverse editing, interface locales, browser behavior and non-execution of incomplete trees. |
| Exercise every demo control including random WebAssembly generation | Reproduce the deterministic failure and review [browser and execution evidence](demo.md). Exercise the changed controls in a browser. |
| Review the complete history, current main runs, warnings, false positives and false negatives | Preserve the historical index and failure analysis in the original plan. Compare main and branch SHAs, job logs and reviews on each push. |
| Use bulk work, preserve the case study and deliver in one PR | The requested maximum rose from 12 to 24. Use all three available parallel agent slots with the requested model and low effort. [Concurrency report](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8130427040). Coordinate with the main engine work. Commit and verify on PR 91 only. |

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

Crossref identifies [Simon Williams, The associative model of data](https://api.crossref.org/works/10.1057/palgrave.jdm.3240049)
as a July 2001 publication.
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
  [original-source audit](rosetta-originals.md) counts 43 tasks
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

### Whole-program regressions and machine input

The [next check](https://github.com/link-foundation/universal-translator/actions/runs/52098435390)
reported 1,546 failing translations at combined line 289. Further work on
C++ array declarations, string operations and records reduced the total
to 993 at [line 292](https://github.com/link-foundation/universal-translator/actions/runs/52100602314).
At `3c7a35525` the [matrix job](https://github.com/link-foundation/universal-translator/actions/runs/52104748104/job/161113757224)
reported 180 at line 289. Lines 290–350 list the individual programs,
profiles and reasons. The total includes both SQL and LINQ selections.
The new direct projection path preserves row order, nullable field
lookups and the difference between eager and deferred evaluation. The
typed collection tests also distinguish unique ownership from aliases
that would retain a stale buffer after resizing.

The [same run](https://github.com/link-foundation/universal-translator/actions/runs/52104748104)
exposed three failures under Bun. Combined line 27857 identified a missing
source link for stream operations. The ontology definitions now include
both the stream and array documents. Line 29164 found the Rust counterpart
of map selections grouped with general queries. Both ports now use the
same module boundary. Line 31197 identified an unlisted byte reader.
The declarations and CommonJS implementation now match the ES module.
All 55 focused tests covering these changes passed under Bun. The
[Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52104748104/job/161114588663)
failed at lines 13742 and 13758 because an indexed append check referenced
the dialect helper outside its scope. Only the dialect path needs it.
The [app job](https://github.com/link-foundation/universal-translator/actions/runs/52104747979/job/161113813513)
reported a 507 kB chunk at line 427. Grouping the SQLite code with the
dialects brought the formal chunk under the original 500 kB threshold.

For the C++ extraction program, a count and an allocation have different
meanings. A fixed array alone loses the number of bytes that were
actually read. The shared `array-operations.lino` tree records the
logical size separately, grows by twice the previous capacity plus one,
and copies initialized elements. Both readers require reconstruction
of the same tree before inferring an append. The mutation test changes
the growth factor in the emitted WebAssembly. The reader then retains
the altered loop. The rule covers a single append site per owned local
integer buffer. It rejects aliasing and reassignment by the caller.

All seven machine targets produced exactly the same bytes as native C++
for the 13 inputs in the experiment below. This included the 4,097-byte
word, embedded NUL, invalid UTF-8 and decimal saturation. I assembled
the JVM and CIL translations with Jasmin and ILAsm, used Clang for LLVM
and ARM64 and ran the linked NASM and GAS executables with x86-64
emulation. The reusable check runs WebAssembly alongside JavaScript,
Python, Bash, Rust, C and Objective-C. The C stream loop separately
preserved all 256 input byte values. These measurements used the
JavaScript translator. The Rust translator needs hosted verification.

```sh
bun test js/tests/{array-results,array-growth,evaluation-order,queries}.test.js
bun test js/tests/{sync,parity-inventory,translation,io}.test.js
node experiments/issue-89/native-regressions.mjs cppExtraction
node experiments/issue-89/native-regressions.mjs javaGrowth
```

### Managed runtimes and the next program matrix

On `aa5cd9c6b` the
[program matrix](https://github.com/link-foundation/universal-translator/actions/runs/52106571819/job/161119612832)
recorded 161 failing translations at line 291, down from 180. Line 366
still lists ten open groups. The
[inventory](https://github.com/link-foundation/universal-translator/actions/runs/52106571819/job/161119612764)
counted 586 absent and 567 partial contracts at line 314. The live
membership request received HTTP 403 at line 470. Lines 1411 and 1435 of
[the Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52106571819/job/161120548226)
exposed a stale Crystal grammar digest. Repinning also exposed a missing
classification for the append production. The grammar now classifies this
operation as `ArrayAppend`.

The next changes cover list growth and numeric parameters in Elixir,
Blood, Kova and Rattle, real values in Bash, and standard streams in Agda.
All 83 programs round-tripped through the Agda target in JavaScript.
Single unfiltered field projections now preserve deferred and eager
evaluation on these scalar profiles and Crystal. The ES5 and PHP 5
callback checks include missing and nullable fields and sparse keys.
They ran under Node, Bun and PHP 8.6. The old PHP runtime, native Agda,
Blood and Kova remain unverified.

Each of 377 independent Jasmin and 377 CIL programs assembled and
executed against pinned observations. Both readers accepted the programs
using the working JavaScript engine and the hosted Rust executable from
`fdaa5c598`. The CI check builds the two host libraries once in a fresh
directory and assembles each candidate separately. Building .NET outputs
into the project parent excluded its source files, resulting in a
`TypeLoadException`. The corrected subdirectory build passed six smoke
cases per runtime. CI checks the current Rust revision. These additions
supply more inputs to existing drafts. They leave the number of complete
contracts unchanged.

```sh
bun test js/tests/{queries,rosetta-priority-inputs,grammar-compositions,rust-gates}.test.js
node examples/queries/verify-callbacks.mjs
UT_RUST=target/debug/universal-translator node experiments/issue-89/priority-inputs.mjs jvm
UT_RUST=target/debug/universal-translator node experiments/issue-89/priority-inputs.mjs cil
```

### Native projections, binary inputs and the dependency cycle

The [matrix on 89ffe2c45](https://github.com/link-foundation/universal-translator/actions/runs/52109007970/job/161127478062)
reported 101 failed translations at line 267. The two inventory checks
still reported 1,153 incomplete contracts. The Bun job also detected a
dependency cycle. A Meta declaration depended on the formal parser for
keyword data. The shared keyword module and the recursive source check
now allow both source layout and browser bundle dependency checks to run
against the same declarations.

Rocq gained list growth, exit status, byte streams and nullable field
selection. Rocq extraction and OCaml execution checked the CLI status
and binary bytes. Blood and Kova round-tripped the entry point and stream
cases in JavaScript. Elixir reads byte streams with binary encoding and
restores the original encoding. Native Blood and Kova remain unverified.

The direct field query subset now includes C, C++, Objective-C, Java
and its historical profiles, Go, Rust, Julia, R, Nim, D, Visual Basic,
Pascal and Rocq. These tests distinguish a SQL snapshot from LINQ field
access during iteration. Tests with native compilers examined a null
before another result, or changed the field after creating a query.
The Java checks used the Java 8 release target, so historical Java
compilers remain unverified. The Go and Rust fixtures use maps. C-family
text values borrow storage and the Pascal cursor needs its source to
remain alive. The subset assumes a known field in every row. Arbitrary
schemas, expressions and runtime coercions remain open under UT-16.12.

The [WebAssembly investigation](wasm.md) records 230 additional pairs
and the malformed binary checks. All 498 Bun checks across the WebAssembly
input, priority, byte-array, binary and line-export suites passed locally.
The five additional signature tests and 55 synchronization and translation
checks passed too. Rust formatting passed. The hosted Rust job is needed
to compile and test the latest source within the local memory constraint.

### Resolving the final 58 failures in the sample matrix

The [82fa2acc1 program log](https://github.com/link-foundation/universal-translator/actions/runs/52111759048/job/161136174408)
at lines 290–322 identified two families of gaps. SQLite lacked 27
ordinary programs, and the SQL and LINQ selections accounted for 31
failures. The focused replay ran all 83 programs through SQLite and
both selections through all 139 profiles. All passed JavaScript semantic
readback. Reproduce the full matrix with `node scripts/check-program-parity.mjs`.

- SQLite now lowers string repetition, signed floor modulo, closed array
  calls and bounded growth. Actual SQLite execution checked the collection,
  loop and [native library examples](sqlite-native.md). The new temporary
  view reads a field when queried. It requires a stable rowid table and
  supports one active deferred query at a time.
- The two query examples now reach the remaining assembly and bytecode
  targets, Ada, Zig, Bash, MATLAB, GameMaker, Lean, Fortran and Swift 1.
  The [assembly checks](../../../../../../experiments/issue-89/verify-assembly-selections.mjs)
  executed all eight projection cases. Historical Swift 1, MATLAB and
  GameMaker native execution remain unverified. The tested Zig build
  required its LLVM backend.
- The WebAssembly host takes the row count, supplies the field value by
  index and receives an opaque handle through `ut.emit`. The deferred
  export takes a second argument for the index. Its result distinguishes
  an emitted null from exhaustion. Both readers check the imported types,
  branch opcodes, bounds and call operands. The JavaScript tests assemble
  and execute both modules, alter a cell and reject a corrupted branch.
- The [Bun log](https://github.com/link-foundation/universal-translator/actions/runs/52111759048/job/161136854301)
  at lines 14132 and 17564 and [Rust log](https://github.com/link-foundation/universal-translator/actions/runs/52111759048/job/161136854359)
  at lines 14839 and 15432 exposed a text array fill misread as a literal
  and test registration gaps. Both engines now retain the allocation and
  the affected suites are registered. Synchronization found a stale path
  pairing after splitting out the Wasm section reader. The regenerated
  5,220 entries have zero unpaired modules. Symbol differences remain a
  separate metric.

The [inventory job](https://github.com/link-foundation/universal-translator/actions/runs/52111759048/job/161136174354)
still reported 1,153 incomplete tasks at line 422 and HTTP 403 at line 470.
The active requirements check at line 334 of the program log listed ten
open groups. Neither follows from passing the sample matrix.

### Strict checks on aaa40cfb6

The [program matrix](https://github.com/link-foundation/universal-translator/actions/runs/52115048749/job/161146602471)
at line 276 recorded zero failures across 83 programs and 139 profiles.
Line 289 still reports ten groups of unfinished parity work. The
[Rosetta inventory](https://github.com/link-foundation/universal-translator/actions/runs/52115048749/job/161146602369)
reported 586 absent and 567 incomplete contracts at line 426. The request
to compare live membership received HTTP 403 at line 474.

The [Bun log](https://github.com/link-foundation/universal-translator/actions/runs/52115048749/job/161147574946)
at lines 11461 and 11474 and the [Rust log](https://github.com/link-foundation/universal-translator/actions/runs/52115048749/job/161147574928)
at line 15763 exposed a conflict between the SQLite array writer and real
vector reductions. Both engines now preserve the ordered reduction path.
Both JavaScript regressions reproduced locally before the change and passed
afterwards. The [web build](https://github.com/link-foundation/universal-translator/actions/runs/52115048681/job/161146700922)
reported a 516 KiB formal data chunk at line 452 and failed at line 551.
Runtime graph data now ships in its own chunk under the same size budget.

The [operator inventory](operators.md) adds a separate signature check.
The [JVM replay](jvm-inputs.md) covers the missing assembled inputs on
327 reviewed priority pages. The [archived original blocks](rosetta-originals.md)
add four distinct native comparisons to the historical count.

## Regression checks after the operator changes

The [program matrix for 01417dcea](https://github.com/link-foundation/universal-translator/actions/runs/52122056644/job/161168964530) reported one failure at lines 291–292. Declaring Kotlin's fully qualified Java power function registered the namespace `java`. The Java array append expansion used an unmarked `java.util.Arrays.copyOf` call, which the library check consequently classified as an unresolved member. The writers now assign standard library provenance when they construct that call. The original unknown-member check still applies to user code.

Run `bun test js/tests/evaluation-order.test.js` and `cargo test --test evaluation_order extracts_cpp_words_and_signed_ints_before_a_guarded_throw`. Both include Java and Java 1.4. The 13 native C++ observations also matched the Java output with `node experiments/issue-89/native-regressions.mjs cppExtraction`. This used the available JDK for the current Java profile. The [format job](https://github.com/link-foundation/universal-translator/actions/runs/52122056644/job/161169131993) identified the integer power profile list at line 504. Prettier expanded it without changing the values.

The [pinned inventory](https://github.com/link-foundation/universal-translator/actions/runs/52122056644/job/161168964815) at line 427 still has 586 absent and 567 partial contracts. Line 475 records an HTTP 403 challenge on the separate live check. The [open requirements check](https://github.com/link-foundation/universal-translator/actions/runs/52122056644/job/161168964530) at line 319 continues to report unfinished groups. The [original-source comparisons](rosetta-originals.md) now cover 45 distinct tasks beyond the historical baseline. A fresh `npm view meta-language version` returned 0.46.0 while [upstream issue 230](https://github.com/link-foundation/meta-language/issues/230) remained open.

## Checks on db226d4b7

- [JavaScript program and operator checks](https://github.com/link-foundation/universal-translator/actions/runs/52123126094/job/161172383582) passed at lines 292 and 305. The open requirements failed at line 318. [Operator directions](operators.md) extends the checks to ordered profile pairs.
- The [version guard](https://github.com/link-foundation/universal-translator/actions/runs/52123126094/job/161172565726) passed with sparse checkout after the previous run exhausted its five minutes during checkout. The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52123126094/job/161173235959) stopped at line 14101 because Clippy rejected constant-size `chunks_exact`. The lifter now reads pairs with `as_chunks`.
- [Inventory line 425](https://github.com/link-foundation/universal-translator/actions/runs/52123126094/job/161172384163) still reports 1,153 incomplete contracts. Live membership remained unverified at line 473. [Native original comparisons](rosetta-originals.md) now cover 52 distinct tasks beyond the historical baseline. These comparisons measure different criteria from the inventory.
- Three further published JavaScript inputs exposed unsound integer tests of possibly missing values and local functions declared after use. Run `bun test js/tests/{dynamic-truth,local-function-hoisting}.test.js` to reproduce the fixes. These three do not count towards paired native coverage until the Rust results are available.

## Checks on d94a0b39e and the next regressions

The four [directed operator jobs](https://github.com/link-foundation/universal-translator/actions/runs/52126259721)
passed 277,305, 277,305, 277,307 and 269,382 round trips respectively. The
[requirements job](https://github.com/link-foundation/universal-translator/actions/runs/52126259721/job/161182406677)
still reported nine unfinished parity groups at line 277. The combined log
at lines 10025–10028 identified two Markdown tables that failed formatting
before Rust could run. Reformatting the tables cleared the local check.

- [Regions](regions.md) measures argument and diagnostic positions, including
  adjacent rejected SQL statements. [Query checks](questions.md) cover free
  names, repeated conditions and reflection. [Array checks](container-mutations.md)
  compare shared stores and detached bindings. There were 41 successful
  native comparisons, alongside 64 unsupported translations.
- [Zero to the zero power](../../../../../../examples/rosetta/README.md#zero-to-the-zero-power)
  follows [the archived task](https://github.com/acmeism/RosettaCodeData/blob/1d475861d7141ef2fafff293d9339f56e4b0f5db/Task/Zero-to-the-zero-power/00-TASK.txt).
  With both operands named, eight profiles retained explicit numeric casts,
  Bash rejected the possible real result and SQLite excluded the empty
  product. Use `bun test js/tests/rosetta-zero-power.test.js` to reproduce
  all ten failures on the old translator. The readers now recheck the type
  before removing casts. Bash checks the known operands and SQLite retains
  its finite result and exponent bounds.
- Local verification exercised all 131 textual profiles in both directions
  through JavaScript. There were 33 passing observations and translation
  checks using Java, Python, Ruby, JavaScript, Go, WAT, C, SQL, Bash, PHP,
  Wasm bytes and JVM class bytes. This does not establish full native or
  Rust parity. The pinned scan counts 641 populated contracts, 585 absent
  and 567 partial.

## Checks on 78b8a8474 and the mapping regressions

The [combined run](https://github.com/link-foundation/universal-translator/actions/runs/52128808698)
reported 585 missing and 567 partial contracts at lines 428 and 2457.
Live catalog verification still encountered HTTP 403 at line 476.
Line 2831 listed nine open parity groups. The [link run](https://github.com/link-foundation/universal-translator/actions/runs/52128808616)
and Bun test at lines 31830–31837 both found a mutable page URL.
The example now cites the pinned revision. All 35 focused link tests passed.
The seven line-count warnings at 5811, 7674, 7707, 7747, 7789, 7894 and
8305 led to smaller modules and a shared Docker manifest action.

- Rust lines 51670–51671 showed the first LLVM operand returning to both
  occurrences of `alpha`. [The mapping audit](regions.md) covers that
  regression, the other machine readers and the 77 profiles previously
  missing precise argument ranges. The JavaScript audit now passes all
  417 cases. The Rust changes require another hosted run.
- [The mutation audit](container-mutations.md) now has 594 semantic matches
  and 54 matching executions. One SQLite translation uses a different tree
  for the same bounded operation. Rebinding resets the checked bounds.
- [The query audit](questions.md) now reports no changed readbacks for the
  filtered projection. The runtime regression checks getter order and
  distinguishes a projected null or array from a skipped row. Unsupported
  reflection targets still reject the operation.

## Hosted regressions after the region fixes

- [Run 52131550814](https://github.com/link-foundation/universal-translator/actions/runs/52131550814)
  reported a missing Lean argument region at lines 31797–31798 and a Node
  invocation in a Bun-only CI step at 43314–43317. Both proof readers now
  preserve argument identity. The region step uses the pinned Bun runtime.
  The warning at 46653 prompted a refresh of the per-suite timing estimates.
- [Run 52137902196](https://github.com/link-foundation/universal-translator/actions/runs/52137902196)
  verified live membership for all 1,793 tasks at line 2914. Lines 23236
  and 52021 identified oversized ontology modules. The new regex scanner
  also misread a nested comment terminator and invalidated a test which
  expected a valid literal to fail at 32336 and 35491. Both scanners now
  distinguish the terminator. The location test uses an unsupported XOR
  expression. The [web build](https://github.com/link-foundation/universal-translator/actions/runs/52137902091)
  reported a chunk above 500 kB. Query, object and regex code now load with
  the dialects that use them.
- [Run 52140572943](https://github.com/link-foundation/universal-translator/actions/runs/52140572943)
  passed Bun and all eleven Rust region tests at lines 32458–32470.
  The [web build](https://github.com/link-foundation/universal-translator/actions/runs/52140572762)
  also passed. Line 13552 flagged the Rosetta README length, so the detailed
  input checks moved to [the priority guide](../../../../../../examples/rosetta/priority.md#controlled-input-checks).
  Lines 31347–31348 identified an unregistered Elixir callback suite.
  Cargo's offline metadata now lists all 93 integration files.
  Lines 427 and 3607 still report incomplete Rosetta coverage and nine open
  parity groups. Line 475 records an HTTP 403 on live membership. The earlier
  successful live check cannot establish membership for a later run.

See [the validator checks](regex.md) for issue 97 and [the input guide](../../../../../../examples/rosetta/priority.md)
for the independently written programs. The JavaScript engine checked 566
Ada, 540 Lean and 540 Rocq readbacks. Page 377 also passed a compiled Rocq
run using the new text-list operations. None of these counts establishes
every translation direction or native execution for an entire profile.

## Direct translations and runtime checks

- [Run 52143270383](https://github.com/link-foundation/universal-translator/actions/runs/52143270383)
  exceeded five seconds on the Rust WebAssembly checks for pages 13943,
  20085 and 20632 (lines 33180–33199 and 33264–33318). Equivalence decoded
  each input twice. Both engines now reuse the first representation.
  The [next Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161250246897)
  passed the WebAssembly and JVM stages.
- The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161250246868)
  at lines 673–680 saw zero calls through the instrumented translator.
  Text inputs now use the supplied translator. Direct translation workers
  read only the four sources from their selected pages. The inventory
  still checks every page. Run `bun test js/tests/rosetta-progress.test.js`.
- The [native job](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161250246959)
  at lines 3905–3908 sent a modern Objective-C loop to the Portable
  Objective-C compiler. The runner now selects that compiler by ObjPak
  import. Clang passed all five cases locally. Run
  `bun test js/tests/native-target-groups.test.js` to check the selection.
- The [first inventory worker](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161249433057)
  at lines 293–294 found 671 populated, 537 partial and 585 missing contracts.
  The [second worker](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161249433366)
  checked the complementary directions. All twelve directions passed on
  606 and 602 pages respectively. Those results cover four languages.
  The [requirements check](https://github.com/link-foundation/universal-translator/actions/runs/52147174760/job/161249433613)
  reports nine unmet parity groups at lines 1035–1037.

## Shared Bash conversion and the production bundles

The [Bun log for e9be633e0](https://github.com/link-foundation/universal-translator/actions/runs/52164939158/job/161307315415)
at lines 20121–20136 showed a cycle between the formal and dialect
chunks. The shared rules imported the Bash output reader to interpret
numeric bindings used as text. Moving that conversion into the rules
removed the reverse import. All three checks in
`bun test js/tests/universal-app-chunks.test.js` then passed locally.
The two inventory logs for [the same run](https://github.com/link-foundation/universal-translator/actions/runs/52164939158)
reported 1,108 incomplete contracts on lines 410 and 304 respectively.

The [program job](https://github.com/link-foundation/universal-translator/actions/runs/52164939158/job/161306413487)
reported zero failures on 83 programs across 139 profiles at line 321.
At lines 1088–1089 the job reached its 15-minute limit while downloading
the 121 MB Agda standard library. The validator examples now have their
own matrix entry with the same limit. The program job can check the
remaining requirements independently of compiler downloads.

After the [filesystem and SQLite changes](typed-recipes.md), the local
inventory found 697 populated contracts, 511 partial contracts and 585
absent contracts. Source presence alone cannot establish equivalence.
The inventory and outstanding parity checks must continue to fail while
the required coverage is incomplete.

## Mixed numeric array results

[Run 52168615363](https://github.com/link-foundation/universal-translator/actions/runs/52168615363)
added a program that returns one integer array and one real array. Its
[program job](https://github.com/link-foundation/universal-translator/actions/runs/52168615363/job/161318279473)
reported four failures at lines 289–292 and nine unfinished parity groups
at line 733. The [Rust test](https://github.com/link-foundation/universal-translator/actions/runs/52168615363/job/161319351332)
at lines 15942–15945 and the [Bun test](https://github.com/link-foundation/universal-translator/actions/runs/52168615363/job/161319351820)
at lines 3609–3626 both encountered the C storage restriction.

C and Objective-C now share ownership management while retaining typed
element pointers. Only programs using both types need the generic pointer
on transfer. Applying it unconditionally changed the independent input
for page 2257. The inventory caught that change and the single-type test
now checks the original signature. Bash retains separate result types
and SQLite populates checked slots before a read. Run
`bun test js/tests/ontology.test.js -t numeric-array-results` to check the
program on all profiles. The four affected native programs printed 4
followed by 0.25.

The inventory jobs reported 1,096 incomplete contracts on lines 421 and
324. After the [additional SQLite and Bash inputs](typed-recipes.md), 710
contracts have a source for each target, 498 have partial coverage and
585 are missing. Native equivalence in every direction remains open.

## Branches, arrays and workflow checkout

On `1ad47356d` the [program check](https://github.com/link-foundation/universal-translator/actions/runs/52172185316/job/161329670463)
reported zero failures across 84 programs and 139 profiles at line 296.
The requirements check at line 1441 still lists nine parity groups. Both
inventory jobs reported 1,083 incomplete contracts at
[line 427](https://github.com/link-foundation/universal-translator/actions/runs/52172185316/job/161329670287)
and [line 316](https://github.com/link-foundation/universal-translator/actions/runs/52172185316/job/161329670243).
The local scan after the [Unicode slice cases](typed-recipes.md) found
718 populated, 490 partial and 585 missing contracts.

The [workflow run](https://github.com/link-foundation/universal-translator/actions/runs/52172185254)
started a full fetch on line 373 and cancelled it on line 374 after nearly
ten minutes. The gate reported the cancellation on lines 1408–1411. The
status check now fetches the workflow and action directories and both
validation scripts. A local checkout containing just these inputs passed
both scripts, including the checks for all five workflow gates. The new
checkout test failed on the old configuration. All 50 workflow tests passed
with the restricted checkout and the same ten-minute job budget.

The [array audit](container-mutations.md) adds a nested conditional append
and a copy after a conditional write. Both pass across 139 profiles in the
JavaScript engine and six native interpreters. The array growth, copy and
SQLite action suites passed 193 tests. The [region audit](regions.md)
covers repeated literal arguments when calls are inlined.

## Text tables, nested comments and scoped queries

On `89cdca56f`, [workflow status validation](https://github.com/link-foundation/universal-translator/actions/runs/52174106784)
passed with the smaller checkout. The [program check](https://github.com/link-foundation/universal-translator/actions/runs/52174106955/job/161335988234)
reported zero failures across 84 programs and 139 profiles on line 285
and nine unfinished groups on line 1431. The two inventory workers
found 1,075 incomplete contracts on
[line 425](https://github.com/link-foundation/universal-translator/actions/runs/52174106955/job/161335988230)
and [line 300](https://github.com/link-foundation/universal-translator/actions/runs/52174106955/job/161335988242).

Eight more [SQLite programs](typed-recipes.md) now agree with their
pinned outputs. Seven filled the last missing source, giving a local
count of 725 populated contracts, 483 partial and 585 absent. The
[comment audit](trivia.md) covers 971 layouts. The [region audit](regions.md)
checks split and merged rows and excludes spurious helper ownership.
The [query tests](questions.md) distinguish deferred LINQ continuations
from a materialized intermediate result.

## Repeated operands and conditional output

Seven additional [SQLite inputs](typed-recipes.md) passed both executions.
Six completed their task's set of source inputs. Page 8804 still lacks
other languages. The pinned inventory now has 731 populated contracts,
477 partial and 585 absent, leaving 1,062 incomplete. No output check
uses these counts as evidence for untested translation directions.

The [region audit](regions.md) passed 419 cases, including repeated
arguments in a reordered expression. The [query tests](questions.md)
now check a qualified wildcard. All 84 JavaScript Agda tests passed
with multiline comments on files, declarations and actions. Each
logical comment has one layout range and a concrete token per line.
LF and CRLF round-trip. A lone carriage return becomes LF. The paired
Rust tests await hosted execution.

## Nested indices and source ownership

Three remaining SQLite inputs for pages 2998, 10882 and 14162
[matched their pinned observations](typed-recipes.md). There are now
734 populated contracts, 474 partial and 585 absent. The 1,059 incomplete
contracts remain failures. Filling a contract does not verify all pairs.

The [layout audit](trivia.md) passed 1,109 cases after correcting the
sequence order on eight profiles. The [region audit](regions.md) passed
420 cases after tracing compound arguments through inlining. The
[query tests](questions.md) cover SQLite delimiters and qualified aliases.
The regenerated inventory lists 5,238 entries with no known engine
omissions. The inventory tracks implementation surfaces separately from
the behavioral and open requirements checks.

### Native execution and source correspondence

The next inventory check counted 735 populated, 473 partial and 585 absent
contracts. The stepped SQLite range checks now cover Eban numbers. Independent
SQLite execution and readback agreed on 118 observations from 112 inputs.
The independent R generator now formats integers as decimal digits even for
large values. The sandpile example includes the value 100000.

Run `bun test js/tests/rosetta-sql-ranges.test.js` for the range checks and
`bun test js/tests/native-setup-scripts.test.js` for the compiler setup.
Native checks on selected Ada, R, Pascal, Fortran, Lean and Rocq programs
confirmed the fixes to integer types, loop variables, printed results and
reference programs. The full native matrix still needs verification.

The [layout audit](trivia.md) now covers 1,247 cases with 3,319 tokens,
including an edit to the fifth of ten repeated comments. The
[region audit](regions.md) now covers 559 cases, including repeated
operands. The [query checks](questions.md) include bare table aliases
and output labels. The inventory pairs the JavaScript and Rust SQL alias
readers and counts 5,239 entries with no known engine omissions.

### Nested fields and native control flow

The [region audit](regions.md) passed 698 cases after adding an
interpolated expression for each profile. All 139 new cases failed before
the source offsets were mapped back into the enclosing expression.
Run `bun --smol experiments/issue-89/regions.mjs` to reproduce the audit.

The native checks now include signed exponents in Ada, runtime powers in
Fortran and C#, and indexed updates to Lean parameters. The Dijkstra
reference in Rocq passed with a smaller loop state. Run the focused
checks in `experiments/issue-89` and the managed instruction tests in
both engines to exercise the changes. The Julia loop initialization
change still needs native confirmation.

### Arguments, objects and powers

The [program job](https://github.com/link-foundation/universal-translator/actions/runs/52183577736/job/161366623878)
failed on an Ada class at lines 300–301. The parameter rule treated
a write through a map handle as a write to the handle. Both engines now
limit this copy to array parameters in Ada and Lean. The
[Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52183577736/job/161369399780)
stopped at lines 827–834 because of these two changes and five stale
Fortran examples. All five pass `gfortran -fsyntax-only`. The generation
checks for programs and fragments passed along with 197 JavaScript tests
in the grammar, object, Ada arithmetic and parity inventory suites.

The [C# power check](https://github.com/link-foundation/universal-translator/actions/runs/52183577736/job/161366623488)
found six failures at lines 315–318. Imported names from C# leaked into
Agda and SQLite. Qualifying the operation in the ontology preserves all
1,668 directions tested across C# and its two editions. The C# 5 compiler
accepted the emitted zero-to-zero case and it printed 1.

The Heapsort input (2337) needs a local writable array when all callers
pass fresh arrays. The JavaScript engine round-tripped the program through
Blood, Elixir, Kova and Rattle. Aliases still require a diagnostic where
copying would hide a write. The [SQLite checks](typed-recipes.md) added
one complete contract, bringing the totals to 736 populated, 472 partial
and 585 absent. The 1,057 incomplete contracts remain failures.

### Generated fixtures and declarations

The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52183577736/job/161369399744)
reported 29 failures. The first stale integer search fixture appears on
line 827 and the last on line 7430. Regeneration changed 14 Fortran and
eight GML sources across 21 pages. All 21 regression cases passed.
The two real printing failures on lines 8302 and 8337 needed refreshed
Fortran samples. Both compiled and matched the expected output. The
declaration checks on lines 16637 and 16661 now recognize the SQL alias
and integer power concepts and verify their field types. The remaining
four failures concerned the class and golden examples discussed above.

The [source region checks](regions.md) still pass all 698 cases after
the escaped field changes. The focused JavaScript tests also passed for
ordered SQLite output from Sierpinski carpet and Calkin-Wilf. Ten Bash
inputs using bounded draws passed native and JavaScript observations.
They bring the Bash count to 999, with the same 736 populated contracts.

### Closed text calls and Cargo integration tests

[Run 52186094934](https://github.com/link-foundation/universal-translator/actions/runs/52186094934)
checked ce933a3c9. The program check passed all 84 programs across 139
profiles at line 313. Line 2291 still reports nine open groups. The two
inventory shards report the same 1,057 incomplete contracts at lines 421
and 325. The 12 directions among JavaScript, Python, Go and Rust passed
on the 1,208 available pages.

The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52186094934/job/161377499445)
reported 12 missing fixtures at lines 14501–14514. Including the new tests,
20 of 315 fixtures were missing from the package. Cargo also ignored four
integration tests because this workspace registers tests explicitly.
The package check now compares the top-level Rust test files with Cargo
metadata. Both checks pass with all 315 fixtures and 97 test targets.

SQLite now represents each text argument as a separate bounded vector
of Unicode scalar ranks. This keeps out-of-range reads from observing
the next call. Run `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs`
to check native SQLite and JavaScript readback from both JavaScript and
Rust inputs. Pages 6990, 7241, 9740, 11937 and 13641 passed all ten
combinations. The focused text input and call tests passed 13 cases,
including changed arguments, reserved names and invalid indices.

The independent Bash emitter now checks signed 64-bit literal bounds in
ordinary functions as well as callbacks. Another 34 pages passed native
execution and readback, bringing the Bash total to 1,033. The count of
populated contracts stays at 736. The paired inventory covers 5,240
declarations. Its eight tests passed.

### Regression checks after ce933a3c9

The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52186094934/job/161377499420)
failed at lines 18566–18585. The SQLite text rewrite consumed the leap-year
function before the ordered CASE planner could handle its return. Both
engines preserve the planner's priority. The expanded local suite also
caught an extra print accepted in the body of a palindrome function.
Scalar substitution now rejects nested output, with the original
JavaScript regression and an additional Rust check.

Run the following checks at the repository root.

```sh
bun --smol test js/tests/{parity-inventory,sqlite-*,regex-*}.test.js
bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs
CARGO_BUILD_JOBS=1 bun --smol experiments/issue-57-session/check-cargo-fixtures.mjs
node --test js/tests/rosetta-originals.test.js
```

All 199 JavaScript tests passed. They include changes to input rows,
array mutation, scalar comparisons, diagnostics for regex properties
and the argument stack used by nested recursion. The native SQLite probe
and JavaScript readback passed for ten programs from both JavaScript and
Rust source. Both paths used the JavaScript implementation. Cargo includes
323 statically referenced fixtures. The paired declaration inventory
contains 5,242 entries. Rust compilation and execution require hosted CI.

The independent Bash suite gained thirteen more input pages after
separating conflicting procedure-local types, bringing it to 1,046.
The [original-source comparison](rosetta-originals.md) verifies 101
distinct pages beyond the historical baseline. This completes the
numeric target in UT-16.18. The three remaining items in that group
include original-source comparisons across the full historical catalog.
The pinned inventory still has 736 populated, 472 partial and 585
absent contracts, with no stale revisions.

## Recheck after the original-source comparisons

On [9e115aba8](https://github.com/link-foundation/universal-translator/actions/runs/52190251385)
the whole-program matrix passed all 84 programs across 139 profiles.
The requirements check still reported nine open groups. The
[Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52190251385/job/161389379073)
reported two missing ontology definitions at lines 16380 and 16395 and
one unexpected Bash diagnostic at line 17588. Both engines used the same
transient SQLite scalar rank. The shared ontology now defines its expression
field and empty-text sentinel. The Bash regression requires the earlier
numeric validation error. All three failures reproduced locally, then
passed among 13 focused tests.

- [Container writes](container-mutations.md) follow a conditional alias
  change. Filtered projections in JavaScript and TypeScript evaluate a
  getter before testing the next row. The new query regression catches the
  previous two-pass ordering.
- [Regex tests](regex.md) distinguish equal spellings and function captures.
  The JavaScript profile probe passed 139 of 139 profiles. The local
  workflow, parity, alias, query and regex run passed 103 tests.
- [Compile-time calculation and Code Golf](../../../../../../examples/rosetta/priority.md)
  add two revision-bound contracts. Run
  `bun --smol experiments/issue-89/compile-and-golf.mjs` to inspect constant
  folding in Bun and Python and check exact output bytes. A small Go and a
  small Rust executable per page matched the recorded output. Both readers
  checked the typed, machine, binary, SQL and Bash inputs using a previously
  built Rust CLI for local comparisons. This does not verify the new Rust
  source or native behavior of every language.
- `node scripts/check-rosetta.mjs inventory` reports 738 populated, 472 partial
  and 583 absent contracts with no stale revisions. The source counts
  include 1,048 Bash and 756 SQLite inputs. The remaining 1,055 contracts
  keep both direction gates open.

## Readback and inventory regressions at 1782466b3

The [whole-program job](https://github.com/link-foundation/universal-translator/actions/runs/52191999947/job/161393778367)
passed 84 programs across 139 profiles at line 313. Nine groups remained
open at line 2291. The [inventory job](https://github.com/link-foundation/universal-translator/actions/runs/52191999947/job/161393778122)
reported 1,055 incomplete contracts at line 412. The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52191999947/job/161394489095)
failed at lines 1086, 8765 and 9809. Adding pages 3157 and 14052 changed
the JVM and WebAssembly counts and left both pages out of the four-language
test. All three failures reproduced locally. Five focused tests passed
with both pages exercised and the counts updated to 329 JVM classes and
381 WebAssembly modules.

- The [array probes](container-mutations.md) include PHP writes through
  immutable integer indices and computed replacements after alias writes.
  All 990 translations were equivalent, 973 had identical trees and the
  90 native runs matched. The Elixir regex tests cover an unrelated
  function parameter shadowing a captured binding.
- Run `bun --smol experiments/issue-89/sql-recipes.mjs` for 126 pinned
  runs of 120 reviewed scripts. Native SQLite and the JavaScript readbacks
  agreed. Pages 401, 2564, 6183, 8192 and 13823 exercise character case,
  stack pops, prefix guards, text joins and chunked array reads. The cursor
  check recognizes stack reads after a depth decrement and still validates
  all indexed operations during bounded execution.

## Checks after a792f01aa

The [program job](https://github.com/link-foundation/universal-translator/actions/runs/52194211011/job/161400853462)
passed 84 programs across 139 profiles at line 313. The nine open groups
failed the gate at line 2291. The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52194211011/job/161400853423)
reported 743 populated contracts, 467 partial contracts and 583 missing
contracts at lines 326, 327 and 431. The live catalog returned a challenge
with HTTP 403 at line 479. A local full inventory exceeded the container
memory limit, so the full counts here come from CI.

- The [trivia checks](trivia.md) now include Lua long comments at matching
  bracket levels. The [region checks](regions.md) preserve translated
  multiline comment ownership and repeated SQL arguments. Replaying
  substitutions for an identity helper used to shrink the original call
  span from [61, 72) to [66, 71). The replay now works on a copy.
- [Long conditional array chains](container-mutations.md) use a common
  integer buffer and per-binding offsets when every access is in bounds.
  Both new probes matched all 66 reference trees and all six native
  observations each. No escaping aliases were included.
- The [regex check](regex.md) now exercises a multiline TypeScript
  declaration captured by an exported validator in addition to the
  standalone literal and local binding. The JavaScript engine passed all
  three forms in all 139 profiles, including the SQLite queries. Elixir
  passed eight checks of five inputs each. These checks cover the validator's
  behavior. They do not establish preservation of module export metadata.
- Run `bun --smol experiments/issue-89/sql-recipes.mjs` to compare native
  SQLite with JavaScript readback. All 145 runs on 129 programs matched.
  New inputs exercise ordered text appends, traversal, mutually recursive
  integer calls, counted line reads, stable marriage and range changes.
  The planner keeps immutable numeric parameters as lookups when the
  original batch exceeds its column limit. A 66-call regression covers
  increasing, cyclic and repeated values.
- In `js/tests/rosetta-sql-direct.test.js`, writing the literal
  `"data"` after reading a file into `data` previously emitted a file
  copy. A similarly named string in an argument loop emitted its argument.
  Both examples failed before the operand checks. The optimized forms
  require the referenced name, and argument traversal must use unit stride.
- The workflow splits Scala and Kotlin native checks and keeps the existing
  timing thresholds. The workflow, SQLite renderer, spelling rules and
  workflow tests now fit below the repository's file length warning.

## Checks after 61ca49c40

The [catalog job](https://github.com/link-foundation/universal-translator/actions/runs/52197973947/job/161412982866)
verified all 1,793 live entries at line 454. It counted 750 populated
contracts, 460 partial contracts and 583 absent contracts at lines 301–302.
Line 406 reports the 1,043 incomplete contracts. The other direction
reported the same gap. The [program job](https://github.com/link-foundation/universal-translator/actions/runs/52197973947/job/161412983203)
passed 84 programs across 139 profiles at line 309, then failed on nine
open groups at line 2287. The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52197973947/job/161413798543)
verified 8,183 typed inputs in four partitions at lines 17785–17788.

- The [Bun run](https://github.com/link-foundation/universal-translator/actions/runs/52197973947/job/161413798588)
  crossed the 420-second warning threshold at line 13783 and passed 8,166
  tests in 543 seconds at lines 22432–22436. Pull request tests share two
  runners. Coverage runs still measure the whole suite together. The
  inventory reads one direct source map at a time and keeps every profile
  key available for collision checks.
- In the SQLite flow tests, 62 bindings and 66 transitions used to fail the
  fixed 32-column check. The JavaScript and Rust planners and readers allow
  wider programs within 4,096 state cells. The 63-by-67 case still fails.
  The distinct powers example now needs only 49 vector elements for its
  largest input. Both readers and native SQLite matched the pinned runs.
- The filename extension example compares its buffer with both an empty
  string and a dot. The original Boolean flag could only represent one
  comparison. The generator now distinguishes the two literals and other
  strings, including when appending a named Unicode scalar. The test in
  `js/tests/rosetta-sql-characters.test.js` failed with `string assignment`
  before the change. All 92 focused checks passed, and
  `bun --smol experiments/issue-89/sql-recipes.mjs` verified 148 runs of
  132 programs in JavaScript and SQLite.
- Page 7414 had a single parameterless procedure and one file-level call.
  The typed generators could not infer a result type. The procedure body
  can run in the entry point when it has no return value or self-reference.
  The typed regression checks 19 profiles and rejects applying this rule to
  a recursive procedure or multiple calls. The paired check also reads a
  Java 8 class file generated from the Java input.

## Checks after 8e59f88eb

The [inventory job](https://github.com/link-foundation/universal-translator/actions/runs/52201288034/job/161423542306)
verified all 1,793 live task names at line 454. Lines 301–302 report 753
populated, 457 partial and 583 absent contracts. Lines 387–393 classify
the missing inputs. Translation failed on 351 tasks and observation on
154. Another 50 lacked matching published output, 14 failed equivalence,
nine lacked a recognized example, three disagreed with published output,
and two exceeded the probe limits. The [program job](https://github.com/link-foundation/universal-translator/actions/runs/52201288034/job/161423542586)
reported zero failed translations across 84 programs and 139 profiles at
line 291. Line 2269 identifies the nine unfinished groups. Both Bun
partitions finished below the warning threshold in 181 and 200 seconds.

- The native regex test used the same runner list for expected and actual
  profile coverage. It now checks the registry against the runner groups
  and dedicated harnesses. A missing default natural-language edition
  such as `english@2` used to pass the Rosetta comparison. Both engine
  listings must now agree on all editions and their default flags.
- A second JavaScript source in `sources.javascript` used to pass inventory
  validation even though execution always reads `source`. The new test
  failed on both draft shards and a complete fixture before the fix.
  All 59 inventory and conformance tests passed after the change.
- Generalizing a JSON copy of a specialized tree lost the byte ranges of
  grouped comments and reordered them after functions. English and WAT
  cases with repeated Unicode text and CRLF compare both dictionary and
  sequence representations. All 20 Meta form and layout tests passed.
- The SQLite generator exceeded the transition limit by clearing all work
  vectors on every call. It can allocate a fresh vector at the call when
  the inferred width is positive. Unknown and zero widths keep length
  tracking. A literal used only by scalar slices previously failed with
  `slice source`. The regression includes a non-BMP character and enables
  the Roman numeral task. The 94 focused tests passed. JavaScript and
  SQLite agreed on 153 runs of 137 programs.
- With the Rust executable from that run, the paired priority probe
  verified SQL pages 1141, 5428, 10176, 10608, 11579, 11581, 12040,
  12398, 13091, 13804 and 20283. The paired typed probe verified all
  20 page 7414 inputs. The [regex alias regression](regex.md#immutable-aliases)
  passed in the JavaScript profile probe for 139 of 139 profiles.

## Checks after 9796a5ba9

The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435050371)
counted 758 populated contracts, 452 partial contracts and 583 absent
contracts at lines 328–329. Line 481 reports an HTTP 403 challenge during
the separate live check. The [program audit](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435050355)
reported zero failures across 84 programs and 139 profiles at line 290
and nine open groups at line 2268.

- The [Rust check](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435811689)
  stopped at line 887 because the regex and layout changes had stale
  module digests. This also failed the two Bun partitions at lines
  [5418](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435811707)
  and [7735](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435811694).
  After regenerating the inventory, the focused tests for regeneration
  and repository synchronization passed.
- The [validator job](https://github.com/link-foundation/universal-translator/actions/runs/52204874954/job/161435050136)
  passed all 139 profiles at line 450. Lines 1042 and 1051 show two
  different compiler warnings. Agda's own runtime uses an older kind
  annotation. The native harness now uses Ubuntu's paired GHC when
  running the packaged Agda. The generated code also used partial list
  operations for stack and queue reads and removals. A failing assertion
  reproduced this in the generated prelude. Both writers now match
  empty collections explicitly and both readers still recognize the
  two earlier preludes. All 91 JavaScript Agda tests passed locally.

## Checks after 26a79f515

[The validator job](https://github.com/link-foundation/universal-translator/actions/runs/52205940764/job/161438455875)
passed all 139 profiles at line 435. Neither Agda warning recurred.
The [program audit](https://github.com/link-foundation/universal-translator/actions/runs/52205940764/job/161438455474)
found zero failed translations on 84 programs in 139 profiles at line 296.
Line 2274 lists nine groups with 27 open checks. The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52205940764/job/161438455544)
still counts 758 populated, 452 incomplete and 583 absent contracts at
lines 328–329. The live category request returned HTTP 403 at line 481.
Both Bun partitions passed after regenerating the inventory.

- Calling an immutable regex alias directly could leave a call to an
  undefined name after lowering. The [new case](regex.md#immutable-aliases)
  failed before the fix and all 28 JavaScript regex tests passed afterward.
  Run `bun --smol test js/tests/regex-literals.test.js` or
  `cargo test -j 1 --test regex_literals`.
- Rust now recovers private source origins and the concrete stream when
  generalizing a saved tree. `cargo test -j 1 --lib meta::source_layout`
  serializes a parse, reloads the JSON, checks nested UTF-8 byte positions,
  compares repeated comment positions in both representations and rejects
  invalid byte boundaries. The 20 corresponding JavaScript layout and Meta
  form tests passed locally. Rust compilation runs on the hosted runner.
- Matrix mode previously logged missing Swift 1 execution and returned
  success. The runner now requires the historical compiler in every mode.
  The upload precedes validator execution so a missing compiler cannot
  cancel independent conformance shards. Five targeted workflow tests
  passed. Native validator checks passed locally for Python, TypeScript,
  JavaScript and both JavaScript editions, including ES5 on the pinned
  Node 0.10.48 runtime. The SQLite probe also passed the aliased query.

## Checks after 9348aaffc

The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52207825035/job/161444461879)
counted 758 populated, 452 partial, 583 absent and zero stale contracts at
lines 323–324. The membership request returned HTTP 403 at line 476.
The [program check](https://github.com/link-foundation/universal-translator/actions/runs/52207825035/job/161444462153)
reported zero failed translations of 84 reference programs across 139
profiles at line 290. Line 2268 lists 27 open checks in nine groups.
The [validator check](https://github.com/link-foundation/universal-translator/actions/runs/52207825035/job/161444462500)
passed 139 profiles at line 450. These checks cover different inputs.

- The [conversion log](https://github.com/link-foundation/universal-translator/actions/runs/52207824911/job/161444413459)
  recorded 32 successful conversions and 21 failures at line 598. Every
  failure in `formal/report.json` was an HTTP 403 when fetching inputs.
  The Fortran license at revision `d05165a6f0bd044ba1f89865927a752dd5168e66`
  matched its pinned digest through the GitHub contents API. The importer
  now uses that API with a read-only workflow token for immutable GitHub
  sources, refuses authenticated redirects and verifies bytes on cache hits.
  Run `node --test --test-name-pattern='authenticated contents|bare raw 403|raw server failure|bulk converts' js/tests/grammar-catalog.test.js`.
  The authenticated download test failed before the change. All four
  focused tests passed afterward.
- The [first Bun partition](https://github.com/link-foundation/universal-translator/actions/runs/52207825035/job/161445419794)
  failed at lines 2033–2040 because a test counted three occurrences of
  the native success condition. Only the normal and instant releases need
  that condition. Conformance needs the uploaded translator. The test now
  checks those relationships and both pipeline dependencies by job name.
  All 13 tests in `bun test js/tests/native-target-groups.test.js` passed.
- The [Rust layout test](https://github.com/link-foundation/universal-translator/actions/runs/52207825035/job/161445419659)
  reported `7` where the original source contained `-7` at lines
  14778–14781. Restored and live layout agreed because folding a negative
  number retained the position of the unsigned operand in both. A prior
  Rust binary also selected only `3` in the exponent `2 ^ -3` in MATLAB
  and Visual Basic. The parser now records the full signed range at the
  enclosing production. Run `cargo test -j 1 --lib meta::source_layout`.
  The JavaScript Meta form and power suites passed 20 tests, and the
  inventory and sync checks passed 21 tests after regeneration.

### Native observations and repeated input

- At `550a9a434` the [Rust tests](https://github.com/link-foundation/universal-translator/actions/runs/52209732934/job/161451538673)
  passed signed source layout and checked 8,203 typed inputs. The two Bun
  partitions passed 3,662 and 4,528 tests. The
  [native regex job](https://github.com/link-foundation/universal-translator/actions/runs/52209732934/job/161451538743)
  could run 58 of 59 native profiles. Swift 1 was still unavailable for
  both engines at lines 7118 and 7193. The full inventory and native
  directions remain incomplete. Passing a source check alone cannot prove
  runtime behavior.
- At `727f58de5` the [lint job](https://github.com/link-foundation/universal-translator/actions/runs/52224956303/job/161500295900)
  found eight brace and string formatting violations in the native probe
  at lines 489–500. The [web build](https://github.com/link-foundation/universal-translator/actions/runs/52224956415)
  flagged the formal translator bundle at line 734. Keep C array storage
  and layout with their only consumers, the dialect parser and emitter.
  The three chunk tests check both path separators and dependency cycles.
  The warning threshold is unchanged.
- A nested SQLite query with no outer reference could cache a line read
  across loop iterations. A checked reference to the current program
  counter now forces a fresh evaluation. Test with two different lines,
  then remove the reference or change its guard. The reader must reject
  both mutations. Run `bun test js/tests/sqlite-flow.test.js` and
  `bun experiments/issue-89/sqlite-scalar-inputs.mjs 4486 9809 12040`.
  The latter checks both JavaScript and generated Rust source through the
  JavaScript engine against native SQLite observations and translated
  JavaScript. It does not exercise the Rust engine.

## Native SQLite and CI checks after f2ff4f380

The [inventory](https://github.com/link-foundation/universal-translator/actions/runs/52226655152/job/161504719583)
verified membership of all 1,793 pages at line 455. The contract check at
line 407 reported 583 missing and 452 incomplete. The [program check](https://github.com/link-foundation/universal-translator/actions/runs/52226655152/job/161504719917)
passed 84 programs across 139 profiles at line 312 and listed nine
outstanding groups at line 2290.

- The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52226655152/job/161505587296)
  found seven stale translations at lines 825–831. Regenerate the reviewed
  examples and run `bun examples/programs/write-translations.mjs --check`.
- [Bun partition one](https://github.com/link-foundation/universal-translator/actions/runs/52226655152/job/161505587385)
  timed out at line 4820 while checking an entire alphabet with a three-second
  Bash unit test. Use one lowercase letter, one uppercase letter and one
  punctuation mark for the three possible branches. Native verification
  still exercises the complete task. Lines 7971 and 7984 expect unsuffixed
  exponents. Check the emitted Blood and Kova types and verify that changing
  the exponent changes meaning. Line 8119 also reported the stale programs.
- [Bun partition two](https://github.com/link-foundation/universal-translator/actions/runs/52226655152/job/161505587395)
  reported eight independent Fortran search fixtures with the old `scale`
  binding, starting at line 960. Only the identifier changed. The eight
  fixture checks and four focused Bash and exponent tests passed locally.

Run the following from the repository root to reproduce the 65 SQLite
cases selected from the earlier conformance failures. The JavaScript
engine checked 130 combinations of JavaScript or generated Rust input
with SQL readback, native SQLite output and recovered JavaScript output.
The separate Rust implementation has paired tests in `rust/tests`.
The local SQLite suite passed 224 tests across 13 files.

```sh
bun --smol test js/tests/sqlite*.test.js
bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs \
  117 250 401 402 424 657 889 1141 1390 1454 1778 1975 2312 2323 2330 \
  2564 2998 3160 4486 5187 5320 5331 5428 5859 6183 6636 7255 8192 \
  8617 8892 9292 9741 9809 9835 9850 9861 9920 10143 10176 10608 10666 \
  10834 10882 11503 11579 11581 11585 12040 12398 12579 12964 13091 \
  13823 13943 13967 14162 14232 14299 18063 20275 20278 20283 20575 20632 22666
```

For page 20632 a linear chain of chunk tests exhausted the vector budget.
A balanced decision tree selects one of at most 16 chunks in four tests.
For page 7255 carrying input arrays through the inner loop exhausted
120,000 rows. Small batches with long counted loops select scalar
arguments once per invocation. Both plans retain the existing limits.
Pages 9835 and 8192 bind independent read-only vectors. Page 12579
evaluates both operands of a difference using private local variables.
Mutating an input vector, adding an early exit to a nested helper or
reading past a bound must fail. Set `UT_SQL_TRACE=1` to inspect the input
and lowered Meta trees when a case fails.

### Checks after 7d145ae25

The [packaging check](https://github.com/link-foundation/universal-translator/actions/runs/52229163376/job/161513718754)
reported 53 missing files at line 14574 and five unregistered test
targets at line 14628. Running
`CARGO_BUILD_JOBS=1 bun --smol experiments/issue-57-session/check-cargo-fixtures.mjs`
reproduced both omissions. With the updated manifest, Cargo includes
all 376 inputs and recognizes the Lean and SQLite integration tests.

The [second Bun partition](https://github.com/link-foundation/universal-translator/actions/runs/52229163376/job/161513718697)
reported 40 failures at line 14428. Regeneration found 35 Fortran and
two GML fixtures still using reserved identifiers. The Ada generator
now keeps the first comparison between two locals dynamic, reproducing
page 21137. A two-local regression failed before this change. Comparing
each language separately preserves exact checks while keeping failures
readable. Every pinned integer source now matches its generator.

At line 10534 the Agda test rejected a supported runtime divisor. It
now checks the generated remainder operation and its semantic round trip
and still requires rejection of literal zero. At line 11982 the test
registration scan mistook a condition inside a multiline sample for test
control flow. Quoting each sample line separately retains the input
bytes. All 40 affected tests passed locally, along with the new Ada
case and machine Boolean checks.

### SQLite text copies on page 20284

An assignment such as `const previous = left` stores a snapshot of
`left`. The SQL generator knew that a string literal occupied a text
column but treated a direct copy as an integer expression. The reader
also lost the text type when reconstructing the local. Both planners now
infer the type of a direct copy from the earlier declaration. They check
every assignment, including unreachable writes, and account for each
stored text value in the existing memory budget. Changing the initial
string `"0"` to the number `0` while retaining later text writes is a
negative test in both engines.

Before the fix, the independent input failed at the text column check and
the source program failed at the declaration check. Using interpolation
for every translated copy changed the recovered expression, which the
equivalence check caught. Direct copies now round trip as names.

- `bun --smol experiments/issue-89/sql-recipes.mjs` verified 154 pinned
  runs for 138 independently written SQL inputs, including page 20284.
- `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 20284` verified
  the JavaScript translator with JavaScript and generated Rust inputs,
  SQLite execution and JavaScript readback.
- `bun --smol test js/tests/sqlite-flow.test.js js/tests/rosetta-sql-compact.test.js js/tests/rosetta-priority-inputs.test.js`
  passed 117 tests. Cargo packages all 377 referenced inputs including
  page 20284 for `cargo test -j 1 --test sqlite_recursive_text`.

## Array aliases on page 18610 and checks after babad146e

The binomial transform updates its input in a helper, returns the same
array and can call the helper a second time. Both SQLite planners used
to reject the array return. The independent SQL generator also dropped
the offset when a local took the name of a packed input, so subsequent
rows could address an earlier row.

The planners now expand the checked helper in the program tree, giving
each call distinct local names. They require a single visible array,
literal scalar arguments and a return of that same array. The existing
limits on expansion, indexed access and execution still apply. Tests
change the returned array, reintroduce the original binding, modify a
parameter, change an index or collide with a generated name and require
rejection. The independent generator keeps both the offset and the
length, and accepts reassignment only from a call returning that slice.

- `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 18610`
  passed native SQLite execution and readback for JavaScript and Rust
  sources using the JavaScript translator.
- `bun --smol test js/tests/sqlite-array-inputs.test.js` passed 16 tests.
  `cargo test -j 1 --test sqlite_array_inputs` checks the Rust translator
  separately. The Cargo packaging check included all 378 fixtures.
- `bun --smol experiments/issue-89/sql-recipes.mjs` compared 155 pinned
  runs on 139 independent SQL inputs. The compact SQL and priority input
  tests passed 66 checks. The previously built Rust reader also accepted
  the independent SQL in `priority-inputs.mjs sql 18610`.
- The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52231880717/job/161522617426)
  passed the text copy test at line 16893. At lines 16697–16698 an older
  assertion still required Agda to reject a variable divisor after
  `662b21cb0` introduced a signed runtime operation for it. The Rust test
  now checks the operation and its readback and still rejects literal
  zero. The matching JavaScript regression passed locally.
- The [regex audit](regex.md) includes the SQLite encoding regression.
  The original query misclassified ASCII and non-ASCII input on UTF-16
  databases. All 28 focused JavaScript tests passed after the fix.

The [native conformance and SQLite follow-up](native-follow-up.md) records the next runs and the remaining gaps.

## Bitmap file output and SQLite inputs after 444bc3b1b

The [bitmap shard](https://github.com/link-foundation/universal-translator/actions/runs/52402724619/job/162107073025)
reported unsupported array growth for page 1548 at lines 465–482.
The PPM encoder appends numbers calculated by an integer helper.
Fortran readback now verifies that procedure's argument and return
types before lifting the array constructor. Machine targets also need
to trim the raster to its logical size before passing it to the encoder.
The lowering allows this when the call is the last use in the declaring
function's outer block. A later append or read still rejects this path.

Run `bun test js/tests/array-growth.test.js` and
`(cd rust && cargo test -j 1 --test array_growth)`. The 119 JavaScript
tests passed. For each of the JavaScript and Rust inputs, the JavaScript
translator produced all seven machine formats and Fortran, with successful
readback. WebAssembly and Fortran each passed the six file observations
for each source. These results cover generated programs. Independent inputs
for this page remain incomplete.

The [SQLite checks](sqlite.md#unicode-lookup-tables-and-numeric-columns)
cover six additional pages. This changes the expected contract counts from
820 populated and 390 partial to 826 populated and 384 partial. The 583
missing contracts still need independent behavioral specifications.

## Random draws and text lists

In [run 52402724619](https://github.com/link-foundation/universal-translator/actions/runs/52402724619),
pages 6102, 6114, 7373, 8935 and 9651 exposed problems recovering draws in
expressions, array stores and loop scopes. A draw in an immediately consumed
temporary now survives LLVM and Fortran readback. The checks reject duplication,
delayed uses and unsafe arithmetic. Fortran retains a declaration following
an ordinary DO loop. Kova keeps the identifier `move` in Rock-paper-scissors.

Run `bun test js/tests/{random-control,machine-dialects,lexical-counters,blood-kova-runtime}.test.js`.
The JavaScript translator passed 100 native LLVM and Fortran observations
across the five pages with both input languages. The Rust regressions are in
`machine_dialects/random.rs` and `scalar_languages.rs`.

Inverted index (4709) and Mad Libs (8047) require lists of words. To reproduce,
append a named word, append the first element, then print the original word.
Blood and Kova require owned strings on insertion. Copying the word and the
indexed element keeps the source available. Both translators also support
these appends in Rattle and Elixir. Mixed integer and text appends remain
invalid. The JavaScript translator passed all 16 translation and readback
pairs for the two tasks and 36 Kova and Elixir native observations.
Blood's bounded compiler check exhausted its arena, so native Blood
validation remains open.

Run `bun test js/tests/{array-growth,scalar-extensions,ontology}.test.js`
(295 passed) and `cd rust && cargo test -j 1 --test scalar_extensions`.

## Grayscale and UTF-8 file translations

For page 1557, two procedures used the same spelling for unrelated local
arrays. The LLVM reader could leave a push unresolved when it combined
both procedures' allocation histories. Tracking mutations per procedure
fixed the readback. Native execution then exposed a second problem in the
Rust example. A pixel intensity inside a loop and the output bytes after
the loop both used `gray`. Fortran assigned a rank-one value to a scalar
at line 26. LLVM stored an integer as a pointer at line 780. The typed
binding rule now allocates distinct names, preserving the initializer's
scope and avoiding names already used by the program. This rule excludes
names shared with a loop, query, catch or closure binding.

On page 11603 the Rust example iterates over a literal array. The indexed
loop used to allocate it for both the length and the element read. The new
loop translation evaluates the literal once. The regression changes a
variable used by the literal during iteration. Fortran also needs the
same integer kind for literal and variable elements of a constructor.
In [run 52415220561](https://github.com/link-foundation/universal-translator/actions/runs/52415220561),
the shared example check at lines 843–849 caught seven out-of-date
Fortran constructors. Regenerating them fixed the focused golden test.

Run `UT_TRANSLATION_ONLY=1 bun test js/tests/{array-growth,for-each,lexical-counters}.test.js`
(183 passed). Run the native lexical regression with
`WAT2WASM="$PWD/node_modules/.bin/wat2wasm" bun test js/tests/lexical-counters.test.js -t 'disjoint Rust'`.
With the JavaScript translator, translating both JavaScript and Rust to
Fortran and LLVM, reading them back and observing each file contract
passed all 48 grayscale and 116 UTF-8 cases. The Rust translator has
paired tests in `lexical_counters.rs` and `for_each.rs`.

## File-line searches after 0272380dd

The [SQLite search checks](sqlite.md#binary-searches-over-file-lines)
supply the two missing inputs for pages 13269 and 13402. The expected
contract totals change from 826 populated and 384 partial to 828 populated
and 382 partial. The 583 absent contracts still need independent evidence.
A focused run of the six JavaScript suites passed 183 tests, including
the 201 reviewed SQL inputs and the parity inventory.

## Dictionary scans after 398985634

[Pages 12469 and 13292](sqlite.md#scans-with-early-exits-and-inline-lengths)
bring the reviewed SQLite total to 203. Both now have populated contracts.
The inventory should move to 830 populated, 380 partial and 583 absent.
The four focused JavaScript suites passed 134 tests.

### Local C++ integer handlers

The C++ example in `examples/translation/exceptions.cpp` throws 8, catches
an integer and returns it from main. The Rust and WebAssembly writers
previously rejected it at the exception capability check. A protected
region containing only integer literal initializers and a known throw
can transfer the value directly to its first matching handler. A bare
rethrow keeps the original value. The engine retains the exception
nodes in the source tree and uses the same lowering for emission and
equivalence checking. Calls, object cleanup, unknown types, unmatched
throws and statuses outside 0 through 255 still need other handling.

Use `bun test js/tests/exceptions.test.js` and the Rust `exceptions`
integration target to check dispatch, nested rethrow, status imports,
return types, changed statuses and rejected cases. The JavaScript
engine round-tripped the example through 41 formal and machine targets
plus English and Russian. Local Go, Lean, Kova, Bash, PHP, Ruby and Perl
executions each exited with 8. Run `bun examples/translation/verify-exceptions.mjs`
for an opt-in comparison with native C++. Pass a Rust CLI path to compare
both translators.

The second example, `exceptions-control.cpp`, branches on a function
argument. Changing the catch parameter to 9 leaves the original exception
at 6 for a bare rethrow. In the original JavaScript and Python output,
`catch (long)` intercepted that value before `catch (int)` because both
handlers tested the same integer tag. The program exited with 98. The
writers now retain the distinct C++ scalar handler types. Native C++ and
the JavaScript engine’s C, Bash, Python and JavaScript translations all
exited with 42 and produced no output.

For targets without native catch dispatch, both engines retain input
comparisons and follow the matching local handler on each path. The
lowering accepts integer initializers and bounded addition, subtraction
and multiplication. Each intermediate value must fit the portable range
from −32767 to 32767. A nonlocal write or call in a protected path still
requires runtime exception support. JavaScript readback passed for this
example in 42 targets including WAT, JVM, English and Russian. The paired
regressions also check octal initializers, a changed handler that returns
the updated copy, and refusal of unsupported effects.

## Standalone Meta Language

[Upstream issue 230](https://github.com/link-foundation/meta-language/issues/230)
closed on 2026-12-29. The source package on the default branch now reports
[3.4.0](https://github.com/link-foundation/meta-language/releases/tag/v3.4.0).
On the same date, `npm view meta-language@1.0.0 version` returned E404.
The [registry record](https://registry.npmjs.org/meta-language) available
to this checkout listed only 0.46.0 and had a June 28 modification date.
That response may be stale. Keep the standalone installation check open
until the exact package can be installed and tested against the bundled
grammar.
