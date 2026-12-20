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
