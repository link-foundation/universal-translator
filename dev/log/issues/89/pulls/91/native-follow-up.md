# Native conformance and SQLite inputs

## Native conformance on f3bcb3937

[Run 52233868170](https://github.com/link-foundation/universal-translator/actions/runs/52233868170)
completed all 64 shards. The logs recorded 2,280 missing Swift 1 executions
(one reference and two translations per populated task) and 76 other
failures. The table groups those 76 observations by cause. Job numbers and
line numbers refer to the downloaded individual job logs. Native results in
this table are local reproductions. The hosted Rust build is needed to verify
the paired changes since a local build exceeded the container memory limit.

| Job and lines | Pages | Cause and verification |
| --- | --- | --- |
| 161545406883, 2359–2416 and 161545407244, 2255 | 20284, 9741 | A later write invalidated a borrowed string. The Blood and Kova writers copy live values. The independent examples and the generated rhythm passed native execution. |
| 161545406899, 2349–2374 and 161545407474, 2262–2304 | 889, 13091 | Empty and filled Crystal arrays disagreed on integer width. Typed seeds and checked conversions preserve integer writes. Both examples ran natively. The paired readers reject truncating conversions after type inference. |
| 161545407262, 2212 and 161545407281, 2238 | 401, 9740 | Crystal suppressed the final newline and borrowed string appends needed independent types. Native output includes the empty final line. |
| 161545407065, 2363–2373 and 161545407247, 2249–2259 | 8192, 18182 | A numeric-only check excluded read-only text arrays. Stored Blood and Kova elements need copies. Kova also requires ownership of decoded scalars when adding them to a list. All five targets ran the three file-based cases on page 18182. |
| 161545407065, 2393 and 2573 | 20632 | A 901-element Agda list exceeded the nesting bound. The writer joins balanced chunks. JavaScript readback and native Agda type checking passed with the depth limit intact. |
| 161545407075, 2274–2292 | 18610 | The independent Zig reference lost slice mutability across aliases. Four other writers rejected successive updates to one exclusive array. Blood, Kova, Rattle and Elixir produced all 619 bytes. A local Zig run exceeded the memory limit. |
| 161545407281, 2260–2268 and 161545407367, 2242–2254 | 10176, 3157 | The reference programs need explicit integer sizes for Crystal array lengths and for arithmetic inside Blood and Kova interpolation. Native runs passed. |
| 161545407342, 2257 | 8892 | The Fortran argument analysis missed arrays constructed inside predicates. The strict native run printed all seven rows. |
| 161545407107, 2280–2286 and 161545407399, 2265 | 12093, 12904, 8696 | Rocq repeatedly matched unchanged locals, exceeding 120 seconds. Tracking only written locals gave the expected 1, 514 and 6 rows in under five seconds per compilation locally. |
| 161545407374, 2264–2317, 161545407383, 2251 and 161545407072, 2243 | 10882, 11920, 832, 1541 | Kova helper names conflicted with a function and an entry point. Separate text fixtures lacked the UTF-8 import. The corrected programs ran natively. The readers still recognize the old helper bodies. |
| 161545407176, 2230–2232 | 250 | An empty recursive SQL return generated a redundant append that disappeared during readback. Retaining the continuation without that append restored the round trip and native output. |
| 161545407524, 2219–2252 | 469 | Crystal decimal accumulation overflowed at 32 bits. With a 64-bit seed both Crystal programs and the Kova reference passed all eight inputs, including 9007199254740991. |
| 161545407345, 2248–2254 | 1200 | GNAT warned that a sign test was always true. Preserve the tested value through the existing identity operation with a literal on either side. GNAT 13.3 passed with `-gnat2022 -gnatwa -gnatwe`. |
| 161545407399, 2235 and 161545407113, 2235 | 780, 1173 | Blood could not infer an empty real vector or an integer list from traversal alone. Explicit vector types passed the decimal and integer output contracts. |

Reproduce the reference inputs with
`bun --smol experiments/issue-89/rosetta-inputs.mjs --write` and compare
the checksums. Run `bun --smol test js/tests/rosetta-priority-inputs.test.js js/tests/blood-kova-runtime.test.js js/tests/scalar-extensions.test.js js/tests/array-growth.test.js js/tests/ada-arithmetic.test.js js/tests/agda-actions.test.js js/tests/sqlite-recursive-text.test.js js/tests/rosetta-profile-readbacks.test.js`.
For the loop-state cases use
`bun experiments/issue-57-session/build-integer-search.mjs --check 12093 12904 8696`
with WABT and a JDK on the path. The mandatory inventory and parity gates
remain active. These repairs address failures on populated tasks and do
not supply the 1,033 missing or partial contracts.

### Generated programs and the Crystal lexicon on 1c636738c

The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52252385522/job/161587441110)
stopped before compilation at lines 829–835. Six Ada examples needed
regeneration after the numeric comparison change. The [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/52252385522/job/161587441150)
also caught a changed byte read at line 3519. The guard used to prevent
constant folding wrapped a value supplied by the input stream. Both writers
now keep that read at its assignment. The regression checks for two
independent reads, one before the loop and one inside it.

The [grammar run](https://github.com/link-foundation/universal-translator/actions/runs/52252385414)
failed on `[3_i64, 7_i64]` at line 593. The Crystal lexicon now composes a
decimal token with optional digit separators and a contiguous width suffix.
The shared integer production stays unchanged for other languages. The
grammar tests reconstruct the source and reject separated, doubled and
malformed suffixes.

Both `bun --smol examples/programs/write-translations.mjs --check` and
`bun --smol examples/programs/fragments/write-fragments.mjs --check` passed.
The two grammar suites passed all 14 Node tests. The following command
passed 113 Bun tests including the three earlier failures.

```sh
bun --smol test js/tests/ada-arithmetic.test.js js/tests/evaluation-order.test.js \
  js/tests/grammar.test.js js/tests/grammar-compositions.test.js
```

### Terminated loop output and Cargo inputs on b3bb26643

The [Rust packaging job](https://github.com/link-foundation/universal-translator/actions/runs/52253899774/job/161592676304)
passed Clippy and stopped at lines 14588–14590. The Ada test included page
1200, but the Cargo package omitted it. With the additional SQLite regression,
`bun experiments/issue-57-session/check-cargo-fixtures.mjs` reported two
missing inputs. After both manifest entries were added it found all 380.

Page 1180 writes the current counter, breaks before the last separator
and terminates one line after leaving the loop. Run
`UT_SQL_TRACE=1 bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 1180`.
The previous flow planner refused the first unterminated print. SQLite emits a
line per result row, so yielding each fragment would insert extra newlines.
The two lowerers instead introduce a fresh text binding, append each fragment
at its original control point and project one result. The closed flow must
prove termination and stay within the text and transition budgets. Earlier
line endings and a missing final newline fall outside this transformation.

The JavaScript engine passed native SQLite execution and JavaScript readback
from JavaScript and Rust inputs. A separate controlled recipe passed
`bun experiments/issue-89/priority-inputs.mjs sql 1180` with JavaScript
and an earlier hosted Rust reader. The 105 focused Bun tests include the
counter-name collision, literal percent sign, rejection cases and the
independent SQLite programs. Run `cargo test -j 1 --test sqlite_recursive_text`
for the paired implementation. `bun experiments/issue-89/priority-page.mjs 1180`
reports the page populated. That check examines the selected source and binary
inputs and leaves full inventory, native execution and semantic parity to the
separate mandatory checks.

### GameMaker separators on page 1180

Run `bun --smol experiments/issue-89/priority-page.mjs --readback 1180`.
With the independent SQLite input in place, all inputs were present but
GameMaker rejected the comma and space with
`GameMaker Language writes whole lines only (show_debug_message)`.
The generated file writer already uses `string(value)` for integer output.
Both emitters now send literal separators through the same writer when it is
present. The independent GameMaker recipe uses that stream as well.

All 131 generated and independent text profiles passed the JavaScript
readback check for page 1180. The six focused GameMaker and OpenGML tests in
`js/tests/ontology.test.js` passed. The paired Rust regression is in
`rust/tests/ontology.rs`. Native OpenGML execution is checked separately.

### Van Eck sequence on page 12412

Run `UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs 12412`.
The independent SQLite input used to exceed the vector budget at statement
8. Both translators also rejected the JavaScript and Rust programs. Each
call restarted the same sequence and carried a fresh vector through all
the preceding iterations.

The translator now proves the original array bounds separately at each
requested length. It then shares a table and resumes at each increasing
checkpoint. An access to index three on the second term must still fail,
even when a later request allocates a thousand entries. The independent
recipe enforces the current length on each subscript. Neither path changes
the row or vector budgets. The paired tests in `sqlite_array_inputs` and
`sqlite-array-inputs.test.js` also reject length-dependent updates. The
recipe tests cover nonconsecutive checkpoints and invalid reads and writes.

Run `bun --smol experiments/issue-89/priority-page.mjs --readback 12412`
to check all 131 generated and independent text profiles in JavaScript.
That check passed, as did 122 focused tests in 15 files. Running
`bun --smol experiments/issue-89/sql-recipes.mjs` verified 157 pinned
observations across 141 scripts in JavaScript and native SQLite. The
Rust source writer and the other native profiles require separate checks.

### Print a whole file on page 5191

Pipe `jq -r .source examples/rosetta/5191.json` into
`node bin/universal-translator.js translate javascript sql - --all-or-nothing`.
The SQL planner previously accepted a copy to another file but rejected
printing the same binding with a file I/O diagnostic. Returning a normal
SQLite shell text cell would also truncate the input at an embedded NUL.

Both engines now materialize the file in a non-null column and use the
existing byte-counted `ut_emit` operation. An update consumes the function
result so the shell does not print an extra row. The independent recipe
checks that the output refers to the file binding. Empty files, CRLF,
trailing newlines, combining characters and a NUL before a Greek letter
are covered by the three native runs. The readback check passed in all
131 text profiles. The SQLite actions and direct recipe tests passed 80
checks after the final refactor. Run `cargo test -j 1 --test sql_values`
for the Rust checks and `bun --smol experiments/issue-89/sql-survey.mjs 5191`
for the native SQLite and JavaScript observations.

## Printing file lines in reverse on page 13766

Pipe the source from `jq -r .source examples/rosetta/13766.json` to
`node bin/universal-translator.js translate javascript sql - --all-or-nothing`.
The earlier file planner rejected the descending traversal. It only
recognized a forward loop. Both engines now check the length initializer,
positive counter guard, unit decrement and matching subscript before
emitting the recursive query. The independent Python recipe requires the
same complete traversal using a negative step.

The query splits a blob after CRLF normalization, so an embedded NUL cannot
hide later lines. Its final aggregate distinguishes an empty file from a
file containing one LF. `bun --smol experiments/issue-89/sql-recipes.mjs`
passed 164 pinned observations on JavaScript and SQLite across 143 scripts,
plus a native check combining an embedded NUL, CRLF, a blank line, an
emoji and a bare final CR. `bun --smol experiments/issue-89/priority-page.mjs
--readback 13766` checked 131 text profiles. The SQLite actions, direct
recipe and priority input suites passed 148 tests. The Rust counterpart
runs under `cargo test -j 1 --test sql_values`. Both suites reject a
changed sort order, skipped rows or an unrelated subscript.

## SQLite definitions and the pinned Python mirror on 903a80fb9

The [Bun run](https://github.com/link-foundation/universal-translator/actions/runs/52261025265/job/161616044244)
at line 5301 reported two undefined node kinds in the SQLite planner.
`bun --smol test js/tests/definitions.test.js` reproduced both omissions.
The two plans now inherit their path and file binding from the same node.
Only reverse traversal carries the line counter. The definitions, ontology
and SQLite action suites passed 230 tests. Both engines check the inherited
field sorts.

The [Rust comparison](https://github.com/link-foundation/universal-translator/actions/runs/52261025265/job/161616044239)
at line 14755 stopped after pages 1341 and 2331 when the mirror returned
HTTP 503 for page 781. The first such response was fatal. The mirror test in
`js/tests/rosetta-originals.test.js` reproduces the outage on loopback.
It verifies the successful bytes after retry and rejects a subsequent 404
without retrying it. The downloader retains the 4 KiB limit and checks
each pinned source digest before translation. All six tests passed under
Bun and Node. Running `bun --smol experiments/issue-89/original-mirror.mjs
--current --python "$UT_RUST_CLI"` with a previously built Rust CLI also
verified all three published Python programs against the live mirror.

### Preserving single-field text conversions

Page 12206 assigns the result of a one-field template to a text variable.
Bash read the quoted substitution as an integer and Rocq unwrapped the
bare `show` used by the print adapter. Both lost the conversion on readback.
The Bash emitter now joins an adjacent empty literal to the same word.
Rocq appends the displayed value to an empty string. Both readers recover
the field and its source expression. The paired scalar interpolation tests
exercise this case. Native Bash and Rocq produced the expected calendar
output, and `bun --smol experiments/issue-89/priority-page.mjs --readback
12206` passed the JavaScript checks across 131 text profiles.

### Array offsets and the SQLite plan budget

For Vogel's approximation method (9712), the input planner rejected
`Math.floor(cell / cols)` because the divisor was a local array length.
Subtracting the divisor-signed remainder works for local integer divisors
of either sign. The simulator still rejects zero and overflow on any row.
The next rejection was a plan with 102 transitions and 43 columns, above
4,096 cells. Looking up each immutable input offset directly removes one
column and one transition per input, reducing this plan to 99 by 40.

Run `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 9712` to
check the generated SQLite and its JavaScript readback. Both JavaScript
and Rust source inputs passed. The paired SQLite array tests also check
negative dividends, negative divisors and a second call with a zero
divisor. The Cargo fixture audit includes the allocation example.

### Guarded reads and Unicode slices in SQLite

Run `UT_SQL_TRACE=1 bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 1952 6124 10065`.
The closed-call planner rejected these three programs before emitting SQL.
The Huffman table reads a growing text buffer. The planner now keeps a
zero-filled rank vector for each such buffer and verifies its bounds on
every executed transition. The selector must test the negative sentinel
before indexing the weights. Lowering the logical condition as branches
preserves that order. Naming computed allocation lengths also handles
the empty input without allocating an extra element.

The block-comment scanner must test the end delimiter again whenever its
cursor moves. The comparison now lives inside the loop, after the bounds
test. Reversing words needs the updated length after each slice append.
The generated loop snapshots the end and counts only nonempty ranks.
The JavaScript engine passed SQLite execution and JavaScript readback for
both JavaScript and Rust sources. The paired tests in `sqlite-text-inputs`
and `sqlite_text_inputs` also remove the guard, append multiple scalars and
change the initial text. These variants must fail closed.

The independent SQL writer shares compact scalar lookup tables and keeps
slice views until the selected return. Run
`bun --smol experiments/issue-89/sql-recipes.mjs` to check 159 reviewed
scripts, 180 pinned runs and the remaining acceptance boundary. New inputs
1952, 2469, 6124, 9524, 10065, 10223, 10409, 10522, 13055, 14321 and 21712
passed native SQLite and both readers using the earlier hosted Rust CLI.
The JavaScript engine checked generated and independent readback across
131 text profiles for each. These measurements do not establish full native
conformance or validate the new Rust lowerer.

### Predicates over an input stream

The nested SQLite query previously required a new read for its parameter.
A word filter already owns the line that it will print if the test succeeds.
Another read skips records, and an uncorrelated subquery can reuse the first
result. Both writers now bind the predicate to the current stream column and
both readers validate the binding and the unconditional read at the back edge.
The SQLite extension slices by scalar position, including supplementary
characters. An embedded empty line ends the filter before any following words.

Run `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 13289 13291 13296 13339 13394 13399 13412`.
Both JavaScript and Rust sources translated by the JavaScript engine passed
native SQLite and JavaScript execution. The independent scripts use reverse
traversals, early returns, fixed table indices and positive literal divisors.
The SQL recipe check passed 201 runs for 166 scripts. All seven new pages
passed the 131 text profiles with `priority-page.mjs --readback`. The
negative tests in `sqlite-flow`, `sqlite_text_inputs` and
`rosetta-priority-inputs` cover mismatched columns, extra reads, changed
steps and invalid indices. Hosted checks are needed for the new Rust code.

### Character input and output boundaries

SQLite rejected character input before it could plan a loop. Reading a line
instead would discard terminators and merge adjacent scalars. Both translators
now distinguish a single UTF-8 scalar from a line and retain the newline flag
on each output. The extension reads up to four bytes, rejects malformed input
and returns an empty string at EOF. Its output uses the byte count so that
a zero byte survives.

Run `bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 12142 9350 955`.
The JavaScript engine passed native SQLite and JavaScript readback for
JavaScript and Rust sources. The 169 independent scripts passed 213 pinned
runs. The three new scripts include word counting at EOF, raw copies and a
line per scalar. The four focused suites passed 181 tests and Cargo included
all 396 referenced fixtures. The first check across 131 text profiles also
exposed three Rattle input failures and a GameMaker output failure.

Rattle lacked a runtime definition for the character operation. It uses the
Rust dialect but supplies its own library. The new helper reads exactly one
UTF-8 sequence through its buffered stdin lock and checks the sequence before
returning it. The ten affected independent inputs have new source digests.
GameMaker already writes literal separators through a file handle between
integers. It now accepts a text variable on that stream without adding a
line ending. Unchecked calls and unbounded literal loops retain their guards.

The three pages passed the generated and independent readbacks on all
131 text profiles. The focused ontology and I/O checks passed 61 tests and
`path-recipes.mjs rattle` verified 18 pages in JavaScript. Native Rattle
execution and the Rust translator remain separate hosted checks.

### Kova arithmetic and discarded counters

The [paired input job](https://github.com/link-foundation/universal-translator/actions/runs/52275230852/job/161676507438)
on `c9f804ef8` failed on “Sum to 100” at line 3935. The reproducer is
`ROSETTA_VERBOSE=1 UT_JS_RUNTIME=bun node experiments/issue-89/priority-inputs.mjs kova 11549`.
An integer literal inside `i64(0)` in arithmetic reached JavaScript as a
call to an undefined function. Both readers now recognize the literal cast.
The same job recorded interpolation and unused-variable warnings on lines
7370–7614. The paired writers and independent inputs use standalone Kova
appends and omit unused copies. Reading a discarded loop counter now
assigns a fresh name so the Python writer keeps a valid loop variable.

The regression tests are in `js/tests/kova-append.test.js`,
`rust/tests/kova_append.rs` and the scalar language suites. All 569 Kova
inputs passed JavaScript readback with Bun. The focused native check
`bun --smol experiments/issue-89/blood-recipes.mjs --native` passed all
38 executions with no warnings. The Euclidean rhythm task (20284) passed
readback across 131 text profiles. Run
`ROSETTA_VERBOSE=1 bun --smol experiments/issue-89/priority-page.mjs 11549`
to see which independent sources are missing. Bash and SQL still need
implementations of “Sum to 100”.

The same job ran the Rattle character examples 955, 9350 and 12142
successfully with both engines on lines 7750–7806.

### Arrays and append lengths

Page 2437 originally failed independent SQL emission with
`Unsupported SQL recipe: array-append`. Its independent typed and machine
inputs also lacked a representation for an array growing one element at
a time. The shared recipe now reserves slots for straight-line appends,
keeps each appended expression at its original position and uses the
length known at that point. Conditional growth, aliasing and reads of
unwritten slots are rejected. The regression in
`js/tests/rosetta-priority-inputs.test.js` checks the intermediate lengths.

Run `bun --smol experiments/issue-89/priority-page.mjs --readback 2437`
to reproduce the check across 131 text profiles. Both readers passed the
19 typed inputs using the previously built Rust CLI. SQLite, JVM, CIL,
LLVM and ARM64 also passed locally. NASM and GAS produced 17, 17, 42 and 2
under x86-64 emulation. The focused JVM class, WebAssembly binary and
priority input checks passed six tests. Hosted native checks on the new
commit are still required.

### NASM directives in function names

On page 10522 both engines emitted a function named `common`. NASM
interpreted its definition as a directive and warned about all six calls
([lines 2258–2274](https://github.com/link-foundation/universal-translator/actions/runs/52275230852/job/161685138448)).
The original failure, `identifier expected after common`, reproduces at
line 28 of the generated assembly.

```sh
jq -r .source examples/rosetta/10522.json |
  node bin/universal-translator.js translate javascript nasm - --all-or-nothing > program.asm
nasm -Werror -f elf64 -o program.o program.asm
```

The paired naming rules now escape conflicting NASM directives in both
definitions and calls. The machine dialect tests cover `common`, `section`
and `times` and check the original name after readback. All 197 JavaScript
machine dialect tests passed. The regenerated assembly passed NASM with
warnings treated as errors and produced all six expected lines with
`common-library/machine_host_io.c` under x86-64 emulation.

The [alignment shard](https://github.com/link-foundation/universal-translator/actions/runs/52275230852/job/161685138333)
reported a second directive collision on page 9524 at lines 2257–2279.
Both test suites also exercise `align`. Repeating the assembly check with
9524 and linking the same host under x86-64 emulation produced all 16
expected lines, including the alignment gaps.

### SQLite line and file input

Running `bun experiments/issue-89/sql-screen.mjs 6116 6175 12055 12312 13411 7423 7826`
previously stopped at an unsupported line or file read. The independent
reader now follows the input loop and verifies an empty reply can reach
an exit. The paired translators check the same control flow. The tests
in `js/tests/sqlite-flow.test.js` and `rust/tests/sqlite_text_inputs.rs`
change that exit and push the midpoint arithmetic outside the safe
integer range. The new native operators preserve signed division and
byte-counted joins, including embedded NUL.

For 7423 and 7826 the eligibility check initially rejected file I/O even
when the stream planner could supply it. Both engines now accept the
validated plan, require literal paths and check the length bound on file
scans. The histogram uses zero-initialized fixed arrays. Tests change the
path to an expression, reverse a cursor, replace the length and let a
counter exceed the array size. The SQLite observer also checks a quoted
filename and a seventh line containing both a supplementary character
and NUL.

The JavaScript flow and priority input suites passed all 142 tests.
`bun experiments/issue-89/sql-recipes.mjs` matched 241 JavaScript
and native SQLite observations over 177 reviewed scripts. Passing the
seven page numbers to `bun experiments/issue-89/priority-page.mjs --readback`
checked generated and independent inputs across 131 profiles. These
checks establish input coverage for those pages. The hosted native
execution matrix tests the two engines separately.

### SQLite paths and arguments

Pages 475–479 and 8307 used file I/O or process arguments that the stream
planner could not represent. The independent writer rejected the argument
vector as well. A mixed script exposed a second failure. The reader rejected
a file write followed by a print as a mixture of relational and output
queries. A checked stream can now contain both effects. Appending a separate
query still fails in both readers.

The example runner binds arguments as JSON and enables POSIX callbacks with
`UT_SQLITE_PATHS` only for scripts with path operations. These callbacks
use `SQLITE_DIRECTONLY`. Like the other native adapters they operate on the
real filesystem and are intended for trusted programs in disposable working
directories. The directory test checks a quoted filename, Unicode scalar
ordering across the BMP boundary and the byte length of a file containing
NUL. The argument test rejects including the program name.

`bun test js/tests/sqlite-flow.test.js js/tests/rosetta-priority-inputs.test.js`
passed 150 tests. The independent script check
`bun experiments/issue-89/sql-recipes.mjs` verified 254 runs across 183
scripts. Running `bun experiments/issue-89/priority-page.mjs --readback 475
476 477 478 479 8307` still finds just seven independent profiles out of 130
on each of these six pages, with both binary inputs missing.

### Free Pascal source and output encodings

[Job 161685138840](https://github.com/link-foundation/universal-translator/actions/runs/52275230852/job/161685138840)
reported different standard output for both engines on Mayan calendar,
page 12206, at log lines 2276 and 2298. The generated program assigned
non-ASCII literals to an array of UTF8String without declaring the source
encoding. Free Pascal interpreted each UTF-8 byte of the apostrophe in
`Sotz’` separately and re-encoded it. Compile the generated program with
`fpc -Sew` and compare the bytes with `runs[0].stdout`.

Declaring the source encoding fixed all 19 calendar lines with Free Pascal
3.2.2. A separate output probe still replaced the apostrophe in a bare
`WriteLn` argument with a question mark. The emitters also give non-ASCII
literals the explicit type `System.UTF8String`. The readers recognize this
conversion for literal input, including doubled quotes. The JavaScript
text operation and Rust text suites exercise direct output and typed arrays.
The three focused JavaScript suites passed 180 tests.

### Crystal sizes in interpolation on page 13386

The [paired input log](https://github.com/link-foundation/universal-translator/actions/runs/52305217189/job/161778618495)
shows a Rust rejection at line 6244 and 568 of 569 Crystal inputs passing
at line 6680. Run `UT_RUST=target/debug/universal-translator bun
experiments/issue-89/priority-inputs.mjs crystal 13386` to check both
engines against the histogram observations.

The hosted Rust binary for aa85010ab accepted `counts[ends.size.to_i64]`
as an ordinary expression and `#{counts[ends.size]}` in a string. Combining
them in `"last #{counts[ends.size.to_i64]}"` caused an unknown member
diagnostic. The parser tokenizes each interpolation separately. Rust
omitted Crystal from the languages that normalize the embedded token
stream. The reader now applies the same exact size widening there as at
the top level. Both scalar extension suites check that the resulting
index uses `ends.length` and that a different conversion, `to_i32`, is
still rejected. All 42 JavaScript scalar extension tests passed locally.

### Fortran RANK in dictionary scans

[Shard log](https://github.com/link-foundation/universal-translator/actions/runs/52315489031/job/161827626364)
lines 2266–2281 showed both engines generating a function named `rank` on
page 6175. A [second shard](https://github.com/link-foundation/universal-translator/actions/runs/52315489031/job/161827626669)
reported the same failure on page 13411 at lines 2261–2276. Translating
the JavaScript source from `examples/rosetta/6175.json`
to Fortran reproduced the intrinsic shadow error at line 27 with
`gfortran -std=f2018 -Wall -Werror`. Reserve `rank` alongside `sign` so both
the declaration and the calls use the escaped spelling. The identifier
suites check lowercase and mixed-case inputs. Both new JavaScript cases
failed before the change. All 55 identifier tests and all six compiled
dictionary observations across the two pages passed locally after it.

### SQLite file lines

The SQLite stream planner rejected `file-lines` on pages 1404 and 9630.
The path extension had no line reader and the independent writer only
accepted literal indices for text vectors. The CSV header also needs
a guarded literal index and a string ending in LF. The extension now
reads UTF-8 into a JSON array and both planners check each line access
against its own array length. A length check only establishes a bound
inside its true branch. Both readers limit `char` to 64 Unicode scalars.

Run `bun test js/tests/sqlite-flow.test.js -t 'SQLite path operations'`
and `cargo test -j 1 --test sqlite_text_inputs sqlite_round_trips_file_lines`.
The cases include empty files, blank lines, CRLF, bare CR, embedded zero
bytes and changes to the loop index and header guard. Run
`bun --smol experiments/issue-89/priority-page.mjs --readback 1404 9630`
to compare generated and independent inputs. Both pages passed on 131
profiles with the JavaScript engine. The independent SQLite check
`bun --smol experiments/issue-89/sql-recipes.mjs` passed 263 runs on
185 pages, including the nine log and CSV runs.

### Follow-up on the file line and identifier checks

On [103c8b83e](https://github.com/link-foundation/universal-translator/actions/runs/52347484996),
the [Cargo check](https://github.com/link-foundation/universal-translator/actions/runs/52347484996/job/161908363154)
reported missing pages 1404 and 9630 at lines 14666–14668. Adding both
paths to the package manifest makes
`bun experiments/issue-57-session/check-cargo-fixtures.mjs` pass for all
411 fixtures.

The [second Bun partition](https://github.com/link-foundation/universal-translator/actions/runs/52347484996/job/161908363283)
caught a changed local name in 17 independent Fortran programs, starting
with 13736 at lines 1839–1846. Only the production writer needs to escape
RANK in function declarations and calls. The scalar fixture generator never
calls that intrinsic. Keeping its spelling reproduces all 17 pinned inputs.
Run `bun test js/tests/rosetta-integer-search.test.js -t 'page 13736'`.

Lines 10611–10616 also showed that changing a word separator from LF to
vertical tab escaped validation. Both stream readers now check that decoded
`char` values require this encoding under the writer's rules. The paired
CSV tests change the final code point in both single and multiple argument
calls. All 11 focused checks in `sqlite-native` and `sqlite-flow` passed
locally, including the previously failing word counter.
