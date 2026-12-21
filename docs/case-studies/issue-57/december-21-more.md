# December 21 continued

## Hosted checks for Lua and typed counters

The [draft](data/2026-12-21/checks-50758700986.log.gz) and
[manually dispatched checks](data/2026-12-21/manual-50758684490.log.gz) ran
on `45f1eacc`. The draft's twelve direction summaries at lines 795–811
passed. The full workflow exercised both translators on the Lua operations
and TypeScript page 796 from the [previous investigation](december-21.md#lua-path-operations-and-exact-integer-output).
It exposed two copies of a stale test and the outstanding coverage failure.

- The [Bun assertion](data/2026-12-21/job-156633124999.log.gz) at lines
  1978–1985 and the [Rust assertion](data/2026-12-21/job-156633124837.log.gz)
  at lines 13043–13046 expected `ratio /= 3`. Ada's division of a real
  by a real promotes that divisor. With the new real literal handling,
  read-back correctly preserves `3.0`. Both assertions now require the real
  divisor in Ada and still check the case of the printed identifier.
  Compare the [local reproduction](data/2026-12-21/batch169-real-red.log.gz)
  and [76 passing tests](data/2026-12-21/batch169-real-green.log.gz).
- The [inventory](data/2026-12-21/job-156632440931.log.gz) reported 633
  populated, 534 partial, 626 absent and zero stale contracts at lines
  285–292. It exited with status 1 at line 484. The pipeline summary also
  failed. There were 1,167 sources in each of the four priority languages.

## Long integer roots and near integers

For [page 11266](../../../examples/rosetta/priority/integer-roots.mjs),
base 10,000 digits represent both the integer and the degree. The 17 calls
include the neighbors of an exact fifth power, a degree of 10⁶⁰, zero
and the entire 2,001-digit answer for the square root of 2 × 10⁴⁰⁰⁰.
A separate binary search checks the floor using BigInt powers.

For [page 12337](../../../examples/rosetta/priority/ramanujan.mjs),
the programs evaluate exp(π√x) with fixed-point binomial and exponential
series for 19, 43, 67 and 163. A separate computation uses Machin's identity,
Newton iteration and repeated squaring. It must agree at 300 and 360
squaring steps before the generator accepts 36 fractional places.
Comparing floating-point results rounded to an integer would miss the
quantity the task asks to measure.

The [fixture check](data/2026-12-21/batch170-fixtures.log.gz) reproduces
both sets of inputs. The JavaScript engine passed 17 checks per task for
[integer roots](data/2026-12-21/batch167-native.log.gz) and
[Ramanujan's constant](data/2026-12-21/batch168-native.log.gz).
They bring each priority language to 1,169 inputs. The
[inventory](data/2026-12-21/batch170-inventory-current.log.gz) now has
536 partial and 624 missing contracts. Populated contracts remain at 633.

```sh
node experiments/issue-57-session/build-priority.mjs --check 11266 12337
bun --smol experiments/issue-57-session/priority-probes.mjs - 11266 12337
bun --smol test js/tests/real-printing.test.js
```

## R input, iteration and decimal output

Of 536 JavaScript programs, [445](data/2026-12-21/batch169-r.jsonl.gz)
retained the same ontology through R and back. On the same inputs
[Perl](data/2026-12-21/batch169-perl.jsonl.gz) retained all 536.
The R failures split into three groups.

1. Input, process arguments, files and vector growth required dedicated
   operations. The first [native run](data/2026-12-21/batch169-native.log.gz)
   exposed empty input, indexing, ownership and byte handling errors.
   Empty R vectors can be NULL. Single cell extraction needs double
   brackets to recover a scalar. Read-back recognizes an append only
   when it replaces the same vector and the built-in is available.
   The [second run](data/2026-12-21/batch169-native2.log.gz) isolated
   page 11603. Byte accumulation exceeded signed integer range. The
   [byte comparison](data/2026-12-21/batch169-wide.log.gz) and
   [path checks](data/2026-12-21/batch169-paths.log.gz) passed with numeric
   bytes. File mutations use a fresh temporary directory for each run.
2. R ranges need explicit empty-range guards. Replacing a counting loop
   with a declaration and a while loop had changed its ontology. Nested
   functions also need the lexer depth restored on exit. R arguments are
   lazy, so the writer forces parameters on entry and the reader requires
   the complete sequence. The [intermediate comparison](data/2026-12-21/batch170b-r.jsonl.gz)
   left three cases, including a reused counter on page 18335. Fresh loop
   names prevent an earlier counter from being overwritten.
3. At lines 1–9 and 13–25 of the [native failures](data/2026-12-21/batch170-nativereds.log.gz),
   `key * 11L` and `decimal * 3L` became `NA`. Small digits can accumulate to
   more than 2³¹ − 1. Both writers now use unsuffixed numbers for growing
   folds and convert integers to decimal text with zero fractional digits.
   The conversion canonicalizes signed zero and avoids implicit rounding.
   The radix adapters limit magnitudes to 2⁵³ − 1. [All 210 signed values](data/2026-12-21/batch170-radix.log.gz)
   matched an independent computation. [Both folds and both radix tasks](data/2026-12-21/batch170-numerics.log.gz)
   ran successfully. A test changes the format to one fractional digit
   and verifies the reader cannot recover the original operation.

The JavaScript engine now passes [all 536 R round trips](data/2026-12-21/batch170-r.jsonl.gz),
[91 native rechecks](data/2026-12-21/batch170-native.log.gz) and
[374 focused tests](data/2026-12-21/batch170-unit5.log.gz). The
[parity inventory](data/2026-12-21/batch170-parity-checked.log.gz) retains
33 known gaps. Generated R output supplies execution evidence only. The
inventory still requires independently written R programs.

```sh
bun --smol experiments/issue-57-session/priority-readback.mjs r > /tmp/ut-r.jsonl
pages=$(jq -r '.pageid' /tmp/ut-r.jsonl | paste -sd,)
ROSETTA_VERBOSE=1 bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs "$pages" r -
bun --smol experiments/issue-57-session/radix-native.mjs r
bun --smol test js/tests/{integer-literals,standard-input,array-growth,ontology,rosetta-rules,rust-texts,for-each,layout}.test.js
```

## R sequence types and multiplication before reduction

At `416ee966` both [draft checks](data/2026-12-21/checks-50764022974.log.gz)
(lines 7337–7342) and the [full workflow](data/2026-12-21/manual-50764002746.log.gz)
(lines 606–611) stopped at ESLint. The new R bracket path in
`indexAfterName` had increased the complexity from 15 to 16. The Perl
reference test now lives in a separate predicate. The draft's lines
797–814 report all 1,169 inputs passing in each of twelve directions.
Lines 584–586 and 783 record the separate inventory failure. There were
633 populated, 536 incomplete and 624 absent contracts.

The [complete R run](data/2026-12-21/batch170-full.log.gz) passed 534
programs and exposed two cases where intermediate results were missing
despite equivalent ontology on read-back.

- At line 264, page 10577 raised an error comparing fifth powers.
  R can store both `:` and `seq.int` as integer sequences even when
  supplied with double bounds. Multiplication then overflowed before
  assignment to the result array. Both writers now convert the sequence
  with `base::as.double` in wide programs. The readers recognize only
  that wrapper applied to a range. See the [regression](data/2026-12-21/batch171-r-red.log.gz)
  and [native result](data/2026-12-21/batch171-r-powers.log.gz).
- At line 437, page 13749 produced `NA` multiplying two factors
  before computing their remainder. R uses a helper for truncation
  towards zero. By the time the writer chose scalar widths, the product
  was an argument to a call. Both writers now account for computed
  integer products in call arguments. The [small reproduction](data/2026-12-21/batch171-product-red.log.gz)
  multiplies 3,999,999 by 2,000 before reducing modulo 4,000,000.
  The [native program](data/2026-12-21/batch171-wilson.log.gz) passed
  after the correction.

Both cases run with both engines in the R native CI step. Locally,
[401 tests](data/2026-12-21/batch171-final.log.gz),
[536 R semantic comparisons](data/2026-12-21/batch171-r2.jsonl.gz),
the example output check, lint with zero warnings and the
[parity inventory](data/2026-12-21/batch171-parity-check3.log.gz) passed.

```sh
bun --smol test js/tests/{integer-arithmetic,ontology,array-growth}.test.js
bun --smol experiments/issue-57-session/probe-rosetta-targets.mjs 10577,13749 r -
```

## R helper headings and fragments

At `71576906` the [draft checks](data/2026-12-21/checks-50765764852.log.gz)
and [manual Bun run](data/2026-12-21/job-156656492395.log.gz) agreed on three
failures. The [inventory](data/2026-12-21/job-156655954524.log.gz) also failed
at line 483, with 633 populated, 536 partial and 624 absent. Lines 497–514
show that each of the twelve direct comparisons passed on 1,169 inputs.

1. The [Bun log](data/2026-12-21/job-156656790622.log.gz) at lines
   1276–1283 maps a C++ entry comment to both the generated R helper
   heading and the translated comment. Lexical alignment distributed
   source comments across all target comments in the same gap between
   code tokens. Both engines now recognize operation markers paired
   with the corresponding runtime binding and skip those headings in
   lexical alignment. Authored comments retain their semantic origins.
2. At lines 1897–1904 the mixed real and integer output assertion still
   expected R to pass the count directly to `cat`. Both suites now require
   `ut_integer_text(count)` beside `ut_real_text(ratio)` and read the output
   back to verify the meaning.
3. At lines 2819–2826 and in the [Rust job](data/2026-12-21/job-156656492449.log.gz)
   at lines 759–762, the declaration, functions and program fragments
   predated exact integer output and guarded loops. The command
   `bun --smol examples/programs/fragments/write-fragments.mjs --check`
   [reproduced the drift](data/2026-12-21/batch172-fragments-red.log.gz).
   Running it without `--check` regenerated the three files.
   The Rust job stopped before the Rust tests ran.

Compare [two local failures](data/2026-12-21/batch173-map-red.log.gz) with
[74 passing tests](data/2026-12-21/batch173-map.log.gz) after the repairs.

```sh
bun --smol test js/tests/{comment-mapping,layout,real-printing,fragments,semantic-mapping,region-mapping}.test.js
node scripts/build-parity-inventory.mjs --check
```

## English coin problems

The four [page 9573](../../../examples/rosetta/9573.json) sources parse
English totals, differences, ratios and denomination counts. JavaScript
uses substitution, Go uses determinants and Python and Rust search from
opposite denominations. A separate two-variable enumeration checks all
15 questions, including inconsistent and underdetermined cases.
[All 17 checks passed](data/2026-12-21/batch172b-native.log.gz).

## Word frequency

For [page 11717](../../../examples/rosetta/11717.json), each sequence
of ASCII letters forms a word. We fold case and order ties by first
occurrence. Each implementation uses its own table and follows the
chain of earlier words in the same bucket. The seven small files cover
ties, collisions in each implementation, empty input, zero requested
results, non-ASCII delimiters and the final word without a newline.

The [requested edition](https://www.gutenberg.org/files/135/135-0.txt)
of _Les Misérables_ is 3,349,503 bytes including the Gutenberg notices.
The probe verifies its SHA-256 digest before running. A separate
[Python count](data/2026-12-21/batch173-counts.log.gz) used `re.findall(b'[a-z]+', line.lower())`
on each line and `collections.Counter`. It found 575,626 words and
22,679 distinct spellings. Here are the ten most frequent words from
[the four programs and their translations](data/2026-12-21/batch173b-native.log.gz).

```text
the 40910
of 19835
and 14872
a 14500
to 13872
in 11157
he 9646
was 8620
that 7909
it 6646
```

```sh
node experiments/issue-57-session/build-priority.mjs --check 9573 11717
curl -fsSL https://www.gutenberg.org/files/135/135-0.txt -o 135-0.txt
UT_LES_MISERABLES="$PWD/135-0.txt" bun --smol experiments/issue-57-session/priority-probes.mjs - 9573 11717
```

The local probes exercise the JavaScript engine. The two new tasks
bring each priority language to 1,171 inputs. They still require the
other profiles and binary formats.

## Browser chunks and R argument types

The [earlier manual workflow](data/2026-12-21/manual-50765747460.log.gz)
at `71576906` reached the native build after the fragment comparison
failed. At lines 8179–8205 Rust rejected the call to
`computed_product` in `wide_accumulators.rs:264`. The same
[compiler diagnostic](data/2026-12-21/job-156663293901.log.gz)
appears at line 11639 on `aa81376a`. The argument list owns references
to nodes. Iterating over a borrow of the list added another reference.
Consuming that temporary list gives the predicate exactly one reference.

The R comment fix made the layout matcher consult the formal runtime
registry. This created a dependency from source records back into the
formal writer via layout. The [web build](data/2026-12-21/checks-50767766357.log.gz)
reported a circular chunk at line 560 and treated the warning as a failure
at line 573. The [Bun test](data/2026-12-21/checks-50767766594.log.gz)
caught the same cycle at line 16768. Grouping layout with its emission
map separately lets both depend on low-level records and the runtime.
The graph test reproduces the [original cycle](data/2026-12-21/batch174-chunk-red.log.gz)
and [passes after regrouping](data/2026-12-21/batch174-chunk-green.log.gz).
The warning and size limits are unchanged.

```sh
bun test js/tests/universal-app-chunks.test.js
```

## Chi-squared distribution

[Page 18204](../../../examples/rosetta/18204.json) exercises the density,
lower cumulative probability and upper tail at each integer from 0 to 10
for one through five degrees of freedom. The four programs use a positive
series for the incomplete gamma function on the tested interval.
The independent reference integrates after substituting x = t². That
removes the singularity at the first endpoint for one degree of freedom.
R's density, cumulative and upper-tail functions and its uncorrected
Pearson test [agree on all 60 rows](data/2026-12-21/batch174-statistics.log.gz)
within 5 × 10⁻¹³ for finite numbers and agree on both infinite values.

| Statistic | Upper tail for three degrees of freedom |
| --------: | --------------------------------------: |
|         1 |                          0.801251956901 |
|         2 |                          0.572406704471 |
|         4 |                          0.261464129949 |
|         8 |                          0.046011705689 |
|        16 |                          0.001133984290 |
|        32 |                          0.000000523347 |

The flight table has 325 on-time and 75 delayed flights. Each row has
100 observations, giving expected values of 81.25 and 18.75. Its Pearson
statistic is 4.512820512821, with three degrees of freedom and an
upper-tail probability of 0.211149573681. Additional tables cover unequal
row totals and an exact zero.

![Density curves and the point mass for zero degrees of freedom](rosetta-chi-squared.png)

```sh
node experiments/issue-57-session/build-priority.mjs --check 18204
bun --smol experiments/issue-57-session/priority-probes.mjs - 18204
jq -r '.runs[0].stdout' examples/rosetta/18204.json | Rscript --vanilla experiments/issue-57-session/verify-chi-squared.R
node experiments/issue-57-session/render-chi-squared.mjs > chi-squared.html
```

### Preserving the zero statistic in Go

The final table pairs (1, 1) and (2, 2). In the Rust solution,
`1 - 3 × (1 / 3)` yields zero after binary64 rounding. The translated Go
program [printed a finite density](data/2026-12-21/batch174-native.log.gz)
at line 61. The [arm64 assembly](data/2026-12-21/batch174-assembly.log.gz)
at lines 532–533 shows fused multiply-subtract instructions. The residual
was small enough for the statistic to print as zero while the density
was about 2.93 × 10¹⁵.

[Go permits fusion across statements](https://go.dev/ref/spec#Floating-point_operators).
Explicit conversion to `float64` forces the product to round. Both writers
now use that conversion for real multiplication, including updates formerly
written with `*=`. Both readers remove the redundant conversion only
for a real product and an unshadowed name. Integer arithmetic retains
its original type. The [new assembly](data/2026-12-21/batch174-assemblyafter.log.gz)
uses separate multiplies at lines 528 and 530. Compare the
[regression before the fix](data/2026-12-21/batch174-go-red.log.gz) with the
[98 passing tests](data/2026-12-21/batch174c-go-unit.log.gz) and
[17 native checks](data/2026-12-21/batch174c-native.log.gz).

```sh
bun test js/tests/real-numbers.test.js -t 'rounds Go real'
bun scripts/check-rosetta.mjs directions
```

[All twelve directions](data/2026-12-21/batch174c-directions.log.gz) passed
recursive ontology checks on 1,172 programs each through the JavaScript
engine. The inventory still has 633 populated, 539 partial and 621 missing
tasks. Separate native and Rust verification remain necessary.

## Controlled language expressions and array growth

On December 21 the [session trace](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7907738024)
recorded exits 137 on lines 32545 and 50871. The [download digest and times](data/2026-12-21/sessions175.json)
identify the original 70,770,282 bytes. The signal alone does not establish
why the process exited. The interrupted chi-squared changes belonged together
and are now in the branch.

At d260acfb the [Rust job](data/2026-12-21/job-156673886270.log.gz)
stopped at lines 757–777 before compiling the translator. The
[Bun job](data/2026-12-21/job-156673886278.log.gz) failed the same
temperature example at lines 3579–3586. Reproduce the [drift](data/2026-12-21/batch175-red-generated.log.gz)
with `bun examples/programs/write-translations.mjs --check`. The writer
now rounds two products. Regenerating the Go file left its [four answers](data/2026-12-21/batch175-temperature.log.gz)
unchanged. The [draft workflow](data/2026-12-21/checks-50770858443.log.gz)
also reported the independent inventory failure at line 290. The earlier
[manual run](data/2026-12-21/manual-50767749929.log.gz) records the Rust
type error at lines 8175 and 30207 and the browser cycle at lines 13788–13803.

For the 539 four-language drafts, compare the emitted text and the
returned JavaScript to the recursive ontology at each leg.

```sh
bun experiments/issue-57-session/priority-readback.mjs english minimal-english french english-ace
bun experiments/issue-57-session/priority-readback.mjs --pages=4709,7029,21051 --natural
```

1. [501 matched](data/2026-12-21/batch175-languages-readback.jsonl.gz) per
   profile. Two programs folded distinct names together. A literal name
   now survives normalization and agreement. Sixteen programs lost a text
   conversion when joining a single value. A one-part interpolation now has
   its own operation. Sixteen used array growth. The operation must appear
   inside the profile's evaluation sentence to pass the [grammar check](data/2026-12-21/batch175-controlled-red.log.gz).
2. [535 matched](data/2026-12-21/batch175-second-readback.jsonl.gz).
   Four programs pass a function or call a returned function. Named
   references, calls of expression results and expression closures now have
   distinct templates. Zero arguments and zero parameters have explicit
   forms. Statement closures remain unsupported. [All 539 matched](data/2026-12-21/batch175-third-readback.jsonl.gz)
   on English, Minimal English, ACE, French and Russian.
3. Replaying those 38 original failures on 71 profiles yielded
   [2,638 of 2,698 matches](data/2026-12-21/batch175-natural-pages.log.gz).
   Twenty profiles place the array before the index. On pages 4709, 7029
   and 21051 the repeated delimiter turned `a[b[c]]` into `a[b][c]`.
   Both writers now group an embedded index. The [minimal regression](data/2026-12-21/batch175-index-red.log.gz)
   checks the exact tree of `documents[heads[0]]` across both word orders.

The [repeat sweep](data/2026-12-21/batch175-natural-final.log.gz)
matched 2,698 times. The [six focused suites](data/2026-12-21/batch175-updated-suites.log.gz)
passed 898 tests, including the temperature example. These results cover
the JavaScript reader and writer. They establish neither independent
source coverage nor native behavior in additional profiles. Keep every
draft in the incomplete inventory until both engines pass all requirements.

## Split modules and generated inputs

At ca1d9bc7 the [hosted Rust tests](data/2026-12-21/job-156683408217.log.gz)
passed, including controlled language tests at lines 12629–12633 and
wide products at line 12893. The [draft workflow](data/2026-12-21/checks-50773789967.log.gz)
still failed at lines 581–588 and 21576. There were 633 populated tasks,
539 incomplete and 621 absent, with 1,172 inputs per priority language.

The [33 gaps](data/2026-12-21/batch176-unmapped.log.gz) in the module
comparison included the [CLI](data/2026-12-21/batch176-map-red.log.gz).
The JavaScript entry point lives in bin while Rust uses main.rs.
Several other ports split one file into multiple modules. Match those
groups explicitly. The [other failure](data/2026-12-21/batch176-library-red.log.gz)
showed how a re-export could conceal the absence of the shared library
from the inventory. Include the implementation, alternate entry points
and declarations. Check the JS source tables against Rust inclusions
for all 74 language and three ontology inputs.

Run `node scripts/build-parity-inventory.mjs --check` and
`node bin/universal-translator.js sync --json`. The [report](data/2026-12-21/batch176c-sync.log.gz)
keeps four unpaired files among 4,603 logical entries, the JavaScript
sync command and three Tree-sitter adapters. The [46 tests](data/2026-12-21/batch176c-green.log.gz)
check mappings, symbol discovery and asset paths. Pairing alone cannot
establish behavioral parity. The [whole-module audit](self-translation.md#sibling-text-modules-on-december-21)
separately measures actual round trips through Links.

## Scala subscripts and iteration after growth

At 10:02 UTC the [Java job](data/2026-12-21/job-156687759370.log.gz)
at ca1d9bc7 rejected `tokens.push` in both engines on page 9573
(lines 2227–2229). The [earlier full log](data/2026-12-21/manual-50770840980.log.gz)
records the separate Go drift at d260acfb (lines 9236 and 12841).
Run `bun experiments/issue-57-session/priority-readback.mjs scala scala@2.9`
to compare each program through JavaScript in both directions.

- The [first Scala pass](data/2026-12-21/batch178-scala-readback.jsonl.gz)
  reproduced the Java failure. Ownership analysis excluded every array
  used as a loop source. Check whether the loop body appends to that
  array. Keep rejecting mutation during traversal, including nested
  mutation. The [coin test](data/2026-12-21/batch178e-java-native.log.gz)
  now runs in Java.
- On [page 796](data/2026-12-21/batch178-796.scala.gz), the reader
  interpreted a subscript on an array parameter as a callback.
  Looking at all functions together could also [turn an invocation
  into a subscript](data/2026-12-21/batch178-shadow-red.log.gz) when
  names coincided. Late type resolution missed array fill patterns on
  [2437 and 10451](data/2026-12-21/batch178c-scala-readback.jsonl.gz).
  Use the parameter declarations in each Scala function before recognizing
  fill loops. Limit call-shaped indexing to syntaxes that support it.
- Four other programs required an array of single Unicode scalars.
  Iterate by code point and preserve supplementary characters in
  each element. The two Scala profiles share the runtime definition.

[Before](data/2026-12-21/batch178-red-tests.log.gz) and
[after](data/2026-12-21/batch178e-tests.log.gz) running
`bun test js/tests/{array-growth,text-operations}.test.js`,
the error count fell from four to zero.
[Both profiles](data/2026-12-21/batch178e-scala-readback.jsonl.gz)
preserved the trees on all 539 inputs. Run
`bun experiments/issue-57-session/priority-native.mjs scala 796 9573 9984 11717 14304 18182 2437 10451`
for [34 native comparisons](data/2026-12-21/batch178f-native.log.gz)
on Scala 3.3.4 and their JavaScript round trips. This does not establish
native support for the legacy compiler or supply independent Scala sources.

## Three-body problem

[Draft checks at 74df6167](data/2026-12-21/checks-50776570571.log.gz)
finished at 10:20 UTC. The only job flagged by the pipeline at line 21595
was the inventory (lines 607–614). Page 10095 was absent.

[Revision 420860](https://rosettacode.org/wiki/N-body_problem?oldid=420860)
specifies three masses and at least twenty steps. The initial states,
gravitational constant of one and time interval of 0.005 are test choices.
Run `node experiments/issue-57-session/build-priority.mjs --check 10095`
to verify all four sources and the reference trajectories. Each of the
48 rows gives x, y and z for each mass, then the velocity components
in the same order. Check the first mass in the equilateral configuration
against circular motion to within 0.000001. The unequal mass case has
motion in three dimensions. In both cases the independent position
recurrence checks momentum and the trajectory of the center of mass
before rounding the results to five places.

Run `bun experiments/issue-57-session/priority-probes.mjs - 10095`.
All [17 observations](data/2026-12-21/batch179a-native.log.gz)
passed through the JavaScript engine. The [wider check](data/2026-12-21/batch179a-readback.jsonl.gz)
preserved recursive meaning in 15 additional profiles. The native
[C](data/2026-12-21/batch179a-c.log.gz), [Java](data/2026-12-21/batch179a-java.log.gz)
and [R](data/2026-12-21/batch179a-r.log.gz) outputs also matched.
This changes [priority coverage](data/2026-12-21/batch179b-inventory.log.gz)
to 1,173 per language. The task still needs the other source profiles
and binary inputs.

## Managed targets and numerical functions

At 5c1a88ef the [draft log](data/2026-12-21/checks-50779457034.log.gz)
reported 633 populated fixtures (line 309) and a 1,501-line workflow (line
1478). Both failures appear in the summary on line 11229. The
[full run](data/2026-12-21/manual-50779435434.log.gz) reported the same
size violation at line 7833. Move the greeting and managed commands to
`scripts/check-native-examples.sh`, preserving the target groups and
error propagation. The [size check](data/2026-12-21/batch180c-size.log.gz)
and [workflow tests](data/2026-12-21/batch183a-workflow.log.gz) now pass.

Run `bun experiments/issue-57-session/priority-readback.mjs groovy kotlin csharp`.
On [540 inputs](data/2026-12-21/batch180-readback.jsonl.gz), four Groovy
translations lacked scalar iteration. Build an owned sequence by advancing
one Unicode code point at a time. This [clears all four](data/2026-12-21/batch180a-readback.jsonl.gz).
Running the output with Groovy 4.0.24 and JDK 25 exposed a separate
[compiler error](data/2026-12-21/batch180a-managed.log.gz) at lines 3–5.
Groovy could not analyze class file version 69 when compiling the shared
library. Select the runner's installed Java 21 for these native checks.
With [Temurin 21](data/2026-12-21/batch180-jre.txt.gz),
`bun experiments/issue-57-session/priority-native.mjs groovy 9573 10095 11717 14304 18182 9984`
matched [32 observations](data/2026-12-21/batch180b-managed.log.gz).

Run `bun experiments/issue-57-session/priority-probes.mjs - 10743 11801`.
Each task passed 17 checks through the JavaScript engine.

- [Chebyshev coefficients](data/2026-12-21/batch181b-native.log.gz)
  use polynomial recurrence. A discrete cosine transform at the roots
  independently checks the coefficients and reconstruction. The first
  term is the actual constant contribution. Exercise a shifted interval,
  a symmetric interval and one node alongside the ten requested terms.
- [P-value correction](data/2026-12-21/batch181-native.log.gz)
  uses the rank at the upper end of each tie. Check against a descending
  cumulative minimum and compare all 50 answers in original order with
  [R](data/2026-12-21/batch181a-oracle.log.gz) using
  `sprintf("%.12f", p.adjust(values, method = "BH"))`. Also test zero,
  one, repeated values and a singleton.

The [wider probe](data/2026-12-21/batch181c-readback.jsonl.gz) found
Visual Basic could write `/=` and failed to read it. Translate
`let x = 7.0; x = x / 2.0; console.log(x);` to Visual Basic and back.
The [original failure](data/2026-12-21/batch182-red.log.gz) at line 11
is now covered by the [real-number suite](data/2026-12-21/batch182-green.log.gz).
The [25-profile comparison](data/2026-12-21/batch182-readback.jsonl.gz)
and native [R](data/2026-12-21/batch181c-native-r.log.gz) and
[Visual Basic](data/2026-12-21/batch182-native.log.gz) runs passed.

### Subscript or invocation

[Five failures](data/2026-12-21/batch182a-readback.jsonl.gz) remained
on the Visual Basic sweep. In [numerical integration](data/2026-12-21/batch183-796.vb.gz)
`data(i)` became an invocation in the presence of a callback elsewhere
in the program. A single function without a callback failed to reproduce
the error. Put an array and a callback of the same name in separate
functions. Both Ada and Visual Basic need the parameter types in each
function before recognizing calls. The other four failures needed an
owned array of scalars. Visual Basic advances two UTF-16 units for a
surrogate pair and one otherwise.

Run `bun test js/tests/{array-growth,text-operations}.test.js` for the
[original errors at lines 32 and 124](data/2026-12-21/batch183a-red.log.gz)
and [104 passing tests](data/2026-12-21/batch183a-tests.log.gz).
`bun experiments/issue-57-session/priority-readback.mjs vb ada` preserved
[542 trees per profile](data/2026-12-21/batch183a-readback.jsonl.gz).
[Visual Basic](data/2026-12-21/batch183a-native.log.gz) matched all 31
runs on 796, 9984, 11717, 14304 and 18182. These wider translations
are diagnostic. The [source inventory](data/2026-12-21/batch181c-inventory.log.gz)
still counts 542 incomplete and 618 absent tasks.

## Unequal variances and tensor factors

Run `bun experiments/issue-57-session/priority-probes.mjs - 10646 3849`.
The JavaScript translator passed the reference and native comparisons
including all twelve directed pairs for [Welch's test](data/2026-12-21/batch184-native.log.gz)
and [multidimensional deconvolution](data/2026-12-21/batch185-native.log.gz).
The [first](data/2026-12-21/batch184-readback.jsonl.gz) and
[second](data/2026-12-21/batch185-readback.jsonl.gz) read-back probes
each preserved the tree in 25 additional profiles.

- The four Welch programs evaluate a two-sided probability using an
  incomplete beta series on the shorter interval. Independent quadrature
  integrates the t density after a change of variable. Compare all seven
  sample pairs with [R's unequal-variance t test](data/2026-12-21/batch184-oracle.log.gz).
  Reversing the groups preserves 0.0107515611. The checks include equal
  means, a constant group, negative observations and a nearly equal pair.
  These examples use modest finite samples of at least two observations
  each with nonzero combined standard error.
- The inverse problem uses the first nonzero coefficient in a triangular
  solve, including a leading-zero case. Only the requested rank-three
  result appears in the printed example. The additional
  [experiment](../../../experiments/issue-57-session/deconvolution-nd.mjs)
  sums coordinate pairs directly for each coefficient, then recovers each
  factor in all four languages at ranks one to five. See the
  [independent comparisons](data/2026-12-21/batch185-oracle.log.gz).
  The unversioned companion redirected. Use the
  [pinned numerical data](https://rosettacode.org/wiki/Deconvolution/2D%2B/Test_data?oldid=142062).
  The reader checks the digest and restores a missing separator between
  adjacent subarrays in the last example. No downloaded program runs.

```sh
curl -fsSL 'https://rosettacode.org/wiki/Deconvolution/2D%2B/Test_data?oldid=142062&action=raw' > /tmp/nd.txt
bun experiments/issue-57-session/deconvolution-nd.mjs /tmp/nd.txt
```

## Nested quotes and raw patterns

The [initial sweep](data/2026-12-21/batch186-readback.jsonl.gz) over
544 programs found 433 equivalent Julia trees and 447 Nim trees.
In Julia the outer quote scanner mistook a string argument in `$(...)`
for the end of the enclosing string. A second scan must also honor nested
`#= ... =#` comments inside a field. Compare the [failure at line 11](data/2026-12-21/batch186a-red.log.gz)
with [455 equivalent Julia trees](data/2026-12-21/batch186a-readback.jsonl.gz).

In Nim a [quoted argument](data/2026-12-21/batch188-red.log.gz) broke
the raw literal. The [ordinary call](data/2026-12-21/batch188a-red.log.gz)
was parsed as a user procedure. The two forms require different decoding.
The raw prefix doubles quotes and keeps backslashes. In `fmt("...")`,
decode the string once before parsing expressions. Nim 1.6.14's
`pure/strformat.nim` scans for the closing brace even inside quoted code,
so the writer escapes that delimiter inside a field. Limit the ordinary
call transformation to imported strformat without a local `proc fmt`.
Run the following checks for [158 passing tests](data/2026-12-21/batch188c-unit.log.gz),
[470 equivalent Nim trees](data/2026-12-21/batch188a-readback.jsonl.gz)
and [23 matching native observations](data/2026-12-21/batch188b-native.log.gz).

```sh
bun test js/tests/language-versions.test.js
bun experiments/issue-57-session/priority-readback.mjs julia nim
bun experiments/issue-57-session/priority-native.mjs nim 402 1990 2758 7713 7988 9041 9573 9625 10143 10882 10921 11571 11893 12125 12132 12615 12617 12639 12643 12993 13886 13953 13979
```

## CI after extending scalar iteration

The [ca1d9bc7 workflow](data/2026-12-21/manual-50773772546.log.gz) at
lines 142202–142204 and [74df6167 shard](data/2026-12-21/job-156701991811.log.gz)
at lines 2229 and 2303–2304 both identify Java on page 9573. The
[scope and traversal fix](#scala-subscripts-and-iteration-after-growth)
landed after those commits.

At `1f5f69c3` the [draft](data/2026-12-21/checks-50782850588.log.gz)
failed on inventory and Bun. The [Rust job](data/2026-12-21/job-156716643446.log.gz)
at lines 750–753 stopped before compilation. Enabling scalar iteration
made three translations newly required by the shared contract. Regenerate
with `bun examples/programs/write-translations.mjs` and repeat with
`--check`. Compare the [missing files](data/2026-12-21/batch187-gold-red.log.gz)
with the [native results](data/2026-12-21/batch187-native.log.gz) for
Scala, Groovy and Visual Basic on a supplementary character and combining
mark.

The [Bun job](data/2026-12-21/job-156716643476.log.gz) also reported a
path mismatch at line 5125. With `JAVA_HOME_21_X64` pointing at a JDK,
the installer added its executable directory before the managed runtimes.
Isolate the stub environment and test both branches using a temporary Java
executable. Run `bun test js/tests/{grammar,requirements,native-setup-scripts}.test.js -t 'shared golden translations|reports every requirement|native runtime archives'`.
Compare [three failures](data/2026-12-21/batch187-red.log.gz) with
[nine passes](data/2026-12-21/batch187-green.log.gz). The independent
[inventory](data/2026-12-21/batch188c-inventory.log.gz) still fails on
544 incomplete and 616 absent tasks.

## Nim streams, bindings and closures

At `969a5051` the newly emitted reverse-string programs were present, but
the [Rust job](data/2026-12-21/job-156727722564.log.gz) stopped at line
824 on a stale parity shard. The [Bun run](data/2026-12-21/checks-50786827915.log.gz)
failed the repository and regeneration assertions at lines 16237 and 18727. The [local failure](data/2026-12-21/batch189-parity-red.log.gz)
reproduces with `node scripts/build-parity-inventory.mjs --check`. Run
without `--check` after updating the examples and then verify again.
The [latest inventory comparison](data/2026-12-21/batch190d-parity-check.log.gz)
covers 4,610 entries and still reports four genuine gaps.
For comparison, the [earlier Java failures](data/2026-12-21/manual-50776549730.log.gz)
appear at lines 127683–127684 and the [missing example and JDK failures](data/2026-12-21/manual-50782831107.log.gz)
at lines 11426, 12598 and 14384.

Run `bun experiments/issue-57-session/priority-readback.mjs nim` to emit
each JavaScript priority program, compare its meaning, translate back and
compare again. There were 470 matches after fixing quotes. The remaining
74 failures fell into three groups.

1. Text iteration needed Unicode scalars and the file and process
   operations needed Nim runtime bindings. Compare [seven failing tests](data/2026-12-21/batch189-unit-red.log.gz)
   with [216 passing tests](data/2026-12-21/batch189b-unit.log.gz) including
   the two inventory suites. All [66 additional programs](data/2026-12-21/batch189-native.log.gz)
   matched their expected observations over 257 native executions in Nim
   1.6.14. Run `bun experiments/issue-57-session/linked-paths.mjs - nim`
   for [link behavior](data/2026-12-21/batch189-links.log.gz) in temporary
   directories. The [four shared examples](data/2026-12-21/batch189-native-gold.log.gz)
   also matched their native outputs.
2. [Eight programs](data/2026-12-21/batch189a-readback.jsonl.gz) still
   failed. Pages 1658 and 2221 needed signed radix conversions. Pages 6667
   and 7361 needed distinct symbols under Nim's identifier comparison.
   Fixed-width hex codes keep the boundaries between Unicode scalars even
   when a compiler ignores underscores. The tests include an escaped
   prefix supplied by the program and deliberately change one use.
   Compare the [radix](data/2026-12-21/batch190-radix-native.log.gz)
   and [identifier](data/2026-12-21/batch190-ids-native.log.gz) outputs.
3. Pages 245, 796, 1917 and 10163 used callbacks. Reading procedure types
   alone [still lost the closure body](data/2026-12-21/batch190-arrows-native.log.gz).
   The lexer treated every newline inside parentheses as whitespace,
   including the one following `{.closure.} =`. Preserve indentation while
   reading the body and restore the surrounding call's bracket depth at
   the closing parenthesis. Compare [four failures](data/2026-12-21/batch190b-arrows-red.log.gz)
   with [four native matches](data/2026-12-21/batch190b-arrows-native.log.gz).

Run `bun test js/tests/{arrow-functions,identifiers,integer-literals,sync,parity-inventory,requirements}.test.js`
for the [127 focused tests](data/2026-12-21/batch190d-sync.log.gz). Repeat the
last eight native checks with `bun experiments/issue-57-session/priority-native.mjs nim 245 796 1658 1917 2221 6667 7361 10163`.
All [544 JavaScript round trips](data/2026-12-21/batch190d-readback.jsonl.gz)
matched. The count measures the JavaScript engine reading its own Nim
output. Independent Nim sources, the Rust engine and other targets still
require separate verification.

## Tangent circles and super-d numbers

On December 21, pages 5466 (revision 419360) and 12591 (419376)
brought each of the four priority languages to 1,179 inputs. Of the 1,793
tasks, 633 have populated contracts, 546 have partial sets of inputs and
614 are missing. Run `bun experiments/issue-57-session/priority-probes.mjs - 5466 12591`
to compare the four sources, JavaScript engine read-back and twelve
directed translations per task.

- The signed radii in [Apollonius](../../../examples/rosetta/priority/apollonius.mjs)
  distinguish internal and external tangency. Subtract the first squared
  distance equation from the other two and intersect that line with the
  first cone. This also handles collinear centers when the planes remain
  independent. The [first test](data/2026-12-21/batch191-unit.log.gz)
  expected a valid smaller circle for `[7,2,1,1,5,-2,-7,2,3]`. Substitution
  gives `x = 1+t/7`, `y = 2+9t/7`, `r = 5+t` and `t(33t-672) = 0`.
  The larger positive radius selects `[43/11,310/11,279/11]`. Check all
  three distances independently. See the [nine cases](data/2026-12-21/batch191a-unit.log.gz),
  [directions](data/2026-12-21/batch191a-native.log.gz), [29 additional profiles](data/2026-12-21/batch191-readback.jsonl.gz)
  and [native R run](data/2026-12-21/batch191-native-r.log.gz).
- Search for runs of d decimal copies of d in d times the dth power of n.
  `bun experiments/issue-57-session/super-d-oracle.mjs` independently
  checks the first ten hits for each d from two through six with BigInt.
  The [largest required n](data/2026-12-21/batch192-oracle.log.gz) is 678146.
  Twelve base-1000 blocks suffice and each multiplication with carry
  stays below 700 million. The run length must carry over a block boundary,
  including zero-padded digits. See [native checks](data/2026-12-21/batch192-native.log.gz)
  and [29 more round trips](data/2026-12-21/batch192-readback.jsonl.gz).

## Julia files, names and array growth

The [earlier hosted checks](data/2026-12-21/manual-50786810326.log.gz)
reported stale parity data at 969a5051. After regeneration, the
[draft on f79fee1c](data/2026-12-21/checks-50789698328.log.gz) passed Bun
and only the mandatory inventory failed (lines 581–582 and 21400).
The [full Rust job](data/2026-12-21/job-156737269993.log.gz) failed at
lines 12333–12345. The test at `rust/tests/ontology.rs:2619` still
expected Nim to reject file reads. It now verifies that reading a file
preserves the ontology without also reading standard input. See the
[JavaScript control](data/2026-12-21/batch193-std.log.gz).

1. Add Julia to both engines' stream, argument, Unicode, signed radix and
   file checks. Compare [eight failures](data/2026-12-21/batch194-red.log.gz)
   with [205 passing tests](data/2026-12-21/batch194-unit.log.gz).
   Reproduce with Julia 1.11.2 and `bun experiments/issue-57-session/linked-paths.mjs - julia`.
   Calling `truncate` with a filesystem file [failed dispatch](data/2026-12-21/batch194-links.log.gz).
   Using the filesystem implementation [preserves the expected tree](data/2026-12-21/batch194a-links.log.gz)
   including a UTF-8 byte boundary and a dangling link. The [four generated examples](data/2026-12-21/batch194-native-gold.log.gz)
   and [66 further programs](data/2026-12-21/batch194-native.log.gz)
   matched their expected native observations in Julia.
2. Run `bun experiments/issue-57-session/priority-readback.mjs julia`.
   Of [546 translations](data/2026-12-21/batch194-readback.jsonl.gz),
   25 still failed. Sixteen used `push!`. Recognize only the two-argument
   mutating statement and check for local definitions first. Reserving
   `length` alone [did not work](data/2026-12-21/batch195-unit.log.gz).
   Keep the builtin distinct during name normalization. Preserve case
   and Unicode in user symbols, parenthesized arrow arguments and counters
   reused in separate loops. Compare [six regressions](data/2026-12-21/batch195-red.log.gz)
   with [305 passing checks](data/2026-12-21/batch195b-unit.log.gz).
3. All [546 round trips](data/2026-12-21/batch195a-readback.jsonl.gz)
   now preserve meaning in the JavaScript engine. The [25 repaired programs](data/2026-12-21/batch195a-native.log.gz)
   matched 154 native runs. The [parity inventory](data/2026-12-21/batch195b-parity-check.log.gz)
   records 4,614 entries including four known gaps. Separate hosted
   comparisons exercise both engines. These observations leave independent
   Julia sources and the remaining task profiles open.

## Dart callbacks and growable lists

At 98588ab2, both native jobs [finished successfully](data/2026-12-21/manual-50793887930.log.gz).
The [draft run](data/2026-12-21/checks-50793904436.log.gz) shows a Julia
fixture mismatch on page 11873 at lines 18210–18217. The new spelling
`utlength` affected 29 integer searches. Compare the [failure](data/2026-12-21/batch197-ci-red.log.gz)
with [the fresh comparison](data/2026-12-21/batch197-ci-green.log.gz)
after regenerating just the Julia bindings. All other inputs were
[compared with the originals](data/2026-12-21/batch197-ci-julia.log.gz).
The [Rust job](data/2026-12-21/job-156751449574.log.gz) failed at lines
12338–12359. The Julia call to make a directory remained an ordinary
call. Commit 314453a7 includes Julia in the Rust path recognizer.
Reproduce with `cargo test -j 1 --test ontology retains_path_operations_and_the_byte_count_in_both_directions`.

Run `bun experiments/issue-57-session/priority-readback.mjs dart` after
each change. These counts measure JavaScript engine round trips over
incomplete contracts. Neither a round trip nor a native run supplies an
independent Dart input.

1. Stream, file and argument operations raised the count from 464 of 544
   to [528 of 546](data/2026-12-21/batch196-readback.jsonl.gz). Preserve
   the UTF-8 byte stream and require the actual entry parameter for
   arguments. Compare [seven failures](data/2026-12-21/batch196-red.log.gz)
   with [127 passing tests](data/2026-12-21/batch196-unit.log.gz).
   Reproduce the [path checks](data/2026-12-21/batch196-links.log.gz)
   with `bun experiments/issue-57-session/linked-paths.mjs - dart`.
   Truncation checks the file before opening it for append. This assumes
   no concurrent replacement of the path. The [three examples](data/2026-12-21/batch196-native-gold.log.gz)
   and [64 programs](data/2026-12-21/batch196-native.log.gz) matched Dart 3.6.0.
   After [download errors](data/2026-12-21/batch196-dart.log.gz) the
   SDK came from the official [image index](data/2026-12-21/batch196-dart-image.json.gz)
   and [ARM64 layer manifest](data/2026-12-21/batch196-dart-layers.json.gz).
   Checked the SDK layer against its SHA-256 digest before extraction.
2. An append requires a growable list. Preserve the named argument in
   `List.filled`, reject fixed receivers and check aliases. The count
   rose to [542](data/2026-12-21/batch197-readback.jsonl.gz), but
   [eight native programs failed](data/2026-12-21/batch197-native.log.gz).
   Empty literals had type `List<dynamic>`. Use typed declarations and
   infer the element type from consistent writes, including text and
   real values. Recheck with `bun test js/tests/array-growth.test.js`.
   All [14 programs](data/2026-12-21/batch197a-native.log.gz) matched
   134 runs. [String and real writes](data/2026-12-21/batch197d-native.log.gz)
   printed the expected values.
3. Recognize `Function` parameter and result types, including signatures
   containing commas. The first implementation passed the callback tests
   but [only 33 programs](data/2026-12-21/batch198-readback.err.gz)
   survived. A parenthesized condition followed by a brace looked like
   a block lambda. Parse the outer parentheses in the control statement.
   The [regression](data/2026-12-21/batch198-condition-red.log.gz)
   now passes with [59 other callback tests](data/2026-12-21/batch198b-unit.log.gz).
   All [546 round trips](data/2026-12-21/batch198b-readback.jsonl.gz)
   preserve meaning and [eight native programs](data/2026-12-21/batch198b-native.log.gz)
   matched 20 runs. Repeat both engines' comparisons in the hosted native
   array job. The [268 focused tests](data/2026-12-21/batch198-sync.log.gz)
   pass and the [parity check](data/2026-12-21/batch198-parity-check.log.gz)
   still lists four gaps.

## Decimal powers, air mass and cycles

Three additions bring each priority language to 1,182 inputs. The
[inventory](data/2026-12-21/batch203-inventory.log.gz) still fails with
633 populated, 549 incomplete and 611 absent tasks. Run
`bun experiments/issue-57-session/priority-probes.mjs - 10656 13592 13030`.
The JavaScript translator passed 17 checks per program, including all
twelve direct translations. The wider checks here cover recursive meaning
in that engine. Native evidence is separate.

- For [Knuth's power tree](../../../examples/rosetta/priority/power-tree.mjs),
  breadth-first discovery visits ancestors from root to leaf, giving
  1, 2, 3, 5, 10, 20, 40, 43 for exponent 43. Multiply little-endian decimal
  digits and restore the sign and fractional places. Compare with a tree
  of complete paths and arbitrary-precision integer exponentiation for
  26 cases, including 3 to power 191 and 1.1 to power 81.
  [Four languages](data/2026-12-21/batch199-native.log.gz),
  [29 further profiles](data/2026-12-21/batch199-readback.jsonl.gz)
  and [Dart execution](data/2026-12-21/batch199-dart.log.gz) passed.
- For air mass, integrate along the ray using Simpson's rule. Check
  against Gaussian quadrature in height with a squared integration
  variable to remove the singularity at the horizon. An [infinite limit](data/2026-12-21/batch200-air.err.gz)
  defeated the independent R integrator. A finite three-million-metre
  path leaves negligible density even at the horizon. Run
  `Rscript --vanilla experiments/issue-57-session/air-mass.R`.
  [All 38 results](data/2026-12-21/batch200a-air.log.gz) agree at five
  decimal places for zenith angles 0 through 90 degrees at both elevations.
- For biorhythms, test only the historical mathematical cycles. Compare
  Gregorian day counts against UTC date differences over ten date pairs,
  including the different leap rules for 1900 and 2000. Both tasks reuse
  the sine series from the great-circle example, whose sources remain
  unchanged. See [four-language results](data/2026-12-21/batch200-native.log.gz),
  [29 more profiles](data/2026-12-21/batch200-readback.jsonl.gz)
  and [native R](data/2026-12-21/batch200-r.log.gz).

## Zig streams and command arguments

Use Zig 0.17.1 from the [release index](data/2026-12-21/zig201-index.json.gz).
To repeat the semantic comparison run
`bun experiments/issue-57-session/priority-readback.mjs zig`. For native
observations run `bun experiments/issue-57-session/priority-native.mjs zig`
with the page numbers in the [argument log](data/2026-12-21/batch202-native.log.gz).

1. [Five input tests failed](data/2026-12-21/batch201-red.log.gz).
   Read a Unicode scalar and a line from one buffer, including a scalar
   split after its first byte, and keep returned data alive in an arena.
   Compare [character boundaries](data/2026-12-21/batch201b-character.log.gz),
   [writes](data/2026-12-21/batch201-streams.log.gz),
   [links and paths](data/2026-12-21/batch201-links.log.gz) and
   [two generated examples](data/2026-12-21/batch201-native-gold.log.gz).
   A list of lines still lost its type and its iteration became a counting
   loop. Preserving `[]const []const u8` raised the result from
   [466](data/2026-12-21/batch201-readback.err.gz) to
   [492](data/2026-12-21/batch201b-readback.err.gz) of 549.
2. [Two argument tests failed](data/2026-12-21/batch202-red.log.gz).
   Keep the process parameter through parsing. Require the exact import,
   signature and a single registration of that parameter before converting
   the read to the shared operation. Check both choices for including the
   program name and reject a substituted argument. The
   [generated example](data/2026-12-21/batch202-native-gold.log.gz),
   [293 tests](data/2026-12-21/batch202-sync.log.gz) and 38 native runs
   across 11 programs passed. Of [504 semantic successes](data/2026-12-21/batch202-readback.jsonl.gz),
   page 11404 still fails compilation because the function returns a slice
   where Zig emitted an integer. Page 9984 needs Unicode iteration.

## Managed binary comparison time

At efee7d5e the [draft checks](data/2026-12-21/checks-50798561158.log.gz)
reported the inventory failure at lines 284–285 and 483. Bun and Rust
passed in the [full run](https://github.com/link-foundation/universal-translator/actions/runs/50798545240).
The [native job](data/2026-12-21/job-156767569142.log.gz) started managed
binaries at line 4034. It completed 65 of 66 target comparisons. Lines
4102–4104 show the last JVM result and exit 124. Compilers continued
to produce results throughout the step. The previous four runs took
210, 210, 176 and 199 seconds. A single shared 300-second limit left
the final CIL comparison vulnerable to variation in compiler startup times.

Run `bun test js/tests/workflow-reliability.test.js` for the
[regression](data/2026-12-21/batch203-red.log.gz) and
[41 passing tests](data/2026-12-21/batch203-workflow.log.gz). Keep the
same limit for each family of three programs across 11 targets. Repeat
`ROSETTA_FILE_IO_TARGET=java ROSETTA_FILE_IO_GROUP=managed bun experiments/issue-57-session/verify-file-input-output.mjs - binaries`
with the final word replaced by `pinned` then `independent`.
The [pinned programs](data/2026-12-21/batch203-pinned.log.gz) and
[independent programs](data/2026-12-21/batch203-independent.log.gz)
together reproduced the [combined Java log](data/2026-12-21/batch203-binaries.log.gz)
in the same order, byte for byte.

## Returned and writable Zig slices

The [inventory at 14c74dab](data/2026-12-21/job-156779943509.log.gz)
reports 633 populated, 611 absent and 549 incomplete at lines 312–313.
Line 511 records exit 1. The hosted [Rust suite](https://github.com/link-foundation/universal-translator/actions/runs/50802493842/job/156786269142) passed.

Run `bun experiments/issue-57-session/priority-native.mjs zig 11404`.
Page 11404 passed semantic read-back even though the
[generated function](data/2026-12-21/batch204-before.log.gz) declared an
integer result and freed its local storage on return. Compiling it
[failed](data/2026-12-21/batch202-native.log.gz) at lines 14 and 24.
Both writers now keep mutable slices in the program arena through the
caller's last use. The [failing test](data/2026-12-21/batch204-red.log.gz)
checks the return type and lifetime. All [four native runs](data/2026-12-21/batch204-native.log.gz)
matched, including recursion.

The [nested loop failure](data/2026-12-21/batch205-red.log.gz) at line 11
came from treating the inner counter as a later use of the outer one.
Respect the inner binding, check bounds and preserve uses in compound
updates. This recovered [ten loops and two controls](data/2026-12-21/batch205-readback.jsonl.gz).
For Unicode iteration, split one stable UTF-8 buffer at scalar boundaries.
The [new operation](data/2026-12-21/batch206-red.log.gz) passed
[36 native cases](data/2026-12-21/batch206-native.log.gz) but exposed a
[missing module](data/2026-12-21/batch206-native-gold.log.gz) when compiling
the reverse-string example in isolation. Copying the module into the
build directory [fixed that case](data/2026-12-21/batch206-native-recheck.log.gz).

A [read-only slice check](data/2026-12-21/batch208-red.log.gz) rejected
writes through a parameter. Follow writes backwards through aliases and
calls until the set of writable parameters stabilizes. The resulting
types allow sorting in place and preserve read-only inputs. Run
`bun test js/tests/{real-numbers,text-operations,lexical-counters}.test.js`
and `bun experiments/issue-57-session/priority-native.mjs zig 889 2337 9408 9712 9753 9920 18610`.
All [seven outputs](data/2026-12-21/batch208-native.log.gz) and
[446 focused checks](data/2026-12-21/batch208-sync.log.gz) passed. The
[550-program sweep](data/2026-12-21/batch208-readback.jsonl.gz) recovered
526 meanings in the JavaScript engine. The other 24 involve growth,
callbacks, radix conversion or names.

## Metallic ratios

Run `bun experiments/issue-57-session/priority-probes.mjs - 12619`.
For each coefficient from zero through nine, compare the first 15 terms
and the first equal successive approximations rounded to 32 decimal places.
Repeat the golden ratio at 256 places. The four programs use decimal
digits. The reference checks the rounded root independently with an
integer inequality. All [17 comparisons](data/2026-12-21/batch207b-native.log.gz)
and [29 additional semantic comparisons](data/2026-12-21/batch207b-readback.jsonl.gz)
passed locally through the JavaScript engine.

In [the first R run](data/2026-12-21/batch207-r.log.gz), lines 2–7 show
the missing value from overflow. The scaled sum flowed through a
temporary before becoming the next term, so a direct assignment test
missed it. Apply the [regression](data/2026-12-21/batch207-red.log.gz)
from f486cf9d to its parent and run
`bun test js/tests/integer-arithmetic.test.js -t 'scaled recurrence'`.
The wider recurrence passed in [R](data/2026-12-21/batch207b-r.log.gz),
[C](data/2026-12-21/batch207b-c.log.gz), [C++](data/2026-12-21/batch207b-cpp.log.gz)
and [Java](data/2026-12-21/batch207b-java.log.gz).
The [inventory](data/2026-12-21/batch208b-inventory.log.gz) has 1,183 inputs
in each priority language. The first local invocation exhausted a
[self-imposed 125 MiB Node heap](data/2026-12-21/batch208-inventory.log.gz).
Bun with `--smol` reported all 1,160 incomplete or absent contracts.

## Zig callbacks, growth and text arrays

At 14c74dab the [draft inventory](data/2026-12-21/checks-50802509296.log.gz)
reported 633 populated, 549 incomplete and 611 absent tasks at lines 312–313
and exited 1 at line 511. The [managed comparisons](data/2026-12-21/job-156786269174.log.gz)
which had exceeded the 300 second budget now complete both sets of 33.
Lines 4008–4079 record 91 seconds for pinned binaries and 92 for independent
binaries. The [full run](https://github.com/link-foundation/universal-translator/actions/runs/50802493842)
passed both native groups, Rust translation and parity, and Bun.

To reproduce the following regressions, apply the test change from the
indicated commit to its parent, then run `bun test js/tests/NAME.test.js`
with the indicated file name. Each case has a Rust counterpart.

- **array-growth** (a634ac3a). [Five examples](data/2026-12-21/batch209-red.log.gz)
  needed storage that survives a call and can grow. Keep the spare capacity of
  owned slices in the Zig program arena and reject growth through a shared
  alias. The [first native comparison](data/2026-12-21/batch209-native.log.gz)
  passed 15 programs. Zig rejected a variable that never changed in the
  sixteenth at line 15.
- **lexical-counters** (60fdc208). The [two sibling functions](data/2026-12-21/batch210-red.log.gz)
  used the same spelling for different variables. Infer writes separately
  for each body and the entry point. All [136 native observations](data/2026-12-21/batch210-native.log.gz)
  then agreed across the 16 growth tasks. **identifiers** (a670877c)
  also covers [case and symbol preservation](data/2026-12-21/batch211-native.log.gz).
- **integer-literals** and **objpak** (6f49df3e). A later character literal
  interfered with recognizing [a preceding text builder](data/2026-12-21/batch212-builder-red.log.gz).
  Recover its exact definition before scanning later helpers.
  `bun experiments/issue-57-session/radix-native.mjs zig` compared
  [210 signed boundary conversions](data/2026-12-21/batch212-boundary.log.gz)
  with BigInt across bases 2 through 36.
- **arrow-functions** (ad070ac0). The [six failures](data/2026-12-21/batch213-red.log.gz)
  included typed pointer parameters, a void callback and composition.
  Distinguish scalar arguments from lifted unary integer functions.
  Validate the runtime, evaluator and captures before reconstructing a
  closure. Check both changed capture indices and a changed runtime.
  The [four tasks](data/2026-12-21/batch213-native.log.gz) and
  [four standalone translations](data/2026-12-21/batch213-native-gold.log.gz)
  ran successfully with Zig.
- **array-growth** (4699a739). The wider [534/550 comparison](data/2026-12-21/batch213-readback.jsonl.gz)
  exposed a regression from correcting the element type of text arrays.
  Lines 11 and 22 of [the small reproducer](data/2026-12-21/batch214-red.log.gz)
  show a lost length operation and a rejected opening bracket. Both readers
  now recognize fixed arrays of UTF-8 slices and parse the allocator's
  complete element type. [All 24 native observations](data/2026-12-21/batch214-native.log.gz)
  agreed across those 16 programs.

Run `bun experiments/issue-57-session/priority-readback.mjs zig` to repeat
the [550 successful JavaScript → Zig → JavaScript comparisons](data/2026-12-21/batch214b-readback.jsonl.gz).
The [611 focused checks](data/2026-12-21/batch214-sync.log.gz) passed.
These measurements do not supply the missing independent sources or
establish native coverage for every program. The full inventory stays red.

## Composites, multi-base primes and Chowla numbers

The [earlier managed timeout](data/2026-12-21/manual-50798545240.log.gz)
appears at lines 161872–161873. Lines 195381–195382 and 195580 separately
record the incomplete inventory. At 64688879 the [draft checks](data/2026-12-21/checks-50810738226.log.gz)
reported 633 populated, 550 incomplete and 610 absent at lines 584–585.
The inventory exited 1 at line 783 and the pipeline named it at line 21201.
In the [manual workflow](https://github.com/link-foundation/universal-translator/actions/runs/50810704995),
[Bun](https://github.com/link-foundation/universal-translator/actions/runs/50810704995/job/156811892121)
passed. The [Rust log](data/2026-12-21/job-156811892208.log.gz) at lines
11159–11170 shows E0277 in `rust/tests/array_growth.rs:61`. The new assertion
printed a tree using Display. The tree implements Debug. Commit f64f5988
corrected the diagnostic. Hosted Rust verification is required again.

Repeat the four-language observations with
`bun experiments/issue-57-session/priority-probes.mjs - 14117 13705 12268`.
Each task passed all 17 checks with the JavaScript engine. The priority
fixtures supply separate Python, Go, Rust and JavaScript programs.

- [Page 14117](data/2026-12-21/batch215b-native.log.gz) checks both sets of ten
  composites. Enumerating prime substrings and solving the divisibility
  condition for their suffixes avoids scanning all integers to the twentieth
  result. Verify every remaining prime factor in the decimal digits.
- [Page 13705](data/2026-12-21/batch216c-native.log.gz) includes ties for
  every width through five. Compare the winners by independent trial division.
  An [initial Rust run](data/2026-12-21/batch216b-native.log.gz) caught
  assignment of a string slice to an owned string at line 113. Reset the
  accumulator with an owned empty string.
- [Page 12268](data/2026-12-21/batch217b-native.log.gz) checks 37 sums,
  prime counts through ten million and perfect numbers through 35 million.
  The [first output comparison](data/2026-12-21/batch217-tests.log.gz)
  caught concatenated values on line 56. Emit separators in all four sources.

## Three array regressions

On those three pages [350 of 357 additional comparisons](data/2026-12-21/batch218-readback.jsonl.gz)
initially agreed. To reproduce the failures apply the test changes of
3a4ede21 and beb27a31 to f64f5988 and run
`bun test js/tests/{integer-arithmetic,array-growth}.test.js`.

- [Line 11](data/2026-12-21/batch219-red.log.gz) shows Bash losing command
  results in indexed assignments. Removing spaces from an inline function
  call joined its name and arguments. Run calls before the assignment,
  preserve the result of the index while computing the value and restore
  both trees on input. [The three native cases](data/2026-12-21/batch220-native.log.gz)
  returned 3, 3 and 7.
- Line 49 shows Objective-C rejecting a C character array constructor.
  Both readers now accept the parameter type and compound literal. Track
  process argument collections by scope so ordinary arrays use C indexing.
  Local GCC lacked cc1obj. [Clang](data/2026-12-21/batch219c-objc.log.gz)
  ran the multi-base program using `OBJC_CC=clang` and
  `OBJC_FLAGS="-I$(gcc -print-file-name=include) -fobjc-runtime=gcc"`.
- Line 90 shows a missing Fortran parameter type. Track character arrays
  through declaration, parameter and indexing. This exposed [truncation](data/2026-12-21/batch219b-fortran.log.gz)
  at column 132. The [focused regression](data/2026-12-21/batch221-red.log.gz)
  measured 392 columns. Break the expression at spaces outside quoted text,
  preserving source origins on continuation lines. [gfortran](data/2026-12-21/batch221-fortran.log.gz)
  passed with Fortran 2018 and warnings as errors. Repeat either native case
  with `bun experiments/issue-57-session/priority-native.mjs TARGET 13705`.

[615 focused checks](data/2026-12-21/batch221-sync.log.gz) passed.
Run `bun experiments/issue-57-session/priority-readback.mjs --pages=14117,13705,12268`.
[354 comparisons agree](data/2026-12-21/batch221-readback.jsonl.gz).
SQL still rejects all three procedural programs. These readbacks alone
cannot establish native behavior or supply independent sources.
The [inventory](data/2026-12-21/batch218-inventory.log.gz) now has 1,186
inputs per priority language, 633 populated contracts, 553 incomplete,
607 absent and none stale.

## Wider checks, prime categories and independent rows

The [failed Rust run](data/2026-12-21/manual-50810704995.log.gz) at
64688879 reports E0277 at lines 12712–12723. A diagnostic in
`rust/tests/array_growth.rs` line 61 used Display on a Node. At
7cabba53 the [hosted Rust run](data/2026-12-21/job-156830800985.log.gz)
passed. Lines 11379–11384 confirm the Objective-C, Fortran and Zig
regressions. The inventory still failed separately.

Each priority shard now runs the generated programs with Lua 5.4, Lua
5.1 and R alongside the twelve existing additional native targets.
The [Lua observations](data/2026-12-21/batch222-lua.log.gz) and
[R observations](data/2026-12-21/batch222-r.log.gz) cover the nineteen
new inputs since the earlier sweeps. Both engines also run JavaScript
reconstructed through fourteen more targets. The report identifies the
engine and the direction so these results cannot be mistaken for native
execution or independent inputs. The [first checks](data/2026-12-21/batch223-red.log.gz)
caught the missing observations. The [five checks](data/2026-12-21/batch223c-green.log.gz)
now include a failing recovered program. Run
`ROSETTA_VERBOSE=1 bun experiments/issue-57-session/priority-probes.mjs - --readback 14117 13705 12268`
to reproduce [93 observations](data/2026-12-21/batch223c-native.log.gz).

Page 14225 factors half the successor of each odd prime after sieving
blocks of 65,536 odd numbers. Earlier prime categories and composite
divisors share one table. Its [independent oracle](data/2026-12-21/batch224-oracle.log.gz)
propagates categories forward to multiples. Run
`node --max-old-space-size=48 experiments/issue-57-session/prime-categories.mjs`.
Only 8,524,807 reaches category eleven in the first million primes.
The [initial mismatch](data/2026-12-21/batch224-tests.log.gz) at line 12
started at the second block because division bound more tightly than
the addition in the first-offset calculation. Compute the distance
before division. The [four-language probe](data/2026-12-21/batch224b-native.log.gz)
and [five additional native executions](data/2026-12-21/batch224b-wide.log.gz)
agree with the oracle.

Page 439 needs two indices and a separate row allocation. The initial
[JavaScript parser error](data/2026-12-21/batch225-red.log.gz) at line 11
and [fixture failure](data/2026-12-21/batch225-page-red.log.gz) at line 11
expose the constructor and second bracket respectively. Run
`bun experiments/issue-57-session/rectangular-tokens.mjs` to see the
[original tokens](data/2026-12-21/batch225-tokens.log.gz). Both engines
match independent zero-filled rows in the four source syntaxes. They
capture the width once and use a row-major offset with the existing
NewArray and Index concepts. Concrete reconstruction keeps the original
source. This subset assumes nonnegative integer dimensions and in-bounds
scalar indices. The example uses positive dimensions so it can write a
cell. Row escapes, replacement, conflicting counters and effectful
coordinates are rejected. [Two counterexamples](data/2026-12-21/batch225b-red.log.gz)
at lines 24 and 35 led to explicit checks for a literal index outside
a literal bound and expressions that repeat the constructed rows.

Run `bun test js/tests/array-growth.test.js js/tests/concrete-syntax.test.js`
and `bun experiments/issue-57-session/priority-probes.mjs - --readback 439`.
The [630 focused tests](data/2026-12-21/batch225c-sync.log.gz),
[fixture checks](data/2026-12-21/batch225c-page.log.gz),
[31 observations](data/2026-12-21/batch225a-native.log.gz) and
[29 additional comparisons](data/2026-12-21/batch225a-readback.jsonl.gz)
passed with the JavaScript engine. The [inventory](data/2026-12-21/batch225-inventory.log.gz)
has 1,188 inputs per priority language, 633 populated, 555 incomplete,
605 absent and none stale. Both new tasks still need independent sources
and observations across the remaining profiles.

## Stateful statistics and generators

On December 21, pages 2257 and 2262 exposed a mismatch at the first
statement of the third function. The original captured an array inside a
closure, while a direct state transition returned an array
([comparison at lines 11–14](data/2026-12-21/batch226-red.log.gz)).
Both readers now use the same [patterns](../../../data/runtime/stateful-closures.json)
to make each stream's state explicit in the recursive program. The
declaration of a stream creates fresh state, each call replaces that
state and the first element is the result. The concrete record keeps the
original tokens. The rule requires a matching factory and direct calls
in bindings. Aliasing, shadowing, escape and argument count mismatches
can invalidate this substitution. The tests check rejection and
interleave streams with distinct windows and large offsets. This still
leaves unrestricted escaping closures open.

The statistical routines also exercise returns of freshly allocated
numeric arrays. Six cases failed at `js/src/formal/array-spellings.js:401`
([before](data/2026-12-21/batch228-red.log.gz)). The writers knew how
to declare a filled buffer, but could not use the same syntax in a
return expression. In Pascal, discarding the local declaration during
readback also lost the real element type of a zero-filled buffer.
Materialize the result inside the original control flow with a fresh
identifier and recover it only for an adjacent, single-use binding.
Retain the Pascal element type and forward owned results in C.
The C implementation still requires one storage element type per module.
[Sixteen return tests](data/2026-12-21/batch229b-green.log.gz) and a
[collision and forwarding test](data/2026-12-21/batch230-array.log.gz)
passed. Compare [five remaining readback failures per task](data/2026-12-21/batch227c-readback.jsonl.gz)
with [58 passing readbacks](data/2026-12-21/batch230-readback.jsonl.gz).
The [native and round-trip probes](data/2026-12-21/batch230-native.log.gz)
passed 62 comparisons. Extra local compilations included C, C++, Ada,
Pascal and Visual Basic. The local ES5 runner was unavailable.

The zero-argument generator on page 10062 initially failed at the arrow
([line 11](data/2026-12-21/batch231-red.log.gz)). The new nullary
patterns check creation and invocation separately. Page 6296 now composes
two such streams, retaining only powers absent from the other stream.
Run `python3 experiments/issue-57-session/generators.py` to recompute
all [16 output lines](data/2026-12-21/batch234-oracle.log.gz) using a finite
sieve and set differences. These independent calculations avoid relying
on two translations of the same algorithm.

On page 10062, `list += String(p)` also lost the conversion during
readback ([line 12](data/2026-12-21/batch232-tests.log.gz)).
Compound assignment expanded after conversion recognition, so reparsing
an interpolated field removed an extra call. In Python the writer could
even emit `str(p)` in JavaScript. The same rule dropped user-defined
functions named String. Run
`bun experiments/issue-57-session/trace-text-conversions.mjs` to compare
the [earlier](data/2026-12-21/batch235-before.log.gz) and
[corrected](data/2026-12-21/batch235-after.log.gz) trees. Both engines now
keep user bindings and treat remaining direct conversions as single
interpolated fields. All [five regressions](data/2026-12-21/batch235-red.log.gz)
[passed](data/2026-12-21/batch235-green.log.gz), along with
[827 focused JS checks](data/2026-12-21/batch235-sync.log.gz) including
those regressions. Reproduce the four cases with
`bun experiments/issue-57-session/priority-probes.mjs - --readback 2257 2262 6296 10062`.
Both the [power streams](data/2026-12-21/batch233-native.log.gz) and
[prime generator](data/2026-12-21/batch235-native.log.gz) passed 31 checks
each in the JavaScript engine, including native executions. Each passed
all 29 additional readback profiles and native Ada, Pascal and Visual Basic.

At 232414da, the [hosted inventory](data/2026-12-21/checks-50820010738.log.gz)
reported 555 incomplete and 605 absent at lines 625–626 and exited 1
at line 824. Its draft workflow was cancelled on the following push.
At 78cf83f5 the [inventory](data/2026-12-21/batch234-inventory.log.gz)
has 1,192 inputs for each of the four languages, 633 populated contracts,
559 incomplete, 601 absent and zero stale. These four additions still
require independent inputs outside the priority languages. Hosted Rust
and the complete per-profile behavior checks remain open.

## Floating-point notation and exact rounding

Page 6131 exposed two places where a radix point became member access.
On 0543d647 with the tests from ad66aba7, run
`bun test js/tests/integer-literals.test.js`. The [failures](data/2026-12-21/batch236-red.log.gz)
at lines 11 and 26 report `.e` and `.f_4p`. The integer reader ran before
the Go hexadecimal mantissa was complete. A malformed fraction passed
at line 41. Reading a dotted exponent unconditionally then consumed
a Rust member name ([token trace](data/2026-12-21/batch237b-red.log.gz),
line 18). The readers now distinguish the languages, including f64
type suffixes without a radix point. [Eight tests passed](data/2026-12-21/batch237b-green.log.gz).

Rounding the mantissa before scaling can change the last bit of a
subnormal. Both readers keep significant bits and track whether any
lower bits are set, then round ties to even at the final exponent.
Run `python3 experiments/issue-57-session/hex-reals.py`. The [two decoders](data/2026-12-21/batch236-oracle.log.gz)
each matched Python on 622 binary64 encodings or overflow results,
including exact midpoints and long tails. The Rust probe compiles just
the decoder. The complete Rust reader requires hosted verification.

The [four programs](../../../examples/rosetta/6131.json) print the same
eight fractions. Run `bun experiments/issue-57-session/priority-probes.mjs - --readback 6131`
for the [31 comparisons](data/2026-12-21/batch237-native.log.gz). The
[29-profile readback](data/2026-12-21/batch237-readback.jsonl.gz)
and [831 focused tests](data/2026-12-21/batch237-sync.log.gz)
passed in the JavaScript engine. The [inventory](data/2026-12-21/batch237-inventory.log.gz)
still exits 1 with 633 populated, 560 incomplete and 600 absent tasks.
The [4,631 parity records](data/2026-12-21/batch237b-check.log.gz)
include four unresolved mappings.

## Closures and multiple results

At 15:17 UTC the [hosted Rust run](data/2026-12-21/job-156852619546.log.gz)
and [Bun run](data/2026-12-21/job-156852619502.log.gz) for 232414da
had passed. Lines 10169–10172 of the latter report 5,392 passes and no
failures. The [inventory](data/2026-12-21/job-156839731307.log.gz)
at lines 276 and 474 failed with 605 absent and 555 incomplete tasks.
The [cancelled draft run](data/2026-12-21/checks-50824425718.err.gz)
did not provide logs for job 156855130527. These results predate the
following reader changes.

The [closure test](data/2026-12-21/batch239-red.log.gz) failed at the
arrow on line 79. The reader recognized individual function calls but
could not retain different captures through an indexed list. Both
readers now share token patterns that preserve source spans and match
repeated bindings. For a list built from a single factory, save each
argument at insertion and run the computation at invocation. Reject
mixed insertions, shadowing and aliases. The [69 checks](data/2026-12-21/batch239-first.log.gz)
include repeated and out-of-order access. Page 7461 invokes ten
distinct closures after the loop. Pages 7434 and 22236 exercise
subroutine calls and unpacking arguments into different operations.

Line 11 of the [multiple results regression](data/2026-12-21/batch241-red.log.gz)
shows the parser expected an array literal where a call occurred.
It now evaluates one call, then reads each result in order from a
fresh private binding. Test arity, escapes and name collisions with
`bun test js/tests/array-growth.test.js`. Native compilation caught
a separate bug. In the [first comparison](data/2026-12-21/batch241b-native.log.gz)
Go reported a slice returned as an integer on line 3. Rust also
rejected the scalar signature. Both readers must use the existing
`array` type for integer lists. The [regression](data/2026-12-21/batch241c-typed.log.gz)
also covers three values.

Run `bun experiments/issue-57-session/priority-probes.mjs - --readback 7461 7434 22236 7921`.
The [closure](data/2026-12-21/batch239b-native.log.gz),
[call](data/2026-12-21/batch240b-native.log.gz) and
[multiple-result](data/2026-12-21/batch241c-native.log.gz)
runs passed 31 comparisons per task. The [closure](data/2026-12-21/batch239b-readback.jsonl.gz),
[call](data/2026-12-21/batch240b-readback.jsonl.gz) and
[return](data/2026-12-21/batch241b-readback.jsonl.gz) readbacks cover
29 profiles each. These JavaScript checks, [834 focused tests](data/2026-12-21/batch242b-sync.log.gz)
and [95 assignment tests](data/2026-12-21/batch242-assign.log.gz)
leave hosted Rust validation open. The [inventory](data/2026-12-21/batch241c-inventory.log.gz)
counts 1,197 inputs per priority language, 633 populated tasks, 564
partial and 596 absent. The [4,635 parity records](data/2026-12-21/batch242b-check.log.gz)
still have four gaps.

## Variadic calls and named arguments

The Python star parameter, Go spread and JavaScript rest token all failed in
[the original program](data/2026-12-21/batch243b-native.log.gz) on lines 1, 3
and 5. The [small reproducer](data/2026-12-21/batch243-red.log.gz) stops on
line 11 at the name parser. The reader had no way to distinguish one
sequence from a list of scalar arguments. Both readers now pack a homogeneous
list or pass a single spread directly. They check that the binding is read
only and cannot escape. Inferring an integer list unconditionally produced
[a Go type mismatch](data/2026-12-21/batch244-text.log.gz). Inferring the
element type corrected text and real inputs but [still admitted
booleans](data/2026-12-21/batch244-infer.log.gz). The [focused tests](data/2026-12-21/batch245-green.log.gz)
require rejection of that case along with mutations, mixed types and aliases.

For [Python keyword arguments](data/2026-12-21/batch246-red.log.gz), line 11
shows a NamedArgument reaching the JavaScript emitter. Previously only a
default value triggered argument binding. Both readers now bind literal
keywords in signature order and decline reorderings with observable
effects. The [156 tests](data/2026-12-21/batch246-green.log.gz) include
calls with and without defaults. For [object arguments](data/2026-12-21/batch247b-native.log.gz),
lines 1, 3 and 5 show each parser missing a different declaration. The
first implementation compared the separator with an array, so it stopped
at the first field. The [second failure](data/2026-12-21/batch248-green.log.gz)
and [passing cases](data/2026-12-21/batch250-green.log.gz) distinguish explicit
zero, omitted fields, missing required values, shadowing and escapes. Shared
token patterns describe JavaScript destructuring and adjacent Go and Rust
integer struct declarations. Only direct calls with integer literals for field
values are flattened. Go supplies zero and Rust requires every field.

Run `bun experiments/issue-57-session/priority-probes.mjs - --readback 1219 2301`.
The JavaScript engine passed 31 checks each for [variadic calls](data/2026-12-21/batch245-native.log.gz)
and [named arguments](data/2026-12-21/batch249-native.log.gz). Both [1219](data/2026-12-21/batch245-readback.jsonl.gz)
and [2301](data/2026-12-21/batch249-readback.jsonl.gz) passed 29 additional
semantic readbacks. The [840 focused tests](data/2026-12-21/batch250-sync.log.gz)
and [4,638 parity records](data/2026-12-21/batch250-check.log.gz) leave
four mapping gaps. Hosted Rust verification remains open.

The [8bf55c73 inventory](data/2026-12-21/job-156869389829.log.gz) at lines
284 and 482 and the [ab495013 inventory](data/2026-12-21/job-156882349934.log.gz)
at lines 289 and 487 both failed. GitHub returned a [missing job log](data/2026-12-21/checks-50828523074.err.gz)
for the cancelled draft run. The [new local inventory](data/2026-12-21/batch250-inventory.log.gz)
counts 1,199 inputs per priority language, 633 populated tasks, 566 partial
and 594 absent. The native and ontology checks are separate requirements.
