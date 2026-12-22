# Interactive input and arrays of lines

[Previous section](december-20-arrays.md)

## Interactive input and dictionary searches

The [guessing games](../../../examples/rosetta/priority/guessing.mjs) exercise
both participants. Replay fixes the random draws and checks the prompts
and responses in order, including invalid input, CRLF and end of input.
A translated correct guess [failed after a CRLF](data/2026-12-20/games33-structure.log.gz).
The [generated templates](data/2026-12-20/games33-trace.log.gz) contained a
literal CR. ECMAScript normalizes that character to LF. Both writers now
escape CR and both readers normalize physical line endings before decoding
escapes. Run `bun test js/tests/published-readers.test.js` for the
[regression](data/2026-12-20/games33-cr-red.log.gz) and
[corrected output](data/2026-12-20/games33-cr-green.log.gz). The three games
passed [51 checks](data/2026-12-20/games33-first.log.gz) in the JavaScript
engine on the four priority languages.

For the next eight tasks, stream the whole word list. Use small independent
fixtures to catch incorrect handling of ties, reversed order and empty input.
Follow the [dictionary instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
to compare all 25,104 entries. The [archive and pinned mirror](data/2026-12-20/dict34-digests.log.gz)
match byte for byte. [All 136 comparisons](data/2026-12-20/dict34-full8.log.gz)
passed in the JavaScript engine, including 16 tied winners for ordered
words. Each small case also passed in C, C++, Ruby, Java, TypeScript, PHP
and Perl. The text scalar CI group repeats the full check in both engines.

## Arrays of UTF-8 lines

Whole-file reads did not imply support for an array of lines.
[Go](data/2026-12-20/lines35-red.log.gz) and
[eight more profiles](data/2026-12-20/lines36-red.log.gz) rejected the
operation. Both engines now read and write the common-library calls.
C needs a separate pointer type for text arrays and must recover the line
count from the allocation. The portable check reads two files before
inspecting either array so it catches accidental sharing. It checks empty
files, blank lines, CRLF, embedded NUL, multibyte characters and a final CR.

The [single-file example](data/2026-12-20/lines36-native.log.gz) ran with
the common library unconditionally present. [Isolated runs](data/2026-12-20/lines36-edge.log.gz)
exposed missing Go and Java dependencies and a Perl import relative to
the input directory. Detect both calls in the launcher and use Perl's
library search path. Reproduce the [11 passing local targets](data/2026-12-20/lines36-edge-green.log.gz)
with `bun experiments/issue-57-session/file-lines.mjs - go,c,cpp,php,perl,java,python,rust,ruby,javascript,typescript`.
The portable job also runs the pinned legacy editions. [109 focused tests](data/2026-12-20/lines36-tests.log.gz)
passed and the [parity index](data/2026-12-20/lines36-check2.log.gz) verified
4,564 entries with 33 known gaps.

## CI through d2344608

[Priority shard 2](data/2026-12-20/job-156230937667.log.gz) reported four
more wide division failures at lines 2296, 2315, 2356 and 2412. Their
[ES5 output and readback](data/2026-12-20/es533-pages.log.gz) passed with
the updated helper in Bun. The Scala restart issue also appears in the
[continue job](data/2026-12-20/job-156230938033.log.gz) at lines 2646 and 2650
and [loop control](data/2026-12-20/job-156236195492.log.gz) at 2205 and 2208.
These runs predate the fix in ea3defbf.

[PR checks](data/2026-12-20/pipeline-50634486031.log.gz) at d2344608
passed 4,851 Bun tests with two skips (lines 19681–19683). Inventory alone
failed (lines 283–284 and 19997). The [new local inventory](data/2026-12-20/inventory36.log.gz)
reaches 999 inputs per priority language. Of 1,793 tasks, 626 have complete
input sets, 373 have incomplete sets and 794 have none. Native verification
of all languages and whole-module self-translation remain open.

## Looking up words in the same file

The first eight dictionary programs can process an entry and forget it.
An alternade needs two further lookups, sometimes at opposite ends of
the file. The pinned dictionary contains 25,104 sorted, distinct entries.
Using that order lets each program perform binary search in the loaded
array. Each language keeps the array in the caller to avoid a whole-file
copy for every search. The reference checks membership with a set.

[Reproduce](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
with page numbers `13269 13292 13402 13385 13294`. The [full run](data/2026-12-20/lookup37-full.log.gz)
found 58 alternades, 14 odd-position matches (one-based), 26 e-to-i
changes, 31 diagonal matches and 26 unordered pairs differing at one
position. Repeated results matter. Both salvation and siltation give
slain. Filtering the short words before forming the windows also matters.
The smaller cases include an intervening short word and an odd-length
alternade. The [fixture tests](data/2026-12-20/lookup37-test2.log.gz)
and [85 comparisons](data/2026-12-20/lookup37-run2.log.gz) passed.
All five [sets](data/2026-12-20/lookup37-extra-13269.log.gz) of seven
additional target checks passed through JavaScript. An [unknown page](data/2026-12-20/lookup37-invalid.log.gz)
must fail even when there would otherwise be zero programs to check.

### Investigating the fourth native shard

Run [50628961775](data/2026-12-20/manual-50628961775.log.gz) at 0972d1e4
took 1,353, 1,219 and 1,005 seconds in three groups (lines 92188, 110897
and 113338). The [fourth](data/2026-12-20/job-156230937848.log.gz) failed
on left factorials and the juggler sequence (2299 and 2379), then stalled
on triangular numbers (2389–2403). Its bisection starts with an upper
bound of six trillion. Coercing the midpoint to a signed 32-bit integer
can move it outside the interval and prevent convergence. With the ES5
division change [all three cases](data/2026-12-20/lookup37-es5.log.gz)
passed in Bun. Pinned Node 0.10 execution requires the hosted runner.

Six groups now share the pages at the same 1,380 second limit. The
[workflow tests](data/2026-12-20/lookup37-shards.log.gz) and [partition check](data/2026-12-20/lookup37-shards2.log.gz)
cover job budgets and ensure every page is assigned once. At 9bc4f97c the
[Scala errors](data/2026-12-20/job-156236195616.log.gz) at lines 2640 and
2644 still predate ea3defbf. The [inventory](data/2026-12-20/inventory37.log.gz)
counts 1,004 inputs per priority language, 626 complete sets, 378 partial
sets and 789 missing tasks. The strict acceptance condition remains open.

### Counting three letters with two dictionaries

Page 20589 requires one configurable routine in each program. It searches
for abc, the and cio. The minimum frequencies increase for the second
file. The [small examples](data/2026-12-20/letters38-run.log.gz) swap
the files and include an empty list. The [full run](data/2026-12-20/letters38-full.log.gz)
uses the same 25,104 words and the [pinned second list](https://github.com/dwyl/english-words/blob/20f5cc9b3f0ccc8ce45d814c532b7c2031bba31c/words_alpha.txt)
of 370,105 entries. The independent reference sorts the three counts
and checks both gaps. The first list yielded 3, 24 and 1 matches, the
second 0, 6 and 1. All 17 checks and [seven other targets](data/2026-12-20/letters38-extra.log.gz)
passed through the JavaScript engine. Use the [dictionary commands](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
with page selector `20589` to reproduce them.

[PR checks](data/2026-12-20/pipeline-50637376592.log.gz) at c982337c
passed 4,872 Bun tests, skipped two and failed none (19797–19799).
Only inventory failed (288–289, 20113). At ace30f2b the
[inventory](data/2026-12-20/inventory38.log.gz) shows 1,005 inputs
for each priority language, 626 complete sets, 379 partial and 788 absent.

### Ranking and transforming file contents

The 25,104 entries in the pinned list include punctuation and digits.
For [14303 and 13981](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
the reference first folds ASCII case for isograms and separately requires
hexadecimal letters for hex words. The [full outputs](data/2026-12-20/rank39-full.log.gz)
contain 65 isograms and long heterograms in rank order, 26 hex words
and 13 with four or more distinct letters. The latter two lists use
different orderings. A [draft change](data/2026-12-20/rank39b-build.log.gz)
at line 348 applied the new comparison to an unrelated ordered-word
test. Keeping the comparator local to the new input sort restored
[all three tests](data/2026-12-20/rank39c-test.log.gz). The generator
also checks the original fixture for 6175.

Use `bun experiments/issue-57-session/priority-probes.mjs - 6122 7424 10608 13766`
for [file edits, extensions and reversal](data/2026-12-20/files40-run.log.gz).
The byte comparisons cover adjacent matches across multiple files,
one-based ranges, a final record without a separator, standalone empty
records and CRLF. An incomplete range must leave the entire file intact.
The [library comparison](data/2026-12-20/files40-builtin2.log.gz) explains
why the programs implement a narrower suffix grammar. Every library
accepts underscores. Only Go returns the full name for `.desktop`.
See [the calls and results](../../../examples/rosetta/priority.md#file-extensions).
All 68 comparisons passed through the JavaScript engine, as did
[ES5 output and read-back in Bun](data/2026-12-20/files40-es5.log.gz).

For pages 13289, 8931 and 12469 the [full run](data/2026-12-20/related41-full.log.gz)
found 36 words with prime letter codes, 158 distinct reverse pairs and
three complete rotation cycles. A word equal to its own reverse cannot
form a pair. Each rotation cycle starts at its smallest member and
stops on the first return, so `abab` and `baba` give one two-member
cycle. The programs use the existing dictionary search. The reference
builds sets independently. Both [these small cases](data/2026-12-20/related41-run.log.gz)
and [the ordering tests](data/2026-12-20/rank39c-run.log.gz) passed.
Reproduce all five full-file tasks using the dictionary instructions
with page selectors `13981 14303 13289 8931 12469`.

### Hosted results through a350b0a6

[Run 50631591398](data/2026-12-20/manual-50631591398.log.gz) at 9bc4f97c
failed Bun, inventory and native checks (line 275). In addition to
the previously diagnosed assertion and Scala failures, the second Scala
[job](data/2026-12-20/job-156236195492.log.gz) failed to emit loop
continue at lines 2206 and 2209. The [first](data/2026-12-20/job-156236195346.log.gz)
and [third](data/2026-12-20/job-156236195393.log.gz) native groups each
reported ES5 errors in both engines (2547–2548 and 2429–2430).
[Group two](data/2026-12-20/job-156236195305.log.gz) reached 83 of 87
pages (2417–2419), [group four](data/2026-12-20/job-156236195326.log.gz)
85 of 90 (2307–2309). Both timed out. In particular, waiting for two
failed square-free integer executions (2267–2273) can consume several
minutes. Both jobs predate the change to ES5 division and six groups.

[Draft CI at a350b0a6](data/2026-12-20/pipeline-50638939162.log.gz)
passed 4,878 Bun tests with two skips (19754–19756). Only the required
inventory failed (583, 779 and 20070). The [new local count](data/2026-12-20/inventory41.log.gz)
at dd37716a gives 1,014 inputs per priority language, 626 complete sets,
388 partial and 779 absent. The additions do not satisfy the all-language
requirement. Execution in the Rust translator and on legacy runtimes is
tracked separately.
