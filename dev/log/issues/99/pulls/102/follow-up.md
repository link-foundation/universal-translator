# Follow-up experiments for [PR 102](https://github.com/link-foundation/universal-translator/pull/102)

## Host bindings and imported operations

At 07:39 UTC on December 31, SQLite still rejected collection calls as
[non-query programs](evidence/sql36-before.gz). The first reverse test
also showed a [lost binding](evidence/sql36-first.gz). Writing only the
lines between the fragment markers dropped the import that distinguishes
a stack constructor from a free function named stackCreate. Keep the
generated common library imports in JavaScript, ES5 and TypeScript.
This also exposed [six Agda statements](evidence/parts-wide5-errors.gz).
Apply the same integer default used for a free map element to unknown
stack and queue elements while retaining explicitly inferred types.

Run `node examples/queries/sql-collections.mjs` for [native checks](evidence/sql36-native.gz).
The host keeps typed collection handles on a single connection and binds
arguments, lines and an in-memory file map. It evaluates one projection on
one row at a time. A mutation or I/O operation must occupy the entire
projection because SQLite does not order sibling expressions. The
translator supplies no implicit file access. A standalone SQLite client
needs the named bindings to evaluate these fragments.

At 07:44 UTC, [317 focused checks](evidence/sql36-suite.gz) passed.
Reproduce with `bun test js/tests/{fragments,demo-fragments,query-identifiers,sql-values,language-versions}.test.js`.
See [format and lint](evidence/sql36-format.gz) and the [structural inventory](evidence/sql36-parity.gz).
The [demo replay](evidence/parts-wide6.gz) wrote 65,346 of 65,608
selections. All 791 SQL expressions round-trip through JavaScript.
The [262 remaining errors](evidence/parts-wide6-errors.gz) affect SQL
statements and functions. Rust validation runs in CI.

## Single SQL statements

At 07:46 UTC, run `bun test js/tests/fragments.test.js -t 'single-row frame'`
to reproduce the [unsupported declaration](evidence/sql37-before.gz).
A statement needs a scope. Use a single row of caller-defined columns
for values, an alias on the update that initializes a binding, and
distinct relations for output and returns. Keep existing standalone
SQLite output for closed literals. Require matching array receivers,
in-bounds indices and the canonical JSON path. A surrounding script must
supply in-range values for free indices. A bare return adds a row as well.

Checking returned JavaScript exposed an [array error](evidence/sql37-fail.gz)
in a declaration. Whole-program fixed-point arithmetic scaled 1 and 2.5
to 16 and 40. It needs the rest of the program to restore the scale.
Keep standalone statements out of that specialization. The
[focused test](evidence/sql37-focus.gz) and [native SQLite example](evidence/sql37-frame.gz)
check real values and distinguish output from returning early.
Run `node examples/queries/sql-frame.mjs` to execute the example.

At 07:52 UTC [319 tests](evidence/sql37-suite.gz), [native scalar tests](evidence/sql37-native.gz),
[format and lint](evidence/sql37-format.gz), [inventory](evidence/sql37-parity.gz)
and [eight module checks](evidence/sql37-mapping.gz) passed.
The [59-profile replay](evidence/parts-wide7.gz) now checks all SQL
fragments on readback. It passed 65,530 of 65,608 selections.
There are [78 errors](evidence/parts-wide7-errors.gz), including 18 functions.

[CI for afcf1c34e](https://github.com/link-foundation/universal-translator/actions/runs/52918500936/job/163832722551)
verified live membership of all 1,794 tasks. See [line 473](evidence/163832722551.log.gz).
Lines 439–457 checked 12 directions on 607 tasks. Lines 422–424
failed on 581 absent and 323 incomplete contracts on that revision.

## December 31, 07:57–08:08 UTC. Branches, loops and functions

The [78 failed selections](evidence/parts-wide7-errors.gz) are the
25 conditionals, 35 loops and 18 functions that need a continuation
after the current operation. A statement can also return out of its
enclosing loops. Inlining a function at a call site requires a caller,
which is absent when the user selects the function alone.

Translate instructions into SQLite temporary triggers. The enclosing
application updates a tick and the active instruction changes the program
counter. A recursive trigger per iteration would exhaust SQLite's trigger
depth on even the demo's 10,000-number loop. A private connection and
a step budget bound each invocation. The reader checks every jump and
side effect by re-emitting the structured fragment and comparing the
complete script. See the [embedding contract](../../../../../../examples/queries/README.md#embedding-sqlite-fragments)
for scope, name, cursor, type and callback requirements.

Run the [native checks](evidence/sql39-final.gz) with Node 24 or newer.

- `node examples/queries/sql-steps.mjs` checked 2,000 iterations, a
  conditional exit, array traversal and ordered output.
- `node experiments/issue-99/sql-parts.mjs` executed all 18 function
  definitions across 21 calls, including recursive dispatch, mutual
  recursion and Unicode indexing.
- `node experiments/issue-99/sql-controls.mjs` compared all 60 control
  statements with JavaScript for one finite scope each. It checked
  writes to enclosing bindings, output and returns. Each side used
  the same JavaScript functions for its free calls.

[321 tests](evidence/sql38-suite.gz), [scalar checks](evidence/sql38-native.gz),
[format and lint](evidence/sql39-format.gz), [inventory](evidence/sql38-parity.gz)
and [eight module checks](evidence/sql38-mapping.gz) passed.
The [59-profile replay](evidence/parts-wide8.gz) wrote all 65,608 selections.
All 1,072 SQL fragments also returned to their JavaScript forms. This
measures writing across 59 profiles, with selected reverse and native
checks. The Rust tests require CI. The [program parity job](https://github.com/link-foundation/universal-translator/actions/runs/52918500936/job/163832722600)
still lists ten incomplete groups and 38 open historical checks at
[line 2283](evidence/163832722600.log.gz).

## 08:10 UTC. Locked SQL demo

In a fresh Chromium page at `/to/sql/`, use a constant random value of
0.06 before loading the app. Press Function. The selected task lacks
functions. The addition fallback [included a call](sql-function-before.png)
to let the SQL program writer specialize its arguments. With isolated
definitions available, the fallback can [keep just the function](sql-function-after.png).
The [48 demo tests](evidence/sql40-demo.gz) include an assertion that each
pane contains one function and no top-level statement. The browser check
used the translation-only build.

## Bash numeric and text inputs

At 08:19 UTC, replayed eight previously unlisted Bash inputs with
`bun --smol experiments/issue-89/bash-probe.mjs 10646 11752 12274 12288 12451 12717 18723 20173`.
The [native and readback log](evidence/bash41.gz) shows seven successes.
Steffensen's method (18723) reached the native process limit after two
rows. The binary64 helpers launch awk per operation, including comparisons
inside nested loops. Keep this case open. The [focused regression](evidence/verify41.gz)
checks the seven successful inputs and the [supplement check](evidence/hash41.gz)
verifies the hashes. These add inputs to partial contracts.

[The second inventory job](https://github.com/link-foundation/universal-translator/actions/runs/52918500936/job/163832722816)
on afcf1c34e verified 606 four-language contracts in all twelve directions
([lines 349–360](evidence/163832722816.log.gz)). Its wider inventory still fails.

## 08:28 UTC. Shortening an existing file in SQLite

[Translation shard](https://github.com/link-foundation/universal-translator/actions/runs/52901607265/job/163788904970)
[lines 472–474](evidence/163788904970.log.gz) rejected the filesystem
predicate for both engines. Reproduce with
`UT_SQL_TRACE=1 bun --smol test js/tests/sqlite-native.test.js -t 'only shortens'`.
The [original trace](evidence/short42-before.gz) shows a scalar operator
rejection. The path extension lacked this operation. Specializing the four
literal calls also obscured the order of their filesystem effects.

The new callback checks the size and shortens the file on the same
descriptor. Each top-level invocation seeds its own query with a path and
size. Keep it out of cached loop queries and compound predicates. The
[repeated-path test](evidence/short42-repeat.gz) obtains success followed
by failure when both arguments are identical. The [106 focused tests](evidence/short42-suite.gz)
and [independent script](evidence/short42-native.gz) cover binary and UTF-8
input, equal sizes, shorter files, a negative size, zero and a missing path.
All [131 readbacks](evidence/short42-replay.gz) matched four fixtures.
The [source hashes](evidence/short42-hash.gz), [lint](evidence/short42-lint.gz)
and [paired inventory](evidence/short42-parity.gz) passed. The Rust test
`sqlite_keeps_literal_path_and_size_for_each_file_status_call` needs CI.

## 08:33 UTC. Assembly frame declarations

Run `node experiments/issue-99/declaration-coverage.mjs` for the
[initial mapping across profiles](evidence/def43-first.gz).
In Chromium, open `/to/nasm/`, paste its JavaScript and select line 2.
The [initial result](stack-before.png) highlighted the assignments but
left the definition on line 14 uncolored. The stack slot was outside the
instructions that carry the statement origin. The [updated result](stack-after.png)
also connects the context-local NASM macro. GNU assembler and ARM64
offsets use the function and slot together as their key.

[Before](evidence/def43-before.gz) and [after](evidence/def43-locals.gz)
cover the implicit bindings of Perl linear search in both directions.
The case includes both locals whose first assignment folds into the
same foreach header. The [parity inventory](evidence/def43-parity.gz)
was refreshed. The scan also found missing parameter links and an
Agda readback failure. Those require separate checks.

## 08:46 UTC. Reading formatted programs back

Run `node experiments/issue-99/layout-readback.mjs` and repeat with
`--demo`. The experiment uses target layout, automatic source layout and
three-space indentation. It rejects partial writes and calls the strict
reader on each result. The [three small programs](evidence/read44-before.gz)
exposed R and Agda failures. Across 40 demo programs, the initial
[R and Agda pass](evidence/read44-demo.gz) had 103 failures out of 240.
[Five further profiles](evidence/read44-more.gz) added two failures on
the C sieve. The [remaining 59](evidence/read44-others.gz) exposed the
same error in Objective-C and four more cases in Rocq and SQLite.

Both engines had allowed the layout and style passes to change helpers
whose readers require exact definitions. The R reader then tried to parse
an internal one-line return as user code, as the [failing regression
test](evidence/style44-red.gz) shows. Agda lost its library match and
stopped at the first universal quantifier. C and Objective-C rejected
the changed storage allocator. Rocq lost its real-number prelude and
SQLite could no longer identify the two recursive queries.

The formatter now reuses the parser's verified definition ranges and
keeps the layout of Agda equation and projection programs and recognised
SQLite recursive queries. It preserves the Rocq prelude at byte zero.
The tests check that three-space indentation still reaches R user code.
The [focused checks](evidence/style45-check.gz) passed 51 tests. JavaScript
read back [594 small translations](evidence/read45-small.gz) and
[7,920 demo translations](evidence/read45-all.gz). The [structural
inventory](evidence/parity45.gz) passed. Native execution and the new
Rust tests remain separate checks.

The [program check on a4c7ae6c5](evidence/163842411254.log.gz) still
reports open requirements at lines 2295–2296 despite zero translation
failures for 84 programs in 139 profiles.

## Function labels and argument setup

Select `scaleValue` in the first line of the
[declaration example](../../../../../../experiments/issue-99/declaration-coverage.mjs)
on the NASM page. Chromium showed no target line [before](header-before.png).
The function label, context, parameter macro and first store are now
[highlighted together](header-after.png). The [regression](evidence/def46-red.gz)
first failed at the label. Machine lowering emits these lines outside the
statement spans. The mapper now pairs uniquely named procedures and identifies
the binding row of each parameter. It skips ambiguous names and signatures
inside comments or strings. Fortran parameter declarations and Agda equations
also have their own rows.

Compare the [original](evidence/def46-before.gz) and
[updated](evidence/def46-after.gz) mappings in both directions and the
[profile sweep](evidence/def46-all.gz). A [broader run](evidence/def46-tests.gz)
exposed an ordering assumption in the ARM64 test. Both sides contained the
same 114 pairs. The reverse direction orders hoisted declarations before
either initializer. The test now checks those two links and every transposed
pair in source order. All [57 mapping tests](evidence/def46-check.gz),
[formatting and lint](evidence/def46-lint3.gz) and the [5,271 entry
inventory](evidence/parity46.gz) passed locally. Rust execution runs in CI.

Both inventories on a4c7ae6c5 still counted 902 incomplete contracts.
See [direction one](evidence/163842411594.log.gz) line 424 and
[direction two](evidence/163842411247.log.gz) line 328.

## Nix installation from a profile

The previous job exercised the x86-64 Linux package and evaluated the
other outputs. Evaluation alone cannot check native libraries or the path
through an installed profile. The [package workflow](../../../../../../.github/workflows/nix.yml)
now also runs on ARM64 Linux. Each runner compares the result to its own
flake output, reuses the fetched package offline for `nix run` and
`nix profile install`, and translates stdin outside the repository with
an empty environment except for HOME and a nonexistent PATH. This checks
that the wrapper supplies its own runtime. The package path filters follow
the derivation inputs, so an unrelated documentation change does not
start these builds. The [60 local workflow tests](evidence/nix47-bun.gz),
[workflow policy](evidence/nix47-policy.gz) and [format and lint](evidence/nix47-lint.gz)
passed. Native Darwin execution remains outside the Linux CI policy of
[issue 59](https://github.com/link-foundation/universal-translator/issues/59).

## Linux installations and CI on earlier commits

Both native [Nix jobs](https://github.com/link-foundation/universal-translator/actions/runs/52937909669)
passed on 6d0088728. The [x86-64 log](evidence/163896560289.log.gz)
shows the build and offline run at lines 647–651, the installed command
at 959–962 and developer tools at 970–1049. Compare the [ARM64 log](evidence/163896560645.log.gz)
at 623–627, 935–938 and 946–1025. Both jobs evaluated the Darwin outputs.
The [browser execution log](evidence/163896547841.log.gz) shows the
worker tests at line 459 and the desktop skin at 473, followed by seven
files in one artifact at lines 492–503.

Three earlier commits each reported 902 incomplete contracts, including
581 absent tasks, and failed the open requirements check. The two
inventory jobs split the direction checks.

| Commit | First direction group | Second direction group | Open requirements |
| --- | --- | --- | --- |
| 67a80111f | [427](evidence/163851981503.log.gz) | [328](evidence/163851981256.log.gz) | [2307](evidence/163851981608.log.gz) |
| b9cf7289b | [417](evidence/163859789633.log.gz) | [328](evidence/163859789782.log.gz) | [2285](evidence/163859789611.log.gz) |
| 2df198915 | [428](evidence/163867597617.log.gz) | [342](evidence/163867597171.log.gz) | [2288](evidence/163867597707.log.gz) |

## Decimal groups and Rosetta Code page 12515

The [first translation](evidence/numbers-red.gz) of Java
`System.out.println(1__234_567L);` stopped after 1 and treated
`__234_567L` as an identifier. Both readers now consume a group only
when another decimal digit follows. This leaves a Crystal width suffix
available for the suffix reader. The [rules and examples](../../../../../../examples/rosetta/integer-search/README.md#numeric-separator-syntax)
compare language specifications. The independent fixtures group operands
before assembling statements. Older editions retain plain decimal digits.

Run `PATH="$PWD/node_modules/.bin:$PATH" node experiments/issue-57-session/build-integer-search.mjs --check 12515`.
The [first attempt](evidence/sep-build.gz) lacked wat2wasm on PATH.
The [second](evidence/sep-build2.gz) used the pinned tool. The supplemental
inputs bring the [behavioral readback](evidence/sep-independent.gz) to
131 text profiles. Run `ROSETTA_VERBOSE=1 node scripts/check-rosetta.mjs probe 12515 python,cpp,perl,ruby,php,java,typescript`
with the same PATH for [native references, translations and two binaries](evidence/sep-verbose.gz).
See also the [100 focused checks](evidence/sep-test.gz), [lint](evidence/sep-lint.gz)
and [parity inventory](evidence/sep-parity.gz). Rust tests require CI.

## Native shard audit and Crystal types

The [full native run](https://github.com/link-foundation/universal-translator/actions/runs/52901970165)
on f5e9c8af5 finished all 64 shards. Download the log ZIP through
`gh api repos/link-foundation/universal-translator/actions/runs/52901970165/logs > run.zip`.
Run `python3 experiments/issue-99/native-errors.py run.zip` to reproduce the
[failures by shard and log line](evidence/native-plain.gz). Each Swift 1
direction reported 884 missing runner errors. The remaining 128 failures
include integer overflows, unsupported identifiers and type errors. They
are counted by direction, so one defect can occur several times.

Run `node experiments/issue-99/native-sources.mjs crystal 12990 245 8804 9746`
to compare [earlier programs](evidence/native-cr1.gz) with
[corrected sources](evidence/native-cr2.gz). The independent input inferred
Int64 from the fill value of an empty array passed to a string routine.
Resolve the element type across calls before writing the array. For
generated callbacks, instantiate the concrete hash and retain the recursive
alias for nested values. Readers still accept the full earlier library.

The [compiler comparison](evidence/cry-compiler.gz) used Crystal 1.22.3 on
ARM64 with `crystal build --threads 1 --no-codegen`. Pages 12990, 9746 and
245 each failed before the change and passed afterwards. Repeat with
`ROSETTA_VERBOSE=1 node scripts/check-rosetta.mjs probe-text 245 crystal`
and substitute the other page IDs for the [native and reverse translations](evidence/cry-native.gz).
Compare [the initial tests](evidence/cry-red.gz), [focused regressions](evidence/cry-green.gz),
[226 passing tests and input digests](evidence/cry-test.gz) and
[formatting, lint and parity inventory](evidence/cry-lint.gz).

The [automatic run on 1a71c6192](https://github.com/link-foundation/universal-translator/actions/runs/52935606557)
still reported 901 incomplete contracts at [line 423](evidence/163888936784.log.gz)
and [line 314](evidence/163888936809.log.gz). The [program job](evidence/163888936887.log.gz)
lists ten parity groups at line 2286, including 38 historical criteria.

## String array allocation on page 377

The native logs for shard 31 show C# assigning an integer buffer to a
string array (2241), Swift repeating a string as an Int (2243) and VB
converting an empty string to Long (2263). The constructors chose their
integer default even when the declaration carried the text element type.
C# now allocates references and fills every slot, Swift spells the element
type in both initializer orders and VB uses the declared element type.
This also preserves the difference between an empty string and a null
reference in C#.

Run `bun --smol test js/tests/array-growth.test.js -t 'allocates and fills'`
for the [five failures](evidence/slots-red.gz) and [results after repair](evidence/slots-green.gz).
Run `ROSETTA_VERBOSE=1 node scripts/check-rosetta.mjs probe-text 377 csharp,csharp@5,vb,swift`
for [native comparisons](evidence/slots-native.gz). During cleanup
[lint](evidence/slots-test.gz) caught a misplaced newline in a shared
element type helper. The [repeat check](evidence/slots-recheck.gz)
includes lint, 127 passing tests and native execution for VB and Swift.
Swift 1 has readback coverage only.

### Wide products through arrays and calls

The [initial checks](evidence/width-red.gz) failed in seven of eight cases.
A wide accumulator could still take a 32-bit argument, multiply two narrow
operands, or store its result in a narrow element. Carry the inferred width
through C#, Kotlin and Crystal calls, arrays, counters and integer literals.
Kotlin uses checked index conversion. Its text comparison, byte I/O and
random helpers also need matching types. This surfaced on task 11743 in the
[first native run](evidence/width-native.gz) when Kotlin rejected Int == Long.
Reproduce with `ROSETTA_VERBOSE=1 node scripts/check-rosetta.mjs probe-text 11743 kotlin`.

The [repeat](evidence/width-repeat.gz) covered 11743, 9408 and eight C# 5
cases. All 29 distinct native checks passed across those two runs after
the fix. Run `node experiments/issue-99/array-widths.mjs` for [672 readbacks](evidence/width-matrix.gz)
across eight profiles, alongside 222 passing arithmetic, literal, growth and
collection tests. Rust verification runs in CI.

At 6d0088728 the [JavaScript](evidence/163896563580.log.gz) and
[second inventory](evidence/163896563994.log.gz) checks still reported 901
incomplete tasks and [parity](evidence/163896563967.log.gz) remained open.
At 54b4ae06c the [browser run](evidence/163905929525.log.gz) and offline
Nix installation checks on [x86](evidence/163905936248.log.gz) and
[ARM](evidence/163905936605.log.gz) passed.

### Case study links

The [link check](evidence/links-52940710288.log.gz) at lines 719–722
identified four references that resolved under `dev/examples`. Corrected
the relative paths to reach the repository root. All 600 local Markdown
link destinations in the two reports now exist, and the typed input
heading matches the requested fragment. The separate Cloudflare challenge
at line 823 still prevents live verification of 48 external revisions.

### Nim integer arguments

[Currency](evidence/nim-red2.gz) and the [regression test](evidence/nim-unit-red.gz)
show how 4000000000000000 becomes an int64 and fails to bind to an int.
Use `nim check -d:before experiments/issue-99/nim_width.nim` and repeat
without the define for the [compiler comparison](evidence/nim-check.gz).
On 64-bit Nim, explicitly construct native integers for literals outside
the signed 32-bit range. Only undo the qualified conversion for exact
integer literals, preserving other calls and real conversions.

The manifest refresh checked each previous digest with the old literal
spelling. [All 20 changed pages](evidence/nim-verify.gz) passed independent
and translated native runs and readback, including 9856, 11743 and 12738.
[81 tests passed](evidence/nim-lint.gz). The follow-up [lint and parity check](evidence/nim-check.gz)
cleared the two complexity warnings and repeated 41 arithmetic tests.

At 54b4ae06c [line 327](evidence/163905938935.log.gz) and
[line 420](evidence/163905938962.log.gz) confirm 580 absent and 320
partial contracts. [Program parity](evidence/163905939002.log.gz) is open.

### Fortran integer kinds and names

At 09:53 UTC, `node scripts/check-rosetta.mjs probe-text 3847 fortran`
[reproduced](evidence/fort-red.gz) a collision with the intrinsic
`fraction`. Task 10467 used 140737488355328 in a comparison. Its
unsuffixed literal was too large for default integers. The same literal
in a call already carried kind 8. The [small regression](evidence/fort-red-unit.gz)
uses both contexts and the conflicting function name. Reserve the
intrinsic consistently and apply kind 8 to large integer operands.
[Both tasks passed](evidence/fort-green.gz), along with the
[14 literal tests and parity inventory](evidence/fort-final.gz).
The third failure in the original trace concerns logical evaluation.

### Short-circuit evaluation in Fortran

The [failing test](evidence/guards-red.gz) emits `.and.` and `.or.`
with function calls. Fortran can evaluate both sides even if only the
left side is needed. Reuse the existing subscript guards in conditions,
initializers, assignments and returns. A logical temporary records each
intermediate result and controls whether the right operand runs. Reject
readback if the final store uses another value.
[Task 5351](evidence/guards-native.gz) now prints the expected call order
for all four truth table rows. [143 tests passed](evidence/guards-lint.gz)
in translation-only mode, which skips the isolated Wasm console.

At 09:55 UTC the [formatter](evidence/163911498095.log.gz), lines 515–517,
identified a table in the integer search README. Aligned the separator
rules with the repository formatter and rechecked the file.

### Lean independent examples

The [native comparison](evidence/guard-lean-native.gz) for 5351 showed
both lifted IO actions executing before the boolean operator. The writer
already delayed these actions. The independent inputs now also delay the
right action using Lean's monadic operators. The [failing test](evidence/lean-red.gz)
now passes along with [5351](evidence/lean-green.gz) and the only other
changed page, [7993](evidence/lean-check.gz). The [final check](evidence/lean-final.gz)
covers readback and the extracted expression helper.

### Bash logical command results

The [original Bash output](evidence/guard-bash-native.gz) on 5351
included both calls in every row. The [failing regression](evidence/bash-logic-red.gz)
shows that lifting commands into separate statements ran them before
the arithmetic expression. Run guarded groups in the same shell and
convert their exit status to 1 or 0. This preserves stdout, command
order and the caller's shell state. Verify the exact result conversion
when reading it back. The [native replay](evidence/bash-logic-native2.gz),
[related tests](evidence/bash-logic-check.gz), [nested shell regression
and 168 readbacks](evidence/bash-logic-final.gz) passed. The final check also
cleared the two complexity warnings.

At d51ded538 [the inventory](evidence/163913948141.log.gz) still shows
900 incomplete contracts at line 328. The [browser suite](evidence/163913936306.log.gz)
and [x86-64](evidence/163913946746.log.gz) and [ARM64](evidence/163913946886.log.gz)
Linux package checks passed. The Darwin outputs were evaluated only.

### CI reproductions and package contents

At 10:04 UTC on December 31, the [job excerpts](evidence/ci59-extract.gz)
showed three independent failures after the addition of executable
SQLite fragments, library detection in layout and new Rust test inputs.

- Run `node experiments/issue-57-session/check-cargo-fixtures.mjs` after
  populating Cargo's index. The package [omitted](evidence/fixtures-before.gz)
  page 7456 and the Jasmin directory example. Both files are explicit
  inclusions. The [offline check](evidence/fixtures-after.gz) found all 493
  fixtures. This check lists files and reads metadata without compiling Rust.
- [Two Bun tests](evidence/bun-fail58.gz) exposed a cycle through layout,
  which imports the dialect readers, and the use of Node to run seven
  SQLite examples in a Bun job. Keep emission recording independent of
  the final layout pass and run the examples with the workflow runtime.
  The [64 mapping and dependency tests](evidence/chunks58.gz),
  [eight CI runtime tests](evidence/ci-check58.gz) and
  [seven SQLite executions](evidence/bun-sql58.gz) passed.

### Native identifier and text cases

The [identifier regressions](evidence/names59-red.gz) cover a GML function
named power on page 11612 and restricted identifiers on 6667 and 7361.
GameMaker selected its numeric built-in for the array argument. Reserve
the name consistently in the two engines. Use reversible identifier
encoding where the native parser rejects Unicode or Kova's lowercase
naming rule would merge locals. The [157 checks](evidence/names59-suite.gz)
include independent source readback and the original spelling after
translation. Only the hashes for pages 6667 and 7361 changed in this step.
These readbacks still require native confirmation in the full matrix.

Rocq's numeric comparison notation took string arguments on 13607 and
13614. The [regression](evidence/rocq59-red.gz) checks both ordering
directions. Use the existing scalar comparison library and compare its
result to zero. Recomputing hashes identified the same case on 1990 and
8013. Run `bun --smol experiments/issue-89/rocq-recipes.mjs --native`.
[All 50 readbacks and six executions](evidence/rocq59-nativefinal.gz)
passed, including the four changed inputs. See [lint and inventory](evidence/rocq59-clean.gz).

At 10:13 UTC the [nested call test](evidence/basharg59-red.gz)
reproduced a distinct Bash issue. A logical group may supply the first
argument to a command inside another test. Look for the opening brace
of the right operand before treating the left group as part of a binary
test. Otherwise require the exact status conversion and reconnect the
result to its consumer. [Two native Bash tests](evidence/basharg59-native.gz)
verify both output and call count. The [translation checks](evidence/basharg59-suite.gz)
passed 35 tests and skipped the isolated Wasm console. See [lint](evidence/basharg59-lint.gz).

### Remaining limits at 10:15 UTC

The [65 SQLite candidates](evidence/sql-survey58.gz) were screened with
`UT_SQL_TRACE=1 UT_TRANSLATION_ONLY=1 node experiments/issue-89/sql-survey.mjs`
and the page numbers in the first column. The reader rejected 26 for
vector budgets, 13 for transition budgets, 11 for vector lengths, four
for indices, three for text storage and eight for control or expression
constraints. Keep these cases open. None establishes safe bounded
execution or earns an independent source entry.

At 0bc48800e the [browser](evidence/163918193513.log.gz) and both
[x86-64](evidence/163918196803.log.gz) and [ARM64](evidence/163918197266.log.gz)
Linux Nix jobs passed. Darwin evaluation alone cannot verify native
installation. Job 163918199280 line 423 still counts 580 absent and 320
partial contracts. Job 163918199265 line 2309 lists ten unfinished groups,
including 38 historical checks. The GitHub diff hit the 300-file API limit.
All 1,053 file paths from paginated PR data matched the local main comparison.

### December 31, 10:16–10:43 UTC — native execution and helper composition

1. **Agda and Ada.** The independent Agda output printed tiny fractions
   in [exponential notation](evidence/agda60-red.gz). A separate type
   error at [line 448](evidence/agda61-red.gz) showed that a function
   returning a closure was assigned unit as its result. Carry the callable
   result through the generated signature and use decimal output for
   native real values. For Ada, mark unused scalar capture helpers
   explicitly. Run `node experiments/issue-99/agda.mjs --independent --type-check --haskell 6131 1917`.
   Both forms [type checked](evidence/agda64-verify.gz) using the local
   minimal IO interface. This verified generated Haskell, with GHC execution
   left to the managed job. The [focused tests](evidence/agda61-final.gz)
   covered four independent Agda cases and 105 action cases.
2. **Rattle.** The Rust writer used the Rust family to choose borrowed
   arguments for Rattle collection handles. The dialect passes these handles
   by value. See the [generated calls](evidence/rattle61.gz) and
   [85 JavaScript checks](evidence/rattle61-tests.gz). The Rust build is CI-only.
3. **Directory names.** The [verbose difference](evidence/kaffe61-probe.gz)
   isolated fixture 3 of 4 for both the independent and generated Java 1.4
   programs. Set `ROSETTA_VERBOSE=1` to see the fixture number, the first
   differing offset and a bounded excerpt. A [single astral filename](evidence/kaffe62-raw.gz)
   produced no entries from Kaffe 1.1.8. Empty results on this VM now
   use GNU find at /usr/bin/find with a NUL delimiter, no shell, and
   no recursion into child directories. See the [isolated recovery](evidence/kaffe62-probe.gz).
   Run `node scripts/check-rosetta.mjs probe-text 10192 java@1.4` and
   repeat for java. Both [Kaffe](evidence/kaffe62-green.gz) and
   [current Java](evidence/java62.gz) passed. We verified the
   [runtime packages](evidence/kaffe61-install.gz) and [emulator](evidence/qemu61-pkgs.gz),
   ran ECJ on the host and executed Kaffe via QEMU using
   `experiments/issue-99/kaffe-emulated.sh`. The excerpt regression
   ran with [38 passes and 12 execution-only skips](evidence/kaffe61-tracegreen.gz).
4. **SQLite.** The original [tokenizer](evidence/sql62-red.gz) stored
   slices of one argument in a text array. Snapshot the clamped start
   and end offsets at each assignment so the scan cursor can advance
   independently. The [histogram](evidence/sql64-red.gz) passed a freshly
   allocated vector to a second helper. Give both helpers distinct locals
   and require read-only parameters. Neither transformation increases
   the flow or memory budgets. Run
   `node experiments/issue-89/sqlite-scalar-inputs.mjs 377 13386`.
   Both JavaScript and Rust source passed native SQLite and readback
   via the JavaScript engine for [377](evidence/sql63-check.gz) and
   [13386](evidence/sql64-check.gz). Independent SQL also passed for the
   [tokenizer](evidence/sql63-probe.gz) and [histogram](evidence/sql64-probe.gz).
   The [65 text](evidence/sql63-tests.gz) and [42 array](evidence/sql64-tests.gz)
   tests cover mutable arguments, repeated writes, nonempty initial state,
   clamping, aliasing and early exits. Both Rust tests and both native
   probes are included for CI. These fixes address execution for existing
   contracts. They do not add missing independent sources.

Eighteen completed translation shards from run 52918500936 on afcf1c34e
reported SQL gaps. Three also reported Bash gaps. The saved logs start
with [job 163920352404](evidence/163920352404.log.gz). Line 466 counts
12 incomplete contracts out of 29. Lines 473, 476 and 489 identify
three translation failures, summarized at line 495. This is an older
commit. It cannot establish conformance for the new writers.

## Token ownership and unconditional loops

The Kova compiler in the native run on f5e9c8af5 reported two
`own-missing` errors (shard 31, lines 2223–2230). Replaying the
independent tokenizer in Kova 0.3.1 reproduced them at
[lines 43 and 51](evidence/kova64-red.gz). The accumulator is still live
after each list store. Moving it would leave nothing to clear or reuse.
The generated list writer [also omitted the copy](evidence/kova64-storered.gz).
Adding only the clone caused a [readback failure](evidence/kova64-test.gz)
because the reader lacked a text type on the named binding.

Commit 6ab081ddc preserves text types and copies named and indexed
strings at the store. The independent renderer does the same. Inverted
index then exposed a second diagnostic in
[the first rerun](evidence/kova65-probes.gz). Kova requires `for {` for
an unconditional loop. The other language retains its own loop syntax.
Run `node experiments/issue-99/list-text-copies.mjs` and
`node scripts/check-rosetta.mjs probe-text 4709 blood,kova` with
the [Kova](evidence/kova64-release.gz) and [Blood](evidence/blood65-release.gz)
toolchains. The ARM64 archives matched both release digests.
[Both native stores and readbacks](evidence/copies66.gz), all 14 examples
for [Blood](evidence/blood66-probes.gz) and Kova (13 above and the
[inverted index rerun](evidence/kova65-loop.gz)), and the
[20 focused tests](evidence/kova65-after.gz) passed with the JavaScript
engine. CI repeats the store and tokenizer probes with Rust.

Another 21 failed translation shards from run 52918500936 are archived.
For example [job 163920352722](evidence/163920352722.log.gz) identifies
five SQL writer failures at lines 472, 478, 481, 486 and 491.

## L-system, page 20396

The [task description](https://github.com/acmeism/RosettaCodeData/blob/main/Task/L-system/00-TASK.txt)
requires externally supplied rules, an initial word, a generation count
and an interpreter. The first draft read symbols from a changing string.
That exceeded both the independent renderer's [scalar source support at
line 5](evidence/probe67.gz) and the [SQLite writer's input support](evidence/sql67.gz).
Using a symbol table makes the words and replacement ranges explicit.
The driver encodes the inputs. The programs compute every generation
and run its final sequence of operations. A separate string implementation
in the test checks the final words before comparing the registers.

The [first readback](evidence/read68.gz) found different loop structures
at lines 31, 39 and 165. Naming both offsets before the loop keeps them
stable in Java, its older edition and Kotlin. Line 118 and
[the regression at line 12](evidence/lsys68red.gz) show that SQL
declined the four vector and two integer arguments. Each input column
already had independent copying and bounds checks. Both engines can now
accept up to six parameters including up to four vectors. The original
storage and execution limits still apply. A changed program that indexes
the fourth vector one past its end must still fail.

- Rebuild with `node experiments/issue-57-session/build-priority.mjs --check 20396`.
  The [build](evidence/build68.gz) includes the new page, the controlled
  recipes and both binary inputs. The [final readback](evidence/lsys68-final.gz)
  used `node experiments/issue-89/priority-page.mjs 20396 --readback`
  with the JavaScript engine across 131 profiles in both directions.
- The [first seven native targets](evidence/lsys68-native.gz) passed.
  [Kotlin](evidence/lsys69-compilers.gz) passed while the Elixir runtime
  was outside PATH. With the extracted Elixir 1.14 tools on PATH,
  `node scripts/check-rosetta.mjs probe 20396 elixir` passed for
  [Elixir, WebAssembly and JVM class bytes](evidence/elixir69.gz).
  [45 tests](evidence/test69.gz) and [parity generation](evidence/lint69.gz)
  passed. Rust compilation is reserved for CI.
- This adds one populated task relative to 6b79606b9. The expected
  inventory is 895 populated, 320 partial and 579 absent. A populated
  task still needs full native conformance in both engines.

Ten more failed translation shards from 52918500936 are archived.
[Job 163920352856](evidence/163920352856.log.gz) lines 468–469 report LU decomposition
failures for Bash real arithmetic and SQL program lowering.

## Real number verification for issue 22

H22.1 now has results for both implementations. The [original review](README.md#native-callable-and-real-programs)
links the 40 native results per program, the 240 golden comparisons
and the [printing tests](../../../../../../examples/printing/reals/forms.js).
Those tests include 3.75, negative whole values, signed zero,
fractions and exponent notation. The seven machine targets and Rocq
also ran the operator fixtures. Bash declares the awk precision and
the remaining arithmetic restriction in `data/ontology/support.lino`.

After removing the mixed array exception, the [JavaScript tests](evidence/typed-real-after.gz)
and [Rust tests](evidence/163896007820.log.gz) both passed.
Lines 18108–18114 and 18178–18182 of the Rust log cover Bash output,
the machine and Rocq functions, and real array type recovery across
the grammar and machine registries. The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52918500936/job/163896007820)
ran on afcf1c34e. See `rust/tests/real_numbers.rs` and
`js/tests/real-numbers.test.js` for the four input shapes and the
assertions on the declaration and indexed element types.

The same run contains separate Rosetta failures. Examples from four more
shards are [command arguments](evidence/163920352741.log.gz) line 473,
[ranking](evidence/163920352898.log.gz) line 464,
[SQL program lowering](evidence/163920352733.log.gz) line 472
and [Bash floating point file output](evidence/163920352790.log.gz)
line 463. H22.1 permits an explicit Bash precision limit. These failed
translations still count against UT-57.1.

## Preserving output during execution

H67.3. Start the example app with its default execution support and
run `node examples/universal-app/e2e/translate.e2e.mjs <url>`. The
[earlier Chromium run](evidence/163918193513.log.gz) lines 448–460
exercises the two editor panes, the separate Meta and output panes,
WebAssembly and JavaScript, a red canvas pixel and SVG decoding.

To observe a slow startup deterministically, the new
[recomputation check](../../../../../../examples/universal-app/e2e/recompute.e2e.mjs)
holds the worker before its first message. The [Chromium observations](evidence/recompute72.gz)
compare the actual and expected values on the development server. With
the default ten seconds selected, a change from Meta to JavaScript left
the old console visible and flagged the pane as busy. The running label
stayed blank during startup. Changing the field to 0.2 seconds produced
a 200 ms diagnostic. Restoring the real worker and ten seconds yielded
the same output in JavaScript.

The [12 worker and runtime tests](evidence/execution72.gz) cover automatic
fallback for unsupported math, the forced backend, cancellation,
diagnostics and graphics. Run them with
`node --test --test-concurrency=1 examples/universal-app/e2e/execution.e2e.mjs js/tests/live-execution.test.js`.
This verifies the execution controls independently of H67.2 and
the open cross-language coverage requirements.

## Guarded Bash word comparisons

On December 31 at 11:13 UTC, the [independent probe](evidence/bash72.gz)
reached the two-minute process limit on page 18182. The nested search for
shared character pairs in 1,794 titles called the Unicode scalar ordering
routine even for equality. The input generator also evaluated comparisons
before a guard that could have skipped them.

Use `node experiments/issue-89/bash-probe.mjs 9573 12993 14304 18182`
to reproduce. The Bash generator and both translators now use quoted
`builtin test` inside short-circuited groups for pure indexed word equality.
This avoids both pattern matching and the shell's case-insensitive matching
option. Ordering and calls still use the existing helpers.

- The [regression](evidence/eq73red.gz) failed on the prior output.
  [The 26 Bash tests and one independent input check](evidence/test73.gz)
  cover wildcards, empty words, Unicode and malformed operators.
- [Page 18182](evidence/dice73.gz) finished in about 44 seconds with
  the same limit. The [remaining 28 changed fixtures](evidence/bash73.gz)
  passed independently. The [native comparison](evidence/probe74.gz)
  ran `node scripts/check-rosetta.mjs probe-text 18182 bash` on the
  reference and translated programs. The [input hashes](evidence/hash73.gz)
  matched. Ten parity groups remain open, including 36 historical rows.
- The last 11 failed shard logs complete the set of 64 translation
  shards on afcf1c34e, an earlier commit. [Job 163920352709](evidence/163920352709.log.gz)
  lines 671–674 show one Bash and nine SQL failures in each engine.
  Summing the final counts across shards gives [27 Bash and 325 SQL](evidence/afcf73.gz)
  in each engine. These totals overlap by task. Adding four Bash inputs
  leaves other inputs missing on those tasks.

## Published rule reader compatibility

At 11:14 UTC, [review feedback](https://github.com/link-foundation/universal-translator/pull/102#issuecomment-8252388355)
added [issue 103](sources/issue-103.txt) to this PR. Its
[correction](https://github.com/link-foundation/universal-translator/issues/103#issuecomment-8249189149)
specifies `createTranslator().withRules(readRules(text)).translate(...)`.

The [registry metadata](evidence/103-npm.log.gz) for the latest JavaScript
release identifies 0.33.0 at 213ac4d74. The v0.33.0 tag predates dea080d22,
which added the Meta stages. Revision 9fd92c08d includes that commit
and still reports 0.33.0. The old smoke test checked only that the library
had exports, so it could not detect the mismatch.

1. Install `@link-foundation/universal-translator@0.33.0` in an empty
   directory with scripts disabled. Run the [documented example](../../../../../../docs/api.md#rules-on-meta-nodes)
   with the unchanged `examples/rules/meta-stages.lino` from 9fd92c08d.
   The [released build](evidence/103-package.log.gz) lists four stages and
   fails before translation at line 7.
2. The [package check](evidence/103-pack.gz) on Node 26.15.1 reproduced
   that error at line 9, then passed at line 25 on a clean install
   of the local npm tarball. The new release probe checks the documented
   Python output through the installed public entry point. [All 28 tests](evidence/103-check.gz)
   passed under both Node and Bun.
3. No published version with both capabilities was available. The minor
   changeset targets 0.34.0. Confirm the installed package passes the same
   test before removing Anygram's guard. Publication and the downstream
   comparison have not occurred.

The [regex audit](regex-audit.md) and [Rattle audit](rattle-audit.md)
record what native checks covered. Both requirements remain open.
For issue 100, the latest completed checks on 36dfde2aa again passed
on [ARM Linux](evidence/163947908208.log.gz) lines 641–644, 953 and 964–965
and [x86-64 Linux](evidence/163947908465.log.gz) lines 659–662, 971 and
982–983. They build the CLI, run it offline, install a profile and test
the development shell. Darwin remains evaluation-only.

## Native results and word-list programs on 31 December

Between 11:34 and 12:05 UTC, the native probes and regression suites
isolated three more ways an apparently correct translation could change
a result.

- Run `node scripts/check-rosetta.mjs probe-text 377 fortran`. The
  [warning at line 6](evidence/profiles-fort.gz) and [compiler failure](evidence/profiles-fort-green.gz)
  came from deferred-width arrays and a nested constructor. Boxing text
  through a helper [fixed the tokenizer](evidence/profiles-fort-helper.gz).
  Filling via spread still shared storage. Changing one item produced
  [longerx](evidence/profiles-next-native-green.gz) instead of
  [longera](evidence/profiles-next-native-copy.gz). Allocate each item
  independently. [Unicode](evidence/profiles-next-native-local.gz),
  [page 377](evidence/profiles-next-tokenize.gz) and
  [129 tests](evidence/profiles-next-suite.gz) passed.
- Generate the 47th Fibonacci number by adding two previous array entries
  in C#. Narrow storage returned [−1323752223](evidence/profiles-fib-native-red.gz).
  Propagate the width back through the array to produce
  [2971215073](evidence/profiles-fib-native-final.gz).
  [42 tests](evidence/profiles-fib-suite.gz) cover the related writers.
- In Bash a formatter can return an option such as `-n`. Use a fixed
  printf format to [preserve that output](evidence/format-tests.gz).
  Recompute real comparisons [inside the loop](evidence/bash-scale-green.gz)
  and check that both the update and the last comparison are bounded
  [before accepting a product](evidence/bash-next-green.gz).
  Computed limits and arbitrary nested loops remain outside this proof.

### Distance and SQLite input coverage

- The [task specification](evidence/task-Most-frequent-k-chars-distance.gz)
  for 10052 requires stable ties and the original distances. Scan symbols
  in order, counting in a shared alphabet and selecting each winner once.
  Compare with a separately sorted frequency table in
  `js/tests/rosetta-frequent-distance.test.js`. [57 tests](evidence/tests77.gz)
  passed. The [first readback](evidence/read77.gz) failed on SQL. Hoisting
  nested scans out of their block changed the input length. Preserve
  the enclosing block in both directions. Reproduce with
  `node experiments/issue-89/priority-page.mjs 10052 --readback`.
  [131 profiles](evidence/read77c.gz) and the [seven machine runners](evidence/machines77c.gz)
  passed, including independent and generated inputs. The [native probes](evidence/native77.gz)
  also checked Elixir and the binary profiles.
- On page 20085, a batch exceeded 1,024 bytes even though each vector
  fit the existing limit. [Before](evidence/probe77.gz) the direct
  translation failed. For larger read-only batches pack six bytes in
  each exact integer and bind the scalar arguments per call.
  [Direct inputs](evidence/frame77a.gz), the [native probe](evidence/frames-check.gz),
  [readback](evidence/frames-read.gz) and [45 tests](evidence/frames-test.gz)
  passed. A single oversized vector still fails.
- Run `node experiments/issue-89/sqlite-scalar-inputs.mjs 10558 11633 12606 12980 21333`.
  [All ten cases failed](evidence/direct79.gz). The [trace](evidence/direct79-trace.gz)
  shows that selecting a fixed word per row was missing. Validate the
  selection and copy slices before advancing the cursor. Both JavaScript
  and Rust source forms [passed via the JavaScript engine](evidence/direct79-green.gz).
  [Independent inputs](evidence/sql-next-final.gz), [23 recipe tests](evidence/sql-next-tests2.gz)
  and [71 translation tests](evidence/word-suite79b.gz) passed. The
  [five pages](evidence/review79b.gz) now have all their inputs.

The [file inventory](evidence/qa80.gz) initially missed the Rust storage
split. Matching it to the two functions in sqlite-array-inputs.js gives
[5,271 entries](evidence/qa80c.gz) with no unpaired modules. The behavior
check still fails in ten groups including 35 historical rows. Relative
to the last count, six partial tasks and one absent task gained all
inputs. The resulting estimate is 902 populated, 314 partial and 578
absent. Rust compilation and exhaustive verification run in CI.

On 0ce93d14c the [x86-64 Linux](evidence/163959466156.log.gz) and
[ARM Linux](evidence/163959466596.log.gz) flake jobs passed. The
[browser job](evidence/163959464320.log.gz) with execution enabled
uploaded the test artifact at line 499.

## Calendar, arrays and machine inputs on 31 December

Between 12:06 and 12:19 UTC the investigation covered four more cases.

- The [Swift compiler](evidence/profiles-more-native-red.gz) rejected an
  element write through a constant returned text array. Classify mutated
  call results as writable in Swift and Nim, leaving the other bindings
  immutable. [Current Swift](evidence/profiles-more-native-final.gz)
  printed `longera`. [132 tests](evidence/profiles-more-suite.gz) cover
  generation and readback, including Swift 1. Native Swift 1 is unverified.
- [Nested digit extraction](evidence/bash-digits-red.gz) lost track of
  the remainder bound. A finite literal remainder, a positive place and
  a shrinking divisor bound both loops. [22 Bash tests](evidence/bash-digits-green.gz)
  cover acceptance and rejections including computed starting values.
- Run `UT_SQL_TRACE=1 node experiments/issue-89/sqlite-scalar-inputs.mjs 2051`.
  The [original trace](evidence/page2051trace.gz) enters the single
  letter reader when the month name is a saved input slice. Store the
  immutable dictionary as one string with checked offsets and compare
  the slices. The [first plan](evidence/page2051a.gz) exceeded the
  existing budget. Combining total numeric guards keeps the same limits
  and avoids reordering indexing and division. Both [source forms](evidence/page2051b.gz),
  [73 reader tests](evidence/dict84.gz), [24 recipe tests](evidence/sql-more-tests2.gz)
  and [six independent programs](evidence/sql-more-final.gz) passed.
  [Readback](evidence/dict84b.gz) covered all 131 profiles for 2051.
- Run `node experiments/issue-99/machine-native.mjs 7760 nasm gas cil wat jvm llvm arm64`
  and repeat for 9508, 12699, 13099 and 13672. The [initial runner](evidence/native85b.gz)
  lacked the random replay entry points. The [complete host](evidence/native85c.gz)
  and [70 comparisons](evidence/machines85.gz) passed on native or
  emulated runners. Adding inputs exposed two [stale counts](evidence/bin85red.gz)
  at lines 32 and 51. [All 16 tests](evidence/bin85green.gz) now check
  manifests of 488 JVM and 540 WebAssembly inputs. [Each of these five
  pages](evidence/five86.gz) still needs Bash and SQL.

On 0ce93d14c the [second inventory](evidence/163959467367.log.gz) at
line 343 reports 579 absent and 320 partial out of 1,794. The
[first inventory](evidence/163959467755.log.gz) covers the other
direction batch. The [programs job](evidence/163959467825.log.gz)
reports zero failures across 84 programs and 139 profiles at line 316,
then ten unfinished groups at line 2297. On d39097f63 the
[x86-64](evidence/163975479165.log.gz) and [ARM64](evidence/163975479657.log.gz)
Linux Nix jobs passed. The [browser job](evidence/163975474488.log.gz)
uploaded its artifact at line 495. The [local checks](evidence/qa86.gz)
pair 5,271 entries and report ten open groups, including 35 historical
items. After calendar readback the estimate is 903 populated, 313
partial and 578 absent. These estimates require the CI inventory.

## Record search and inventory on 31 December

At 12:19–12:23 UTC, added [Search a list of records](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Search-a-list-of-records/00-TASK.txt)
at pinned revision 418260. To support targets without records and closures,
use the row index to associate two columns and pass a predicate number.
The programs preserve the task's ten records and use hundredths of a million.
They also search an unsorted set with duplicate names, an exact threshold,
a non-ASCII initial, a zero decimal digit and a missing match.

- Run `node --test js/tests/rosetta-record-search.test.js`. A separate
  object-based `findIndex` oracle and [four readers](evidence/draft87.gz)
  agreed on all seven results. The required first three are 6,
  Khartoum-Omdurman and 4.58. [Native C and typed readback](evidence/typed87.gz)
  passed, as did [Bash](evidence/probe87.gz).
- [All fourteen machine comparisons](evidence/build87.gz) and
  [four binary tests](evidence/qa87.gz) passed. The manifests now
  contain 489 JVM classes and 541 WebAssembly modules.
- The task remains partial. Run `node experiments/issue-89/sql-recipes.mjs 10826`
  and `UT_SQL_TRACE=1 node experiments/issue-89/sqlite-scalar-inputs.mjs 10826`.
  The [trace](evidence/probe87.gz) shows the independent SQL reader needs
  a scalar comparison for word and key. The translator's text path also
  excludes the parallel integer array. No SQL entry was credited.

On d39097f63, [line 330](evidence/163975481537.log.gz) and
[line 418](evidence/163975481685.log.gz) give 892 incomplete out of
1,794. The two direction batches exercised 607 and 609 tasks with
zero failures in each of twelve directions. The [programs job](evidence/163975481803.log.gz)
at line 328 passed the 84-program sweep. Line 2309 failed on ten open
groups including 35 historical items. A Cloudflare challenge prevented
fresh live membership verification in the first batch at line 469 and
in the [local retry](evidence/catalog87.gz). This requires the upstream
site to accept the ordinary read-only category request. The last
successful live result is separate from the pinned inventory.

## Machine selections and checked array indices on 31 December

Choose Statement at `/to/wat/?seed=2090`. The [first draw](machine-scope-before.png)
silently replaced a recursive return with another task. On each of seven machine
profiles, the [initial probe](evidence/parts-mach90.gz) kept 40 of 40 programs,
15 of 18 functions, 308 of 791 expressions and 62 of 263 statements.
[Free variables and missing callees](evidence/parts-mach90-errors.gz)
prevented the other fragments from standing alone.

The [same draw](machine-scope-after.png) now carries the recursive procedure
and a typed input. A selected conditional return gets an explicit input for
the other path. Queue, stack and map handles need their local construction
and earlier mutations. The [focused tests](evidence/scope93-green.gz) check
call cycles, queue order, and rejection of undeclared bindings. The
[execution test](evidence/scope96-runtime.gz) checked the value 5 after
WebAssembly readback and a call with inputs 2 and 1.

The [second probe](evidence/scope94.gz) exposed [50 LLVM cases](evidence/scope94-errors.gz).
Discarded comparisons, literals and initialized arrays need an observable
instruction in the IR to round-trip their syntax. The reader recognizes
the unused result and keeps a freeze that has consumers distinct.
LLVM 18 assembled the [generated file](evidence/discard95.ll.gz) and
`lli-18` [printed 2](evidence/native95.gz). See the [regression](evidence/llvm95-red.gz)
and [corrected readback](evidence/llvm95-green.gz).

On 033996a9d the [programs job](evidence/163983568144.log.gz) passed
84 programs in 139 profiles at line 315 and reported ten unfinished
groups at line 2296. [Line 436](evidence/163983568052.log.gz) and
[line 332](evidence/163983567578.log.gz) give 577 absent and 314 partial
contracts. All twelve directions passed for the 609 and 608 available
inputs. Line 487 of the first batch records HTTP 403 for live membership.

The same run exposed three independent regressions.

- [Lines 841–842](evidence/163990841129.log.gz) found stale C# and Kotlin
  Hailstone results after widening the recurrence. The [program and fragment
  checks](evidence/golden98.gz) pass with 64-bit coefficients and counters.
- [Lines 464 and 772](evidence/163990841060.log.gz) exposed fixture and
  documentation drift. [39 generated sources](evidence/drift97.gz) had
  retained the names fraction or power after those intrinsics were
  reserved. The [repeat check](evidence/fixture98.gz) compares all 598
  independent inputs and tests both changed profiles. The priority table
  now includes pages 10052, 10826 and 20396.
- [Line 4928](evidence/163990841385.log.gz) exposed a hidden cursor.
  [Java and Kotlin](evidence/app99.gz) need checked positions when an
  array recurrence requires long integers. Removing those conversions
  after inference was too late to recognize the original cursor name.
  The reader now considers the unwrapped positions only when it can
  prove the exact allocation, cursor updates and initialized reads.
  Run `node experiments/issue-99/append-readback.mjs` to check [all four
  JVM editions](evidence/app100.gz). The [50 focused tests](evidence/app102.gz)
  include a changed capacity that must fail equivalence.

The [final probe](evidence/scope103.gz) ran
`node experiments/issue-99/demo-parts.mjs nasm gas arm64 cil jvm llvm wat`.
All 7,784 draws kept the selected task and passed the app's translation
and readback checks. This measures selection coverage. It does not execute
every possible call or establish effect equivalence for all inputs.

### Boolean results and explicit returns on 31 December

Merely accepting a pair of machine programs missed differences on the way
back. Writing the two parsed panes as JavaScript for every draw found
[91 textual differences](evidence/js105-err.gz) across seven targets.

- A function returning only Boolean literals has no callers when selected
  on its own. Without a caller to supply context, the machine reader
  reconstructed [zero and one](evidence/red106.gz). Discarded literals
  had the same ambiguity. The writers now use the existing typed constant
  slots for these operands too. Number literals remain numbers.
- A [bare return](evidence/red107.gz) at the end of a function served as
  its implicit epilogue. Reading the epilogue removed the selected statement.
  Both writers now emit the implicit exit separately.
- The other seven differences were the integral operand 43 promoted to
  43.0 in floating-point subtraction. The experiment compares tokens on
  differing JavaScript output and normalizes the trailing .0 only on
  numeric literals.

Repeat the command above for the [stricter comparison](evidence/js108-out.gz).
It passed all 7,784 draws. The [25 focused tests](evidence/verify109.gz)
cover typed results, standalone statements, regenerated examples and the
5,271-entry parity inventory. For a separate execution check, translate
the following input to WebAssembly, LLVM and ARM64. The browser execution
runtime in WebAssembly mode, lli-18 and the GCC-linked assembly each
[printed 42](evidence/native109.gz).

```js
function choose(x) { if (x < 2) { return false; } return true; }
function stop() { return; }
false; true; 0; 1; stop();
if (choose(1)) { console.log(8); }
if (choose(3)) { console.log(42); }
```

For the earlier checked-array recurrence, C, Java and Kotlin each
[printed 4807526976](evidence/native104.gz) with 48 elements.

On b8b8d1bbf the [execution-enabled browser job](evidence/163995162282.log.gz)
and both Bun partitions passed. The [Rust job](evidence/163998060059.log.gz)
stopped at line 15888. Nine SQLite test inputs were absent from the
package manifest. Run `bun experiments/issue-57-session/check-cargo-fixtures.mjs`
to compare the [original omissions](evidence/package-red108.gz) with the
[504 packaged inputs](evidence/package-green108.gz) after the manifest fix.
This check lists files without compiling Rust.

The [first batch](evidence/163995163824.log.gz) at line 414 and the
[second batch](evidence/163995163981.log.gz) at line 327 reported 891
incomplete contracts. All twelve direct directions passed for the 1,217
available tasks. Line 465 of the first batch records a Cloudflare challenge.
The [programs job](evidence/163995163990.log.gz) at lines 326 and 2307
reported zero failures across 84 programs and 139 profiles and ten
unfinished groups. The [pipeline](evidence/163999897112.log.gz) rejected
the remaining gaps at line 194.

## Recheck of the 68 failures on 31 December

[Run 52969308708](https://github.com/link-foundation/universal-translator/actions/runs/52969308708)
tested 1b56a3fe0. The [job list](evidence/jobs-52969308708.tsv.gz) includes
19 passes, 68 failures and 13 skipped jobs. The [log](evidence/checks-52969308708.log.gz)
contains the 87 executed jobs. Its first two columns give the job ID and
one-based line number. For example, run this from the case study directory
to inspect the first shard.

```sh
gzip -dc evidence/checks-52969308708.log.gz | awk '$1 == 164018109743 && $2 >= 465 && $2 <= 499'
```

- Cargo included all 504 statically referenced fixtures in job
  164004513303 at line 15880. Both Bun partitions passed.
- Jobs 164001072590 and 164001072144 at lines 412 and 330 recorded 577
  absent contracts and 314 partial contracts. The twelve direct translations
  passed on each available fixture, 609 in the first and 608 in the second
  batch. Live membership verification received HTTP 403 at line 463.
- All 64 translation shards failed. The [individual diagnostics](evidence/targets-52969308708.tsv.gz)
  list job, line, engine, target, capability and task. Each engine rejected
  the same 315 tasks for SQL. Of these, 264 needed other program structures,
  34 needed file operations, 16 grew arrays and one passed a function value.
  Job 164018109743 shows append at lines 473–474 and line reading at 497–498.
  The 27 Bash real arithmetic failures occurred on tasks already counted
  for SQL. See job 164018109716 line 473 for Haversine. Translating an
  unbounded program with the current bounded loops would risk silently
  truncating the result. The unsupported operations remain explicit.
- Job 164001072395 line 315 passed 84 programs across 139 profiles. Line
  2296 lists ten incomplete groups, including 35 historical checks. The
  status job 164049261764 enforced the outstanding work at line 194.

## Selection contrast and repeat visits on 31 December

In the linked editor check, start with the final `second` selected.
Collapse to the end and extend the selection three characters to the left.
The [browser regression](../../../../../../examples/universal-app/e2e/selection.e2e.mjs)
checks both occurrences in each pane and computes contrast from the rendered
text and background colours. [Applying the context colours](evidence/selection-contrast.log.gz)
to the exact selection on the target alone reproduced the failure. With the
ordinary styles Chromium measured 8.69 to 1 for context, 8.81 to 1 for
`ond` and 6.19 to 1 between the backgrounds.

The ordinary PR artifact uses relative paths. To exercise the release
worker, build with `GITHUB_PAGES=true` and
`GITHUB_REPOSITORY=link-foundation/universal-translator`. Serve the output
under `/universal-translator/` over HTTPS. Open `?seed=7` in Chromium.
Inspect Cache Storage and the resource timing entries after the three
Monaco panes have appeared and the translation panel has settled.

On a [local HTTPS build](evidence/warm-pages.log.gz), the worker stored 74
assets. HTML stayed outside Cache Storage. The two reloads and two fresh
tabs in a warm browser context each reported zero asset bytes transferred.
On the two fresh tabs, first content painted in 40 and 44 ms. The editors
were ready in 1,215 and 1,116 ms. Caching removes repeat transfers while
the client still has to initialize the editors. These observations used
the development version and a loopback server. Production release timing
remains unverified.

## December 31, 17:02–20:39 UTC. SQLite record and directory operations

[Run 53004671214](https://github.com/link-foundation/universal-translator/actions/runs/53004671214)
tested e542dc9ff. The [jobs](evidence/jobs-53004671214.tsv.gz),
[numbered log](evidence/checks-53004671214.log.gz) and
[translation diagnostics](evidence/targets-53004671214.tsv.gz) use the
same columns as run 52969308708. The two inventories still classified 903
tasks as populated, 314 as partial and 577 as absent (jobs 164119240272
line 400 and 164119239949 line 330). The 64 translation shards reported
the same 315 SQL and 27 overlapping Bash failures per engine as before.
Job 164119240362 passed the programs at line 302 and reported ten open
groups at line 2283. The pipeline enforced those results in job
164206276908 at line 194.

- Job 164139863856 lines 477–478 rejected page 7796. The [initial tests](evidence/paths-append-red.gz)
  confirmed the missing append operation. The SQLite extension now opens
  the stream in append mode. The translator substitutes only literal
  record arguments, combines adjacent text for template readback and
  requires a nonempty write to the same path or a checked length before
  indexing the last line. Job 164139863509 line 474 concerns a different
  task, Simple database. That task needs additional program support.
- Job 164139864171 lines 479–480 rejected page 10265. Job 164139863575
  lines 463–464 rejected page 252. Both [failures](evidence/paths-directory-red.gz)
  occurred before execution. The SQLite extension already had directory
  operations. The planner needed a way to bind the procedure arguments
  and handle a negated symlink test. Each invocation now has private
  columns. A [negative test](evidence/paths-eof-red.gz) found a separate
  assumption that a loop guard always has a left operand. A unary guard
  alone cannot prove that an interactive loop stops at end of input.

Run the following from the repository root.

```sh
node --test --test-concurrency=1 js/tests/sqlite-{append,path-procedures}.test.js
node experiments/issue-89/sqlite-scalar-inputs.mjs 7796 10265 252
bun scripts/check-rosetta.mjs probe-text 7796 sql
```

The [eight focused checks](evidence/paths-final.gz) passed. The JavaScript
engine passed [all six source cases](evidence/paths-sources.gz) with
JavaScript and Rust inputs, native SQLite and JavaScript readback. The
[independent SQL source](evidence/paths-record-probe2.gz) passed as well.
The [194 translation tests](evidence/paths-suite.gz) and
[parity inventory](evidence/paths-inventory.gz) passed locally. CI runs
the Rust engine checks in `rust/tests/sqlite_text_inputs.rs`.

## December 31, 20:39–20:53 UTC. Independent SQLite directory inputs

[Run 53034886739](https://github.com/link-foundation/universal-translator/actions/runs/53034886739)
tested 2ee5fd506. The [first inventory](evidence/164220011774.log.gz)
at line 418 and [second inventory](evidence/164220011771.log.gz) at line
328 counted 904 populated tasks, 313 partial and 577 absent. The first
inventory recorded a Cloudflare challenge at line 469. The
[programs job](evidence/164220011781.log.gz) passed 84 programs across
139 profiles at line 318 and found ten open groups at line 2299.

The independent SQL generator still rejected the controlled Python
recipes for [directory listing](evidence/recipe-252-red.gz) and
[directory creation](evidence/recipe-10265-red.gz). It now binds the
arguments and local names separately on each call and translates negated
path predicates. Run the following commands from the repository root.

```sh
bun experiments/issue-89/sql-recipes.mjs 252 10265
bun scripts/check-rosetta.mjs probe-text 252 sql
bun scripts/check-rosetta.mjs probe-text 10265 sql
node --test --test-name-pattern='keeps each directory' js/tests/rosetta-priority-inputs.test.js
```

All [eight native observations](evidence/recipe-native.gz) passed in
SQLite and JavaScript. Both [listing](evidence/recipe-both-252.gz) and
[creation](evidence/recipe-both-10265.gz) passed readback. The
[regression](evidence/recipe-tests.gz) checks argument types, call count
and the symlink filter. The [input inventory](evidence/recipe-coverage.gz)
now covers all 131 identifiers and both binary formats for these two
tasks and page 7796. This check measures input presence.

The [trace for Simple database](evidence/paths-7993-trace.gz) shows
a loop outside the supported cursor scan. Reproduce with
`UT_SQL_TRACE=1 node experiments/issue-89/sqlite-scalar-inputs.mjs 7993`.
The [old diagnostic](evidence/sql-reason-red.gz) blamed an absent append
binding even after the extension gained that operation. SQLite now
[reports the planner limitation](evidence/sql-reason-7993.gz) for
conditional filesystem support. Page 7993 still fails. The
[151 focused tests and parity checks](evidence/sql-reason-check.gz)
passed after updating the shared declarations.

## Whole-file edits and SQLite helper results

On December 31 at 20:53 UTC, synchronization and review of 03fe06449
started two checks. Compare the [first jobs](evidence/jobs53036642738.gz)
and [second jobs](evidence/jobs53036695468.gz) with the respective
[translation errors](evidence/causes53036642738.gz) and
[review errors](evidence/causes53036695468.gz). Each row of the latter
tables names a job, log line, engine, target, unsupported capability
and task. The two runs reported the same 68 unsuccessful jobs each.
The two inventories counted 577 absent and 311 incomplete contracts.
The programs check still had ten groups of open requirements, and 312
available programs failed SQL translation, including 27 with Bash failures.

[Shard 6](evidence/164243877440-excerpt.gz) lines 466–472 and
[three failing tests](evidence/rewrite-tests-red.gz) isolate two whole-file
edits. The planner supported a literal file read in the outer query and a
path plus size for truncation. Inside a helper it treated every unbound
output as a return. The [independent SQL generator](evidence/rewrite-recipe-red.gz)
also rejected a whole-file read on a bound path.

On January 1, commits 226136b94 and 8cb824d0d separated ordered file
writes from helper returns. Each call binds one literal path and its
integer arguments. A scan can consume a whole match on one branch and a
single character on the other. Both branches must advance, and a nested
cursor can use a stable length from the file contents. The SQLite
extension preserves CRLF and embedded NULs and rejects invalid UTF-8
before overwriting the input. Reproduce from the repository root.

```sh
node experiments/issue-89/sqlite-scalar-inputs.mjs 6122 7424
bun experiments/issue-89/sql-recipes.mjs 6122 7424
node --test --test-concurrency=1 js/tests/sqlite-{path-procedures,native,file-search}.test.js
node --test --test-name-pattern='whole-file edit' js/tests/rosetta-priority-inputs.test.js
```

Both [source spellings](evidence/rewrite-native.gz) passed translation in
the JavaScript engine, execution in SQLite and JavaScript readback.
All [five independent runs](evidence/rewrite-recipe-green.gz),
[33 focused tests](evidence/rewrite-focused.gz), the
[recipe regression](evidence/rewrite-rec-test.gz),
[192 Bun checks](evidence/rewrite-bun.gz) and the
[structural inventory](evidence/rewrite-parity-check.gz) passed.
[Replacement](evidence/rewrite-probe-6122.gz) and
[removal](evidence/rewrite-probe-7424.gz) now have
[all requested input formats](evidence/rewrite-inventory.gz).
Rust engine tests run in CI.

The [Simple database failure](evidence/paths-7993-trace.gz) involves a
different algorithm. Its category helper scans a row argument, and the
outer query inserts into a file-sized permutation vector, then probes
records through indirect indices. The fixed-size vector proof cannot
establish those bounds. Its failure remains visible in the shard.

## Literal text calls and data-dependent SQLite loops

On January 1 at 00:21 UTC both runs on cca1c5077 failed the same 68
checks. Compare the [synchronization jobs](evidence/jobs53061425912.gz)
and [review jobs](evidence/jobs53061434213.gz) with their
[first](evidence/causes53061425912.gz) and [second](evidence/causes53061434213.gz)
tables of translation errors. The review log for job 164307128027 at
line 412 counts 577 absent and 309 partial inputs. Job 164307128271
reports no failed translations for 84 programs and 139 profiles at line
327 and 62 open requirements at line 2308. Job 164362745144 at line 194
propagates these failures. None of them requires a secret.

The 64 shards passed 907 of 1,217 available programs. Of the 310 SQL
rejections, 264 reported `non-query-program`. The [planner survey](evidence/reject-r3.gz)
and [trace](evidence/trace-r3.gz) distinguish the reasons behind that
message. For example, Soundex failed in both engines at lines 472–473
of job 164318086909. Its scan ends only when a letter is in one of two
alphabets. The scalar input planner could not represent the slice of
an accumulated result. The stream planner expected a line read or a
filesystem path. The [original tests](evidence/literal-red.gz) and the
[separate recipe generator](evidence/litrec-red.gz) reproduced the failure.

Commit 050916d8c binds literal text and integer arguments in each nested
query. Both ports check every invocation, including early returns,
and check again when reading SQL. The batch is limited to 600,000
expression visits, 16 million UTF-16 units read and 16,384 units per
value. A lookup of an absent letter, including one introduced by editing
the SQL, must fail before execution. The generated SQL still performs the
loop. Block-local scalar copies and slices retain their assignment checks.

Commit 53326f9ec builds the independent inputs from the controlled
recipes. Only seven supplemental hashes changed. Reproduce with

```sh
pages="2758 5321 9295 10203 11844 11893 13886"
UT_SQL_TRACE=1 node experiments/issue-99/sql-rejections.mjs $pages
node experiments/issue-89/sqlite-scalar-inputs.mjs $pages
bun experiments/issue-89/sql-recipes.mjs $pages
UT_TRANSLATION_ONLY=1 bun --smol experiments/issue-89/sql-recipes.mjs
bun --smol test js/tests/sqlite-{literal-calls,path-procedures,flow,text-inputs,text-calls,file-search,native}.test.js
node --test --test-name-pattern='literal text|whole-file edit|retains all reviewed' js/tests/rosetta-priority-inputs.test.js
```

The JavaScript engine passed [both source spellings](evidence/literal-native.gz)
with native SQLite execution and JavaScript readback, the
[222 focused tests](evidence/litsuite-final.gz), the
[recipe regressions](evidence/litrec-test.gz) and
[270 reviewed translations](evidence/litrec-all.gz).
[Independent execution](evidence/litrec-native.gz) and the
[seven SQL probes](evidence/litrec-probes.gz) passed. All seven now
have [complete inputs](evidence/litrec-inventory.gz). The
[structural inventory](evidence/litparity.gz) checks paired modules.
The separate Rust engine tests run in CI.

### Rust lint and inventory recheck

The [review run](https://github.com/link-foundation/universal-translator/actions/runs/53082305344/job/164376303472)
on 006bea671 stopped before the Rust tests. Lines 15860 and 15870
report redundant unit expressions in the two valid argument arms.
Commit a2c0909ec removed them without changing the type checks. The
[next run](https://github.com/link-foundation/universal-translator/actions/runs/53083070435/job/164377972315)
stopped at line 910 because the parity file still recorded the previous
Rust checksum and source positions. The [log](evidence/literal-drift.gz)
records both errors and the local recheck. To reproduce on a2c0909ec,
run the first command before refreshing the inventory.

```sh
bun scripts/build-parity-inventory.mjs --check
bun scripts/build-parity-inventory.mjs
bun scripts/build-parity-inventory.mjs --check
bun bin/universal-translator.js sync --json
bun test js/tests/sqlite-literal-calls.test.js
```

The second check passed all 5,276 entries. The module report had no
drift, and the eight focused tests passed. These checks cover the source
inventory and the JavaScript engine. The paired Rust test runs in CI.

### File scans that resume on the same line

In [run 53083704717](https://github.com/link-foundation/universal-translator/actions/runs/53083704717)
the [job summaries](evidence/evidence53083704717.gz) and
[per-engine diagnostics](evidence/causes53083704717.gz) show that
914 of 1,217 programs passed. Four failures involved scanning lines
in memory after a single file read. See
[settings at lines 466–467](https://github.com/link-foundation/universal-translator/actions/runs/53083704717/job/164389549864),
[paragraphs at 485–486](https://github.com/link-foundation/universal-translator/actions/runs/53083704717/job/164389549789),
[updated settings at 479–480](https://github.com/link-foundation/universal-translator/actions/runs/53083704717/job/164389549576)
and [dictionary counts at 492–493](https://github.com/link-foundation/universal-translator/actions/runs/53083704717/job/164389549475).

The [original failures](evidence/file-red-r4.gz) reproduced with both
source languages. The planner lost track of cursor progress across loops.
It also rejected reads inside a helper and the guarded final iteration that
flushes a paragraph. The two planners now check the cursor's initial value,
bound, intervening writes and back edge. Only the true branch of a strict
length comparison permits indexing an extra iteration. Shorter queries
can use up to 24 columns within the existing projected cell budget.
The independent inputs express the final blank line and missing settings
as literal rows after the end of the file. The separate append operation
in Simple database (7993) still fails.

```sh
node experiments/issue-99/sql-file-loops.mjs 6683 7117 14165 20589
node experiments/issue-89/sqlite-scalar-inputs.mjs 6683 7117 14165 20589
node experiments/issue-99/sql-input-digests.mjs 6683 7117 14165 20589
bun experiments/issue-89/sql-recipes.mjs 6683 7117 14165 20589
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-recipes.mjs
```

The JavaScript engine passed [eight source checks](evidence/files-native-r4.gz)
and [207 focused tests](evidence/files-suite-r4.gz). The
[recipe checks](evidence/file-rec-tests-r4.gz), [16 pinned runs](evidence/scan-rec-final-r4.gz),
[four public probes](evidence/file-probes-r4.gz) and
[274 reviewed translations](evidence/scan-all-r4.gz) passed.
The [inventory summary](evidence/files-inventory-r4.gz) covers 5,276
paired modules. The Rust engine checks run separately in CI.

### Local arrays in SQLite text helpers

In [run 53095918394](https://github.com/link-foundation/universal-translator/actions/runs/53095918394)
the [task results](evidence/tasks-53095918394.gz) cover 1,217 programs.
Both engines reported the same [diagnostics](evidence/diagnostics-53095918394.gz).
The SQL target declined all three of these programs before emission.

- [Sparkline, lines 480–481](https://github.com/link-foundation/universal-translator/actions/runs/53095918394/job/164426804103)
- [Move-to-front, lines 472–473](https://github.com/link-foundation/universal-translator/actions/runs/53095918394/job/164426804108)
- [Burrows–Wheeler, lines 481–482](https://github.com/link-foundation/universal-translator/actions/runs/53095918394/job/164426804136)

The stream planner required a constant size and statically bounded access.
These programs derive lengths and positions from the text itself. Every
call supplies literal arguments, so the planner can check each executed
read, write and divisor before emitting SQL. It repeats that check when
reading the query. Each array may hold up to 64 integers. The call batch
also bounds the total number of array cells carried across recursive rows.
Open streams retain their static checks.

Run the first command on 26f83098e to reproduce the six rejections.
The [local check log](evidence/local-arrays.gz) includes the original errors,
the three independent native runs, both JavaScript and Rust source forms
through the JavaScript engine, and 277 SQL input translations. The paired
Rust tests run on CI. The full task and historical requirement gates still
apply to all profiles.

```sh
node experiments/issue-89/sqlite-scalar-inputs.mjs 9625 10165 12027
bun test js/tests/sqlite-literal-calls.test.js
bun experiments/issue-89/sql-recipes.mjs 9625 10165 12027
node experiments/issue-99/sql-input-digests.mjs 9625 10165 12027
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-recipes.mjs
bun scripts/build-parity-inventory.mjs --check
```

### Packaging and comparison boundaries

On f8d3cb43c, [Cargo lines 15885–15888](https://github.com/link-foundation/universal-translator/actions/runs/53114902911/job/164478490764)
named three static test inputs missing from the package. Adding the exact
paths to Cargo.toml brought the offline manifest check to 522 of 522.
[The Bun job at line 5056](https://github.com/link-foundation/universal-translator/actions/runs/53114902911/job/164478490719)
expected rejection of a two-letter lower bound. The new path can compare
both letters. In task 9670, changing the first lower bound from `a` to
`aa` excludes the letter `a` and changes only the first output line to
`incomplete`. The tests require equivalent readback and detect narrowing
the SQL bound back to one letter. The native probe verifies all four rows
against JavaScript, SQLite and the JavaScript readback.
[Local results](evidence/array-packaging.gz) include both original failures.

```sh
bun experiments/issue-57-session/check-cargo-fixtures.mjs
node experiments/issue-99/sql-alphabet.mjs
UT_TRANSLATION_ONLY=1 bun test js/tests/sqlite-text-inputs.test.js js/tests/sqlite-literal-calls.test.js
```

### Guarded SQLite reads and independent inputs

[Run 53116652191](https://github.com/link-foundation/universal-translator/actions/runs/53116652191)
passed 923 of the 1,217 available [programs](evidence/tasks-53116652191.gz),
up from 918 without losing any passes. The [642 diagnostics](evidence/diagnostics-53116652191.gz)
cover 294 SQL failures and 27 overlapping Bash failures in each engine.
The [inventory at line 412](https://github.com/link-foundation/universal-translator/actions/runs/53116652191/job/164482351470)
still counted 577 absent and 295 partial contracts.

[Shard 19, lines 474–476](https://github.com/link-foundation/universal-translator/actions/runs/53116652191/job/164492180228)
rejected the shunting-yard parser. With an empty stack, checking both
operands of AND accessed position −1. Two transitions let either failure
exit the loop. Readback reconstructs the conjunction and checks the graph.
Changing the bound from `top > 0` to `top >= 0` must still fail.

The address and truth table programs passed translation but lacked
independent SQL inputs. The generator inlines immutable digit tables to
keep the address parser within 24 columns. It preserves boolean locals
and branches before the final carry in the truth table and the stack
lookup in the parser. [Traces and test results](evidence/stack-lookup.gz)
cover both source languages through the JavaScript engine, all three
native SQLite scripts, 280 reviewed SQL translations and 179 focused tests.

```sh
node experiments/issue-89/sqlite-scalar-inputs.mjs 7853 7988 8194
bun experiments/issue-89/sql-recipes.mjs 7853 7988 8194
node experiments/issue-99/sql-input-digests.mjs 7853 7988 8194
UT_TRANSLATION_ONLY=1 bun test js/tests/sqlite-{flow,literal-calls,text-inputs}.test.js js/tests/rosetta-sql-lines.test.js
```

### SQLite producers and initialized prefixes

[Run 53126954240](https://github.com/link-foundation/universal-translator/actions/runs/53126954240)
passed 924 of 1,217 available [programs](evidence/tasks-53126954240.gz).
The [640 diagnostics](evidence/diagnostics-53126954240.gz) include two
programs that already had complete inputs but failed in both engines.
[Closures, lines 474–476](https://github.com/link-foundation/universal-translator/actions/runs/53126954240/job/164527551755)
and [Variadic function, lines 470–472](https://github.com/link-foundation/universal-translator/actions/runs/53126954240/job/164527551971)
both produced arrays in loops. Literal helper expansion could only consume
arrays whose elements were available before the loop. The translators now
check the bound, lower a single unconditional append to an indexed write
and preserve the final counter. Tests change the step, bound, arithmetic
and reader index and exercise both readback and execution.

[ISIN, line 484](https://github.com/link-foundation/universal-translator/actions/runs/53126954240/job/164527551758)
already passed translation but lacked an independent SQLite input. Its
producer may write one or two digits per character. The independent query
tracks the actual length so the reverse scan skips every unwritten cell.
The [reproductions](evidence/append-prefix.gz) include failures before
the change, both source languages through the JavaScript translator,
native SQLite checks and the 281 reviewed SQL translations.

```sh
UT_SQL_TRACE=1 node experiments/issue-89/sqlite-scalar-inputs.mjs 7461 1219
bun experiments/issue-89/sql-recipes.mjs 10529
bun test js/tests/rosetta-sql-lines.test.js
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-recipes.mjs
```
