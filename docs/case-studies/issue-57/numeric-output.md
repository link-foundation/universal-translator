# Numeric output and December 18 follow-up

[Previous section](README.md)

### Sum of squares across text and binary targets

Both readers rejected an ECMAScript 5 array fill when another function used the same spelling as the writer's temporary counter. The writer now reserves counter names across functions before emitting them, including camel-case spellings of calls. Both Scala readers also treated `vector(offset)` as a call when the array type came from a parameter. They now resolve indexing against the visible binding, so a separate function with the same name still receives normal calls. [Before and after logs](data/2026-12-07-continuation/sum-of-squares-array-read-back.log.gz)

The contract applies the same five vectors to 29 native textual targets. Each engine compiles or interprets its generated programs, reads the independent programs back, and checks their output and recursive ontology. Native WebAssembly and JVM binary references also pass in both engines. Both engines also passed all 71 controlled profiles in both directions. The independent surface programs use a reverse traversal. Using one-word sample names preserves their bindings across controlled-language and JavaScript read-back. The inventory still lists 23 missing textual targets for this task. [Native matrix](data/2026-12-07-continuation/sum-of-squares-native.log.gz) · [Controlled matrix](data/2026-12-07-continuation/sum-of-squares-controlled.log.gz) · [Fixture instructions](../../../examples/rosetta/README.md#sum-of-squares)

The hosted checks on `ba288030` rejected the stale parity fingerprint for `machine-native-io.js` in Rust at log lines 721–734 and in two Bun tests. The JVM and .NET job also spent its 420-second install budget unpacking unrelated packages and stopped at `r-base-core` at lines 662–668. The regenerated inventory passes locally. The JVM and .NET job now uses a Scala and Groovy archive mode and skips the system packages. The rerun on `a937813f` reached 3,080 passing Bun tests and identified two workflow assertions that still expected the old archive step name and unindented fetches. The repaired assertions check all five fetches and exercise the two-archive mode with stubs. [Archived failure excerpts](data/2026-12-07-continuation/48088259236-translation-checks.log.gz) · [Bun failure and local regression](data/2026-12-07-continuation/native-archives-ci.log.gz) · [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/48091474253/job/147572894925)

### D binary64 operands and decimal output

GDC printed the D Sum of squares mixed vector as `17.8281` because `writeln`
uses a shorter default format. The portable formatter searches for the shortest
decimal that round-trips to the same binary64 value and uses the existing
notation boundaries. It preserves negative zero, infinities and NaN. Both
readers recognize the exact formatter as part of output and keep the original
numbers in the recursive program.

With the formatter alone, the D program still printed `0.3` for `0.1 + 0.2`.
The D specification allows extra precision during constant evaluation. The
GDC reproduction gives `0.29999999999999999` with decimal literals and with
explicit double casts. It gives `0.30000000000000004` when each operand goes
through a non-inlined double function. A nested addition and subtraction also
needs the intermediate rounded to double. Both emitters use this boundary for
real literals and nested real operands, and both readers remove it only after
matching its definition. [D floating-point specification](https://dlang.org/spec/float.html#fp_const_folding) · [Native reproduction and tests](data/2026-12-07-continuation/d-binary64.log.gz)

The independently written D traversal passed all five Sum of squares vectors
against both translators and GDC. The contract now has 101 textual references
and both binary formats. [Native D and binary verification](data/2026-12-07-continuation/sum-of-squares-d.log.gz)

### R shortest decimal output

The native R `cat` call rounded the mixed Sum of squares vector to `17.82812`.
`cat` formats numeric arguments using R's display settings. Both writers now
pass real output to a base R routine that finds the shortest round-tripping
decimal. It preserves negative zero, infinities and NaN. Both readers recover
the original values from the exact formatter definition. Tests cover a
formatter name collision and mixed text, real and integer output.
[R cat reference](https://stat.ethz.ch/R-manual/R-devel/library/base/html/cat.html) · [R sprintf reference](https://stat.ethz.ch/R-manual/R-devel/library/base/html/sprintf.html)

R matched JavaScript on 866 seeded and boundary binary64 samples. Its reverse
traversal passed all five task vectors through both engines, including native
execution and recursive read-back. The task has 102 textual references and
both binary formats. [R regressions and native probes](data/2026-12-07-continuation/sum-of-squares-r.log.gz)

### C and Objective-C shortest decimal output

Both writers used `printf` with `%g`, whose default precision rounded the
Sum of squares mixed-vector result from `17.828125` to `17.8281`. Both
use a formatter that finds a shortest round-tripping decimal under the
standard C startup locale and rounding mode. Its result has an inline
buffer in a returned structure. Each argument has separate storage when
one output statement or text interpolation formats multiple real values.
Both readers match the formatter definition and then recover the real
expressions inside the output or interpolation. Previously generated
source using `%g` remains readable.

The focused regressions cover multiline source, a stored interpolation,
and a call with two different real results. Native C and Objective-C also
match JavaScript on 32,000 fixed and seeded binary64 samples per target.
The Sum of squares contract still needs typed array parameters in both
targets. [Before and after logs](data/2026-12-07-continuation/c-binary64-output.log.gz)

```sh
bun test js/tests/real-printing.test.js js/tests/real-numbers.test.js
cargo test --locked --test real_numbers c_family_binary64_output_uses_independent_text_results
bun examples/printing/verify-reals.mjs --require-all c objc
node --max-old-space-size=96 experiments/issue-23-real-printing-stress.mjs 32000 c objc
```

### OpenGML zero-length arrays

Both forms of `array_create(0, ...)` throw on the pinned OpenGML build. The
empty array literal allocates valid array data, so it reports a length of zero
and grows on an indexed write. The headless installer now applies that same
allocation in the zero-length constructor path and verifies both overloads,
indexed growth, and the existing nonzero fills. The generated Sum of squares
program completes with the patch. Its mixed vector still prints `17.82`
because OpenGML's default real-to-string conversion truncates to two decimal
places. [Upstream reproduction and repair](https://github.com/maiple/opengml/issues/21) · [Native outputs](data/2026-12-07-continuation/opengml-empty-array.log.gz)

### Visual Basic .NET array parameters

Both readers rejected `Function SumSquares(values As Double()) As Double`
at the opening parenthesis after `Double`. They now preserve the element
type when the parentheses follow either the parameter name or its type.
They resolve `values(index)` using the array binding in scope and retain
the type of a `Double` declaration with a whole-number initializer.

The independent Visual Basic program uses `ByVal vector() As Double` and
traverses the vector in reverse. An upper bound of `-1` allocates an empty
array. The .NET runtime matched all five vectors for the independent source
and both emitters. Both readers also recovered the recursive ontology.
[Before and after logs](data/2026-12-07-continuation/sum-of-squares-vb.log.gz)

See [Typed array parameters](array-parameters.md) for the Ada, Free Pascal,
Zig, GNU Octave and Perl changes and their native Sum of squares verification.

### December 18 question keys and hosted checks

The [question key audit](self-translation.md#december-18-question-and-answer-keys)
includes the generated Rust runtime comparison. In the
[partial log for run 50197177998](data/2026-12-18/ci-50197177998.partial.log.gz)
at 93848814, lines 504–520 show the inventory failure with 1,603 absent
contracts. Lines 12534–12538 show 3,511 passing Bun tests and two skips.
The next push canceled the workflow. GitHub could not return a log for
job 154818026497.

### December 18 positional arithmetic

The [three contracts](../../../examples/rosetta/README.md#positional-arithmetic)
passed the [focused checks](data/2026-12-18/positions.log.gz) for all 146
outputs. Run `bun experiments/issue-57-session/audit-contracts.mjs - 12740 14144 21575`
for all 123 textual profiles and both binary recoveries with JavaScript.
The native probes covered JavaScript, Python, C, Ruby, WebAssembly and
SQLite plus both binary formats. Inventory still fails with 195 fixture
sets and 1,598 absent contracts.

### December 18 Kotlin grammar and canceled checks

The [Kotlin replay](bulk-grammar-conversion.md#kotlin-statements-nested-comments-and-interpolation)
and PSI comparison cover all 195 fixtures. GitHub canceled two draft
runs when subsequent commits arrived. The partial logs for
[52fef280](data/2026-12-18/ci-50199820471.partial.log.gz) and
[df1386bd](data/2026-12-18/ci-50200128978.partial.log.gz) exclude
unavailable job logs 154818055347 and 154823992450 respectively.
The latter inventory failed with 1,601 absent contracts at lines 239–255.

### December 18 puzzles and catalog replay

The [five puzzles](../../../examples/rosetta/integer-search/README.md#puzzle-searches)
passed [JavaScript verification](data/2026-12-18/puzzles.log.gz) for
123 textual profiles, binary recoveries and native probes of JavaScript,
Python, C, Ruby, WebAssembly and SQLite. Reproduce the profile checks with
`bun experiments/issue-57-session/audit-contracts.mjs - 1122 10602 11125 12120 13964`.
The [inventory](data/2026-12-18/puzzles-inventory.log.gz) now has 203
populated fixture sets and 1,590 absent contracts.

The [complete import](data/2026-12-18/catalog.json.gz) verified all 47
digest-pinned sources in one run. The [two-page replay](data/2026-12-18/greeting-pyramid.jsonl.gz)
retained exact bytes and JavaScript meaning for 40 of 41 profiles on
page 19 and 38 on page 1122. NASM failed on section attributes and a
context-local macro. The pyramid also failed on SQLite and Rocq syntax.

The [Bash run](data/2026-12-18/ci-50209156104.log.gz) repeated the Markdown
warning at line 909 and the inventory failure at line 231. The
[whitespace run](data/2026-12-18/ci-50209553582.log.gz) reported the
inventory at line 230 before cancellation. The [Scala run](data/2026-12-18/ci-50213476845.log.gz)
passed 3,532 Bun tests with two skips at lines 12701–12704. Only inventory failed at line 508,
propagating to pipeline status at line 13013.

## NASM names and scaled addresses

NASM 2.16.01 accepted both a context-local definition and an ELF stack
section. The generated parser rejected both at the pinned revision. See
[the upstream reproducer](https://github.com/naclsn/tree-sitter-nasm/issues/7)
and [parser output](data/2026-12-18/nasm-upstream.log.gz). The importer
now extends the name fields independently so subtraction still works.
Horizontal extras leave newlines available as instruction boundaries.

[Five programs](data/2026-12-18/nasm-addresses.jsonl.gz) exposed another
problem. The outer precedence on binary expressions hid the distinct
precedences inside `rax + rcx * 8`. Keeping the inner levels restored the
grouping. Page 780 still spent 1,993,668 steps on register alternatives
and exhausted the four million step budget. Sharing prefixes inside the
register token reduced that cost to 137,104 steps. Compare the traces
[before](data/2026-12-18/nasm-trace-before.jsonl.gz) and
[after](data/2026-12-18/nasm-trace.jsonl.gz).

Run `bun test js/tests/grammar-catalog.test.js -t NASM` and
`node experiments/issue-57-session/nasm-syntax.mjs`.
The [22 syntax cases](data/2026-12-18/nasm-scanner.jsonl.gz) agreed with
[the assembler](data/2026-12-18/nasm-syntax.jsonl.gz). The
[203 successful readings](data/2026-12-18/nasm-replay.jsonl.gz) preserve
251,745 fragments. These checks cover source reading and assembly.
They do not establish native output equivalence for all tasks.

At 18e4d232 the [CI log](data/2026-12-18/ci-50214622285.log.gz) records
1,590 missing contracts at line 498 and identifies the inventory as the
only failing dependency at line 13017.

## SQL recursive queries

Page 1122 stopped at the first VALUES row. The pinned grammar required
SELECT, then accepted WHERE only inside FROM. SQLite accepted the three
queries that Tree-sitter 0.3.13 rejected. See the [upstream report](https://github.com/DerekStride/tree-sitter-sql/issues/438)
and [parser comparison](data/2026-12-18/sql-upstream.log.gz).
Allowing nonempty VALUES rows left [32 failures](data/2026-12-18/sql-values.jsonl.gz).
Three used WHERE without FROM, eight began with SQLite shell commands
and 21 exhausted the 200,000 memo cells.

The importer recognizes leading .print, .output stderr and .separator
lines separately from SQL. A comma in a projection is a single token.
Previously each comma triggered comparisons with every token rule,
including hundreds of keyword patterns. The parser can also commit to
a simple column, addition, table reference or equality filter at a
confirmed boundary. Other expressions retain the general alternatives.
Page 13343 now reads 22,911 characters within the same four million
steps. Compare [the earlier trace](data/2026-12-18/sql-trace-before.jsonl.gz)
with [the final trace](data/2026-12-18/sql-trace.jsonl.gz).

Run `bun test js/tests/grammar-catalog.test.js -t SQL` and
`node experiments/issue-57-session/trace-sql.mjs <grammar.json> 13343`.
Both tests passed, including malformed rows and command boundaries.
The [full replay](data/2026-12-18/sql-replay.jsonl.gz) preserved 454,134
fragments across all 203 programs and passed the JavaScript meaning checks.
[Eleven SQLite probes](data/2026-12-18/sql-native.log.gz) covered the
eight shell programs and pages 563, 1122 and 13343.
[Dollar quoting](data/2026-12-18/sql-dollars.jsonl.gz) still matches its fixtures.
At 69b95376 the [CI log](data/2026-12-18/ci-50215928078.log.gz) shows
1,590 missing tasks at line 230 and only that dependency failing at line 13018.
