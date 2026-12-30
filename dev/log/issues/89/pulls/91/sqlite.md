# SQLite execution and readback

The 36 shared fixtures in `rust/tests/fixtures/sqlite-actions.json` include the 23 SQLite gaps from the earlier reference run. Both readers reconstruct programs from the SQLite statements. The JavaScript suite executes the statements with SQLite, checks output and checks for leftover transactions and temporary tables. Its file tests use in-memory implementations of the SQLite shell's readfile and writefile functions.

Run the JavaScript checks from the repository root.

```sh
node --test --test-concurrency=1 js/tests/{sqlite-actions,sqlite-flow,sql-values}.test.js
```

All 136 tests passed locally. Rust verification here was limited to formatting. The paired Rust tests are in `rust/tests/sql_values/sqlite_actions.rs`.

## Native requirements

Use SQLite with JSON functions. The argument script takes a JSON array of strings bound to `:ut_arguments` and defaults to an empty list. The native runner binds the bytes as hexadecimal data on each invocation, including replay. File programs use the shell's fileio functions. Only run trusted programs with filesystem access.

The worker and socket programs need a POSIX host, pthreads, SQLite development headers and loadable extensions. The native runner compiles the extension on demand. To run a generated system script independently, use the following commands in a private build directory with paths adjusted to the checkout.

```sh
gcc -std=c11 -pthread -shared -fPIC -Wall -Wextra -Werror -o ut_system.so common-library/sqlite_system.c
sqlite3 -batch -bail -cmd '.load ./ut_system.so sqlite3_utsystem_init' :memory: < program.sql
```

The extension runs two arithmetic workers or a loopback TCP request and reply. The translator checks UTF-8 byte counts against the receive sizes. Tests include changed operands and messages.

## Scope

Closed helper calls, classes and callbacks specialize at their call sites. Real arithmetic uses an exact grid of sixteenths where supported. More complex recursions use typed patterns in `data/runtime/sqlite-recursions.json`. Their slots allow changed inputs and bounds, with repeated values checked on readback. The recursive query family allows up to 64 statements and one million UTF-16 code units. Changes outside a rule's structure or domain require an independent supported translation. Arbitrary object graphs, recursion and network protocols remain outside these plans.

## Recursive text and independent inputs

A recursive query can append to a text column and print its final value.
Previously, the reader interpreted every state column as an integer or an
array, so it rejected the first text assignment. The two planners now check
the column type across every branch, including branches skipped at runtime.
They track UTF-16 lengths without constructing the intermediate text.
The bounds are 8 million live code units, 64 million carried across rows,
20,000 mixed output lines and 8 million output code units. Arithmetic on a
text column, uninitialized reads and exponential growth fail validation.

To reproduce the text case and check the independent scripts, run

```sh
bun --smol test js/tests/sqlite-flow.test.js -t 'bounds text accumulators'
bun --smol experiments/issue-89/sql-recipes.mjs
UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs 14103 20632
```

The second command verified 63 pinned observations for 57 independent scripts
through native SQLite and translated JavaScript. The renderer can reuse
a bounded input workspace across calls, copy integer arrays in chunks of
64 and compare single Unicode scalars as code points. A loop with a
non-unit step cannot use the contiguous result projection. The experiment
changes the step on page 8727 and checks that the renderer rejects it.
An unreviewed script must fail rendering or recursive-query validation.
The survey reports those two stages separately. The paired Rust job must
still verify each newly listed script.

## Unicode lookup tables and numeric columns

Six additional pages have reviewed SQLite inputs. The generator and
the translators have separate implementations. A missing SQL input on
each page prevented the inventory from checking the whole row.

| Page | Failure | Regression check |
| --- | --- | --- |
| 11571 | Repeated arguments included the same word list. Scalar indexing and concatenation lost the distinction between text and numbers. | Share the immutable list and read the Unicode literal by scalar index. Keep distinct lists separate and reject writes. |
| 12615, 12617 | The recursive query mixed a text result and a numeric fallback after a conditional return. | Track the text result along each reachable return path. |
| 12639, 12643 | Measuring the accumulating string used the vector length operation on a text column. | Count scalars at the point of each append, including conditional writes. |
| 13979 | The planner rejected numeric arrays alongside a Unicode digit table. Three calls to the decimal formatter declared identically named locals. | Keep each call's argument bindings and temporaries private. Check the bound of the third array separately. |

On page 3847 the fraction formatter can now use the same local name
as the calling function. A reference to the caller's scale without a
local declaration still fails. The JavaScript tests check the translated
behavior of this case. The Rust tests check equivalence and rejection.

Run these commands at the repository root. The first verifies translation
and readback in the JavaScript engine. The next two also run native SQLite.

```sh
pages="11571 12615 12617 12639 12643 13979"
bun --smol experiments/issue-89/priority-page.mjs $pages --readback
bun --smol experiments/issue-89/sql-recipes.mjs $pages
bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs $pages
```

All six passed generated and independent readback for 131 profiles.
All six independent SQLite scripts and their JavaScript translations
passed the pinned runs. The JavaScript planner also produced working
SQLite for both JavaScript and Rust source inputs. The full independent
SQL translation check covered 199 scripts. The hosted Rust checks run
separately.

## Binary searches over file lines

Pages 13269 and 13402 search the sorted dictionary read from
`unixdict.txt`. The generator rejected the midpoint as an unbounded
array index. The independent inputs use closed intervals and signal a
match by advancing the lower bound to the line count. The JavaScript
and Rust sources use half-open intervals with a final comparison.

Both planners now associate the immutable count with its own vector.
They require a zero lower bound, the corresponding upper bound and a
midpoint calculation with a divisor of two. Every branch must narrow the
interval or exit. At the insertion point, a short-circuit test must
establish that the index is below the same count. Page 13269 also walks
a word two scalars at a time. This requires a stable scalar length and
a single unconditional increment on the back edge.

Run these checks from the repository root.

```sh
bun --smol experiments/issue-89/priority-page.mjs 13269 13402 --readback
bun --smol experiments/issue-89/sql-recipes.mjs 13269 13402
bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 13269 13402
```

Both pages passed generated and independent readbacks for 131 profiles.
All six pinned independent runs matched in SQLite and JavaScript. The
JavaScript engine also passed native SQLite comparisons from both source
languages. The regression tests in `sqlite-file-search.test.js` and
`sqlite_text_inputs.rs` change bounds, midpoints, writes and guards.
The independent recipe tests change a nested write, a step and an
interval update. The SQL inventory now contains 201 reviewed scripts.

### Scans with early exits and inline lengths

Page 12469 walks rotations until either a mismatch or a complete cycle.
Page 13292 reads alternate scalars with an inline length expression. Both
independent queries passed the six SQLite and JavaScript runs before the
translator could emit a query from the JavaScript source. The stream
planners now check that the cursor starts next to the loop, its upper
bound stays fixed, and every final branch advances the cursor or sets
it to the bound. Counting the writes across all branches also rules out
a reset inside a nested loop. An inline scalar length requires immutable
text. Both regression suites exercise changed text, a reset, and a
missing update.

Repeat the three commands above with `12469 13292`. The JavaScript engine
passed native SQLite comparisons from JavaScript and Rust, as well as
generated and independent readbacks for each of the 131 profiles.

### Reverse traversal

Page 8931 builds a candidate in reverse. Both planners previously
rejected the loop at the forward cursor check. A reverse cursor now
starts immediately before the loop at the scalar length minus one.
It continues through zero and has exactly one unconditional decrement.
Empty text starts at -1 and skips the loop. The paired regression tests
mutate the start, bound, step and body to check all four constraints.

Repeat the commands with `8931`. The three pinned runs passed on
JavaScript and SQLite. Both JavaScript and Rust sources translated
through the JavaScript engine and all 131 generated and independent
profile readbacks passed.

### Word lists and text lengths

Pages 2311, 10147, 10551 and 18956 supply word lists that vary by call.
The independent SQLite queries pack their words with an offset for
each call. Equal words share a code across lists, and each word has
a Unicode scalar count for length comparisons. Page 10038 uses the
scalar count of the text argument to size a temporary array. Using
the fallback width for this array exceeded the vector budget.

Run `bun experiments/issue-89/sql-recipes.mjs 2311 10038 10147 10551 18956`
to compare the fifteen independent runs. Translation into SQLite from
JavaScript and Rust needs separate verification with `priority-page.mjs`.

The generated query for page 10038 previously exhausted the vector
budget at statement 43. The text planners now pack four scalar ranks
into each cell of long input tables. Each rank is below 100. The largest
packed value is 99,999,999, and offsets still count characters. The
JavaScript engine passed the native comparisons from both source
languages and all 131 profile readbacks for this page.

The translator previously rejected all four programs with varying word
lists. Both planners now use one dictionary across arguments and copy
the codes for each call into fresh local vectors. Comparisons use the
codes only for equality. Lengths count Unicode scalars, and output reads
the original words. A taken return propagates across enclosing loops
before the next call. Boolean locals can become integers when every
assignment is a Boolean literal and every read is a direct branch test.

Use the commands above with `2311 10147 10551 18956`. Both source
languages passed native comparisons through the JavaScript engine, along
with generated and independent readbacks for all 131 profiles. The
paired tests also cover attempted writes and indexing at the logical
length of the current call.

### Comparing and capturing words

Three closed programs exposed different reasons for reporting
`non-query-program`. In 11753 a triangular scan compares two words at
different subscripts. Each loop needs its own immutable binding. In 6730
the delimiter scan tests the bound before looking up a word, then retains
the selected word and width across an increment. Replacing that capture
with a fresh lookup would select a different word. The paired text input
tests check both cases and reject mutation and shifted indices.

In 19517, Set uses 81 distinct card labels. The encoder stopped at 64
even though the SQLite array literal reader accepts 100. Both engines now
use the reader's limit for the dictionary across calls. The paired array
tests exercise 100 distinct words, reuse them and reject a 101st entry.
Each task runs as a separate test so one timeout identifies the failing
fixture and retains the default per-test limit.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 11753 6730 19517
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 11753 6730
```

For each page the JavaScript engine translated both JavaScript and Rust
inputs to SQL and passed the local native SQLite and readback checks.
Pages 11753 and 6730 also passed generated and independent readbacks for
all 131 profiles in the priority check. The SQL result for 19517 covers
only that target.

### Long loops and grouped calls

The scalar planner allowed up to 2,400,000 rows, scaled by plan width.
Adding even a two-cell array cut the ceiling to 120,000. A 40,001-step
loop with an assignment and increment failed translation. The JS and Rust
planners now share the width-adjusted row limit across both cases. The
600,000-transition limit, cumulative vector payload budget and text limits
still apply. The focused flow tests check that an invalid write in the
last iteration is rejected and that growing decimal cells exhaust the
payload budget.

Two independent problems appeared in the direct inputs. Page 12768
prints a sequence of prime periods followed by general periods. The
second function conditionally invokes the first. Expanding the first
function at every call exhausted the expression planner's call limit.
Consecutive calls now execute in a loop over their own input columns,
with the inner helper still inside its branch. The paired helper tests
include a guarded division by zero. On page 13998 a nested return
survived inside the array loop. The array planner now propagates it to
the current call boundary, preserving later calls.

```sh
bun experiments/issue-89/sql-survey.mjs 12478 12735 12738 12768 13455 13582 13998 14397 18429
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 12478 12735 12768 13582 13998
```

All nine independent queries passed local SQLite execution and readback.
The five pages in the second command passed both generated and independent
readback checks across 131 profiles through the JavaScript engine.

Riordan numbers and simplex numbers also require floor division by a
computed integer. The planner allowed pure sums and products only in the
numerator, even though it can safely repeat the same expressions on either
side while checking the divisor for zero. With both operands checked alike,
the JavaScript engine translated JavaScript and Rust inputs for all nine
pages and passed native SQLite execution and readback.

### CSV fields and shared delimiters

The CSV-to-TSV task (18312) supplies 21 rows of varying length, including
empty rows, escaped quotes, Unicode, tabs and carriage returns. Five scalar
arguments are constant across the calls. The original array planner could
neither pack those arguments nor safely print a table containing a carriage
return. SQLite's shell escapes some control characters on output.

Both engines now substitute immutable shared delimiters and use numeric
codes for comparisons. Only projections need the original words. A control
that the shell would escape has no printable table entry, so a reachable
projection fails the existing bounds check. Tests also cover a changed
delimiter, a write and a read past the logical end of a row. Guarded
accesses must stop at that end even if the next row has data.

The independent SQL recipe exceeded both the 100-word literal limit and
the 128-step plan limit. It now encodes repeated words as numeric indices
in chunks. In a compact loop the first condition can serve as the loop
guard, so the right operand still runs only when the left succeeds.
The query computes the output from the inputs. To reproduce both directions
and the cross-profile translation check, run

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 18312
bun experiments/issue-89/sql-survey.mjs 18312
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 18312
```

With the JavaScript engine the generated queries from JavaScript and Rust
inputs and all 231 reviewed independent SQL programs passed local SQLite
execution and JavaScript readback. The CSV task passed generated and
independent readback across 131 profiles. These observations do not establish
Rust engine conformance or equivalence for the rest of the catalog.

### Greek transliteration (14298)

The independent SQLite translation could drop a replacement character
such as Θ. It inferred the possible output characters from the initial
read of a named alphabet without including later assignments. A named
literal with only one write now contributes its characters to the same
analysis as an inline literal. The regression checks both paths with a
named alphabet and a disjoint replacement alphabet.

```sh
bun test js/tests/rosetta-sql-characters.test.js
bun experiments/issue-89/sql-survey.mjs 14298
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-recipes.mjs
```

The independent query passed local SQLite execution and JavaScript
readback. The translation-only survey verified 232 SQL translations.

The generated query originally stopped at a call to a search helper in a
guarded branch. Both planners now recognize a complete first-match scan
over an immutable alphabet and build a position table indexed by Unicode
scalar rank. Repeated symbols map to their first index. Missing scalars
use the helper's fallback. The query still reads the input on each call.

A two-character search key is captured at its declaration. The planner
packs its two ranks in base 100 only for a single comparison against
complete, non-overlapping pairs in a literal. Zero denotes a missing
character. The literal pairs have two nonzero ranks, so a short key
cannot match. The existing 99-character alphabet limit still applies.

```sh
bun test js/tests/sqlite-text-inputs.test.js
bun experiments/issue-89/sqlite-scalar-inputs.mjs 14298
bun experiments/issue-89/sqlite-lookup.mjs
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 14298
```

The JavaScript engine passed SQLite execution and JavaScript readback
from JavaScript and Rust inputs, including an altered alphabet with a
duplicate and an emoji, a different fallback and an incomplete key. The
translation-only check passed across 131 profiles. The paired Rust tests
are in `rust/tests/sqlite_text_inputs.rs`.

### Selecting characters from word lists (13607 and 13614)

The independent SQL source used to reject the assignment of a character
to a variable initialized with the empty string. The renderer now checks
all the writes to each candidate and uses -1 for the empty value. It sorts
before every Unicode scalar and appends nothing. The input alphabet comes
from the validated, read-only word lists, including empty lists. Retrying a
large query must preserve those character tables.

`bun experiments/issue-89/sql-survey.mjs 13607 13614` verified both native
SQLite output and JavaScript readback. The translation-only survey passed
for all 234 reviewed SQL recipes. Regenerating the inventory changed only
the two corresponding digests.

In the translators, the input planner previously selected one top-level
traversal. It now finds nested passes and creates a separate word buffer
per cursor. The loop that owns the cursor loads that buffer. A variable
initialized with empty text becomes rank zero only if every later write
is a proven scalar. The paired tests reject shifted reads, inclusive
endpoints and writes from a full string.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 13607 13614
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 13607 13614
```

The JavaScript engine passed SQLite execution from both JavaScript and
Rust source and read back generated and independent inputs across 131
profiles for each task. The Rust engine has matching tests in
`rust/tests/sqlite_text_inputs.rs`.

### Long append-only lines (11612, 13690 and 18653)

A recursive query used to carry every growing output prefix through
every intermediate row. The storage check rejected these three tasks
even when most rows changed only counters. A line that is initialized
empty, appended to and printed exactly once can instead emit each suffix
in its own row. The final aggregate orders fragments by execution tick
and lines by input iteration. The print contributes an empty fragment
so an iteration with no appends still prints a blank line.

Both translators check the data flow and account for fragment storage
within the existing limits. The independent SQL writer checks the
packed loop boundaries and rejects this optimization when a branch
could skip the initialization or output, or a statement observes a
partial line. The grouped-output tests change the separator and order
to check that the reader rejects both changes.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 11612 13690 18653
bun experiments/issue-89/sql-survey.mjs 11612 13690 18653
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 11612 13690 18653
```

All 50 changed independent programs passed SQLite execution and
JavaScript readback. The JavaScript translator also read back generated
and independent inputs for all 131 profiles of each new task. The SQL
recipe check passed for all 237 reviewed inputs.

### Edit distance suggestions (12990)

The example keeps the number of candidates in a local variable and
formats a score only when the longer word has positive length. The
translators reuse the immutable word count, track whether any text has
been appended and preserve scalar lengths. The independent SQL writer
recognizes a numeric quotient inside the positive branch. It rejects
a changed divisor or a use of that proof outside the branch.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 12990
bun experiments/issue-89/sql-survey.mjs 12990
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 12990
```

SQLite matched the expected output from both source languages through
the JavaScript engine and from the independent script. The JavaScript
engine read back all 131 profiles. The translation-only SQL recipe
check passed all 238 reviewed inputs.

### Distinct palindromes (13563)

The search saves a substring, then compares it with every earlier window
of the same width. The old lowering expected the right operand to start at
index zero in a complete input. The independent writer also lost the
nonempty flag when appending the saved word, so it rejected the assignment.

Both engines now snapshot the two clamped endpoints when the immutable
slice is declared. The scan and the output loop use that offset and length
even if the original indices change. A mutable slice or a reused word buffer
cannot serve as a stable view. The independent writer updates the presence
flag for each scalar it actually appends.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 13563
bun experiments/issue-89/sql-survey.mjs 13563
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 13563
```

Native SQLite matched the fixture for both source languages through the
JavaScript engine and for the independent query. All 131 generated and
independent readbacks passed in that engine. The paired SQLite text input
tests cover the accepted program and a mutable counterexample.

### Non-decimal output (1658)

The independent SQL generator tried to resolve a runtime conversion as a
user-defined call. The translators specialized the closed calls but left an
unsupported integer formatting expression in the loop. Both routes now use
the existing bounded SQLite flow with a lowercase digit table. They preserve
zero and the sign, and skip division for bases outside 2 through 36. The
translator accepts simple integer operands in declarations, assignments and
print statements. It reserves fresh names before inserting the table.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 1658
bun experiments/issue-89/sql-survey.mjs 1658
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-recipes.mjs
```

Native SQLite and JavaScript readback matched the recorded output for the
independent query and both source languages through the JavaScript engine.
The translation check passed all 240 reviewed inputs. The paired array tests
also cover a parameter named `utradix0`, invalid bases and the largest safe
integer.

### Signed integer input (2221)

The original SQL planner stopped at the radix parser inside a closed call.
The two translators now expand a function that returns the parser result
directly or through a local binding. The inner digit scan can break out of
its own loop. A return from the procedure still ends only the current call.
Tests change the returned variable and replace the radix parameter with a
constant to check that the optimizer rejects both substitutions.

The independent query uses the scalar loop from the proof recipes. It
scans lowercase and uppercase digits, checks the optional sign and prefix,
and rejects overflow before multiplying. In the C input, returning an
integer through a 32-bit local turned 9007199254740991 into −1. The type
pass now preserves the wide result through the assignment, return and
print, including the C conversion specifier.

```sh
bun experiments/issue-89/sqlite-scalar-inputs.mjs 2221
bun experiments/issue-89/sql-survey.mjs 2221
bun experiments/issue-89/typed-candidates.mjs 2221 --native=c --native=cpp --native=java --native=swift
UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 2221
```

The native SQLite scripts and JavaScript readbacks passed the 24 cases.
C, C++, Java and Swift passed the same observations. The JavaScript engine
read back both sources across 131 profiles. The independent SQL check now
covers 241 translations.

## Names, predicates and descending reads

Translating pages 6667, 5351 and 9863 to SQL previously stopped at
`non-query-program`. The first failure involved names that SQLite treats
as identical when only their case differs. Recursive queries also changed
the identifier separator when reading names back. Both translators now
encode ambiguous names and recognize the encoding in recursive columns.

On page 5351, evaluating both predicate arguments eagerly printed an
extra line. The SQL translation guards each right-hand call according to
the left result. The paired `sqlite-boolean-calls` tests change the branch
and check the new sequence of effects. Page 9863 reads once per iteration
and prints via a local procedure. The stream translation accepts a single
unconditional decrement and a single use of the printed argument. The
`sqlite-flow` tests reject resets, increments and duplicate effects.

Run `bun experiments/issue-89/sqlite-scalar-inputs.mjs 6667 5351 9863`
to check the JavaScript and Rust inputs against SQLite. Python and Go
inputs also passed for 5351 and 9863. Run
`UT_TRANSLATION_ONLY=1 bun experiments/issue-89/priority-page.mjs --readback 6667 5351 9863`
to check the independent and generated sources without executing them.

## Shared text across calls

Run `UT_SQL_TRACE=1 bun --smol experiments/issue-89/sqlite-scalar-inputs.mjs 21357 21361`.
Copying a fixed alphabet for each call previously produced 107 steps across
44 columns and 106 steps across 43 columns. Both exceed the 4,096-cell plan
limit. A repeated constant text argument now uses one immutable rank vector
with the empty-scalar sentinel. Word-list iteration still gets per-index
storage. The independent recipe shares repeated code points with separate
look-behind and look-ahead sentinels.

The two independent sources passed native SQLite and both readers. Run
`bun test js/tests/rosetta-sql-compact.test.js js/tests/sqlite-text-inputs.test.js`
and `cargo test -j 1 --test sqlite_text_inputs` to check the scalar layout
and strict readback. Native execution of the JavaScript planner's SQL from
all four fixture languages matched both observations. All 243 independent
SQLite sources passed JavaScript translation.

### Packed routes and IBAN validation

Run `UT_SQL_TRACE=1 bun --smol experiments/issue-89/sql-survey.mjs 6449 9399`.
The route query needed 120 steps across 40 columns, exceeding 4,096 cells.
The IBAN validator first rejected a slice of an accumulated string and then
exceeded the transition budget. The new retry packs small digits into exact
integers and releases the scratch chunk after decoding. Carrying it through
127,510 recursive rows had exceeded the aggregate vector budget. The limits
are unchanged. A comparison can now consume a mutable view immediately.
A stored view still needs immutable backing.

Run `bun test js/tests/rosetta-sql-slices.test.js js/tests/sqlite-text-inputs.test.js`
and `cargo test -j 1 --test sqlite_text_inputs`. The independent inputs passed
native SQLite and both readers. The JavaScript planner's SQL matched the
observed results from JavaScript, Python, Go, Rust and translated Rust on both
tasks. All 245 independent queries passed JavaScript readback. The hosted Rust
job must also exercise the new planner for the Python input.
