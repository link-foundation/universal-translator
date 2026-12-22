# Exact integer translation and Rust module recovery

[Issue 56](https://github.com/link-foundation/universal-translator/issues/56)
and its [follow-up](https://github.com/link-foundation/universal-translator/issues/56#issuecomment-7925118197)
require two translation fixes in [PR 68](https://github.com/link-foundation/universal-translator/pull/68).
The second input comes from [issue 65](https://github.com/link-foundation/universal-translator/issues/65).
The files named `issues-*` and `pulls-*` record the reports, follow-up, draft,
conversation through December 22 at 03:31, inline comments and reviews. Empty arrays mean there
was no discussion of that kind. Times below are UTC.

## Sequence and reproduction

1. On December 4, 2026 at 17:28 the Python fragment `i=1000111222333444544`
   yielded `int i = 1000111222333444600;`. Use context-dependent mode, C as
   target, fragment on, all-or-nothing off and defaults for the other controls.
   The report has no custom rules. Both the changed digits and the width matter.
2. On December 9 at 12:51 the Rust report showed 22% translated. Paste
   [main.rs](main.rs) into the same route with Rust input and Python output.
   [The original](https://github.com/konard/link-cli-benchmark/blob/95891a8e91d679a58a4ff5371618d67ac9e3bade/src/main.rs)
   uses an external crate. [Its manifest](Cargo.toml.txt) pins link-cli 3.6.2.
3. [PR 62](https://github.com/link-foundation/universal-translator/pull/62)
   added exact Python integer parsing. By the December 21 merge of
   [PR 58](https://github.com/link-foundation/universal-translator/pull/58)
   the writer could also emit a wide C scalar. On December 21 at 20:12 the
   follow-up combined the reports and requested investigation of CI failures,
   warnings and false positives, excluding missing Rosetta Code coverage.
4. On December 22 at 02:51 this draft started from main at 38dfde2bf.
   [Replaying the inputs](baseline.txt) gave exact C output already, but
   converting that C program back to Python still rounded it. The benchmark
   translated 51 of 192 nonblank lines (26.5625%) with 117 diagnostics.
   This distinguishes the original report from what actually failed at the base.
5. The first branch run exposed lint and size problems, then a later run
   identified the inventory fingerprints and another caught duplicate
   changesets. See the run index below. The final implementation uses one
   minor changeset, regenerates the parity inventory and retains the line limits.
6. On December 22 at 03:24 [the maintainer](https://github.com/link-foundation/universal-translator/pull/68#issuecomment-7935649247)
   asked for a temporary warning on incomplete Rosetta Code inventory to
   permit release. This applies to the inventory shortfall alone.

## Requirements, causes and checks

### Preserve numeric value through every affected path

The first lost digits arise when a decimal token goes through a binary64
number. The [safe integer range](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER)
ends at 9007199254740991 on the positive side. The reported integer fits
a signed 64-bit C value. Casting the rounded number later cannot recover it.
The existing decimal integer representation keeps wide digits in a form
that survives JSON. Using that representation also avoids adding a second
arithmetic library or changing JavaScript source semantics.

Both formal readers now use the same exact decimal path for Python, C, C++
and Objective-C. The writer emits `long long i = 1000111222333444544LL;`.
The tests in `js/tests/integer-arithmetic.test.js` and
`rust/tests/integer_arithmetic.rs` check both directions, a negative value
outside the safe range and the signed upper boundary. The first line of
[the native run](checks/output.txt) is the result of compiling
[the generated C program](checks/ut-int.c) with `cc -Wall -Werror`.
[The result record](checks/result.json) includes the fragment and readback.

### Translate the entire Rust file in import context

The portable grammar tried to emit an import as a statement, then split a
grouped import into fragments. Declarations and methods lost their surrounding
types. Later lines also depend on aliases, destructuring, captures and iterator
order. A textual replacement for `use` would leave those errors intact.

The supplemental reader uses [syn](https://docs.rs/syn/latest/syn/) to parse
the complete file. It visits Rust [use declarations](https://doc.rust-lang.org/reference/items/use-declarations.html)
first, binds renamed imports and collects implementations by type before
writing bodies. This also handles provider files and import-only files.
The native Rust and synchronous JS paths share the writer. Two generated
WebAssembly data files keep each browser chunk below its build limit.
Rebuild instructions and the dependency contract are in the
[executable example](../../../../../../examples/translation/rust-modules/README.md).
The portable route remains available when this reader declines an input.

An unavailable module stays an import. Its API can be supplied by another
translated file or a compatible library. The reader maps known collections,
I/O and iterators, uses sorted iteration for the benchmark's ordered sets,
copies fixed arrays, preserves changes to captured variables and masks the
unsigned generator state. [Python's elapsed time counter](https://docs.python.org/3/library/time.html#time.perf_counter)
supplies fractional seconds for the original millisecond calculation.

[Two extra probes](checks/module-regressions-before.txt) tested the recursive
contract beyond the original file. Calling an imported Reader's `insert`
method initially called `add`, the translation for a set. A macro declaration
also interrupted the translation of neighboring functions. Bindings now
identify imported receivers. The writer also keeps declarations with their
file-level imports when that recovers more lines than the fragment reader.
It reports the original unsupported lines and keeps the strict API strict.
[The focused checks](checks/ut-focused.txt) execute three linked Python
files, preserve a library alias without a mapping, and verify recovery of
three of four lines around a custom macro.

The [scoped import tests](checks/scoped-imports.txt) reproduced the original
import error inside a function. They also showed a field and a constructor
result losing their imported methods. A block now resolves its own imports
and restores the outer aliases on exit. Qualified sibling paths use Rust's
usual lowercase module and uppercase type convention. A receiver can retain
its API across a field access, constructor call or unwrapped result.

The benchmark regression executes the generated Python from all 193 physical lines
with zero reported errors. A separate Rust provider implements just the
storage calls the example needs. Translating it to `link_cli.py` exercises
the import boundary without the external crate. Both the compiled Rust and
translated Python programs use the same two-edge graph. The original checks
for index contents and updates run with all 100,000 queries, 10,000 edits
and nine repetitions. [The two reports](checks/output.txt) agree on 638491,
the graph sizes, six workloads and report format. Timings naturally differ.
This measures the fixture's behavior with a compatible provider. It does
not establish equivalence for arbitrary crates, macro expansion, ownership
or failure paths. The original dependency is neither fetched nor executed
by the translator.

### Restore CI diagnostics and keep Pages buildable

The [main job list](jobs.tsv) belongs to run 50887928823. Open compressed
logs with `gzip -dc` and use the line numbers below. The archive contains
failed job logs for the large matrix and workflow logs for related checks.
ANSI styling is removed and credential-related lines are redacted in place.
The local logs in [checks](checks/) record the focused validations.

| Evidence in ci-logs | Diagnosis | Change and verification |
| --- | --- | --- |
| main-50887928823-157111251538 line 2204, 1603 line 2241, 1640 line 2415, 2132 line 2236 (last four job digits) | Pages 2564, 8892, 20283 and 13998 failed independent Punjabi or Gujarati reads. In adjacent operand slots the minus in `0 -1` was split off after an index. | Both tokenizers accept an attached sign after whitespace. The integer tests round-trip negative assignments and comparisons. |
| main-50887928823-157111251551 lines 2454–2465 | The native runner trims diagnostics. The test required a terminal newline after the correct exception and stdout. | Match the trimmed ending in the ECMAScript stepped-range check while retaining the type, message and printed value. |
| main-50887928823-157111251556 lines 2245–2255 and 2132 line 2237 | Prime conspiracy alone took roughly 311 seconds. One shard reached only 16 of 18 in 1380 seconds. Another crossed the 966-second warning. | Share the same pages over 48 priority jobs, keeping the time budget. Progress tests check every page is assigned exactly once. |
| main-50887928779 lines 5360–5367 and [CodeQL locations](checks/codeql.json) | Seven rejected findings involved a separator replacement and renderers building functions from parsed data. | Replace every separator and validate parameter spellings at the renderer boundary. Keep CodeQL and its gate enabled. |
| main-50887928779 lines 7070–7071 and 7322–7323, [app audit](checks/app-audit-before.json) | Both lockfiles included vulnerable semver and minimatch releases. The application audit also surfaced plist. | Refresh affected transitive dependencies and check the desktop consumer against the new plist. |
| pr-50958477598 lines 1283 and 4218, pr-50959014440 lines 8228–10290 | The first changes exceeded the parser size limit and several files were already close. | Extract helpers and tests, cross-link long notes and condense workflow comments. Keep thresholds at 1350 and 1500. |
| pr-50959014440 lines 15993 and 18691, pr-50960686702 line 7971 | The synchronization tests rejected stale fingerprints. The version check requires a single changeset. | Update split-module mappings, regenerate and verify the inventory, combine release notes. |
| pr-50961259271 lines 1284 and 1524, pr-50961259393 lines 509 and 554 | Draft jobs were superseded during synchronization. The latter also recorded the live Rosetta membership challenge. | [Workflow lint](https://github.com/link-foundation/universal-translator/actions/runs/50961743911) passed on the next revision. |
| pr-50961743967-157328671865 lines 11905–11929 | The Rust detection test looked for the literal extension table inside the native runner, even after its extraction. The equivalence test used the same lookup. | Both read the declaration in native-programs.mjs. The public JS export stays available through the runner. [A local build](checks/local-rust-build.txt) reached its memory guard, so the full Rust tests run on GitHub Actions. |
| pr-50961740219 lines 12001 and 18514, pr-50961743967-157328671814 lines 1287 and 8532 | The timeout documentation check caught a missing workflow comment. The Rust record example translated even though the capability report still rejected it. | Restore the distinction between per-test and suite budgets. Both source capability APIs now check complete module support. [Before and after](checks/module-capabilities.txt) show the same record check failing then passing. |
| pr-50961743967-157328671814 lines 7858–10849, 9740–11387 and 11121 | Adding the recorded test durations by file gives 245 seconds of integer searches and 217 seconds of progress checks. The scheduler estimated only 66 seconds for the latter. Total test time across two workers exceeded 816 seconds, beyond the 378-second warning even with perfect balancing. | Refresh the timings and use four workers on hosted runners, keeping test discovery, module reuse, the 540-second deadline, per-test limit and coverage floors. The [four-worker check](checks/module-capabilities.txt) exercises both fixture lists and the workflow policy. |
| pr-50963307900 lines 11960, 18637 and 21744, pr-50963311837 lines 832, 12876 and 14144 | The second revision still had the old inventory and capability policy. The superseded review run was cancelled before it launched duplicate compiler jobs. | The next run, pr-50964785906-157339884482 lines 10383 and 14701–14725, passed the record case and finished the full Bun suite with coverage in 287 seconds. |
| pr-50961743967-157328672022 lines 856–892 and 1218–1286 | The five managed compilers queued together and needed 411 seconds for direct translations and 470 for the common library, past the 378-second warning. | Divide the existing managed group between Scala and Kotlin on one runner and Groovy, C# and VB on another. Preserve the combined CLI option and 540-second limits. [Tests](checks/native-groups.txt) compare the union with all targets in both modes and check which mock compilers were called. |
| pr-50967501868-157344571991 lines 508–510, 524–543 | Classifying the gaps invoked every generated source getter a second time and took inventory past the 14-second warning. Checking 14,472 direct translations took 110 seconds against a warning at 105. | Reuse digest verification for generated sources while validating every other supplied value. Split comparisons over two disjoint sets of pinned tasks. Both jobs use the full inventory for release decisions and only one contacts the wiki. [Regression and assignment checks](checks/direction-workflow.txt) keep one read per generated source and cover both partitions. |
| pr-50968425649-157349415785 lines 399–402, 6667, 10091, 14025 and 14589–14593 | All Bun tests passed on a slower runner in 444 seconds. With only 9 of 218 file estimates, the two longest suites began 59 and 136 seconds after launch. A [bounded scheduling probe](../../../../../../experiments/issue-56/bun-scheduling.mjs) reproduced delayed starts with sparse data. | Record all 218 durations from the hosted log, maintain the scheduling check and use the existing observation cache within each page. The [sample](../../../../../../experiments/issue-56/compare-readbacks.mjs) found 70 duplicate program and input pairs in 216 observations. [Regression checks](checks/bun-scheduling.txt) still compare each source and isolate different programs, inputs and pages. |
| pr-50971409258-157370020346 lines 14245–14249 | The first run with complete timings for the 218 files finished in 231 seconds without the 378-second warning. | Bun passed 5,536 tests with two skips and zero failures. The coverage run remains a separate review gate. |
| pr-50968425649 jobs 157353215208 lines 2227–2230 and 2400, 157353215253 lines 2278–2279 and 2447–2448, 157353216014 lines 2269–2274 and 2443 | All 612 pages passed. Splitmix64 and Multi-base primes took 411 seconds together, Decreasing contiguous subsequences took 381 and Long primes took 317. The three jobs needed 1008, 990 and 982 seconds. | Assign the longest probes to the least loaded runner first, using [all 48 jobs](checks/priority-times.txt) and a [reproducible timing script](../../../../../../experiments/issue-56/priority-timings.mjs). With each page rounded up to whole seconds the [regression check](checks/priority-scheduling.txt) reproduces the 1014-second estimate for job 15. The revised estimates span 657–663 seconds. Each page still runs exactly once. |
| main-50887928823-157111263153 lines 1318, 1324, 1447 and 1564 | Portable checks took 772 seconds against a warning threshold of 630. See the [main timings](checks/main-50887928823-cli-seconds.tsv). | Run syntax exchange separately from the other portable programs. Both keep the original 900-second limit. |
| pr-50968425649-157353220689 lines 2226 and 2444–2496, 157353220707 lines 1491 and 1769–2061, 157353220793 lines 1491, 1576 and 1811 | Native streams took 704 seconds and file binaries took 1014, above the 630 and 840 second warnings. Sources took 721 seconds. See the [PR timings](checks/pr-50968425649-cli-seconds.tsv). | Separate scripts and compilers, pinned and independent binaries, and source bytes and pairs. Keep the 900 and 1200 second limits. [Command comparisons](checks/cli-groups.txt) verify that the split jobs together run every original probe once. |
| pr-50981954166 lines 7645–7647 and 7938 | CodeQL traced an absolute path in the new probe comparison to the working directory. It was passed to Bash as a separate positional argument, but running the comparison requires no path argument. | Send the script and mock function over standard input with `bash -s`. [The six runtime checks](checks/cli-stdin.txt) pass. The CodeQL rule remains enabled. |
| main-50887928823-157076333166 lines 256–259 and 454 | 587 absent and 567 incomplete contracts out of 1793. This is the explicitly excluded Rosetta coverage shortfall. | Keep [issue 57](https://github.com/link-foundation/universal-translator/issues/57) open. Apply the requested CI exception below. Pages still builds on a PR and deploys on a push to main. |

### Temporary inventory warning

The strict command `bun scripts/check-rosetta.mjs inventory` exits with code
1. The verbose log in `ci-logs/inventory-strict.log.gz` lists all 1,793
tasks. With `ROSETTA_WARN_INCOMPLETE=true` the [CI command](checks/rosetta-warning.txt)
reports the same 639 populated tasks and exits successfully with a warning.
Hosted run pr-50964785906-157335650957 also verified live membership of all
1,793 tasks. Only absent pages and current priority drafts with valid required inputs
qualify. Without this flag the default CLI and the full checker stay strict.

The full matrix needs every contract. It remains skipped while the
inventory is incomplete. Both release paths recognize this specific skip
only after successful inventory, direct translations, native checks and
cross-language jobs. The matrix becomes mandatory when coverage is complete.
Only a confirmed Cloudflare challenge to live membership can become a
warning on main under this exception. Real drift still blocks release.
[Workflow tests](checks/workflow-policy.txt) exercise both publishing paths,
including unexplained skips, failed jobs and cancellations. The local
ShellCheck case needs a tool supplied by the hosted Workflows job.

The observed failures have local reproductions or explicit diagnostics.
Existing tracing, `NATIVE_DEBUG=1` and `ROSETTA_VERBOSE=1` remain opt-in.
The dependency advisories already have upstream fixes. No new fault was
isolated in the external benchmark, syn, Python or a hosted action that
would warrant a separate upstream bug report.
