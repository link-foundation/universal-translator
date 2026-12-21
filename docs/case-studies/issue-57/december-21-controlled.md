# Controlled inputs for the four-language tasks

## Separating source generation from verification

At 15:34 UTC the four priority languages had 1,199 inputs each. Only 633
tasks had inputs in any of the 71 controlled profiles. The gap was exactly
the set of priority tasks. Adding independent sentences by copying translator
output would make a shared writer error invisible. Hand-authoring over
40,000 nearly identical texts would make the next change hard to review.

The [fixture reader](../../../experiments/issue-57-session/controlled-python.py)
uses Python's standard AST to read the separately authored Python programs.
It accepts the idioms in these examples and fails closed on unknown
statements. It compares helper definitions with expected syntax trees.
A [second step](../../../examples/rosetta/priority/controlled.mjs) fills the
public sentence patterns. Neither step uses the program translator to
generate the example. There are 566 [recipes](../../../examples/rosetta/priority/controlled.jsonl)
with a revision, a Python digest, the unlocalized slots and a digest over
all 71 rendered programs. These programs are independent of the JavaScript
reference and both translators. They share the Python algorithm and the
public vocabularies, so executing the results against expected behavior
remains necessary. The [commands](../../../examples/rosetta/priority.md#controlled-inputs)
print a page or check it in both directions.

## Failures found by running both directions

1. The [first English source pass](data/2026-12-21/batch251-red-all.log.gz)
   failed on 365 of 546 generated pages. Many failed when a Python
   interpolated string became a JavaScript template with another quoted
   expression in a field. In the [reproducer](data/2026-12-21/batch252-red.log.gz)
   line 11 reports an unclosed opening brace. The lexer lost track of the
   active delimiter. Both readers now track nested fields, quoted strings
   and comments. The [202 focused tests](data/2026-12-21/batch252-suite2.log.gz)
   include the regression. The fixture reader also preserves signed numeric
   literals and distinguishes a single conversion from a sequence of joins.
2. [Nine failures](data/2026-12-21/batch252-en.log.gz) remained in English
   when reading the independent sources and exercising generated text.
   [Line 11](data/2026-12-21/batch253-red.log.gz) compares a declaration
   and a while loop with a counting loop. The natural reader missed the
   normalization used for stable counters. It also let a changing end
   expression be evaluated on every iteration. Both readers now capture
   changing bounds in order. The [146 tests](data/2026-12-21/batch253b-suite.log.gz)
   passed, then [line 195 of the architecture check](data/2026-12-21/batch257b-sync.log.gz)
   caught imports from the formal layer into both natural readers. Sharing
   the rules in the meta layer restored the [842 checks](data/2026-12-21/batch258-sync.log.gz).
   Replaying pages 117, 250, 423, 475, 1557, 7936, 10013, 11965, 12316,
   12699, 14232 and 18712 passed [852 page and profile checks](data/2026-12-21/batch258-all.log.gz).
3. The other 20 pages include closures, callbacks, matrices and structured
   inputs. All [1,420 checks](data/2026-12-21/batch254c-all.log.gz) passed
   with private variable names, as did [all 566 in English](data/2026-12-21/batch254d-en.log.gz).
   Private names alone would lose the point of pages 6667 and 7361.
   [Escaping every mixed-case identifier](data/2026-12-21/batch255-names.log.gz)
   changed ordinary camel-case names into literals and failed 1,420
   comparisons on other pages. Escaping Unicode names and case collisions
   preserves the distinction on [both identifier pages](data/2026-12-21/batch258b-case.log.gz)
   in all profiles. [Mutation checks](data/2026-12-21/batch259-mutations.log.gz)
   also reject changes to the matrix stride, row escape, helper changes,
   effects in reordered arguments and unsupported statements.

## Hosted evidence and acceptance

At 8bf55c73 the [Bun log](data/2026-12-21/job-156884510626.log.gz) lines
10338–10340 records 5,430 passes and zero failures. The [Rust job](data/2026-12-21/job-156884510702.log.gz)
passed too. At ab495013 [Bun](data/2026-12-21/job-156894984739.log.gz) lines
10430–10433 records 5,437 passes and [Rust](data/2026-12-21/job-156894984896.log.gz)
finished successfully at 16:00 UTC. In the [draft log](data/2026-12-21/checks-50832308029.log.gz)
lines 589 and 787 record 596 absent, 564 incomplete and exit status 1.
The next push cancelled the direct checks at line 804. GitHub [could not
retrieve](data/2026-12-21/checks-50832308029.err.gz) job 156892878410.
These earlier results do not verify the new readers.

The [regeneration check](data/2026-12-21/batch259-build.log.gz) covers
40,186 independent inputs. Inventory expands one page at a time. The
[contract tests](data/2026-12-21/batch259-test.log.gz) guard against missing,
stale, duplicate and edited recipes. Native observations can be reused for
the same task, target, code and run, including input and filesystem settings.
Each engine still performs each semantic comparison. The priority shards
exercise both directions in the controlled profiles. Their results and
runtime budgets must be checked separately. The [inventory](data/2026-12-21/batch259-inventory.log.gz)
still exits 1 with 633 populated, 566 incomplete and 594 absent.
The remaining 48 textual profiles and both binary inputs are outstanding for
each priority page. The full gate and repository self-translation stay open.

## Python editions

The priority probes already ran generated Python on four interpreters.
That left the readers untested on independent inputs for these editions.
The [new builder](../../../experiments/issue-57-session/build-python-editions.py)
reads the Python program in each priority contract with the standard
library AST. It checks syntax for 3.13, 3.12 and 3.5. Old syntax is
recorded as UTF-8 byte edits. Of 566 pages, 332 need changes for 3.5,
208 need further changes for 2.7 and 91 work unchanged on all four.
Each source has a digest. The reference and generated outputs are never
used for generation. The [commands and assumptions](../../../examples/rosetta/priority.md#python-editions)
cover reproduction, including state expansion on 2.7. Syntax checks alone
cannot establish that different generations of Python agree.

At 16:10 UTC the [four-edition probe](data/2026-12-21/batch261-all.log.gz)
started with 2,264 independent programs. For each, the probe runs the
specified interpreter and separately verifies recursive meaning and the
behavior of the JavaScript translation. Line 21 records the one failure
in 4,528 checks. The shared reader understands Python 3 parameter hints,
but Python 2.7 rejected the line parameter in the display function on
[page 9863](../../../examples/rosetta/9863.json). The port now removes
plain string parameter annotations only for 2.7. An expression in an
annotation can have effects and [must fail](data/2026-12-21/batch262d-mutations.log.gz).
[All eight checks](data/2026-12-21/batch262-line.log.gz) passed on replay.
Both [Python 3.12](data/2026-12-21/batch262d-build.log.gz) and the
[system interpreter](data/2026-12-21/batch262d-check.log.gz) reproduced
the edits. [Contract tests](data/2026-12-21/batch262b-tests.log.gz) check
the digests, revision, offsets, coverage and duplicate detection.

Lines 286 and 484 of [the preceding draft workflow](data/2026-12-21/checks-50835491700.log.gz)
show 594 absent tasks, 566 partial and exit 1. Lines 498–516 show all
twelve direct comparisons at 1,199 each in the JavaScript engine. GitHub
[could not return](data/2026-12-21/checks-50835491700.err.gz) one job
after cancellation. The [local inventory at a9eb9489](data/2026-12-21/batch262-inventory.log.gz)
lines 10–13 now shows 1,199 inputs for each Python edition, leaving 44
other textual profiles and both binary formats on each partial contract.
The mandatory inventory still fails. Hosted verification on both engines
is a separate requirement.

## ES5 and TypeScript

At 57b4b8be the [independent ECMAScript examples](../../../examples/rosetta/priority.md#typescript-and-es5-inputs)
extend the same 566 programs with two inputs each. The recipe preserves integer
division separately, expands scalar array fills for ES5 and uses the runtime
operation definitions and common library. The generator never reads the
JavaScript reference. The [first comparison](data/2026-12-21/batch263-meaning.log.gz)
failed on 406 inputs. It exposed missing operation headings, array fills in
return statements and the need for an explicit process argument import.
With the corrected spellings, [all 1,132 comparisons](data/2026-12-21/batch263b-meaning.log.gz)
passed in the JavaScript engine. Native execution exposed another problem.

On [page 10225](../../../examples/rosetta/10225.json), try a list containing
U+E000 followed by U+1F34F. Python orders Unicode scalar values. TypeScript
compares UTF-16 code units, with the leading surrogate of the second item
sorting below U+E000. The [native run](data/2026-12-21/batch264-ts.log.gz)
line 1 printed 0 where the contract requires 1. Its translated copy already
used a scalar comparison, so the readback alone missed this difference.
The independent Python example now spells out the scalar operation.
[TypeScript](data/2026-12-21/batch264b-ts.log.gz),
[all Python editions](data/2026-12-21/batch264b-python.log.gz),
[controlled examples](data/2026-12-21/batch266-controlled.log.gz) and
[direct translations](data/2026-12-21/batch266-program.log.gz) passed
on replay. [Comparing all controlled digests](data/2026-12-21/batch266-preserve.log.gz)
with f45e70a6 confirms this was the only change in their rendered text.

The local Node 0.10.48 executable needed x86-64 system libraries. The
[launcher](../../../experiments/issue-57-session/node-es5-guest.sh)
uses an isolated directory containing the executable and a guest root
with the three [verified Ubuntu packages](data/2026-12-21/batch266-lib.log.gz).
The system installation stays unchanged. All 566
[native observations](data/2026-12-21/batch266-es5all.log.gz) and
[ES5 readbacks](data/2026-12-21/batch264b-es5.log.gz) passed.
The [13 focused contract tests](data/2026-12-21/batch266-tests.log.gz)
and [five mutation tests](data/2026-12-21/batch266-ast.log.gz) include
scalar order, integer quotients and ES5 array initialization.
The [inventory](data/2026-12-21/batch265-inventory.log.gz) still fails
with 42 other textual profiles and both binary formats missing per partial
contract. Both engines still require hosted verification.

## Lua 5.4 and 5.1

At 92e8a970 the [independent Lua inputs](../../../examples/rosetta/priority.md#lua-inputs)
use the same Python syntax trees as the controlled and ECMAScript examples.
[The initial comparison](data/2026-12-21/batch267-lua.log.gz) lines 1–22
rejected nonliteral stepped ranges. For variable limits or strides the
writer now captures the controls and advances a counter. On page 14351,
two consecutive sieve loops at the same nesting level initially shared
generated names. [Readback](data/2026-12-21/batch269-readback.log.gz)
lines 1–2 shows that translating the legal Lua shadowing produced duplicate
JavaScript constants. The independent inputs give each loop its own bounds
and strides. This does not establish support for arbitrary Lua shadowing.

[Native execution](data/2026-12-21/batch267c-native.log.gz) also exposed
missing local development headers, string additions, forward calls on page
1975 and decimal formatting differences. After setting the include paths and
tracking strings through local assignments, calls and arrays, [two 5.1
failures](data/2026-12-21/batch268-native.log.gz) remained. Page 3847
printed signed zero in rational results. Page 18712 used scientific
notation for the long integers. The writer now selects exact integer
formatting for those fields. [Four focused cases](data/2026-12-21/batch269b-lua.log.gz)
and [2,264 observations](data/2026-12-21/batch269c-lua.log.gz) passed.
These comprise native execution and JavaScript translation for each
program in each edition. The Rust reader needs separate verification.

[Regeneration](data/2026-12-21/batch270-rebuild.log.gz) covers 42,450
inputs. [Removing the two new profiles before hashing](data/2026-12-21/batch270-preserve.log.gz)
reproduced the previous digests on all 566 pages. The [14 focused tests](data/2026-12-21/batch270b-tests.log.gz)
cover decimal output, loop scopes, NUL escaping, concatenation and coverage
accounting. The [inventory](data/2026-12-21/batch270-inventory.log.gz)
lines 1–17 still reports 594 absent and 566 incomplete contracts, each of
the latter missing 40 textual profiles and both binary formats.

## Priority budgets and decimal division

[Run 50815762559](https://github.com/link-foundation/universal-translator/actions/runs/50815762559)
finished on December 21 at 16:29 UTC. The [downloaded run](data/2026-12-21/manual-50815762559.log.gz)
records a stream comparison warning on line 25639 and 607 absent and
553 partial contracts on line 198782. The inventory failed and the final
status propagated its failure. The archive uses the complete job files
from the Actions ZIP since the CLI reached its request limit.

[Run 50819985044](https://github.com/link-foundation/universal-translator/actions/runs/50819985044)
on 232414da exposed three other failures.

- [Priority 10](data/2026-12-21/job-156877397480.log.gz) lines 2267–2282
  include 151 seconds for Strong and weak primes and 218 seconds for
  Super-d numbers. The 1,380 second budget expired after 41 of 46 cases.
- [Priority 12](data/2026-12-21/job-156877397502.log.gz) lines 2262–2290
  include 237 seconds for Prime conspiracy. Both R translations of Long
  primes printed seven of eight lines. The group reached 30 of 45 cases.
- [Native streams](data/2026-12-21/job-156877398508.log.gz) lines 2512–2514
  show Zig finishing page 9408 just before the 900 second limit.

At 7ae3a79b the same priority commands run in 32 groups, with Zig's
additional comparisons in a separate native job. No budget increased.
[Workflow tests](data/2026-12-21/batch271-check.log.gz) and an [exact
partition check](data/2026-12-21/batch271-shard.log.gz) verify the grouping.
Hosted timing still needs verification.

The original runner discarded process errors when a command printed
anything. The elapsed time and missing final line suggest the 120 second
child limit, though the original logs cannot prove the signal. A [failing
fake compiler](data/2026-12-21/batch271d-before.log.gz) at line 11 exposes
the lost status. After 98393263 [all eight tests](data/2026-12-21/batch271e-after.log.gz)
passed with exit status, signals and process errors reported alongside
both output streams.

The [original R program](data/2026-12-21/batch271-long.R.log.gz) lines 47–53
called two helpers per digit to handle signed remainder. All operands
here are nonnegative. At b472187a the JavaScript example uses decimal
long division so the [translated loop](data/2026-12-21/batch272-long.R.log.gz)
uses native floor division. Python, Go and Rust still compute remainders.
On the first five inputs the [before](data/2026-12-21/batch271-through8000.log.gz)
and [after](data/2026-12-21/batch272-through8000.log.gz) output matched
and elapsed time fell from 1.498 to 0.463 seconds locally.
[All eight inputs through 64,000](data/2026-12-21/batch272-targets.log.gz)
passed in R, Java, C and C++ in 23.7 seconds combined. See also the
[31 priority checks](data/2026-12-21/batch272-native.log.gz), [29 semantic
comparisons](data/2026-12-21/batch272-readback.err.gz) and [loop regression
test](data/2026-12-21/batch272-regression.log.gz).

## Ruby and PHP

At c49fe07e the [Ruby replay](data/2026-12-21/batch276-ruby.log.gz)
passed 566 native and 566 JavaScript readbacks. The [first run](data/2026-12-21/batch274-ruby.log.gz)
found 27 unresolved conversions to float and 21 stepped ranges the
reader could not interpret. The independent examples now promote the
numerator by multiplying by 1.0, snapshot dynamic strides and preserve
the exclusive endpoint on the descending path. See the [recipe tests](data/2026-12-21/batch276-tests.log.gz)
and [regeneration check](data/2026-12-21/batch276-check.log.gz).

The [initial PHP readings](data/2026-12-21/batch277-php.log.gz) failed
on 42 empty subscripts and two directory helper references. The example
now calls the actual PHP library function. Both engines read an empty
subscript on the left of an ordinary PHP assignment as an append.
The [append regression](data/2026-12-21/batch277-before.log.gz) failed
at line 11 and [all 86 array tests](data/2026-12-21/batch279-tests.log.gz) passed
after 8473b4da. At 33d5b261 the PHP 5 writer uses call_user_func
for returned callables. [Page 1917](data/2026-12-21/batch278-legacy.log.gz)
failed on line 1 of the log because a second argument list was illegal.
The [callback test](data/2026-12-21/batch279-after.log.gz) also exposed
the R return parser consuming empty parameter lists in JavaScript.
[All 103 tests](data/2026-12-21/batch279b-after.log.gz) then passed. Both
generated versions of pages 1917 and 8307 [ran successfully](data/2026-12-21/batch279-targets.log.gz).

[Five modern](data/2026-12-21/batch277b-php.log.gz) and [eleven legacy](data/2026-12-21/batch278-legacy.log.gz)
native examples exhausted the default 128 MiB. A bounded experiment
filled 250,000 integer cells with zero and assigned one to each. Peak
allocated bytes before and after the loop were [6 MiB in modern PHP
and 23.5 then 35 MiB in PHP 5](data/2026-12-21/batch279-memory.log.gz).
The largest example uses 7,750,001 flags. Commit 4275ad0e pins
finite CLI limits for each edition. The independent PHP 5 recipe also
packs two flags per word for [26 local sieves](data/2026-12-21/batch281-changed.log.gz).
The [tests](data/2026-12-21/batch282-tests.log.gz) reject packing
buffers that escape or store other values. All [22 generated targets](data/2026-12-21/batch280-targets.log.gz)
and [44 independent observations](data/2026-12-21/batch281-php.log.gz) passed
on the eleven pages. The [complete PHP replay](data/2026-12-21/batch281b-php.log.gz)
passed 2,264 observations on PHP 8.6.0 and 5.6.33, including readback
through the JavaScript engine. Use the [profile commands](../../../examples/rosetta/priority.md#php-inputs)
to repeat the probes.

At db2b4979 [regeneration](data/2026-12-21/batch282-check.log.gz)
checked 44,148 sources. [Earlier sources](data/2026-12-21/batch282-preserve.log.gz)
reproduced exactly. The [inventory](data/2026-12-21/batch282-inventory.log.gz)
still fails. Each of the 566 partial pages lacks 37 textual profiles
and both binary formats. Another 594 contracts are absent. These local
observations do not establish equivalence under the Rust engine. The
canceled [b5d826c7 draft run](https://github.com/link-foundation/universal-translator/actions/runs/50841534910)
had [no job log](data/2026-12-21/checks-50841534910.err.gz).

## Perl and R

The [first Perl run](data/2026-12-21/batch284-perl.log.gz) passed all 566
native checks but only 536 JavaScript readbacks. Three loops failed on
a dereference inside an initializer. The scanner treated the opening brace
of `@{$items}` as the start of the loop body. The [minimal regression](data/2026-12-21/batch285-before.log.gz)
failed on line 11. Both parsers now track nested delimiters. All
[20 lexical counter tests](data/2026-12-21/batch285-tests.log.gz) passed.
The other 27 programs exposed Perl truth conversion in arguments, returns
and array elements. A [literal 0](data/2026-12-21/batch286-before.log.gz)
became a second comparison on line 11. Recognizing literal predicates
both during library recognition and on the predicate itself preserved
the original types. The [204 language and vocabulary tests](data/2026-12-21/batch286-tests.log.gz),
[60 observations on the affected pages](data/2026-12-21/batch286-perl.log.gz)
and [1,132 observations across the full priority set](data/2026-12-21/batch287-perl.log.gz)
passed. Repeat the [Perl probe](../../../examples/rosetta/priority.md#perl-inputs)
and run `bun test js/tests/lexical-counters.test.js js/tests/language-versions.test.js`.

The [R probe](../../../examples/rosetta/priority.md#r-inputs) first found
[six native discrepancies](data/2026-12-21/batch289-all.log.gz). Pages
955, 6833, 9350 and 12142 passed raw bytes to enc2utf8, page 5191 printed
hexadecimal bytes and page 6131 lost the fractional part of real numbers.
The independent recipe now selects the byte-aware helpers for text input
and formats real and integer literals separately. Those [12 checks](data/2026-12-21/batch291-r.log.gz)
passed. A [second run](data/2026-12-21/batch291b-r.log.gz) exposed page 18182. A single bracket around a list index leaves a list. Using double
brackets extracts the character or raw vector. The change affected
[34 programs](data/2026-12-21/batch296-changed.log.gz). Regeneration
[checked 45,280 sources](data/2026-12-21/batch296b-check.log.gz) and
[27 focused tests](data/2026-12-21/batch296b-tests.log.gz) passed. The [full rerun](data/2026-12-21/batch296c-r.log.gz) passed all 1,132
native and JavaScript readback checks.

## Hosted checks and counter lifetime

At 8bf55c73 the [manual workflow](data/2026-12-21/manual-50828496107.log.gz)
reported only the mandatory inventory failure on line 275. At ab495013,
[priority group 8](data/2026-12-21/job-156911858097.log.gz) stopped after
31 of 49 tasks on line 2293. Lines 2272–2290 show two more partial Long
primes observations. This run predates b472187a and the 32-group split.
At b5d826c7, [Bun line 5604](data/2026-12-21/job-156962281964.log.gz)
and [Rust lines 12329–12332](data/2026-12-21/job-156962282018.log.gz)
both reported the unmarked English heading test expecting a while loop.
Commit cbe22843 had made it possible to recover a counting loop when the
counter is local. The [JavaScript reproduction](data/2026-12-21/batch293-before.log.gz)
failed on line 29. At 218109de both suites test the safe range and
require a while loop when a later print reads the counter. The
[161 focused tests](data/2026-12-21/batch293-after.log.gz) passed locally.

## Flow-control structures and Sierpiński square

The [initial audit](data/2026-12-21/batch294-audit.log.gz) on page 273
failed at JavaScript to SQL. The [small nested loop](data/2026-12-21/batch295-before.log.gz)
failed on line 11. The SQLite compiler could express an ordinary loop
back edge but lacked targets for an early exit or the next iteration.
Both engines now track the innermost loop and include the counter
increment on a counted continue. The reader recompiles the graph to
check its edges and updates. Changing a jump to 12 in the earlier test
yielded [a valid break](data/2026-12-21/batch297-jumps.log.gz). Both
suites check that the changed graph has different semantics, reject
jumps outside the graph and reject a changed increment.

Run `bun test js/tests/sqlite-flow.test.js js/tests/rosetta-arrowhead.test.js`.
All [42 SQLite tests](data/2026-12-21/batch298-flow.log.gz) and [two geometry tests](data/2026-12-21/batch298-square.log.gz)
passed. On page 12766 an independent recursive walk checks every stroke
from the two base-four implementations. The [browser render](rosetta-square.png)
shows the four rotated sides and their closing strokes. Reproduce with
the [graphics instructions](../../../examples/rosetta/integer-search/graphics.md).

- [Regenerate and compare](data/2026-12-21/batch298-build.log.gz) with
  `bun experiments/issue-57-session/build-integer-search.mjs 273 12766 --check`.
  The JDK warns about targeting Java 8. The pinned class files use that
  version and compare byte for byte.
- [Check all 123 textual profiles and both binary readers](data/2026-12-21/batch298-audit.log.gz)
  with `bun experiments/issue-57-session/audit-contracts.mjs - 273 12766`.
  This audit executes JavaScript and checks both translation directions in
  the JavaScript engine. Native probes also passed for
  [273](data/2026-12-21/batch294-native-273.log.gz) and
  [12766](data/2026-12-21/batch294-native-12766.log.gz) in Python, Go,
  Rust, C, C++, Java, WebAssembly and JVM class files. Repeat
  `bun scripts/check-rosetta.mjs probe 273 sql` for [273](data/2026-12-21/batch298-native-273.log.gz)
  and substitute [12766](data/2026-12-21/batch298-native-12766.log.gz).
- The [shared checks](data/2026-12-21/batch298-sync.log.gz) passed 846
  tests. [Parity](data/2026-12-21/batch298-parity.log.gz) still lists
  four gaps. The [inventory](data/2026-12-21/batch296b-inventory.log.gz)
  still fails with 635 populated, 566 partial and 592 absent. Hosted Rust
  verification and the complete native matrix remain outstanding.

## Julia and stepped loops

The published 566 priority pages at e2022582 supplied independent Python
trees. The Julia port emits explicit loops when the stride is a variable.
An early `continue` could skip the update at the bottom of the loop. The
[regression](data/2026-12-21/batch303-red.log.gz) found one increment
instead of two. Both Julia and Ruby now insert the extra update only if
the immediately enclosing loop needs it. A nested plain loop must leave
the outer index alone.

- Run `bun test js/tests/rosetta-recipes.test.js` for the
  [passing regression](data/2026-12-21/batch303-post.log.gz).
- Run `bun experiments/issue-57-session/probe-julia.mjs julia all < examples/rosetta/priority/controlled.jsonl`.
  [Native Julia and JavaScript readback](data/2026-12-21/batch301-julia.log.gz)
  passed all 1,132 checks. [All 45,280 previous inputs](data/2026-12-21/batch303-preserve.log.gz)
  stayed byte identical.
- [Run 50841511890](https://github.com/link-foundation/universal-translator/actions/runs/50841511890)
  reproduced the counter failures at lines 16059 and 33164 of the
  [log](data/2026-12-21/manual-50841511890.log.gz). The correction is
  218109de. The [6768cbdc checks](data/2026-12-21/checks-50855172089.log.gz)
  also predate the parity refresh in 7f0022b8.
- At e2022582 [draft CI](data/2026-12-21/checks-50862700375.log.gz)
  lines 830 and 4140 and [manual CI](data/2026-12-21/manual-50862672720.log.gz)
  lines 470 and 6894 reported missing contracts and a Markdown formatting
  difference. A page number at the start of a line formed an ordered list.
  Commit 824ed45f kept it in the paragraph. The coverage requirement stands.

## Orthogonal and diagonal curves

The two similarly titled pages use different turns. Comparing the pinned
instructions for 12766 and 12774 uncovered a duplicate interpretation
despite agreement between the implementations. At e2022582 the
[geometry test](data/2026-12-21/batch304-red.log.gz) counted 514 coordinates
on page 12766. Its order-three square actually requires 682, with a right
angle at each turn. The original 256-step path has its own contract at 12774. Verify with `bun test js/tests/rosetta-arrowhead.test.js` and
[compare the results](data/2026-12-21/batch304-geometry.log.gz).
The [translation audit](data/2026-12-21/batch304-audit.log.gz) and
native probes for [12766](data/2026-12-21/batch304-native-12766.log.gz)
and [12774](data/2026-12-21/batch304-native-12774.log.gz) passed.
The browser captures show the [original diagonal drawing](rosetta-curve.png)
and the [corrected square](rosetta-square.png).

## Goldbach’s comet and animation frames

On page 14253 the four programs count unordered pairs with a prime sieve.
Their 999 observations for the even numbers through 2,000 and the
additional count of 5,402 for one million agree with the separate oracle.
[All 31 checks](data/2026-12-21/batch305-probe.log.gz) passed, including
the twelve direct translations. The [controlled profiles](data/2026-12-21/batch305-controlled.log.gz)
passed on this page. The first Lua attempt could not locate the interpreter.
[Both editions](data/2026-12-21/batch305b-lua.log.gz) and the
[native output checks](data/2026-12-21/batch305b-native.log.gz) passed
with the local interpreter directories on PATH. Generate the
[table and plot](rosetta-comet.png) and the three animations as follows.

```sh
jq -r '.source' examples/rosetta/14253.json | node | node examples/rosetta/priority/render-comet.mjs > comet.svg
for page in 11987 12391 22178
do
  jq -r '.source' "examples/rosetta/$page.json" | node | node examples/rosetta/integer-search/render-plot.mjs "$page" > "$page.svg"
done
```

The [Playwright observations](data/2026-12-21/batch306-browser.jsonl.gz)
sample the paused SVG clock. At 249 ms the [rod](rosetta-rod.png)
still shows a vertical stroke. At 250 ms only the slash is visible.
The six [bars](rosetta-bars.png) reverse at 20 and 420 and return to
their starting positions after four seconds. The [snail](rosetta-snail.png)
crosses the scene in ten strides. The [translation audit](data/2026-12-21/batch306-audit.log.gz)
checked the three programs in the JavaScript engine. The probes for
[11987](data/2026-12-21/batch306-native-11987.log.gz),
[12391](data/2026-12-21/batch306-native-12391.log.gz) and
[22178](data/2026-12-21/batch306-native-22178.log.gz) also ran Python,
Go, SQLite, WebAssembly and JVM inputs. Reproduce with
`bun scripts/check-rosetta.mjs probe 11987 python,go,sql`, substituting
the other page numbers. Rust translator verification and native observations
for the remaining profiles are separate checks.

[Three test files](data/2026-12-21/batch306-graphics.log.gz) reported 674
passes before the shell exited with status 143. The [seven affected checks](data/2026-12-21/batch306-subset.log.gz)
then passed separately with status zero. [Parity](data/2026-12-21/batch306-parity.log.gz)
still reports four gaps. The [inventory](data/2026-12-21/batch306-inventory.log.gz)
returns status one with 639 populated, 567 partial and 587 absent pages.
