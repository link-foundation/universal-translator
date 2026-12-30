# Counting original Rosetta Code tasks for UT-16.18

The [Issue 16 native evidence](../../../../../../docs/case-studies/issue-16/ROSETTA-CODE.md#verified-rosetta-tasks-beyond-the-baseline)
supports 39 distinct tasks beyond the historical baseline. The native comparisons
below add 16 pages and a further 46 JavaScript originals for a total of
**101 distinct tasks**. Each page counts once across languages and routes.

The [focused test](../../../../../../js/tests/rosetta-originals.test.js)
compares the JavaScript and Rust summaries in five archived logs, including
revision, source identifier, route and recorded observations where available.
The two single-task logs get their missing labels from the case study.
The independent Rust printing regression is excluded. The 42 paired results
cover 40 source identifiers because String interpolation (included) has three
routes. Copy stdin to stdout has two sources. Mapping titles to
[catalog page IDs](../../../../../../docs/case-studies/issue-57/data/task-catalog.jsonl)
therefore gives 39 tasks. The catalog supplies identity only. The observations
apply to the recorded revisions and have not been rerun.

## Native Standard error comparison

The [replay](../../../../../../experiments/issue-89/original-streams.mjs)
checks the published Python block on page 1623, revision 413243, by digest.
It uses the same Python-to-Python route for all three translators.
The [recorded programs and streams](../../../../../../experiments/issue-89/original-streams.json)
show that the JavaScript baseline at `16f5217` dropped the stream argument.
It wrote `Goodbye, World!\n` to stdout. The original, the JavaScript engine
at `215585e69` and the hosted Rust binary at `fdaa5c598` all wrote those
bytes to stderr with empty stdout. All four programs exited with status 0
under CPython 3.12.3 with no program input. This adds one page across the
two engines. The focused test checks that it is absent from the earlier 39.

To replay on Linux with /usr/bin/python3 and libseccomp.so.2, supply a
Rust CLI built at the indicated revision as `RUST_CLI`. The Python runner
accepts only the reviewed programs and restricts system calls to write
and exit_group before execution. The baseline needs its original dependencies.

```sh
base=$(mktemp -d)
git archive 16f5217 js/src common-library data vendor package.json | tar -x -C "$base"
npm install --prefix "$base" --ignore-scripts --omit=dev --no-audit --no-fund
node experiments/issue-89/original-streams.mjs "$base/js/src/index.js" "$RUST_CLI" > "$base/observed.json"
diff -u experiments/issue-89/original-streams.json "$base/observed.json"
```

## Native comparisons from archived wiki pages

The [block replay](../../../../../../experiments/issue-89/original-blocks.mjs)
extracts each original from the local revision, checks the baseline rejection
and runs the original and both same-language translations separately.
The [recorded observations](../../../../../../experiments/issue-89/original-blocks.json)
pin all nine reviewed programs by digest, with zero exit status and empty
stderr. The selected blocks use no input. The baseline is the JavaScript
engine at `16f5217`. The translations use JavaScript at `f225f262b` and the
hosted Rust CLI at `fdaa5c598` with `--all-or-nothing`.

| Original block in language order | Baseline rejection | Native stdout from each of the three programs |
| --- | --- | --- |
| Loops/Do-while, revision 419876, first JavaScript | Opening brace on line 2 | 1 through 6 on separate lines |
| Loops/Continue, revision 418313, second JavaScript | Conditional operator on line 2 | Two lines of five numbers followed by a blank line |
| Sum digits of an integer, revision 420382, third Python | Default parameter on line 1 | 1, 15, 15, 29 and 29 on separate lines |

Node 26.15.1 ran the JavaScript with permissions restricted and the shell
function `print` bound to `console.log` for all runs. The second JavaScript
block on Loops/Continue uses recursion and reduction. Its extra newline
comes from logging an already terminated string. The Python block includes
three decimal and two hexadecimal examples, run with the same CPython
restrictions as Standard error. These observations preserve each block's
own examples and line endings, even when the task fixture differs.

With the same baseline and Rust CLI as above, run
`node experiments/issue-89/original-blocks.mjs "$base/js/src/index.js" "$RUST_CLI"`.
The replay rejects changed program digests before execution.

## Case-sensitive identifiers and omitted newlines

The [native replay](../../../../../../experiments/issue-89/original-identifiers.mjs)
and [recorded outputs](../../../../../../experiments/issue-89/original-identifiers.json)
compare JavaScript baseline `16f5217`, JavaScript in the working tree based
on `538cf825b` and hosted Rust `fdaa5c598`. The original fixture sources
minus the final file newline match the corresponding published directions
SHA-256 entries. Each program ran with empty stdin, zero exit and empty stderr.

* Case-sensitivity of identifiers, page 6667 revision 415689, uses Rust
  to Rust. The baseline collapsed `dog`, `Dog` and `DOG` into one name and
  printed Bernie three times. The original and both translations printed
  Benjamin, Samba and Bernie in order. The runner checks the digests of
  these tiny reviewed programs before compiling each with rustc 1.100.1.
* Hello world/Newline omission, page 7485 revision 415862, uses Python
  through Ruby and back to Python. The original and all three Ruby programs
  printed exactly `Goodbye, World!`. The baseline Python readback appended
  a newline. Both current engines retained the unterminated output.
  Ruby 4.0.10 and CPython 3.12.3 executed only the reviewed print statements.
  This comparison concerns the Ruby route. Direct Python translation already
  worked at baseline.

Run `node experiments/issue-89/original-identifiers.mjs "$base/js/src/index.js" "$RUST_CLI"`
with the same baseline and CLI as above. Compare its JSON output to the
recorded outputs. The focused test checks both page IDs for uniqueness.

## Native JavaScript and Python comparisons from published solution digests

The [replay](../../../../../../experiments/issue-89/original-mirror.mjs)
uses the [RosettaCodeData mirror](https://github.com/acmeism/RosettaCodeData/tree/1d475861d7141ef2fafff293d9339f56e4b0f5db)
to retrieve ten JavaScript and three Python solutions credited to the Rosetta Code
contributors on the pages below. No solution files are redistributed.
The [recorded observations](../../../../../../experiments/issue-89/original-mirror.json)
identify each mirrored file and the corresponding wiki revision. After
trimming surrounding whitespace the file must match the published SHA-256
for a block in the recorded language at that revision. The offline test checks this link
against the [published directions archive](../../../../../../docs/case-studies/issue-57/data/2026-12-20/published-directions.jsonl.gz)
and compares page IDs against all previous results.

| Published solution | Observed value or output |
| --- | --- |
| [Sum of a series](https://rosettacode.org/w/index.php?oldid=418122) | 1.6439345666815615 for 1,000 terms |
| [Loops/For](https://rosettacode.org/w/index.php?oldid=420054) | Five rows of one through five stars with literal `<br>` endings |
| [Loops/While](https://rosettacode.org/w/index.php?oldid=420049) | Ten successive halvings from 512 through 1 |
| [Loops/Foreach](https://rosettacode.org/w/index.php?oldid=420035) | alpha, beta, gamma and delta on separate lines |
| [Loops/Downward for](https://rosettacode.org/w/index.php?oldid=420055) | Eleven lines from 10 down to 0 |
| [Leap year](https://rosettacode.org/w/index.php?oldid=420268) | False, true, true, false, false and true for 1900, 2000, 2024, 2025, 2100 and 2400 |
| [Map range](https://rosettacode.org/w/index.php?oldid=420310) | The block's eleven-element array from −1 through 0, including binary64 rounding |

Three more comparisons overlap earlier pages and add no tasks.
[Sum of squares](https://rosettacode.org/w/index.php?oldid=419113)
returned 133. [Factorial](https://rosettacode.org/w/index.php?oldid=420406)
returned 6402373705728000 for 18.
[Reverse a string](https://rosettacode.org/w/index.php?oldid=420276)
reversed the empty string, a single character, mixed case and two words.
Only the final binding of the repeated function name is called.

The JavaScript baseline at `16f5217` rejected all ten JavaScript originals on the JavaScript
to JavaScript route. The replay checks each exact error. It ran the original,
JavaScript working tree translation based on `273ba3ecc` and hosted Rust
translation at `fdaa5c598` separately under Node 26.15.1 with restricted
permissions, empty stdin and a timeout. All 30 reviewed programs are
digest-checked before execution. All exited successfully with matching
stdout and empty stderr. The harness captures `document.write` as raw
stdout and binds shell `print` to console logging. Node's print mode
observes expression results. Identical calls are appended after translation
for the two function-only examples, Reverse a string and Leap year.

The same baseline rejected two more pages on the Python to Python route.
[Perfect numbers](https://rosettacode.org/w/index.php?oldid=419255)
printed `[6, 28, 496, 8128]` for the range 1 through 10,000.
[Loops/For with a specified step](https://rosettacode.org/w/index.php?oldid=420056)
printed `2, 4, 6, 8, who do we appreciate?` on one line. Both originals
and their translations from the JavaScript working tree based on `b652a437a`
and hosted Rust `fdaa5c598` ran separately under CPython 3.12.3 with
[the digest allowlist and seccomp filter](../../../../../../experiments/issue-89/original-streams.py).
All six runs exited successfully with matching stdout and empty stderr.

The third Python block for
[Averages/Arithmetic mean](https://rosettacode.org/w/index.php?oldid=420372)
(page 781) now contributes to the paired total. The baseline rejected
the conditional on line 2. Both earlier translations converted integers
in a mixed array to floating-point literals, changing the second result
from `0.0` to `2.3`. Under CPython 3.12.3 the original and the JavaScript
translation after `e015012fb` both printed `2.3` then `0.0`, exited with
status zero and wrote nothing to stderr. The older Rust CLI at
`fdaa5c598` failed the digest check. The
[paired replay on `49dc348a8`](https://github.com/link-foundation/universal-translator/actions/runs/52131550814/job/161200241696)
verified the same source digest, exit status and streams for the current
Rust translation under CPython.

Replay the two groups with the Rust builds that match their translated
program digests. Use `RUST_OLD` for `fdaa5c598` and `RUST_CLI` for
`29fead5e0`. Use `--current` in place of the baseline path to skip the
historical rejection checks.

```sh
node experiments/issue-89/original-mirror.mjs "$base/js/src/index.js" --javascript "$RUST_OLD"
node experiments/issue-89/original-mirror.mjs "$base/js/src/index.js" --python "$RUST_CLI"
```

Append a directory containing the selected files by basename for offline
replay. Otherwise curl retrieves each from the pinned mirror. Output
formatting can depend on the Node version, especially for arrays.

Four Ruby blocks checked across Even or odd, String comparison and
Loops/Nested still failed to parse. They remain outside this count.

## Another 46 JavaScript originals

The [extended observations](../../../../../../experiments/issue-89/original-extended.json)
credit the Rosetta Code contributors for each page and identify the wiki
revision, mirror path and solution digest. The same published directions
archive verifies the identity of every original. The replay downloads
only files from the pinned mirror and runs only programs matching the
reviewed digests. This repository records the observations and test calls.

The JavaScript baseline at `16f5217` rejected each original. The replay
compares the original with the JavaScript output of both translators under
Node 26.15.1, using JavaScript at `c24970e4b` and the
[hosted Rust build at `29fead5e0`](https://github.com/link-foundation/universal-translator/actions/runs/52153438469).
The CLI SHA-256 was
`872eff4126f9ac7d9bbb6e8a0fc627d75d51a7be4a25f672702f4b1515c78af6`.
All three executions per page matched byte for byte, including the seven
stderr messages for Middle three digits. The replay compares large
outputs directly and saves their digests. Count occurrences of a substring,
Count the coins and Sum multiples of 3 and 5 now include the missing
substring, 100 cents and 1,000 cases. Their results were 0, 242 and 233168.

The harness attaches calls after translation for solutions that only
define functions. It supplies console and document output, Node's JSON
implementation and the power set helper expected by Non-continuous
subsequences. Integer sequence is infinite, so the harness observes its
first 20 writes. The quicksort comparison uses a numeric predicate.
These are observations on the recorded inputs. They leave the full
historical task set and all-language verification open.

```sh
node experiments/issue-89/original-mirror.mjs "$base/js/src/index.js" --extended "$RUST_CLI"
node --test js/tests/rosetta-originals.test.js
```

Append a directory of mirrored files by basename for offline replay.
The offline test checks distinct page IDs across all the evidence above.

## Checking published source

The [focused test](../../../../../../js/tests/rosetta-originals.test.js) reads
the first published block per selected language directly from each of three
[archived wiki revisions](../../../../../../docs/case-studies/issue-57/data/2026-12-07-continuation/).
It checks page identity and revision against the task catalog and each
uncompressed page against its digest in the
[pinned source catalog](../../../../../../docs/case-studies/issue-57/data/2026-12-06-continuation/pinned-source-catalog.jsonl.gz).
That supplies 17 blocks. For three more pages the test uses four source
digests from the [published directions archive](../../../../../../docs/case-studies/issue-57/data/2026-12-20/published-directions.jsonl.gz).
Each fixture minus its final file newline matches the SHA-256 of a published
block in that language and revision. Both programs for Newline omission
belong to the same page.

The JavaScript engine checks strict translation and semantic read-back in
both directions for 21 blocks across six pages. JavaScript sources go through
Python and the other sources go through JavaScript.

| Page and revision | Original language blocks | Output check |
| --- | --- | --- |
| [Hello world/Text](../../../../../../examples/rosetta/19.json) 420471 | Python | Greeting with a final newline |
| [Hello world/Standard error](../../../../../../examples/rosetta/1623.json) 413243 | Python | Empty stdout, message on stderr |
| [Hello world/Newline omission](../../../../../../examples/rosetta/7485.json) 415862 | Python, JavaScript | Message without a final newline |
| [Loops/Do-while](../../../../../../examples/rosetta/1175.json) 419876 | C, C# | Six lines from 1 to 6 |
| [Loops/Continue](../../../../../../examples/rosetta/1185.json) 418313 | C, C++, C#, D, Go, Groovy, Java, Julia, Kotlin, Nim, Python, R, Rust, Swift | Two lines of five numbers each |
| [Sum digits of an integer](../../../../../../examples/rosetta/8845.json) 420382 | TypeScript | Read-back only. The interpreter cannot resolve `Number.MAX_SAFE_INTEGER`. |

The [bounded interpreter](../../../../../../experiments/issue-57-session/observe-portable-output.mjs)
checks the 16 loop blocks and four Hello world blocks at all three stages
against the exact task fixture stdout and stderr, including line endings.
Existing stdout-only callers still reject writes to stderr. The interpreter applies
the machine writer’s signed rounding helpers before lowering the program.
It never executes wiki text or generated JavaScript. The fixture output
is a separate expectation from any output displayed on the wiki. For
example, the wiki's D output omits the final newline. The test retains
the eight exact matches between Loops/Continue fixture sources and extracted
D, Go, Groovy, Julia, Kotlin, Nim, R and Swift blocks.

The bounded checks alone add no pages to the count. JavaScript-only published-source
audits, independent implementations and source indexes also cannot establish
new paired behavioral results.

Run the bounded checks offline from the repository root with
`node --test js/tests/rosetta-originals.test.js`. To extend the count, retain
the original revision and solution identity, document the baseline failure,
and compare both engines' round trips with the original program's behavior
under the same inputs for each additional page.
