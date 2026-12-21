# December 20 · Command-line and dictionary programs

## Command-line arguments

At d2344608, [priority group 2](https://github.com/link-foundation/universal-translator/actions/runs/50634477471/job/156245618942)
passed all 91 cases for each focus language. Both translators failed page 403
on C, C++, Java, PHP and Perl. See lines 2210–2220, 2313–2326 and
2352–2364 of the [job log](data/2026-12-20/job-156245618942.log.gz).
The writers lacked a representation for the process argument array.

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 403 c,cpp,java,php,perl`.
The [five failures](data/2026-12-20/args42-red.log.gz) became
[five passes](data/2026-12-20/args42-native.log.gz) through the JavaScript
translator. Page 403 exercises empty, multiword and Unicode arguments and
strings beginning with a dash. The common library provides the arguments
for each native entry point. The Java launcher supplies no program name,
so the include-program form uses the generated class name. Both readers
check the entry point, avoid shadowed names and recognize the matching call.

The first version also changed Objective-C array handling. The
[existing Objpak test](data/2026-12-20/args42-tests.log.gz) caught this.
Only C's file and argument arrays use the file-lines representation.
Run `bun test js/tests/{objpak,standard-input,java-nio}.test.js` for the
[100 tests](data/2026-12-20/args42-green.log.gz). Check Rust execution and
historical profiles separately on the hosted runner.

## Dictionary reference

The [link check at a350b0a6](data/2026-12-20/links-50638939282.log.gz)
reported HTTP 403 at line 616 for the unversioned
`https://rosettacode.org/wiki/Unixdict.txt`. Lines 726–728 show the
challenge on the catalog API. The [next check](data/2026-12-20/links-50640552018.log.gz)
repeated it at lines 625 and 728–730. The original host no longer serves
the required list. Semordnilap revision 417610 names the mirror used by
the [dictionary instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks).
Pin that revision and retain the digest comparison for the file itself.
The checker still rejects unverified URLs. Exercise all three documentation
paths with the catalog challenge in
`bun test js/tests/{recheck-broken-links,links-workflow}.test.js`.
Compare the [reproduction](data/2026-12-20/links42-red.log.gz) with the
[30 passing tests](data/2026-12-20/links42-green.log.gz).

The [PR pipeline at 4025daf9](data/2026-12-20/pipeline-50640552268.log.gz)
passed 4,887 Bun tests and skipped two at lines 19968–19970. The required
inventory still failed at lines 288, 486 and 20284–20285. The five writer
changes exercise existing inputs, so they leave the inventory counts unchanged.

## Word signatures and shortest paths

For pages 1392, 7030 and 14324, group the words by their sorted letters.
Resolve hash collisions against the signature, compare positions for derangement
and keep repeated letters when subtracting a candidate from a phrase.
For the generator, use four seeds and choose a two-word answer maximizing
the length of its shorter word. The repeated seed `redred` allows `red red`.
For page 13666, search one-letter substitutions in breadth-first order.
An independent wildcard graph checks shortest paths, including the unreachable
pair `child` and `adult`.

Run the following commands with the [dictionary](../../../examples/rosetta/priority.md#unix-dictionary-tasks).

```sh
bun test js/tests/rosetta-progress.test.js -t 'page (1392|7030|14324|13666)$'
bun experiments/issue-57-session/priority-probes.mjs - 1392 7030 14324 13666
bun experiments/issue-57-session/dictionary.mjs - .cache/unixdict.txt 1392 7030 14324 13666
```

The JavaScript translator passed all 68 checks on the smaller inputs and
68 on the full list. The [anagram results](data/2026-12-20/anagrams43-full.log.gz)
give six groups of five, one longest derangement and four phrases.
The [ladder results](data/2026-12-20/ladder44-full.log.gz) give shortest paths
of 3, 7 and 5 changes, plus the unreachable pair. The smaller inputs also
passed ES5 in Bun and seven additional native targets per page. The full
input runner now reports [counts by direction](data/2026-12-20/report44.log.gz).
Set `ROSETTA_VERBOSE=1` to see the individual outputs.

## Single interpolated fields

At a350b0a6, both translators lost the interpolation node on line 109 of
the ontology in [group 3](data/2026-12-20/job-156259715777.log.gz) lines
2208–2226 and [group 4](data/2026-12-20/job-156259715831.log.gz) lines
2232–2250. The fallback spelling `String(n)` only recovered a single field
in a declaration, assignment or return value. Recover it in comparisons
and arguments after processing print operations and concatenations. Honor
a shadowed conversion function. Run
`bun test js/tests/language-versions.test.js -t 'single fields inside'`
to compare the [reproduction](data/2026-12-20/single45-min-red.log.gz) and
[regression](data/2026-12-20/single45-min-green.log.gz). The Rust suite has
the same examples. All [three guessing games](data/2026-12-20/single45-green-es5.log.gz)
passed ES5 read-back and execution through the JavaScript engine, along with
[184 tests](data/2026-12-20/single45-versions.log.gz) of language versions,
integer arithmetic and counters.

## Generated argument examples

The [complete run at d2344608](data/2026-12-20/manual-50634477471.log.gz)
reported ten argument failures at lines 97092–97104 and the unresolved
inventory at 160532–160534. Adding the argument writers at 87f473af
introduced five generated files that were missing at b5f4ba84. The
[Rust job](data/2026-12-20/job-156267407812.log.gz) stopped at lines
757–762 before compiling. The [manual Bun job](data/2026-12-20/job-156267407811.log.gz)
at lines 2274–2281 and 3178 and [draft run](data/2026-12-20/pipeline-50642271899.log.gz)
at lines 12466–12473 and 13383 failed both the requirements and golden tests.

Reproduce the [five missing files](data/2026-12-20/args45-drift.log.gz) with
`bun examples/programs/write-translations.mjs --check`. Regenerate and
recheck the examples and rebuild the parity manifest. The
[golden](data/2026-12-20/args45-gold.log.gz) and
[requirements](data/2026-12-20/args45-requirements.log.gz) tests passed,
as did all five targets in [standalone](data/2026-12-20/args45-native.log.gz)
and [common library](data/2026-12-20/args45-library.log.gz) modes. The
[manifest](data/2026-12-20/args45-check2.log.gz) now covers 4,569 entries
with the same 33 known gaps. Recheck the two engines in hosted CI.

The [strict inventory](data/2026-12-20/args45-inventory.log.gz) counts
1,018 inputs in each of the four languages. The four additions move from
absent to partial. It still rejects 775 absent and 392 partial contracts.

## Word wheels and unsorted dictionaries

Page 12953 counts words using each tile no more often than supplied.
For the optional search, group nine-letter entries by sorted letters,
then extend distinct subsets one tile at a time. When the tile repeats,
only extend the previous additions. Count an anagram once for each
possible center in it. The independent check crosses out tiles one at a
time. The [full run](data/2026-12-20/wheel46-full.log.gz) passed 17 checks.
The [reference results](data/2026-12-20/wheel46-ref.log.gz) contain
17 answers to the K puzzle and two best grids with 215 solutions each.
Both have A in the middle.

Page 14308 needs the unsorted words.txt list. Use case-sensitive equality,
which preserves the distinction between proper nouns and other entries.
Each word looks up its reverse in earlier entries. Check the actual string
in each bucket and skip duplicates before printing a pair. The small cases
include a palindrome, six-letter reversals, mixed case, punctuation, duplicates
and an emoji. The [full run](data/2026-12-20/pairs47-full.log.gz) found
17 pairs among 466,550 entries. It passed all 17 checks through the
JavaScript engine.

Use the [pinned dictionary instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
to set `UT_WORDS`, then run the following commands.

```sh
bun experiments/issue-57-session/dictionary.mjs - .cache/unixdict.txt 12953 14308
bun experiments/issue-57-session/priority-probes.mjs - 12953 14308
bun test js/tests/rosetta-progress.test.js -t 'page (12953|14308)$'
```

The [inventory](data/2026-12-20/state48-inventory.log.gz) records 1,020
inputs per priority profile. Both pages still need the other profiles.

## Java closure factories and process arguments

The [complete run at a350b0a6](data/2026-12-20/manual-50638929157.log.gz)
records the two ES5 failures at 106355–106356 and 108730–108731 and the
argument failures at 108842–108853. The dictionary and text checks passed
in 454 seconds at line 29039. At 99422d46 the
[PR pipeline](data/2026-12-20/pipeline-50644003038.log.gz) passed 4,895
Bun tests at line 19894. Line 20210 reports only the inventory failure.
The [hosted Rust run](data/2026-12-20/job-156270774620.log.gz) reached
the grammar tests. Lines 11832–11834 list two Java mismatches for
closures-value-capture and function-composition.

The Rust emitter registered Java closure factories while writing functions.
Checking for arguments at the entry point replaced its single state object,
erasing those factories. In the opposite direction the closures could erase
the argument setup. The parser used the same storage logic. Keep a separate
value per type in both. The small reproduction extracts the actual emitter
methods and interleaves those accesses without building the workspace.

```sh
bash experiments/issue-57-session/dialect-state.sh 99422d46
bash experiments/issue-57-session/dialect-state.sh
bun test js/tests/arrow-functions.test.js
UT_TRACE_GOLDENS=1 cargo test -j 1 --test grammar matches_every_golden_file_for_all_targets
```

Compare the [failure](data/2026-12-20/state48-red.log.gz) and
[corrected access](data/2026-12-20/state48-green.log.gz). Both engines
have a regression combining a captured value and process arguments.
All [15 JavaScript tests](data/2026-12-20/state48-js.log.gz) passed, as did
[native Java execution](data/2026-12-20/state48-native.log.gz) with an
empty argument, an emoji and a space. The Rust golden test now prints the
expected and emitted programs on request. The hosted runner checks the
complete Rust translator.

## From 1,020 to 1,024 inputs

The [hosted Rust run](data/2026-12-20/job-156274547332.log.gz) at
65de3281 passed the mixed Java program at line 11599 and the complete
golden comparison at line 11850. The [PR run](data/2026-12-20/pipeline-50645238279.log.gz)
passed 4,898 Bun tests at line 19747. Line 20063 identifies the task inventory
as the remaining failure.

Four additions each passed 17 checks through the JavaScript engine. Use
the pinned dictionaries from [the example instructions](../../../examples/rosetta/priority.md#unix-dictionary-tasks)
to reproduce both sizes of the spelling task.

```sh
bun experiments/issue-57-session/priority-probes.mjs - 9163 10475 11872 21269
ROSETTA_VERBOSE=1 UT_BNC=.cache/bnc.txt bun experiments/issue-57-session/dictionary.mjs - .cache/unixdict.txt 9163
bun test js/tests/rosetta-progress.test.js -t 'page (9163|10475|11872|21269)$'
bun experiments/issue-57-session/build-priority.mjs --check
```

- [I before E](data/2026-12-20/spelling49-run.log.gz) checks each clause
  separately and requires strictly more than twice as many matches as
  exceptions. The [full lists](data/2026-12-20/spelling49-full.log.gz)
  give 465 to 213 and 13 to 24 for unixdict. Weighting by occurrence
  in the British National Corpus gives 8,192 to 4,826 and 327 to 994.
  Only the first unweighted clause passes. Check the digest before
  decoding the Latin-1 file and only process three-field frequency rows.
- [Heronian triangles](data/2026-12-20/heron50-run.log.gz) compares
  Heron's formula with a squared cross product for sides up to 200.
  There are 517 primitive triangles, six of area 210. The first ten
  are ordered by area, perimeter and largest side.
- [Changing the loop index](data/2026-12-20/jump51-run.log.gz)
  doubles it on each prime, then increments once. Starting at 42,
  the 42nd result is 99,504,028,301,131.
- [Zigzag numbers](data/2026-12-20/zig53b-run.log.gz) compares up-down
  permutations through size five and exact counts through size 30.
  An independent split at the maximum checks the Entringer recurrence.
  The [first run](data/2026-12-20/zig53-run.log.gz) allowed repeats
  such as 121 and 131 because rejecting a digit also cleared its
  ancestor's mark. Clear it only when leaving the chosen branch.

The [fixture checks](data/2026-12-20/zig53-batch.log.gz) and
[regeneration check](data/2026-12-20/zig53-pins.log.gz) passed.
The [inventory](data/2026-12-20/zig53-inventory.log.gz) records 626
populated tasks, 398 partial tasks and 769 missing tasks. Additional
native checks do not substitute for the independent source files.

### Doubling a local variable

The [three failed native comparisons](data/2026-12-20/jump51-extra-11872.log.gz)
on page 11872 shared a narrowing error. Compare the
[operation](data/2026-12-20/jump51-meta.log.gz) at lines 728–745
with the [Java declaration](data/2026-12-20/jump51-generated.log.gz)
at line 41. The writers widened a multiply by two and missed adding
the variable to itself. Reproduce the failure even with a small return
value by doubling 1 a total of 32 times inside the function.

```sh
bun test js/tests/integer-arithmetic.test.js -t 'self-addition'
ROSETTA_VERBOSE=1 bun experiments/issue-57-session/probe-rosetta-targets.mjs 11872 c,cpp,java
bun examples/programs/write-translations.mjs --check
```

See the [regression](data/2026-12-20/jump51-red.log.gz) at line 13,
[19 passing tests](data/2026-12-20/jump51-green.log.gz) and
[three native reruns](data/2026-12-20/jump51-extras.log.gz).
The [historical Java test](data/2026-12-20/java52-red.log.gz)
at lines 12 and 37 also exposed a version guard excluding Java 1.4.
Both engines now use long arithmetic and check array positions and
lengths with Integer.parseInt(Long.toString(x)) on Java 1.4 and 5,
which predate Math.toIntExact. The [174 focused tests](data/2026-12-20/java52-green2.log.gz)
and golden comparisons passed. The [later comparison](data/2026-12-20/perl76-test.log.gz) includes all Java examples.
The [local replay](data/2026-12-20/java52-native.log.gz) used Java
1.4 source on a current JDK. CI also runs the test with the historical JDK.

## From 1,024 to 1,026 inputs

Page 2190 exercises a numbered menu with all four choices, no choices,
invalid entries, retry and closed input. The reader needs to distinguish
a CRLF ending from a carriage return at EOF. Page 7581 parses the argument
vector, including grouped flags, attached and separate values, a missing
value, Unicode, empty operands and the end of options. It never invokes
the command in the example.

```sh
bun experiments/issue-57-session/priority-probes.mjs - 2190 7581
bun test js/tests/member-calls.test.js -t 'native overloads'
bun --smol test js/tests/rosetta-progress.test.js -t 'documents every|page (2190|7581)$'
bun --smol experiments/issue-57-session/build-priority.mjs --check
bun --smol scripts/check-rosetta.mjs inventory
```

The [first C++ run](data/2026-12-20/choice54-extra-2190.log.gz) failed
at line 2. At the menu label, both readers treated std::to_string(i + 1)
as an opaque call, losing the [interpolation](data/2026-12-20/cpp54-meta.log.gz).
The [regression](data/2026-12-20/cpp54-red.log.gz) failed at line 11.
Checking only the result type would also accept promoted characters
and booleans. Both readers now check the operands of each arithmetic
operation. The [24 focused tests](data/2026-12-20/cpp54-green.log.gz),
[C++ replay](data/2026-12-20/cpp54-rerun.log.gz) and
[parity inventory](data/2026-12-20/cpp54-check2.log.gz) passed.

| Page | Four-language checks through JavaScript           | Extra targets                                           | ES5 on Bun                                     |
| ---- | ------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------- |
| 2190 | [17 passed](data/2026-12-20/choice54c-run.log.gz) | [7 passed](data/2026-12-20/choice54c-extra-2190.log.gz) | [passed](data/2026-12-20/choice54c-es5.log.gz) |
| 7581 | [17 passed](data/2026-12-20/options56-run.log.gz) | [7 passed](data/2026-12-20/options56-extra-7581.log.gz) | [passed](data/2026-12-20/options56-es5.log.gz) |

The regeneration loop previously missed 20 hand-written contracts.
The test now checks all four sources for each of those files and checks
the page IDs against the documentation. The test and builder share the
same list of generators. See the [26 checks](data/2026-12-20/registry55-test.log.gz),
[latest cases](data/2026-12-20/options56-batch.log.gz) and
[380 regenerated contracts](data/2026-12-20/options56-pins.log.gz).
The [inventory](data/2026-12-20/options56-inventory.log.gz) records 626
populated tasks, 400 partial tasks and 767 missing tasks.

### Earlier hosted failures

In [run 50642263246](data/2026-12-20/pipeline-50642263246.log.gz) the
requirements and golden checks failed at lines 11994 and 12891. Lines
20338–20342 show five missing command-line examples. After regeneration,
[run 50643993823](data/2026-12-20/pipeline-50643993823.log.gz) passed
4,895 Bun tests at line 31320. The Rust golden mismatch at lines
21584–21599 was the [Java state collision](#java-closure-factories-and-process-arguments)
reproduced above. Both runs also failed the mandatory inventory.

The [Rust job on 8717610f](data/2026-12-20/job-156282151373.log.gz)
stopped before compiling at line 815. The self-addition change left
[stale hashes](data/2026-12-20/options56-mismatch.log.gz) for both
wide-accumulator modules at line 85 of inventory-5.jsonl. Reproduce
on that revision with `bun scripts/build-parity-inventory.mjs --check`.
Regenerating the inventory in 01375e43 updated those hashes along with
the C++ readers. The [same Bun check](data/2026-12-20/options56-parity.log.gz)
passed locally for all 4,569 entries, with 33 known gaps. Check both
the manifest and the fixtures before pushing any further reader changes.

Both [Bun failures](data/2026-12-20/job-156282151421.log.gz) at lines
4919 and 7616 came from the same hashes. The [focused rerun](data/2026-12-20/options56-retest.log.gz)
passed both tests.

## License checkout times

Page 1404 asks for the maximum number of concurrent licenses and every
time the log reaches it. The programs read a file in event order, even
when several checkouts have identical timestamps. JavaScript and Go
clear the previous list when the count rises to a new maximum. Python
replays the file after counting and Rust scans again from the first peak.
An independent count of OUT and IN events checks the final balance.

The [reproduction](../../../examples/rosetta/priority.md#maximum-licenses-in-use)
checks both the archive and extracted file by digest. For 10,000 events,
the [full replay](data/2026-12-20/reports57-full.log.gz) passed all 17
comparisons through the JavaScript engine. All four programs reported
99 at 08:39:34 and 08:40:40 on October 3, 2008. The small cases cover
an empty log, a missing final newline, CRLF and repeated peaks. See
[seven additional profiles](data/2026-12-20/reports57-extra-1404.log.gz)
and [ES5 on Bun](data/2026-12-20/reports57-es5.log.gz). The hosted
file I/O job also replays the full file through the Rust translator.
[Regeneration](data/2026-12-20/reports57-pins.log.gz) passed. The
[inventory](data/2026-12-20/reports57-inventory.log.gz) still fails
with 626 populated tasks, 401 partial and 766 absent.

## Regenerating formatted inputs

At 8717610f the [PR run](data/2026-12-20/pipeline-50647237380.log.gz)
reported the two stale accumulator digests at lines 14643 and 17736.
The inventory failed independently at line 484. At 321bb944 the
[direct run](data/2026-12-20/pipeline-50649071325.log.gz) and
[PR run](data/2026-12-20/pipeline-50649081411.log.gz) stopped at
lines 866 and 1238 respectively. Both named page 7581, also visible
at line 331 of the [lint job](data/2026-12-20/job-156286255389.log.gz).
The earlier comparison parsed JSON before checking equality. Consequently
it accepted multi-line argument lists even when the formatter would
collapse them. The pipeline skipped the engine jobs on this revision.
Inventory failures at lines 472 and 780 still prevent release.

Reproduce with `node_modules/.bin/prettier --check examples/rosetta/7581.json`
on 321bb944. Run `bun experiments/issue-57-session/build-priority.mjs --check`
after 6c0ada76. It applies the repository formatter to the generated
text and checks bytes. The [old file](data/2026-12-20/format59b-red.log.gz)
failed that check. Only page 7581 changed. All 381 generated inputs
passed under [Bun](data/2026-12-20/format59b-bun.log.gz) and
[Node](data/2026-12-20/format59b-check.log.gz).

## Ordered maps and shared records

The [earlier translation](data/2026-12-20/maps58-red.log.gz) could not
read the I/O module. Its dependency and three ordered maps require two
different kinds of copying. The [module check](self-translation.md#ordered-maps-from-a-json-import)
compares both lookup directions with the real exports. A [regression](data/2026-12-20/maps58-shadow-red.log.gz)
also found that naming the filtered map `key` or `value` hid it inside
the generated Rust loop. The reader now rejects both collisions.
[Focused checks](data/2026-12-20/maps58-capture.log.gz),
[150 related tests](data/2026-12-20/maps58-suite.log.gz),
[the native probe](data/2026-12-20/maps58-native2.log.gz) and
[parity inventory](data/2026-12-20/maps58-check2.log.gz) passed.
The [full audit](data/2026-12-20/maps58-audit.jsonl.gz) added
`js/src/meta/io.js` without losing any module. It still exits 1 with
440 unsupported files. The 29 successes include 16 JavaScript modules,
eight Rust modules and five TypeScript declarations.

## File edits and appending lines

The [PR run on ee8eecf8](data/2026-12-20/pipeline-50650009891.log.gz)
passed 4,934 Bun tests at line 19935. Lines 773–775 and 20251 report the
incomplete inventory as the only failing prerequisite.

Four more cases compare the resulting files and console output. Run
`node experiments/issue-57-session/cache-pinned-revisions.mjs 14165`
and then `UT_TRACEBACK_SAMPLE=1 bun experiments/issue-57-session/priority-probes.mjs - 6683 9630 14165 7117`.
The traceback replay checks all four matching blocks from revision 417606.
For the other programs the small runs cover case preservation, missing
or repeated options, signed sums, empty files, CRLF and repeated updates.

| Page  | Four-language runs through the JavaScript engine              | Other native targets                                           | ES5 readback on Bun                             |
| ----- | ------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------- |
| 6683  | [Read configuration](data/2026-12-20/config60b-run.log.gz)    | [Seven profiles](data/2026-12-20/config60b-extra-6683.log.gz)  | [Passed](data/2026-12-20/config60b-es5.log.gz)  |
| 9630  | [Edit CSV](data/2026-12-20/csv61a-run.log.gz)                 | [Seven profiles](data/2026-12-20/csv61a-extra-9630.log.gz)     | [Passed](data/2026-12-20/csv61a-es5.log.gz)     |
| 14165 | [Search paragraphs](data/2026-12-20/trace62a-run.log.gz)      | [Seven profiles](data/2026-12-20/trace62a-extra-14165.log.gz)  | [Passed](data/2026-12-20/trace62a-es5.log.gz)   |
| 7117  | [Rewrite configuration](data/2026-12-20/append64-run2.log.gz) | [Seven profiles](data/2026-12-20/rewrite63a-extra-7117.log.gz) | [Passed](data/2026-12-20/rewrite63a-es5.log.gz) |

At b86355ba, read lines into `rows` with `read_file_lines("input.txt")`
and call `rows.append("extra")`. Reading the declaration had excluded
the result from growable arrays before type inference. All three
[translations from Python](data/2026-12-20/rewrite63a-run.log.gz) rejected
the member call. The [small regression](data/2026-12-20/append64-red.log.gz)
reproduces it at line 11. Both engines now recognize this specific file
operation as producing an array and store the element like an array literal.
The scalar `read_file` still rejects the same member.

The [first native rerun](data/2026-12-20/append64-run.log.gz) then failed
at line 2 with E0596. A text vector initialized by a call went through
the general Rust declaration writer, which ignored element writes for
this type. Both writers now honor the inferred mutation. The matching
tests in `rust_texts.rs` and `rust-texts.test.js` require a mutable vector,
an owned string and the same meaning after reading each translation.
All [52 selected tests](data/2026-12-20/append64-tests.log.gz),
[fixture checks](data/2026-12-20/append64-pages.log.gz),
[385 generated files](data/2026-12-20/append64-pins.log.gz) and
[parity inventory](data/2026-12-20/append64-checkbun.log.gz) passed.
The [full inventory](data/2026-12-20/append64-inventory.log.gz) now has
1,031 inputs for each priority language, 626 populated tasks, 405 partial
and 762 absent. Full acceptance still fails.

## Time spent on full dictionaries

In the [65de3281 run](data/2026-12-20/manual-50645227725.log.gz)
all six priority groups passed in 584–930 seconds. Lines 94291 and
124244 record the historical Java checks. The remaining failures were
the inventory at lines 165181–165183 and the scalar group at line 8886.
The [individual job](data/2026-12-20/job-156278316285.log.gz) shows
page 14308 alone took 724 seconds (lines 2234–2236), followed by 143
seconds on 20589. All 25 dictionary tasks passed in both engines.
The scalar checks completed only seven of 23 pages before the 1,380
second budget expired at line 2277.

Reproduce with `bash scripts/check-cross-language.sh rosetta-text-scalars`
at 65de3281 on a provisioned runner. The group previously ran the full
dictionaries between slicing and scalar checks. Separate jobs now read
each [primary file](../../../examples/rosetta/priority.md) under the
same deadline. The original unfiltered command still runs all pages.
The [old workflow](data/2026-12-20/dict64-before.log.gz) failed the
new coverage test. The [partition check](data/2026-12-20/dict64-shards.log.gz)
now accounts for every page exactly once and [55 workflow checks](data/2026-12-20/dict64-core.log.gz)
passed. The runner rejected an [unknown group](data/2026-12-20/dict64-check-name.log.gz)
and [wrong file content](data/2026-12-20/dict64-check-digest.log.gz).

## File operations and observable changes

At 8717610f the [manual workflow](data/2026-12-20/pipeline-50647228602.log.gz)
reported stale parity hashes at line 11842 and failed synchronization and
regeneration at lines 23677 and 26374. The updated hashes in ee8eecf8 passed
both engine jobs. At 3dafb9b8 [the draft checks](data/2026-12-20/pipeline-50651784608.log.gz)
passed 4,940 Bun tests (line 19957). The remaining failure was the inventory
at lines 285 and 483, summarized at 20273.

The [append regression](data/2026-12-20/record65-red.log.gz) failed at
line 11 because the ontology could express replacement but lacked append.
Run `bun test js/tests/standard-input.test.js -t append`. Commit 8f92912e
adds the distinct operation to both engines. The [reader](data/2026-12-20/record65-readers.log.gz)
checks, [byte comparisons](data/2026-12-20/record65-files.log.gz) and
[two simultaneous producers](data/2026-12-20/record65-producers-final.log.gz)
passed. Run `node experiments/issue-57-session/append-record.mjs` to
compare all 128 records. The [runtime notes](../../../common-library/README.md)
discuss the limits of concurrent writes. Page 7796 also passed on
[seven extra targets](data/2026-12-20/record65a-extra-7796.log.gz)
and [ES5](data/2026-12-20/record65a-es5.log.gz).

The original [fixture validator](data/2026-12-20/fs66-red.log.gz)
rejected the unusual filename on line 11 and ignored traversal in the
new fields on line 29. It could observe file bytes but could not distinguish
an empty directory from a missing one. Commit 67c7eaa3 verifies directory
entries and absence, including dangling links, and validates paths before
setup. The [five checks](data/2026-12-20/fs66-fixture2.log.gz) passed.
We supply an absolute temporary directory as the root argument to keep
creation, renames and deletion away from the machine's root directory.

Run `bun test js/tests/standard-input.test.js -t 'path operations'`.
The [missing operations](data/2026-12-20/fs66-readers-red.log.gz) failed
on line 11 before c3b9c11a. Both engines now share the runtime names and
Go linkage data. The [focused check](data/2026-12-20/fs66-readers.log.gz)
and [210 tests](data/2026-12-20/fs66-js2.log.gz) passed. After fixing the
[standalone warnings](data/2026-12-20/fs66-clippy.log.gz), running
`clippy-driver --edition=2024 --crate-type lib --emit=metadata --out-dir /tmp -D warnings common-library/common_library.rs`
exited successfully without diagnostics.

Repeat the [eight programs](../../../examples/rosetta/priority.md#testing-paths)
with `bun experiments/issue-57-session/priority-probes.mjs - 475 476 477 478 479 7456 10265 7796`.
The [JavaScript engine](data/2026-12-20/fs66d-run.log.gz) passed 136 comparisons.
[Native Rust](data/2026-12-20/fs66-map2.log.gz) matched all 25 I/O records
and both maps. The [module audit](data/2026-12-20/fs66-audit.log.gz) still
covers 29 of 469 units. The [4,571 parity entries](data/2026-12-20/fs66d-checkbun.log.gz)
and [393 generated files](data/2026-12-20/fs66-pins.log.gz) matched.
The [full inventory](data/2026-12-20/fs66-inventory.log.gz) failed with
626 populated, 413 partial, 754 missing and zero stale tasks.
Each priority language has 1,039 inputs.

## Frequency lookups and three sequence problems

At f477d2fd four programs per page check the first 100 lengths and
the thousandth length (3,165) for page 21050, ordinary and strong
Achilles numbers and counts by digit length for page 14184, and happy
primes through the first threshold of 1/12 for page 21351.
`node --max-old-space-size=88 experiments/issue-57-session/sequence-reference.mjs`
compares the [expected values](data/2026-12-20/seq67-values.log.gz)
with separately computed distances, powers, totients and prime counts.
`bun experiments/issue-57-session/priority-probes.mjs - 21050 14184 21351`
passed [51 comparisons](data/2026-12-20/seq67a-run.log.gz) through the
JavaScript engine. The [396 generated files](data/2026-12-20/seq67-pins.log.gz)
matched. The [inventory](data/2026-12-20/seq67-inventory.log.gz) counts
1,042 sources per priority language, 626 populated tasks, 416 partial,
751 absent and zero stale.

Before a3df80fd, requesting `constructor` returned a
[function](data/2026-12-20/freq68-red.log.gz) as the task count and
[threw](data/2026-12-20/freq68-phrase-red.log.gz) during form selection.
Ordinary JS property access includes the prototype chain. Rust maps
only expose their stored keys. Check own keys on all three projections.
Run `bun test js/tests/frequency-exports.test.js` and the
`frequency_lookups_use_only_the_corpus_keys` test in `detect_goldens`.
The original [module reader](data/2026-12-20/freq68-mod-red.log.gz)
also refused these modules. The new
[shared rules](self-translation.md#checked-frequency-tables) passed
[219 tests](data/2026-12-20/freq68b-test.log.gz) including the two
complete modules. [Node](data/2026-12-20/freq68mod-check2.log.gz)
and [Bun](data/2026-12-20/freq68mod-checkbun.log.gz) checked all
4,571 parity entries with the same 33 known gaps.

At 8af9db8c the [PR run](data/2026-12-20/pipeline-50654055085.log.gz)
reported 754 absent tasks at line 284. The public API test also failed
at line 15518. Lines 5240–5247 of the [Bun log](data/2026-12-20/job-156304129014.log.gz)
show the 38 exported functions and 29 expected names. The nine new
filesystem operations are present in the implementation and declarations.
The test still required the old list. Reproduce with
`bun test js/tests/translation.test.js -t 'exports the grammar translator'`.
Compare the [failure](data/2026-12-20/freq68-public-red.log.gz) with
[85 passing tests](data/2026-12-20/freq68-public-green.log.gz) after
e7a48d33 retained every earlier name and added all nine to the assertion.

The [combined scalar job at ee8eecf8](data/2026-12-20/job-156292777194.log.gz)
completed all 26 dictionary cases at lines 2234–2240. The job reached
14 of 23 other cases before the 1,380 second limit at lines 2279–2281.
This run predates the separate dictionary jobs in e075ea87.

## Random draws, binary streams and checksums

At 942627a9 the [PR run](data/2026-12-20/pipeline-50655732727.log.gz)
reported 751 absent at line 794. The index assertion failed at lines
18919–18926. The [manual Bun run](data/2026-12-20/job-156308484990.log.gz)
agrees at lines 8194–8201. Three four-language examples had been
added without corresponding entries in the index. Reproduce with
`bun test js/tests/rosetta-progress.test.js -t 'documents every four-language'`.
Commit 5a23510e supplies the missing entries.
The earlier [complete run at ee8eecf8](data/2026-12-20/manual-50650001387.log.gz)
records the scalar timeout at lines 71309–71310, 4,934 passing tests at
142482 and 766 absent tasks at 165125.

Run `bun experiments/issue-57-session/priority-probes.mjs - 2501 2502 6715 7760 1598 9701 12173 1304 8170`.
Each page has 17 comparisons through the JavaScript engine. The hosted
jobs exercise the Rust translator as well.

- [Dice](data/2026-12-20/prob69a-run.log.gz) reject the unused generator state and four of 25 possible pairs. With seed 247665088 the first state hits the rejection boundary. Accepting it changes the first two rolls from 2 and 4 to 2 and 2. [Replay](data/2026-12-20/prob69d-run.log.gz) also checks strict and loose spread limits.
- [Coin extraction and line selection](data/2026-12-20/prob69b-run.log.gz) use recorded platform draws. Compare all four coin biases, and one, three and ten line reservoirs, including a million trials. Run `node experiments/issue-57-session/sampling-reference.mjs` to [verify counts](data/2026-12-20/prob69d-values.log.gz) with a dice table, BigInt generator and independent replacement comparisons.
- [Bit streams and Base64](data/2026-12-20/bytes70b-run.log.gz) use most significant bit first, a partially used final byte and exact binary comparisons. The two Base64 directions cover empty input, both padding lengths, all byte values and the [site icon](https://rosettacode.org/favicon.ico). The stored compressed input and SHA-256 check let the suite run offline.
- [CRC-32 and SEDOL](data/2026-12-20/bytes70d-run.log.gz) check empty and binary files against [zlib](data/2026-12-20/bytes70-crc-reference.log.gz), and eleven supplied codes and twelve invalid identifiers. Before 0a560725, [three paths](data/2026-12-20/bytes70c-run.log.gz) rejected Rust input at lines 2–5. The member reader lacked a zero-argument `.to_string()` operation. The two readers now preserve text and interpolate known integers. Unknown receivers and arguments retain their original calls. Compare [line 11](data/2026-12-20/bytes70-owned-red.log.gz) with [37 passing tests](data/2026-12-20/bytes70-owned-test.log.gz) from `bun test js/tests/rust-texts.test.js`. The Rust regression is in `rust/tests/rust_texts.rs`.

The [index and nine case tests](data/2026-12-20/bytes70-all-test.log.gz)
passed. [405 generated files](data/2026-12-20/bytes70-check.log.gz) matched.
[Node](data/2026-12-20/bytes70-node.log.gz) and [Bun](data/2026-12-20/bytes70-bun.log.gz)
checked 4,571 parity entries with 33 known gaps. The [inventory](data/2026-12-20/bytes70-inventory.log.gz)
counts 1,051 inputs per priority language. 626 tasks have complete input
sets, 425 are partial, 742 are absent and none are stale.

## Directory traversal and symbolic links

On [3dafb9b8](https://github.com/link-foundation/universal-translator/actions/runs/50651775384),
both dictionary jobs and all six priority groups passed, including
the Rust and historical Java argument examples.

The [reader failure](data/2026-12-20/dir71-red.log.gz) at line 11 shows
`listDirectory` losing its capital D in a round trip. Both translators
now read the directory, link and path operations from the common I/O
vocabulary. [114 tests](data/2026-12-20/dir71-standard.log.gz) passed
with `bun test js/tests/{standard-input,translation,rust-texts}.test.js`.
[All 28 I/O rows](data/2026-12-20/dir71-map.log.gz) survived self-translation.
[Node](data/2026-12-20/dir71-parity-node.log.gz) and [Bun](data/2026-12-20/dir71-parity.log.gz)
checked 4,571 parity entries with 33 known gaps.

The [fixture failures](data/2026-12-20/dir71-link-red.log.gz) on lines
12 and 30 exposed a rejection of hidden names and a missing check of link
targets. The [regression tests](data/2026-12-20/dir71-link-green2.log.gz)
also replace a link with a regular file. Run
`bun test js/tests/rosetta-conformance.test.js -t 'Rosetta Code filesystem observations'`.

Run `bun experiments/issue-57-session/priority-probes.mjs - 8307 10192 8068 252 326 11404`
to compare four source programs and their translations through the JavaScript engine.
[Directory entries and backups](data/2026-12-20/dir71a-run.log.gz) passed
51 checks, [suffix filtering](data/2026-12-20/dir71c-run.log.gz) passed 34
and the [size distribution](data/2026-12-20/dir71d-run.log.gz) passed 17.
See the [path assumptions](../../../examples/rosetta/priority.md#testing-paths).
The [index and six pages](data/2026-12-20/dir71-all.log.gz) passed,
[411 files](data/2026-12-20/dir71-check.log.gz) regenerated exactly and
the [inventory](data/2026-12-20/dir71-inventory.log.gz) counts 1,057 inputs
per priority language, 626 complete sets, 431 partial and 736 absent.
The hosted Rust translations for these six pages still need verification.

## Right triangles, file operations and owned C results

[3dafb9b8](data/2026-12-20/manual-50651775384.log.gz) passed all six
priority groups. File I/O hit the 35-minute runner limit at line 4533.
Package downloads alone took 903 seconds for 227 MB (line 3282). The
comparison started at 17:42:15 UTC (3865), reached the binary tests at
17:46:59 (3974), and was still passing at 18:01:02. The same group passed
at 8af9db8c. Stream comparisons now have a separate job. Both groups
retain the same runtime installation and the 35-minute limit. Run
`bun test js/tests/{workflow-reliability,ci-timeouts}.test.js` to check the
[previous grouping](data/2026-12-20/path74-ci-red.log.gz) and
[55 passing assertions](data/2026-12-20/path74-ci-green.log.gz).

At [8af9db8c](data/2026-12-20/manual-50654049276.log.gz), five groups
rejected filesystem operations in both translators. The relevant job logs
show [rename](data/2026-12-20/job-156312798517.log.gz) at line 2197,
[file tests and directory creation](data/2026-12-20/job-156312798541.log.gz)
at 2204 and 2247, [creation and truncation](data/2026-12-20/job-156312798520.log.gz)
at 2198 and 2228, [size](data/2026-12-20/job-156312798540.log.gz) at 2206
and [directory removal](data/2026-12-20/job-156312798560.log.gz) at 2211.
The [draft run at 5166d533](data/2026-12-20/pipeline-50659143826.log.gz)
passed 4,985 Bun tests at line 20036. The inventory failed at line 779.

The [reproduction](data/2026-12-20/path73-red.log.gz) at line 11 exercised
a vocabulary that had been available to five targets. C, C++, Java,
JavaScript ES5, PHP, Perl and Ruby now use the same eleven operations.
[Perl](data/2026-12-20/path73-perl.log.gz) mixed decoded text with byte paths.
Encoding system paths and decoding standard streams fixed the non-ASCII
filename in [18 comparisons](data/2026-12-20/path73-perl2.log.gz).
[Java](data/2026-12-20/path73-java.log.gz) narrowed file sizes and
[additional examples](data/2026-12-20/path73-extra.log.gz) mixed element
widths, array literals and scalar types. The emitters now preserve wide
file sizes and use matching byte arrays. Check [Java](data/2026-12-20/path73-java2.log.gz),
[C++](data/2026-12-20/path73-cpp.log.gz), [binary I/O](data/2026-12-20/path73-bytes.log.gz)
and [random draws](data/2026-12-20/path73-java3.log.gz).
[Bun ran 26 ES5 outputs](data/2026-12-20/path73-es5c.log.gz). The local
[Node 0.10 executable](data/2026-12-20/path73-es5b.log.gz) could not start.
The historical runtime still requires a hosted check.

The [C regression](data/2026-12-20/path74-red.log.gz) at lines 13–18
returned a list from a scalar function and used the call to initialize
an array. Returning pointers to stack arrays or scoped allocations would
leave dangling references. The C runtime copies the logical elements into
a result owned by the caller. The reader verifies storage declarations and
the length passed for a file buffer. The [zero-length check](data/2026-12-20/path74-zero.log.gz)
returned zero with C11 pedantic errors enabled. Repeat the
[seven native comparisons](data/2026-12-20/path74-c2.log.gz) with
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 11404 c`
and pages 1598, 9701, 12173, 2501, 2502 and 8170. Run
`bun test js/tests/{real-numbers,standard-input,translation,integer-arithmetic,rust-texts,rosetta-conformance,io}.test.js`
for [258 passing tests](data/2026-12-20/path74b-test.log.gz). The corresponding
Rust cases are in `rust/tests/ontology.rs`.

Page 7335 counts primitive triangles and all perimeter multiples.
The side enumeration checks a small independent case. Run
`node examples/rosetta/count-right-triangles.mjs` to compare Euclid's
construction with an enumeration by factors of the half perimeter.
[Both counts](data/2026-12-20/int72b-extra.log.gz) agree through 100 million
(113,236,940 triples of which 7,023,027 are primitive).
[Ten textual targets and two binaries](data/2026-12-20/int72b-run.log.gz)
were probed through the JavaScript engine. The
[inventory](data/2026-12-20/path73-inventory.log.gz) has 627 populated
sets, 431 incomplete, 735 absent, none stale and 1,058 inputs per priority
language. Native verification of every profile remains open.

## Array lengths, subset witnesses and independent searches

At d18c2c66 [the inventory](data/2026-12-20/sum75-inventory.log.gz)
counted 627 populated sets, 433 partial and 733 missing.
Use `bun experiments/issue-57-session/priority-probes.mjs - 11682 8305 3847 11933 14386 21122`
to repeat six comparisons. Each task ran 17 checks through the JavaScript
translator, including each of the twelve ordered language pairs.
The [fixture checks](data/2026-12-20/seq76-tests.log.gz) also compare the
checked-in programs and expected observations with their definitions.

- [Pythagorean quadruples](data/2026-12-20/quad75-run.log.gz) enumerates
  positive sides up to hypotenuse 2,200. A table of sums of two squares
  independently checks the reduction of even inputs by powers of two.
- The [subset problem](data/2026-12-20/sum75-run.log.gz) failed Rust to Go
  at line 1. A local `len` hid the Go length operation. Renaming just
  the bindings [still lost the library call](data/2026-12-20/sum75-details.log.gz)
  at lines 15–18. Normalizing the trailing underscore reintroduced the
  collision during type inference. Both readers now preserve the unshadowed
  library identity before normalization. Run `bun test js/tests/identifiers.test.js -t 'Go slice'`
  and `cargo test -j 1 --test identifiers separates_go_slice_builtins`.
  Compare the [failure](data/2026-12-20/sum75-red.log.gz), [50 passing checks](data/2026-12-20/sum75-green.log.gz)
  and [31-word witness](data/2026-12-20/sum75d-run.log.gz).
- [Deconvolution](data/2026-12-20/deconv76-run.log.gz) uses forward
  convolution to check both published inputs and fractional coefficients.
  The programs use the first or last nonzero pivot with a common denominator.
  The cases stay within the portable integer range and include a zero kernel.
- [Magic 8 Ball](data/2026-12-20/magic76-run.log.gz) uses original text for
  [ten positive, five uncertain and five negative replies](https://en.wikipedia.org/wiki/Magic_8_Ball).
  Replay all 20 indices, a Unicode question, CRLF, a blank line and EOF.
  There must be exactly one draw per nonempty question.
- [Erdős–Nicolas numbers](data/2026-12-20/prefix76-run.log.gz) finds
  the first eight even inputs and their divisor counts. A [separate sieve](data/2026-12-20/divisors76b.log.gz)
  visits every integer through three million, including odd candidates.
  The eighth result is 1,571,328 with 115 terms.
- [No prime sums](data/2026-12-20/seq76a-run.log.gz) follows the definition,
  worked example and linked sequences. The task list's double negative
  conflicts with all three. Every subset sum must be nonprime. An empty
  subset of earlier terms checks the candidate itself. The four programs
  find eight terms for each variation. Run `node examples/rosetta/no-prime-sums.mjs`
  for the [timed extension](data/2026-12-20/seq76-count2.log.gz). It uses
  overlapping sieve blocks and verifies all 1,023 nonempty subsets per
  variation by trial division. The tenth terms are 10,467,660, 78,060,135
  and 40,768,260 respectively. A [simple sieve](data/2026-12-20/seq76-sieve.log.gz)
  also agrees through nine terms in each sequence.

Page 21340 starts with 1 because its first step is the higher even multiple 4. Both searches stop on a requested count. Compare the first six and seven
with `node examples/rosetta/count-self-contained.mjs`. The [bounded oracle](data/2026-12-20/collatz76-count.log.gz)
records 19,151 reaching 1,417,174 in 61 steps. The [123-profile check](data/2026-12-20/collatz76-all.log.gz)
runs translated JavaScript and checks read-back. The separate [native probe](data/2026-12-20/collatz76-run.log.gz)
covers ten textual targets and two binaries. The [inventory](data/2026-12-20/seq76-inventory.log.gz)
at 692d0417 has 628 populated sets, 437 incomplete and 728 absent. Each
priority language has 1,065 inputs. Full native verification remains open.

## Hosted failures and corrections

The earlier filesystem failures appeared in five groups. See [file size](data/2026-12-20/job-156313493159.log.gz)
line 2212, [directory creation and truncation](data/2026-12-20/job-156313493167.log.gz)
lines 2197 and 2227, [rename](data/2026-12-20/job-156313493194.log.gz) line
2208, [directory checks](data/2026-12-20/job-156313493201.log.gz) lines 2205
and 2248 and [removal](data/2026-12-20/job-156313493212.log.gz) line 2192.
Those runs preceded 85e1c285. The [next manual run](data/2026-12-20/pipeline-50662286110.log.gz)
at line 2104 and [PR run](data/2026-12-20/pipeline-50662295686.log.gz)
at line 3114 reported `prefer-template` at count-right-triangles.mjs line 19.
Commit 2f8ca914 uses a template literal.

At d18c2c66 the [Rust job](data/2026-12-20/job-156332753627.log.gz)
stopped at lines 761–763 before building. Both emitters select UTF-8 for
operations with a path argument. Existing Perl read-lines and write-file
examples still lacked these directives. Reproduce the [two differences](data/2026-12-20/perl76-red.log.gz)
with `bun examples/programs/write-translations.mjs --check`. Commit 532931cd
refreshes only those two examples. The [shared golden comparison](data/2026-12-20/perl76-test.log.gz)
and [both Perl executions](data/2026-12-20/perl76-native.log.gz) pass.
Run `bun examples/programs/verify-native.mjs --require-all --jobs=1 --tasks=read-a-file-line-by-line,write-entire-file perl`.

## Reversal transcripts and Python compatibility

For page 4426 the task supplies a jumbled starting list. We use 213678954
for all three runs. A slice-based oracle checks every board and prompt
against the four implementations that swap pairs. The six-move game and
nine-move game test scoring, including a one-digit move and two cancelling
moves. Empty input stops play without claiming a score. Repeat the
[17 checks](data/2026-12-20/game77-run.log.gz) with
`bun experiments/issue-57-session/priority-probes.mjs - 4426`. The
[six extra targets](data/2026-12-20/game77-extra.log.gz) and
[ES5](data/2026-12-20/game77-es5.log.gz) also passed. At adad86b7 the
[inventory](data/2026-12-20/game77-inventory.log.gz) counts 628 populated,
438 partial, 727 missing and no stale fixtures. Each priority language has
1,066 sources.

At d18c2c66 the [Bun job](data/2026-12-20/job-156332753590.log.gz) lines
3261, 4914 and 7562 and [draft run](data/2026-12-20/pipeline-50663205730.log.gz)
lines 3240, 4923 and 7227 found stale goldens and parity hashes. Refreshing
the Perl goldens alone left outdated hashes for those files and six Go
binding and array implementation files in the paired modules. Compare the
[original difference](data/2026-12-20/sync77-diff.log.gz) with the
[three regression tests](data/2026-12-20/sync77-test.log.gz) after cd723beb.
Run `bun scripts/build-parity-inventory.mjs --check` after regenerating
translations to catch either source of drift.

The [native job](data/2026-12-20/job-156332753617.log.gz) lines 3954–3960
failed to import byte I/O under Python 2.7 because the directory helpers
introduced a module-level dependency on pathlib. Commit adad86b7 imports
Path only when resolving a path. Python 3.5 uses its strict default and
receives a string for filesystem encoding. Run
`bun test js/tests/common-library.test.js -t 'without pathlib'` to reproduce
the [import error](data/2026-12-20/py77-red.log.gz) with the module disabled.
The [library tests](data/2026-12-20/py77-green.log.gz), [byte test](data/2026-12-20/py77-bytes.log.gz)
and [path case](data/2026-12-20/py77-path.log.gz) pass under local Python 3.
The legacy runtime needs separate hosted verification.

## Prefix flips, digit products and primorials

Run `bun experiments/issue-57-session/priority-probes.mjs - 13100 14139 10673`.
Each page passed 17 local checks with the JavaScript engine and separate
checks for ES5, C, C++, Java, PHP, Ruby and Perl.

- [Pancake numbers](data/2026-12-20/cakes78-run.log.gz) use breadth-first
  search from the sorted stack. Flips are reversible, so first discovery
  gives the minimum distance. The four programs use decimal stack keys.
  [An independent string search](data/2026-12-20/cakes78-confirm.log.gz)
  counts every permutation up to size nine and verifies the maximum and a
  greedy sort for each witness. Stack 536142 takes nine greedy flips but
  seven optimal flips. The optional search beyond size 16 remains open.
- [Rhonda numbers](data/2026-12-20/rhonda78-run.log.gz) compare digit
  products with the base times the sum of prime factors with multiplicity.
  The [prime-power sieve](data/2026-12-20/rhonda78-confirm.log.gz) checks
  the first ten hits for all 24 composite bases through 36. The largest
  tenth hit is 244713 in base four, inside the search limit of 250000.
- [Primorials](data/2026-12-20/prim78-run.log.gz) use segmented sieving
  and outward rounding. Multiplication by the next positive prime preserves
  both bounds. Scaling the endpoints down rounds the lower endpoint down
  and the upper endpoint up. A digit count is accepted only if both agree.
  [Full integer products](data/2026-12-20/prim78-confirm.log.gz) confirm
  all six counts, including 6,722,809 digits at one million primes.

The [inventory](data/2026-12-20/tags78-inventory.log.gz) now has 1,069
inputs per priority language. It still rejects 441 partial and 724 absent
contracts. The [module audit](self-translation.md#numeric-annotations)
independently checks the annotation correction.

### Hosted checks through 2eeadcae

The [earlier paired run](data/2026-12-20/manual-50655727785.log.gz) failed
the documentation test at line 138887 and five groups of filesystem
translations. The [next run](data/2026-12-20/pipeline-50663197396.log.gz)
recorded the Perl golden drift at lines 26218–26219 and the legacy import
failure at line 24160. After the golden update, the
[Bun job](data/2026-12-20/job-156337402680.log.gz) at lines 4976 and 7583
and the [Rust job](data/2026-12-20/job-156337402710.log.gz) at line 829
still rejected stale inventory hashes. The
[native job](data/2026-12-20/job-156337402762.log.gz) at lines 3948–3954
still lacked pathlib. The [draft run](data/2026-12-20/pipeline-50664725361.log.gz)
was cancelled. The [replacement](data/2026-12-20/pipeline-50665447246.log.gz)
passed 4,999 Bun tests at line 20266. Only the mandatory task inventory
failed at line 20582 in that draft run.

## Calendar conversions and C++ decimal formatting

Reproduce the four-program checks with
`bun experiments/issue-57-session/priority-probes.mjs - 11417 5187 5331 12206`.
All four pages passed 17 checks each in the JavaScript engine. The probes
also checked translation into C, C++, Java, PHP, Ruby, Perl and ES5 separately.
The [calendar tests](data/2026-12-20/dates79d-all.log.gz) execute the local
JavaScript function and the three other functions translated into JavaScript.
The large date sweeps use UTC arithmetic and never consult a system calendar
setting. Native runs use a smaller set of examples and boundary values.

- [French Republican dates](data/2026-12-20/republic79-run.log.gz) encode
  a date as year × 10000 + month × 100 + day. Test every day from
  22 September 1792 to 31 December 1805 in both directions. Count
  complementary days as month 13 and add a sixth day in years III, VII
  and XI. Return zero outside this historical interval.
- [Easter and movable feasts](data/2026-12-20/easter79b-run.log.gz) use the
  Julian rule for the West through 1582 and the Gregorian rule from 1583.
  The Orthodox dates use the Julian rule throughout. Show them in both
  calendars and include retrospective offsets for feasts introduced later.
  See the [three date conventions](https://dateutil.readthedocs.io/en/stable/_modules/dateutil/easter.html).
  Include the round centuries, the following years and 2010–2020. Searching
  every year from 400 through 2101 found [June 31 in 1736](data/2026-12-20/dates79-red.log.gz)
  at lines 13–14. All four programs had assumed that June was the last
  possible month. All Saints’ Sunday falls 56 days after May 6 that year.
  They now roll over to July 1. The oracle computes the weekday of the
  ecclesiastical full moon and advances to the following Sunday.
- [Discordian dates](data/2026-12-20/discord79-run.log.gz) handle
  [St. Tib’s Day](https://en.wikipedia.org/wiki/Discordian_calendar)
  outside both cycles. Compare all 146,097 days of a Gregorian cycle with
  the corresponding month and day in a common year, treating February 29
  separately.
- [Mayan dates](data/2026-12-20/maya79-run.log.gz) use GMT 584283 and the
  spellings on page 12206. Compare the Calendar Round, night lord and
  Long Count on every day within 50 years of the rollover. The oracle
  uses the signed day offset from 4 Ajaw 3 K’ank’in G9, 13.0.0.0.0.
  It checks the seating of the next month and the five-day Wayeb’ interval.

The first [C++ comparison](data/2026-12-20/easter79-extra.log.gz) on page
5187 read the generated date fields as binary addition. The
[trace](data/2026-12-20/cpp79-trace.log.gz) isolated `std::to_string(square(n))`.
The readers recognized integer names and arithmetic but left calls in place.
A name alone cannot identify the return type of an overload. Both readers
now check that a unique integer declaration has matching arity. Run
`bun test js/tests/member-calls.test.js -t 'unique integer result'` and
`cargo test -j 1 --test grammar cpp_decimal_calls`. Compare the
[initial failure](data/2026-12-20/cpp79-red.log.gz) at line 11 with
[25 passing tests](data/2026-12-20/cpp79-green.log.gz) and the
[replay](data/2026-12-20/easter79b-extra.log.gz).
[Bun](data/2026-12-20/cpp79-bun.log.gz) and [Node](data/2026-12-20/cpp79-node.log.gz)
agree on the 4,572 parity entries, including 33 known gaps.

The [complete f17ae518 log](data/2026-12-20/pipeline-50664715602.log.gz)
records stale hashes at lines 14847, 17454 and 20843 and the Python import
failure at 26093. The [replacement jobs](https://github.com/link-foundation/universal-translator/actions/runs/50665438074)
passed both language suites and both native translation jobs. At 0bd45174
the [draft workflow](data/2026-12-20/pipeline-50667123065.log.gz) passed
5,010 Bun tests at line 20244. Lines 287 and 20560 record the outstanding
inventory failure. After the four calendar additions the
[inventory](data/2026-12-20/dates79-inventory.log.gz) still rejects 445
partial and 720 absent contracts. It counts 1,073 inputs in each of the
four priority languages.

## Named callbacks, sieves and games

At 2eeadcae all six [priority groups](https://github.com/link-foundation/universal-translator/actions/runs/50665438074)
passed, including the previous failures in argument handling and Python file
operations. The [Rust tests at ea507d36](https://github.com/link-foundation/universal-translator/actions/runs/50668839457/job/156352563888)
also passed the C++ decimal regression. Neither result establishes full
catalog coverage.

Run `bun experiments/issue-57-session/priority-probes.mjs - 13786 12312 12055 10323 8934 8935 245`.
Each of the seven pages passed 17 local checks using the JavaScript engine.
The fixtures include sources in Python, JavaScript, Go and Rust. The six
extra native targets are C, C++, Java, PHP, Ruby and Perl. Each also passed
an ES5 readback and output check under Bun. Keep these observations separate
from the still missing independent sources in other languages.

- The [segmented Sundaram sieve](data/2026-12-20/sun80-run.log.gz)
  counts odd primes starting at three. The [independent sieve](data/2026-12-20/sun80-confirm.log.gz)
  in `node examples/rosetta/sundaram.mjs` confirms all first hundred values
  and the millionth odd prime, 15,485,867.
- [Nim and 21](data/2026-12-20/take80-run.log.gz) alternate legal moves
  with a human player. The [game tests](data/2026-12-20/gametest80b-test.log.gz)
  traverse every legal input sequence. They verify that Nim leaves 8, 4 and
  0 objects and that the second player reaches 21. For
  [Penney’s game](data/2026-12-20/coin80-run.log.gz) they bound the probability
  of unresolved play after 128 tosses and compare all eight replies.
  Run `bun test js/tests/rosetta-games.test.js`.
- [Pig](data/2026-12-20/pig80-run.log.gz) covers a human game and six games
  per simulation with alternating starters. A turn-based oracle tracks
  scores independently of the programs. Players hold at 15 or 20 and both
  hold on reaching a winning total. Seeds 73 and 311 require exactly 481
  and 415 die draws respectively. The checks include invalid commands and
  end of input.
- [Higher-order functions](data/2026-12-20/callback245-run.log.gz)
  passes two different functions to the same caller and applies each twice.
  Compare [all six extra native targets](data/2026-12-20/callback81d-extra.log.gz)
  with the [ES5 replay](data/2026-12-20/callback245-es5.log.gz).

### Why the callback failed

The [initial run](data/2026-12-20/callback80-red.log.gz) at lines 11, 38
and 49 shows three separate problems with the same expression. Go stopped
at the inner parameter list. Rust retained the allocation around the
function as a call. C required an environment even for a named function
without captures. Read only scalar function signatures in these forms.
Recognize Rust's ownership wrapper when a known function is passed to a
callback parameter. C permits matching named arguments and retains the
rejection of stored functions and closures with captures.

The [translation trace](data/2026-12-20/callable80a.log.gz) also exposed
four missing readbacks. PHP uses a string where the recipient invokes a
variable. Perl uses a code reference, Ruby binds a method and Java introduces
an interface. The Java reader checks the declaration, owner, signature,
argument position and forwarding order. Altering the owner, order, target
or multiplicity must fail. Run `ROSETTA_VERBOSE=tokens bun experiments/issue-57-session/trace-function-pointers.mjs`
for the lexer spans and parsed items, or omit the environment setting
for the [ten comparisons](data/2026-12-20/callback81d-trace.log.gz).
Run `bun test js/tests/arrow-functions.test.js` and
`cargo test -j 1 --test arrow_functions` for the two implementations.
The local [28 callback tests](data/2026-12-20/callback81d-test.log.gz)
and [73 related checks](data/2026-12-20/callback81d-other.log.gz) passed.
The parity manifest covers 4,573 entries with 33 known gaps.

The [inventory](data/2026-12-20/games80-inventory.log.gz) still fails
with 628 populated, 452 partial, 713 absent and zero stale contracts.
There are 1,080 inputs in each priority language. Page 245 alone still
needs 119 independent textual inputs and both binary inputs.

## Function composition, checksums and interactive ordering

Run `bun experiments/issue-57-session/priority-probes.mjs - 1917 10163 10529 11500 9651 13590`.
Each of the six fixtures now passes 17 local checks through the JavaScript
translator. [The inventory](data/2026-12-20/games81-inventory.log.gz)
records 1,086 inputs for each priority language, 628 populated contracts,
458 partial, 707 absent and none stale. Extra translations to C, C++, Java,
Perl, Ruby and PHP passed for five fixtures. All six passed ES5 readback
and output in Bun.

### Function values

Before 39971569 the Go reader treated `func(value int)` as a call and
[stopped at the second token](data/2026-12-20/closure81-red.log.gz).
The Rust reader [lost the closure](data/2026-12-20/pre81-function-composition.log.gz)
inside the reference-counted wrapper. Read the typed literal and the
owned move closure, checking that each captured clone has the same name
as its binding. Preserve stored named functions separately from calls.
Run `bun test js/tests/arrow-functions.test.js js/tests/published-readers.test.js js/tests/rust-texts.test.js`
for the [149 tests](data/2026-12-20/closure81-check.log.gz).

A [procedure with no result](data/2026-12-20/repeat81-pre.log.gz) also
failed. In Go, a missing result left the parser looking for a type after
the closing parenthesis. In Java it rejected `void`. Rust lost the reference
and C rejected the type. Both implementations now handle the absent result.
Run `bun experiments/issue-57-session/trace-function-pointers.mjs examples/rosetta/priority/repeat-callback.js`
for [ten comparisons](data/2026-12-20/repeat81-post.log.gz) and
`cargo test -j 1 --test arrow_functions` for Rust.
[Composition and repetition](data/2026-12-20/functions81-run.log.gz)
exercise distinct results depending on function order and repeat a
procedure for positive and empty ranges. The [composition trace](data/2026-12-20/composition81a.log.gz)
shows further work on lexical environments in C and closure readback
in C++, Java, Perl, Ruby and PHP.

### Independent checks

- [ISIN](data/2026-12-20/isin81-run.log.gz) checks the structure and the
  parity of the expanded decimal sequence. Run `bun test js/tests/rosetta-checksums.test.js`
  for [840 variants per implementation](data/2026-12-20/isin81-unit.log.gz).
- [Snake and ladder](data/2026-12-20/ladder81b-run.log.gz) uses a board
  ending at 30 with exact landing required. A breadth-first traversal
  reconstructs the shortest play to each of 24 reachable starting squares
  and tries every roll. Test draws only when a player rolls.
- [Flipping bits](data/2026-12-20/flips81-run.log.gz) uses a 3×3 board.
  Flipping all rows and columns leaves every bit unchanged, so fixing the
  last column permits every reachable start with five random bits. Change
  the first row for the all-zero mask. Check all 32 patterns for exactly
  31 distinct starts, legal moves, the final target and score.
- [Pair comparisons](data/2026-12-20/order81b-run.log.gz) inserts each
  incoming colour after ties using a binary search. The [interactive tests](data/2026-12-20/order81b-unit.log.gz)
  supply answers to the actual prompts, checking every one of the 5,040
  strict rankings with at most 14 comparisons. Run `bun test js/tests/rosetta-games.test.js`.

The [first ordering run](data/2026-12-20/order81-run.log.gz) caught a
constructor typo and a separate [standalone compiler error](data/2026-12-20/mkdir81-red.log.gz)
at `common-library/common_library.rs:194`. Native examples invoke rustc
directly. Its default edition prints the placeholder in a single-argument
panic literally. Pass the error explicitly. Run `rustc -Dwarnings --crate-type=lib --emit=metadata=- common-library/common_library.rs >/dev/null`.
[Editions 2015, 2021 and 2024](data/2026-12-20/mkdir81-green.log.gz)
all compiled. The Rust common library integration test checks the default.

[Run 50665438074](data/2026-12-20/manual-50665438074.log.gz) completed
at 20:00 UTC. Lines 171933–171935 report 1,165 incomplete contracts.
The aggregate at line 275 identifies inventory as the only failed job.
[Run 50668849864](data/2026-12-20/pipeline-50668849864.log.gz) passed
5,022 Bun tests at line 9961 and reported the same inventory deficit
at line 20347.

## Reading closures in five more languages

On December 20, at 20:23 UTC, the [hosted checks](https://github.com/link-foundation/universal-translator/actions/runs/50675397490)
started on f3bae470. The four callable examples now have read-back tests
for ten targets in both engines. To see the original failures, use 49d6cf32
and add each target to the example loop in `js/tests/arrow-functions.test.js`.
Run `bun test js/tests/arrow-functions.test.js`. For one complete lowering,
use `ROSETTA_VERBOSE=1 bun experiments/issue-57-session/trace-function-pointers.mjs examples/programs/callables/function-composition.js`.

- [C++](data/2026-12-20/cpp82-red.log.gz) failed at lines 16 and 43.
  Parse scalar `std::function` signatures and the parameter list after
  `[=]`. Preserve the callback types of the captured names.
- [Perl](data/2026-12-20/perl82-red.log.gz) failed at line 16 on the
  body of an anonymous sub. Recover the arguments from the destructuring
  assignment and allow calls through the returned code reference.
- [PHP](data/2026-12-20/php82-red.log.gz) failed at line 16 on `use`.
  Check the captured names against the body. A second [failure](data/2026-12-20/php82a-test.log.gz)
  involved a function stored by name. Restrict recovery to a single
  binding used only for invocation so ordinary strings stay strings.
- [Ruby](data/2026-12-20/ruby82-red.log.gz) failed at line 16 on `->`.
  Parsing a lambda still left [method calls](data/2026-12-20/ruby82a-test.log.gz)
  where an invocation was expected. Check the receiver before converting
  `.call`, including a call directly on a returned closure.
- [Java](data/2026-12-20/java82-red.log.gz) split `Callable$0` and
  `closure$0` at the dollar sign. The [constructor reader](data/2026-12-20/java82a-test.log.gz)
  then consumed the prefix of an anonymous class. Let the callable reader
  handle that class and verify the factory parameters, captured names,
  their types and the interface.

The [34 callback tests](data/2026-12-20/java82e-test.log.gz) include
mutations of Java and PHP captures. [140 related tests](data/2026-12-20/java82e-more.log.gz)
also passed. Run `cargo test -j 1 --test arrow_functions` for the Rust
counterpart. The [module inventory](data/2026-12-20/java82d-verify.log.gz)
checked 4,573 entries with 33 known gaps. For pages 1917, 10163 and 245,
run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917 cpp,perl,php,ruby,java -`
with each page number. The JavaScript translator passed all 15 native
checks in [C++](data/2026-12-20/cpp82c-native.log.gz),
[Perl](data/2026-12-20/perl82b-native.log.gz),
[PHP](data/2026-12-20/php82c-native.log.gz),
[Ruby](data/2026-12-20/ruby82c-native.log.gz) and
[Java](data/2026-12-20/java82c-native.log.gz).

These probes exercise generated output. The [input counts](data/2026-12-20/java82e-inventory.log.gz)
still show 628 populated contracts and 1,086 inputs per priority language.
[Run 50671532193](data/2026-12-20/pipeline-50671532193.log.gz) recorded
a cancellation at line 98 and 1,165 incomplete contracts at line 10508.
[Run 50673696702](data/2026-12-20/pipeline-50673696702.log.gz) recorded
the same count at line 10383. GitHub did not return its cancelled Bun job log.

## Gaussian primes and three prime searches

[Run 50667114983](data/2026-12-20/manual-50667114983.log.gz) passed
5,010 Bun tests (line 162048). The inventory reported 1,165 incomplete
contracts (line 171928) and was the only failing dependency (line 275).

At 20:28 UTC on December 20 the process [exited with code 137](data/2026-12-20/sessions83.json.gz).
The [session report](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7893989758)
reports the interrupted session. The [downloaded trace](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7894072208)
records the exit at line 32545. Only the fingerprint and event counts are published
here to keep worker details private. Run native checks sequentially and
limit worker counts and compiler memory. Preserve and test pending files
before resuming the batch.

The three files left for page 14374 included a task registration, a
contract and a generator. An [earlier naming collision](data/2026-12-20/gaussian83-build.log.gz)
involved the Gaussian matrix routine. The [second attempt](data/2026-12-20/gaussian83a-build.log.gz)
also picked the filename of the normal distribution sampler. Keep the
three programs distinct. The [rebuilt contract](data/2026-12-20/gaussian83d-rebuild.log.gz)
has 378 outputs and retains Java 8 bytecode compatibility. JDK 25 reports
that target as obsolete. The [JavaScript audit](data/2026-12-20/gaussian83b-all.log.gz)
passed for all 123 profiles and both binary formats. Ten native targets
passed in the [sequential replay](data/2026-12-20/gaussian83c-run.log.gz).
Run `bun test js/tests/rosetta-integer-graphics.test.js` to check all
1,476 points independently via products of nonunits, including 100
with norm below 100. See the [plot](rosetta-gaussian.png) and
[rendering instructions](../../../examples/rosetta/integer-search/README.md#gaussian-primes).

For [the next three programs](../../../examples/rosetta/priority/prime-rows.mjs),
run `node experiments/issue-57-session/prime-rows.mjs --check` to compare
the [expected rows](data/2026-12-20/primes83-reference.log.gz) with a
linear sieve. The four programs use a sieve of odd candidates.

- Page 18397 counts consecutive prime pairs by digit multiplicity.
  Sorting the digits independently confirms the first 30 pairs, 382 pairs
  below one million and 3,722 below ten million.
- Page 12038 checks the midpoint in decimal long division. Reading every
  digit back to the initial remainder confirms all 35 long primes through
  500 and the eight counts through 64,000.
- Page 13749 advances a factorial by reducing each product modulo the
  square of the prime. A separate table of factorials confirms 12 pairs
  below 18 and 20 below 11,000, including all applicable orders through 11.

Run `bun experiments/issue-57-session/priority-probes.mjs - 18397 12038 13749`.
The [51 checks](data/2026-12-20/primes83-native.log.gz) include direct
translations in every direction through the JavaScript engine. The
[inventory](data/2026-12-20/primes83-inventory.log.gz) has 629 populated,
461 partial and 703 absent tasks. Each priority language has 1,090 inputs.

## Distinguishing blocks, callbacks and repeated executions

The [draft at f3bae470](data/2026-12-20/pipeline-50675406011.log.gz)
failed four Objpak tests. Lines 17008, 17082 and 17157 expected `std`
instead of `argc`. Line 17227 expected `previous_` instead of `previous`.
The [native job](data/2026-12-20/job-156372913315.log.gz) failed at
line 4338 while rereading a loop. The Rust closure reader consumed an
ordinary block expression before it had matched a complete Rc constructor.
The [smallest reproduction](data/2026-12-20/obj83-mini-red.log.gz)
uses prefix increment and postfix decrement as arguments. Run
`bun test js/tests/arrow-functions.test.js js/tests/objpak.test.js`
to compare [four failures](data/2026-12-20/obj83-red.log.gz) with
[57 passes](data/2026-12-20/obj83-green.log.gz) after ea26cbac.

The [Rust engine](data/2026-12-20/job-156372913387.log.gz) failed three
Java round trips at lines 11679–11691. In a children-first traversal,
substituting the signature for the anonymous class's interface name
lost the name needed to check the parent call. Validate forwarding and
captures first, then substitute signatures. Test the original two-argument
call alongside changes to its arguments, target and owner. Run
`cargo test -j 1 --test arrow_functions --test objpak` in CI. The
[JavaScript reader](data/2026-12-20/java83-unit.log.gz) passed 35 cases.
The [inventory](data/2026-12-20/java83-parity.log.gz) checks 4,573 entries
with 33 known gaps.

In [priority job six](data/2026-12-20/job-156354849777.log.gz) at ea507d36,
the first six complete contracts finished in 54 seconds. Lines 2277–2279
show 270 seconds between page 13607 and the completion of page 13672,
which counts zero digits in factorials. Lines 2289–2292 show the job
reached 72 of 75 drafts before the 1,380-second limit. Each native target
repeated the same large calculation for byte-identical translations.

- Keep the time budget. Divide the catalog among nine priority jobs and
  check the actual membership of each group against a 60-page limit.
- Reuse the observed result only for the same text and target within one
  task with a single stdout-only fixture. Check each translation, readback,
  meaning and expected result, including reporting both errors for two
  translators that emit the same incorrect program. The [regression](data/2026-12-20/budget83-red.log.gz)
  counted 38 executions of nine distinct programs. The [focused checks](data/2026-12-20/budget83-unit.log.gz)
  cover all 34 meaning checks and keep separate executions for input,
  randomness and multiple fixtures. The [workflow](data/2026-12-20/budget83-ci.log.gz)
  and [conformance](data/2026-12-20/budget83-contract.log.gz) checks passed.
- Run `ROSETTA_VERBOSE=1 bun experiments/issue-57-session/priority-probes.mjs - 13749`.
  [Wilson orders](data/2026-12-20/budget83-native.log.gz) reused six
  observations and passed all 17 checks. Hosted times still need comparison.

## Signed arithmetic, integer radices and decimal checks

Before 1f74d035, both readers validated the entire alphanumeric tail of a
Rust literal as digits. [Lines 12–13](data/2026-12-20/batch84-literals-before.log.gz)
show the rejection of a valid suffixed literal at lexer.js line 871.
Separate Rust i64 and usize suffixes first. Retain the original token for
type checking and allow Rust's consecutive and trailing underscores. Keep
the other readers' digit and separator rules. Run
`bun test js/tests/integer-literals.test.js` and
`cargo test -j 1 --test integer_literals`. [The first regression](data/2026-12-20/batch84-literals-after.log.gz)
includes invalid suffixes, empty digits and out-of-base digits.

Integer input and output need runtime operations when the base varies.
Parse an optional sign and ASCII digits, and recognize 0b, 0o and 0x
prefixes in base zero. Plain 010 means decimal ten in that mode. Return
zero for invalid input or a magnitude above 9,007,199,254,740,991.
Format signed integers in bases 2 through 36, returning empty text for an
invalid base. Match the entire adapter before reading back an operation.
Check the nested call through Links, refuse a changed bound and report
targets without the operation. [The four-language probes](data/2026-12-20/batch84-radix-native.log.gz)
passed 34 checks. Compare the JavaScript adapter to BigInt with
`node experiments/issue-57-session/radix-bounds.mjs` and repeat in Bun.
Both [Node](data/2026-12-20/batch84-radix-edge.log.gz) and
[Bun](data/2026-12-20/batch84-bun-edge.log.gz) passed 14,350 pairs.
[Parity](data/2026-12-20/batch84-radix-parity.log.gz) still has 33 gaps.

Run `bun experiments/issue-57-session/priority-probes.mjs - 504 1667 1658 2221 13823`.
In the [first arithmetic run](data/2026-12-20/batch84-arithmetic-native.log.gz),
lines 6 and 35 show negative zero for 2 divided by −4 and the remainder
of −12 divided by 2. Line 14 shows Go lacks an absolute value binding.
Use integer magnitude branches and subtract from zero to restore signs.
The [eleven pairs](data/2026-12-20/batch84-arithmetic-pass.log.gz) include
both signs, exact division and reciprocal powers. Compare division and
remainder to BigInt. The divmod output shows both components computed
from the same operands. The task assumes nonzero divisors and powers
whose intermediate values fit the shared exact integer range.

[Verhoeff](data/2026-12-20/verhoeff84-native.log.gz) treats each digit as
text to preserve leading zeroes. The [mutation test](data/2026-12-20/verhoeff84-unit.log.gz)
covers single-digit changes and adjacent unequal transpositions. For
page 473, [compare the distribution](data/2026-12-20/normal84-dist-pass.log.gz)
in addition to [native output](data/2026-12-20/normal84-native.log.gz).
The 1,000 fixed-point samples have mean 1.0088 and population deviation
0.4926 for targets 1 and 0.5. The distribution test also checks the
empirical cumulative probabilities. The [inventory](data/2026-12-20/batch84-inventory.log.gz)
counts 630 populated, 466 incomplete and 697 missing tasks at 469aea72.
Each of the four languages has 1,096 inputs.

The complete [ea507d36 log](data/2026-12-20/manual-50668839457.log.gz)
records the priority timeout at lines 111868–111869 and inventory at 171941. The [f3bae470 log](data/2026-12-20/manual-50675397490.log.gz)
records the three Java failures at 11956–11989, native readback at 16349,
Objpak at 24813–25034 and inventory at 38195. The rerun on 969a509c
passed Rust translation and parity and the manual Bun job.

## Tape programs, PPM and binary strings

At 969a509c the [draft](data/2026-12-20/pipeline-50678340727.log.gz)
passed 5,073 Bun tests (line 20215). Inventory alone failed the pipeline
(lines 483 and 20531). At 22542343 both [draft](data/2026-12-20/pipeline-50680269573.log.gz)
and [manual](data/2026-12-20/manual-50680259190.log.gz) workflows reported
an unformatted paragraph in this document (lines 3328 and 622) in addition
to the inventory failures (779 and 6970). Reformat it and include this
file in the focused check.

Run `bun experiments/issue-57-session/priority-probes.mjs - 722 1548 1557 1982`.
Each group compares four independent native programs, translations in
both directions between every pair and a semantic check through JavaScript.
The Rust engine runs separately on the hosted workflow.

- The [tape interpreter](data/2026-12-20/batch85-tape-native.log.gz)
  uses balanced byte programs with nested loops, ignored characters,
  unsigned byte overflow, zero at EOF and wrapping at both ends of a
  30,000-cell tape. Compare precomputed bracket links against scanning.
- The [P6 programs](data/2026-12-20/batch85-ppm-native.log.gz)
  process one RGB image at a time. Include 16-bit big-endian samples and
  the transition from maximum 255 to 256. Preserve the first raster byte
  after the separator even if it is whitespace or a comment marker.
  Verify readback by writing grayscale values using the page 1556 weights.
- The [binary string trial](data/2026-12-20/batch85-bytes-native.log.gz)
  passed the native references and failed all twelve translations.
  Lines 1–4 show unresolved append methods. Lines 10, 13 and 35 show
  the Go spelling leaking into other languages. Growth recognition runs
  before type inference. It excluded lists initialized by calls, even
  when a function returned its own list on every path. Both readers now
  check the declaration, arity, return paths and shadowing. Go can use
  the declared slice signature. Include the common library import when
  exercising byte reads, since arbitrary functions with the same name
  must stay distinct. Compare the [first regression run](data/2026-12-20/batch85-return-fail.log.gz)
  and [147 passing tests](data/2026-12-20/batch85-array-final.log.gz).
  Use explicit copies in all four sources. Changing a copy must leave
  the original intact. General Rust clone and alias semantics still need
  separate analysis. [All 17 checks passed](data/2026-12-20/batch85-native-final.log.gz).

At 8676e5e8 the [inventory](data/2026-12-20/batch85-inventory.log.gz)
records 630 populated, 470 incomplete, 693 absent and zero stale contracts.
Each priority language has 1,100 inputs. There are still 33 known
[engine gaps](data/2026-12-20/batch85-parity-final.log.gz).

## Vector copies and station measurements

The [checks on 91a06355](data/2026-12-20/manual-50671523272.log.gz)
finished with all six priority groups passing. Lines 121489, 119144,
123834, 128455, 13124 and 26208 report 741, 867, 747, 987, 891 and
1,212 seconds respectively. The last group used 88% of the time
allowance. This confirms the need to redistribute the load as coverage
increases. The four calendar checks passed at lines 13045, 26134,
123729 and 128346. Line 140853 records 5,048 Bun tests passing.
The inventory at line 172078 and pipeline summary at line 275 still
report incomplete inputs.

A Rust binding such as `let mut b = a.clone();` must preserve the contents
of `a` after a write to `b`. Both readers stripped the ownership syntax
before type inference. The [Python result](data/2026-12-20/batch86-alias.log.gz)
assigned the original list to both variables. An additional append
[failed at line 22](data/2026-12-20/batch86-clone-before.log.gz).
The readers now keep the clone marker on local declarations until the
element type is available. For a named vector source, they allocate and
copy each element. A typed fill handles empty vectors. Scalar text and
the Rust writer's clones on call arguments retain their existing handling.
The regression covers direct bindings, leaving expression and reassignment
cases outside this test.

- Run `bun test js/tests/array-growth.test.js` and
  `cargo test -j 1 --test array_growth --test integration_targets`.
  [222 focused JavaScript tests](data/2026-12-20/batch86-final.log.gz)
  and the [binary strings replay](data/2026-12-20/batch86-native.log.gz)
  passed. The [parity check](data/2026-12-20/batch86-parity-check.log.gz)
  still lists 33 known differences.
- At 273c0326 the [hosted Rust check](data/2026-12-20/job-156389782728.log.gz)
  failed in `integration_targets.rs:41` (lines 12041–12042). Cargo does
  not discover tests in the nested directory. Comparing
  `cargo metadata --offline --no-deps --format-version=1` against
  `rust/tests/*.rs` reproduced [one omission](data/2026-12-20/batch86-before.log.gz).
  Registering the array growth suite brings the lists to
  [71 matching files](data/2026-12-20/batch86-after.log.gz).

### Station archive replay

Pages 1440 and 1447 share a [mirror of the station records](https://github.com/thundergnat/rc/blob/master/resouces/readings.zip).
Reproduce the full comparison using the pinned blob and a local file.
The probe verifies the extracted file's SHA-256 before running any program.

```sh
gh api --allow-escape-sequences -H 'Accept: application/vnd.github.raw+json' \
  repos/thundergnat/rc/git/blobs/15ecbe425a83e4a58d58c1e03842dc2ff9c1435a > readings.zip
unzip -p readings.zip readings.txt > readings.txt
UT_READINGS=$PWD/readings.txt bun experiments/issue-57-session/priority-probes.mjs - 1440 1447
```

[All 34 checks](data/2026-12-20/batch86-nativeb.log.gz) passed with
the JavaScript engine. The file has 5,471 rows, five distinct duplicate
dates, 5,017 fully working records and no format errors. In stream order
the longest invalid run spans 589 readings. The 129,403 valid
measurements sum to 1,358,393,400 thousandths. Each mean is the exact
ratio of the sum in thousandths to the valid count. A record with no valid
measurement reports NA. Format checking covers the shape of the date,
signed values with up to three fractional places and 24 integer flags.
It does not validate month lengths. Input must fit exact integer arithmetic.

An [independent AWK count](data/2026-12-20/batch86-independent.log.gz)
initially included nine extra measurements. Field 49 ended in a carriage
return. Comparing that field as a string counted nine zero flags as
positive. Explicit numeric coercion with `($i + 0) > 0` produced
[the same count as the four programs](data/2026-12-20/batch86-numeric.log.gz).
The committed examples include CRLF, repeated dates in separate records,
multiple separators, malformed input, all-invalid days and the six sample
records. The sample gap crosses the duplicate date and reaches 24.
The [inventory](data/2026-12-20/batch86-inventory.log.gz) has 630 populated
tasks, 472 incomplete and 691 absent. Each priority language has 1,102 inputs.

## Interpreters, UTF-8 and numeric boundaries

At 654e8781 the [draft checks](data/2026-12-20/pipeline-50683165676.log.gz)
reported 5,105 passing Bun tests at line 20,237. The inventory failed at line
485 with 1,163 incomplete contracts. The preceding [manual run](data/2026-12-20/manual-50681566298.log.gz)
had also failed to discover the Rust test file at line 30,592. The
[draft on that revision](data/2026-12-20/manual-50681575319.log.gz)
was cancelled during the Bun job at line 9,355.

The four source programs for each of [Core SNUSP](https://esolangs.org/wiki/SNUSP)
and [HQ9+](https://esolangs.org/wiki/HQ9%2B) exercise grid direction, conditional
skips, loops, tape and stream behavior, quines, case and all 99 verses.
[Thirty-four checks](data/2026-12-20/batch87-native.log.gz) covered both
programs. HQ9+ scans source scalars by index so a C or Perl target does
not need an allocated array of strings. [UTF-8](data/2026-12-20/batch87-utf8-native.log.gz)
checks both directions against independent binary files with 29 cases,
including overlong encodings, surrogates, truncation and the Unicode limit.

On 969a509c, [priority group 6](data/2026-12-20/job-156383129965.log.gz)
lines 2,245–2,269 found 15 Wilson orders instead of 20. The largest
constant fit in 32 bits. The product immediately before the remainder
did not. For q = 2,000, evaluating (q² − 1) × q needs 7,999,998,000
before reduction to 3,998,000. Both engines now widen computed products
in this position for C, Objective-C, C++ and Java. Compare [before](data/2026-12-20/batch87-before-native.log.gz)
and [after](data/2026-12-20/batch87-after-native.log.gz) with
`bun experiments/issue-57-session/probe-rosetta-targets.mjs 13749 c,cpp,java`.
This still requires the product to fit the wide type.

The variable radix helpers extend integer formatting and parsing for
C, Objective-C, C++, Java, Perl, Ruby and PHP. Run
`bun experiments/issue-57-session/radix-native.mjs c cpp java perl ruby php`
to compare [1,260 signed observations](data/2026-12-20/batch87-radix-native2.log.gz)
in bases 2 through 36. A [C++ UTF-8 readback](data/2026-12-20/batch87-cpp-before.log.gz)
failed on the namespace separator in a range loop. Both parsers now
consume the qualified element type before the variable.

For pages 722, 1194, 1447, 1548, 1557, 1982 and 11603, C and Java
previously refused array growth. The C writer grows owned integer storage
geometrically and checks sizes and lifetime. Java copies the array for
each append, which costs quadratic time for repeated growth. Both readers
check the resize and the write to the new slot. Regression suites cover
a first append followed by a loop, altered indices and borrowed storage.
Compare [initial readback](data/2026-12-20/batch87-readback.log.gz)
with [C, C++ and Java](data/2026-12-20/batch87-recheck.log.gz) and
[five other targets](data/2026-12-20/batch87-extra.log.gz).
The JavaScript engine recovered 3,799 of 3,800 meanings. The outstanding
C composition on page 1917 also failed for both engines in
[priority group 8](data/2026-12-20/job-156383129928.log.gz) lines 2,301–2,302.
The [inventory](data/2026-12-20/batch87-inventory.log.gz) now records
630 populated, 475 incomplete, 688 absent and zero stale contracts.

## C composition, word search and Bulls and Cows

Run `bun experiments/issue-57-session/probe-rosetta-targets.mjs 1917 c`.
A C function pointer could not carry the two callbacks beyond the return
of the composing function. Both writers now lift a unary integer expression
into a function taking its environment and its argument. Each environment
contains handles to immutable callbacks and boxed integer values. Environments
live until process exit, so repeated construction accumulates memory.
Block bodies, mutable captures and collisions with runtime names are refused.
The [native C probe](data/2026-12-20/batch88-fixed.log.gz) and
[475 semantic comparisons](data/2026-12-20/batch88-recheck.log.gz) passed
through the JavaScript engine. The resource cost and supported types still
limit use in long-running programs.

A second defect surfaced during readback. Replace `ut_fn_box(n)` with
`ut_fn_box(inc(n))` in the output of the offset fixture. The reader
[moved the call inside the lambda](data/2026-12-20/batch88-box-before.log.gz),
changing both call timing and frequency. Both readers now require a name
distinct from the evaluator argument. Compare the [failing test](data/2026-12-20/batch88-box-test-before.log.gz)
and [50 passing tests](data/2026-12-20/batch88-box-after.log.gz) in
`js/tests/arrow-functions.test.js` and `js/tests/lexical-counters.test.js`.
Rust has the same regression cases. Its hosted checks are pending.

Page 11057 packs 29 distinct words horizontally, alternating direction.
The endpoints are zero-based. The remaining eleven cells spell ROSETTACODE
in row order. The [small dictionary](data/2026-12-20/batch88-word-native.log.gz)
and [full dictionary](data/2026-12-20/batch88-word-full.log.gz) each passed
17 checks. Reproduce the full run with
`bun experiments/issue-57-session/dictionary.mjs - .cache/unixdict.txt 11057`.
The [additional targets](data/2026-12-20/batch88-word-more.log.gz) require
an x86-64 Node 0.10 binary for legacy JavaScript. Locally the
[ES5 output](data/2026-12-20/batch88-word-es5.log.gz) ran on Bun.

The player on page 5090 tests all 3,024 permutations against earlier
scores. Its two successive loops exposed a scoping bug. The ascending
Go loop introduced a local counter. When the descending loop was lowered
to a while loop, the writer reused a binding that had expired.
[Line 81](data/2026-12-20/batch88-games-native.log.gz) reports
`ReferenceError: n is not defined`. The two readers now discard a fresh
lexical counter on leaving its loop while preserving outer bindings.
Run `bun experiments/issue-57-session/priority-probes.mjs - 2023 5090`
for the [34 checks](data/2026-12-20/batch88-games-fixed.log.gz) on the
scorer and player. Seven further targets passed for
[2023](data/2026-12-20/batch88-other-2023.log.gz) and
[5090](data/2026-12-20/batch88-other-5090.log.gz). The
[inventory](data/2026-12-20/batch88-inventory2.log.gz) has 1,108 inputs per
priority language. There are 630 populated, 478 incomplete and 685 absent.

Continue with [file inclusion and text formats](december-20-files.md).
