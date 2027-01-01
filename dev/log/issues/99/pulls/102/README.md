# Linked editors, relative layout and conformance review

[Issue 99](https://github.com/link-foundation/universal-translator/issues/99) ·
[Pull request 102](https://github.com/link-foundation/universal-translator/pull/102) ·
[Requirements and remaining evidence](../../../../../../docs/REQUIREMENTS.md)

## Sequence of events and source record

* The [preceding parity review](https://github.com/link-foundation/universal-translator/pull/91)
  recorded incomplete language and task coverage. Its merge closed issues without
  establishing every acceptance criterion. The [history audit](history/README.md)
  ties 49 merge-closed issues, eight issue comments and 37 closing PRs to the
  archived wording and the active checks.
* On 2026-12-30 at 09:31 UTC [the report](sources/issue-99.txt) opened.
  The images below identify the individual failures. Their filenames preserve
  the GitHub attachment IDs. The report added [Rosetta coverage](sources/issue-83.txt)
  and [Nix support](sources/issue-100.txt) to the scope. The latter's
  [comment](https://github.com/link-foundation/universal-translator/issues/100#issuecomment-8220800654)
  requests a delivery check. [PR 101](https://github.com/link-foundation/universal-translator/pull/101)
  had already provided a flake. Its merger alone left that check outstanding.
* On 2026-12-31 at 00:45 UTC PR 102 opened from the prepared branch.
  The [source archive](sources) includes the three issues, their comment lists,
  the initial PR and its conversation, inline comments and reviews, the two
  earlier PR descriptions and all eight original screenshots. There were no
  reviews, inline requests or PR conversation comments at initial inspection.
* Before changing the line scanner or selection, we replayed the examples in
  the JavaScript translator and Chromium. Three line assertions and the
  substring assertion failed. Compare the compressed [test records](evidence)
  named regression-before, selection-before and maps-before with def2,
  editor-tests and maps-after. To inspect a log use `gzip -dc FILE.log.gz`.
* The first branch build at 00:57 UTC tested 0bbb52e20. The
  [release log](evidence/release-52874621639.log.gz) records incomplete
  contracts on lines 416 and 2986, missing parity evidence at 5357, a
  complexity violation at 5874 and the missing changeset at 6513. The
  declaration scanner was split and the minor changeset was added. The
  inventory and historical checks remain strict. The
  [Nix log](evidence/nix-52874621477.log.gz) records the CLI check at
  649–653 and development tools at 1034–1038.
* The second push at 01:14 UTC included the Rust counterparts, naming,
  worker, release and audit changes. Use the current [branch checks](https://github.com/link-foundation/universal-translator/pull/102/checks)
  to distinguish later runs from the above snapshot. All Rust compilation
  and full product builds are reserved for CI. The available three parallel
  workers investigated layout, task contracts and language coverage. The
  requested model was unavailable.

## Reproductions, causes and verification

Run `node experiments/issue-99/mapping.mjs` after installing dependencies
and restoring the pinned grammar. The report prints one-based source and
target lines. Use the demo with `?debug&seed=7` for opt-in timing and a
repeatable draw sequence. The [demo guide](../../../../../../examples/universal-app/README.md)
includes build and browser commands. The test names below are relative to
`js/tests` unless a different path is given.

### Program mappings and comments

1. [Groovy to Bash](sources/4c94b2c6-cb54-4158-a03c-4fe72810aeeb.png).
   In repeat-a-string a run of operators swallowed a quote following an
   assignment. The next delimiter then joined separate lines. Split quoted
   strings at the lexer boundary in both engines. The Bash assertion now
   sees line 7 where the old mapping returned lines 7–13.
2. [Context-dependent names](sources/2b28cff5-4a4e-4724-bb80-3940e10e3822.png).
   Language labels in program titles survived translation as ordinary
   words. Match the source language in context and adapt the title to
   the target, preserving unrelated terms and literal mode. Exercise the
   formal and controlled-natural boundaries with language-comments.test.js
   and rust/tests/natural.rs. Unrestricted natural-language agreement and
   every context-dependent idiom remain open in UT-16.5.
3. [Pascal to Perl](sources/f5441bba-472c-47bc-8366-babc07d753ec.png).
   Separate typed declarations disappear into implicit bindings during
   lowering. In linear-search link the declarations on lines 6–9 through
   the corresponding uses, allowing multiple links to one loop. Resolve
   machine strings by reference too. In [Ada to NASM](sources/55a215cf-143e-4805-918c-ddc756f7163d.png)
   the string printed on line 24 of sum-digits-of-an-integer has both a
   data definition on line 11 and uses. Keep repeated uses in both
   directions. See definition-mapping.test.js and rust/tests/definition_mapping.rs.
   These rules recognize specific declaration forms and assembly references.
   A full grammar and scope audit, including shadowing, is still required.

### Editor behavior

* [Selection](sources/acc92ab1-f9ea-4535-b7d8-c4a6fda5db38.png).
  Translate ackermann-function from D to Objective-C. Select the last
  three characters of the second operand named `second` on line 18.
  A statement-level match had included `ackermann(` and other operands.
  Use the narrow operand, occurrence and offset, converting UTF-8 byte
  ranges to UTF-16 editor columns. Keep occurrences of the word visible
  beneath the stronger exact selection in both panes. See the
  [before](before.png) and [after](after.png) captures and the
  universal-app-regions and universal-app-editors tests. The built-in
  highlighting check exercises a printable program across the registry.
  It does not establish token coverage of every production or every skin.
* [Shrinking](sources/936965f3-aef9-49da-b721-0367646cd77d.png).
  Grow the central row twice and shrink it four steps. The connector SVG
  retained a minimum derived from its previous view box. Its row stayed
  at 368 pixels instead of returning to 304. Isolating its intrinsic
  size and allowing a zero minimum restored the next panel's top from
  481 to 417. Compare [before](shrink-before.png) and
  [after](shrink-after.png) on the same Hello World example. The paired
  capture reproduces the old sizing rules in the same page. The regression
  runs in examples/universal-app/e2e/responsive.e2e.mjs.
* [Meta folding](sources/5013a58d-40ee-4184-92aa-7983d27f55e1.png).
  Continuation lines of quoted strings could end an indentation block and
  stale folding providers outlived their models. Track quotes across
  physical lines and dispose providers. In Chromium the layout fold
  spanned lines 39–41, including both function references.
* Click Program, Function and Expression one animation frame apart.
  Execution used to block replacement of the editors. Publish each pair
  before starting the next worker, abort obsolete draws, reuse verified
  outputs and count only work reported as running. In Chromium only the
  final pair started execution workers. With execution blocked, Program
  followed by Function exhausted four attempts and restored Hello World.
  The automated cases are in e2e/examples.mjs, execution.e2e.mjs and
  translate.e2e.mjs. A candidate may still fail validation and be replaced.
* [Version and loading](sources/680ce9ff-02a5-4e54-ab10-138da8dca496.png).
  Independent Pages publishing could deploy a second build unrelated to a
  new release. Keep the tag-driven release deployment, use the release
  version as its title and show the link in the header and footer. Cache
  only fingerprinted assets for that release inside the app's scope.
  HTML stays outside the service worker cache. Tests cover restricted
  storage, cache hits, URL boundaries, release naming and workflow wiring.
  A live deployment and repeat-load timing have not been observed here.

### Meta layout and style defaults

Absolute token ranges are useful for reconstructing exact source bytes
but were repeated throughout the displayed tree. Project the retained CST
into style, functions and a sequence of relative references. Include main,
ordered imports and comments, split script sections, blank lines and
unusual spacing within functions. Omit default numeric and operator layout.
The compact display is a projection. Use the full CST for byte-perfect
edits. See source-layout.test.js and rust/tests/source_layout.rs.

Select function PascalCase, variable snake_case and a three-space indent.
The JavaScript to Python example produced `AddOne(some_value)`, printed
42 and retained the choices across reload. Choices also include camel,
Ada and screaming snake case, tabs, 1–16 spaces and brace placement.
Persist only style keys. See style.test.js, live-api.test.js,
universal-app.test.js and rust/tests/style.rs. Every target grammar's
ability to represent every combination remains unverified.

## Coverage and outstanding work

* [Nix](../../../../../../README.md). The pinned flake provides the CLI,
  Node runtime, package and development shell. No background service
  needs a module. CI checks all declared systems by evaluation, builds
  on Linux without updating the lock, lists languages, translates
  JavaScript stdin to Python and checks Node, npm, Cargo, Rust and Git.
  No native Darwin execution was observed.
* [Rosetta inventory](evidence/width-inventory.gz). Long stairs uses a
  [published task description](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Long-stairs/00-TASK.txt)
  and a physical-list oracle. The typed manifest extends 51 partial tasks
  by 918 source inputs. Native observations exposed narrow arithmetic and
  draw-order problems. See [replay commands](../../../../../../examples/rosetta/priority.md).
  Fractional literals and symlink resolution closed SQLite gaps for pages
  6131 and 8068, which each reached 139 of 139 profile checks. Growable
  arrays on 1219 and 7461 remain unsupported.
* `bun scripts/check-rosetta.mjs inventory` reports **884 populated, 328
  partial and 582 absent** out of 1,794. JavaScript, Python, Rust, Go and
  Elixir have 1,212 source fixtures each including drafts. The smallest
  inventories are SQL (889), Bash (1,082) and machine formats (1,094).
  Every task needs independent sources, expected observations, directed
  translation, recursive ontology and native behavior checks across the
  131 text profiles and two binary formats. Full coverage is unfinished.
  Tasks requiring prohibited cryptanalysis or credential attacks were
  excluded from implementation and remain counted by the gate.
* `node scripts/check-active-requirements.mjs --parity` reports ten open
  parity groups including 47 historical checks. Inspect original text
  with `--issue=21` or another issue number. Add executable evidence for
  each claim before checking it off. The [matrix](../../../../../../docs/REQUIREMENTS.md)
  separates layout, semantics, agreement, operators, frameworks, grammar,
  queries, inherited programs, catalog verification and historical review.
  A matching engine inventory checks file drift only.

## Design references

[CSS containment](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain)
explains why the connector can have an independent size.
[Animation-frame callbacks](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)
run before repaint, so awaiting a second frame allows a paint between
publication and validation. The [service worker lifecycle](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)
and [Cache Storage lookup](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage/match)
support using native browser facilities with a restricted cache scope.
The failures reproduced in local translation, CSS and integration code.
No separate defect in a third-party project was established.

## Verification after opening review

The draft [9b7c29a66 run](evidence/release-52876976348.log.gz) was superseded
by the next push. The ready-for-review jobs at 01:17 UTC tested 48f0f77f6.
The [browser job](evidence/app-52877333311.log.gz) found a race at lines
502–531. Remove the last adapted rule after importing a set of rules.
At that DOM mutation, the rules text still contained a removed row until
the next render. The synchronized text now derives directly from rows.
Only an independent draft needs its own state. Compare the [before](rules-before.png)
and [after](rules-after.png) snapshots of the form captured at the mutation,
before the next paint. The regression reads that same mutation in
editsMetaRules. The responsive test also caught the version link sharing
a class with the target endonym. A dedicated class and matching header and
footer checks fixed that ambiguity. The [local browser suite](evidence/trans-e2e3.gz)
passed with translation-only mode using Vite and Chromium.

The [translation job](evidence/163699692762.log.gz) stopped before Rust
compilation at lines 15500–15501. Shared settings referenced an enum from
the formal layer. Move the enum to shared naming and re-export it at its
original path. The [requirements check](evidence/req2.gz) and
[paired inventory](evidence/convinv.gz) passed after this change.

The initial [task snapshot](evidence/inventory99.log.gz) counted 882
populated and 329 partial. The independent SQLite input for page 8068
needed both a real-path operation and a text literal with a final newline.
All [three pinned observations](evidence/8068-sql2.gz) passed natively
and on readback. The [input regression](evidence/sql8068test.gz) checks
that resolution occurs once, before replacement. The [updated inventory](evidence/width-inventory.gz)
counts one more populated contract and 910 unfinished tasks.

## Follow-up on CI and historical reports

The [ready-for-review run](https://github.com/link-foundation/universal-translator/actions/runs/52877333466)
reported five failed Bun tests at lines 60528–60532 of its combined log.
The source dependency is covered above. Importing the natural catalog in
formal rules also introduced a cycle through the natural writer, layout
and formal runtime operations. Comment translation now owns that bridge.
The independent Bash input generator still captured stdout from a function
that now returns its comparison through REPLY. The comparison and palindrome
inputs now read it before the next call. The refusal test in both query
suites now uses 1.1, outside the SQLite lowering for exact sixteenths.
The positive tests retain 1.5. The demo status test now expects the seven
jobs left after consolidating publication. The [five tests](evidence/ci-repro-tests.gz)
and [broader checks](evidence/repro-expanded.gz) passed locally.

Rust formatting and Clippy passed on 8b104e478. The [package audit](evidence/163702117386.log.gz)
at lines 15892–15895 found three missing test inputs. Adding 6131, 8068 and
9399 to the manifest brought the [Cargo package list](evidence/fixture-check2.gz)
to all 486 statically referenced fixtures. Listing the package and checking
metadata do not build Rust.

The [execution-enabled browser checks](https://github.com/link-foundation/universal-translator/actions/runs/52878407340)
passed on the same commit. On a local HTTP loopback server with a subpath
scope, Chromium reported zero bytes transferred on a repeat request for a
fingerprinted stylesheet. It returned that asset offline. The document and an
asset outside the scope were absent from Cache Storage. This checks the worker
in isolation. Measuring the deployed site's full warm load requires a release.

The [historical regression run](evidence/merged-cases.gz) verified H52.1
and H53.1 against the reported Lean definition and the recursive Rust golden.
H54.1 and H55.1 preserve the full 19-digit operand in Python. H56.1 retains
the exact C long long declaration and reads the value back. H98.1 keeps
the original three macro rows and converts the table on request. C++17
static assertions passed for both outputs. The [remaining checklist](evidence/newhistory.gz)
still includes the separate H56.2 follow-up and the broader parity work.

A [cross-check](evidence/decl2.gz) of linear-search in Pascal, Fortran
and Ada found additional failures. Fortran's dimension(:) was mistaken for
the declaration separator. The element assignment on the first iteration
of a collapsed loop also lost its owner outside Pascal. In Ada the
declaration pointed to Perl's warnings directive. The [new assertions](evidence/defmore-before.gz)
failed before the fix. Resolve the separator at the double colon, match the
actual loop index and connect explicit declarations only through related
first uses with matching names. The [six mapping suites](evidence/defmore-final.gz)
passed with the new checks. The Rust test includes two more source programs,
bringing the local Cargo fixture check to 488.

## Rechecking the original reports

The [growth and formatting checks](evidence/histgrowth.gz) include the three
H21.2 append spellings in both fragments and programs. The fixed-size target
refusal remains in the support data. For H23.1 all [16 translations](evidence/hist23.gz)
matched the four targets' goldens. The four Fortran programs also matched
JavaScript output natively. Run `node experiments/issue-99/history.mjs` to
check [whole reals in 73 natural profiles](evidence/whole-history.gz) and
the repeat-a-string translations and readback in seven languages for H24.1
and H25.1. Rust keeps growing values owned and borrows them at calls.

All [six growing-text outputs](evidence/hist24read.gz) preserved their meaning.
C and Objective-C measure the formatted length, guard the allocation and
verify the second write. Other targets use managed storage or a Zig arena.
The [native run](evidence/hist24.gz) passed both library settings for C
and Fortran. GCC lacked its Objective-C frontend and [Clang](evidence/hist24clang.gz)
needed the GCC headers. Running `examples/texts/verify-growing.mjs objc`
with `OBJC_CC=clang` and `OBJC_FLAGS="-idirafter $(gcc -print-file-name=include)"`
[passed both settings](evidence/hist24objc.gz). The other targets were
checked by translation and readback here.

H75.1 covers the [quick start](evidence/hist75.gz), the README links and
the Docs tab in the [execution-enabled browser run](https://github.com/link-foundation/universal-translator/actions/runs/52880013792).
H76.1 covers [the four added scalar languages and picker ordering](evidence/hist2.gz)
and [Hebrew](evidence/hist76.gz). H77.1 covers [Blood, Kova, local art and
metadata](evidence/hist77.gz) and locked targets in the browser. Actual
search rankings depend on external indexing. For H78.1 the [C++17 run](evidence/hist78.gz)
used the original issue 78 source in experiments/issue-81. It checked static
and dynamic paths, the callback's pointer changes and rejected partial keys.

The same [document checks](evidence/hist2.gz) verify H85.1 across parents,
including repeated relations, duplicate definitions and the grammar codec.
[The upstream checker merged](evidence/links520.gz). The pinned 0.34.0
package lacks that CLI. The vendored module reports duplicate definitions
as errors while permitting grammar terminals such as `%20`.

### Selection across naming styles

Translate `const someValue = 42;` and `console.log(someValue);` on consecutive
lines from JavaScript to Python. Select `Val` in the declaration. The
[original selection](name-before.png) covered all 15 cells in the Python
assignment. The region was a whole statement and word matching required
identical spelling. [Two regressions](evidence/repro-name.gz) and a
[grouped print case](evidence/repro-group.gz) reproduced the loss.
Match the same neutral name only when unique and compare its individual
letters, then map their offsets back to bytes. Keep exact matches ahead
of this rule. Ambiguous spellings retain the enclosing region.
[After the change](name-after.png) both selections measured 21 pixels in
Chromium. Selecting `val` on the right also selected `Val` on the left.
The [66 checks](evidence/name-test2.gz) include Cyrillic input and selections
crossing a new underscore.

### Wide integer positions

On pages 12373 and 18416 a wide square can exceed 32 bits while the
position of a digit stays between zero and eleven. [Java rejected both](evidence/more-wide.gz)
because the scalar helper took an int. The [recipe regression](evidence/repro-wide.gz)
failed before the JVM inputs used the checked conversion already used
for array indices. Use a long position directly in C#. Translating a
radix parser together with scalar indexing exposed the same mismatch
in [Kotlin output](evidence/width-emit-fail.gz). Allow integer arguments of
either width there and clip or check bounds before converting to Int.
Both readers still verify the complete helper definitions.

Run the [typed input commands](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
to compare all 19 JavaScript readbacks and the native runs in
[C, C++, Java, Fortran](evidence/width-reviewed.gz), [Kotlin](evidence/wide-kotlin.gz)
and [two C# editions](evidence/wide-dotnet.gz). Fortran already had
both pages. The other 18 profiles gained 36 inputs, bringing each to
1,156. [All 42 tests](evidence/width-tests.gz) passed. The [native scalar check](evidence/width-native.gz)
compares a supplementary character, an out-of-range read and a clipped
slice on identical data. Run `node experiments/issue-99/wide-text.mjs`.

### Additional checks of inherited issues

* For H21.1, H26.1 and H27.1, [run the native verifier](../../../../../../examples/programs/verify-native.mjs)
  with `--jobs=1 --require-all python c` and the 18 task names in the
  [comparison log](evidence/native-hist.gz) as a comma-separated
  `--tasks` argument. All 36 pairs matched. This includes the four
  ordered collection cases, all six scalar string tasks and the four
  I/O cases with fixed input, arguments and file observation. The
  [seven suites](evidence/more-hist.gz) check typed records and writes,
  character boundaries, UTF-8 and capability data. [All 28 I/O tests](evidence/hist27.gz)
  ran with execution enabled, including the three omitted in translation-only
  mode. The four callable tasks also passed in C and Python. H20.1 still
  needs native evidence for all other applicable targets.
* For H29.1 compare the [84 JavaScript checks](evidence/ontology-163705890731.gz)
  with the [Rust result](evidence/ontology-163705890762.gz) from
  [the same run](https://github.com/link-foundation/universal-translator/actions/runs/52879482095).
  Each engine checks the 139-profile reference and compares actual
  refusals with support reporting. The [focused checks](evidence/hist28.gz)
  include query, record and native entry requirements and named unresolved
  members. H28.1 remains open for the wider library audit.
* For H65.1, [eight checks](evidence/hist65.gz) cover the Rust benchmark
  and imported helper, aliases, unresolved modules, surrounding valid
  items and sorted output. The translated three-node case ran in Python.
  This covers the requested example with default naming. The specialized
  project reader does not handle custom renaming.
* The [original H79 cases](evidence/hist79.gz), [78 tests](evidence/hist79t.gz)
  and [demo replay](evidence/hist79demo.gz) cover 18 functions, 263 statements
  and 791 expressions from JavaScript to Python. Other language pairs
  and full structural editing remain open.
* For H80.1, the [responsive browser test](../../../../../../examples/universal-app/e2e/responsive.e2e.mjs)
  passed in [Chromium](https://github.com/link-foundation/universal-translator/actions/runs/52881410877).
  In a separate 430 × 932 touch session, the slider measured 292 pixels
  and the Monaco option 402 × 48. Plain input was the default. Monaco edits
  produced `print(430)` and `print(768)` on phone and tablet. Both editor
  heights were 460 pixels. Horizontal page overflow and scroll stayed zero
  on a swipe. Panning at 1.5× moved the visual viewport by 143 pixels and
  returning to 1× restored zero offset. The [shared UI issue](https://github.com/link-foundation/ui/issues/355)
  tracks the component defects. This was browser emulation.
* The [registry check](evidence/registry-check.gz) still returned E404
  for `meta-language@1.0.0`. The pinned source is still required.

### Live membership and independent program checks

The [live check](evidence/163718060029.log.gz) on 955bd2c7a reported three
differences at lines 470–473. The output gave no revision IDs, and the local
API returned a Cloudflare challenge. The [new regression](evidence/rows-before.gz)
requires a diagnostic for the changed pages and preserves the original error
if the diagnostic request fails. It passed with the [other checks](evidence/rows-after.gz).
Set `ROSETTA_VERBOSE=1` for `node scripts/rosetta-catalog.mjs check` to request
one batch of revision metadata after a complete, mismatching scan.

The [next successful fetch](evidence/163724697071.log.gz), lines 461–467,
confirmed that 22232 and 22248 moved to Programming Tasks. Their reviewed
contract revisions stay pinned. The new draft 22964 at revision 423758
has no fixture. The [updated inventory](evidence/updated-inv.gz) includes it
in the denominator and distinguishes the older published-source audit.

[Countdown](../../../../../../examples/rosetta/integer-search/countdown.mjs)
is a new contract for the published draw on 18219. The [fixture test](evidence/countdown-b.gz)
rebuilds the inputs. The [card replay](evidence/count-regression.gz) checks
a single use per card and exact integer division for 952, 124 and 232.
The JavaScript engine [read 131 independent sources](evidence/count-src.gz)
and passed [263 translation checks](evidence/count-round.gz). Reproduce
the [native checks](evidence/count-native.gz) with
`node scripts/check-rosetta.mjs probe-text 18219 python,c,sql`.
The search covers one expression shape for this draw.

[All 1,625 naming combinations](evidence/naming1.gz) passed with
`node experiments/issue-99/naming.mjs`. Each uses one of five function
styles and five variable styles in a non-SQL programming profile, then
executes a JavaScript readback. For H97.1,
`node experiments/issue-89/regex-profiles.mjs` passed
[139 readbacks](evidence/regex-profiles.gz), including SQLite execution
with three database encodings. Native execution in every profile remains open.

### Signed Rattle proofs

For H88.1, dispatch the Checks and release workflow with `release_mode=rattle`.
The [compiler failure](evidence/163722660888.log.gz) at lines 278–284
identified the natural-number comparison in the translated signed proof.
The source example used the same invalid term. The
[pinned compiler's signed tests](https://github.com/ever-guild/rattle/blob/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/library/core/tests/numbers/signed/src/lib.rt#L54)
use `pos 0 <ℤ a`. The paired fixtures now preserve that syntax.
[433 JavaScript tests](evidence/rattle-js.gz) passed. The
[second compiler run](evidence/163724696764.log.gz), lines 259–282,
accepted the comparison and rejected three applications of `omega` to
equality between signed values. Each goal reduced to equality of the
input with itself. The proof now uses `refl`, as in the identity example.

The [third run](evidence/163726718420.log.gz) at 0972a611b verified
claims at line 284 and the API with its two dependencies at line 306.
The [hosted compiler job](https://github.com/link-foundation/universal-translator/actions/runs/52886152554/job/163726718420)
also checked translated upstream dialect crates and expected failure
diagnostics. The [original feedback](../../../89/pulls/91/rattle-feedback.jpg)
concerns production support, including verification. The browser does
not check proofs, and the [documented crate restrictions](../../../../../../examples/rattle/README.md)
still apply. H88.1 remains open.

### Machine locals

In linear-search the machine writers put local declarations in a prologue
and refer to their names or slot numbers later. The [failing test](evidence/machine-locals-before.gz)
showed JVM row 8 dropped entirely while the store mapped to Perl row 5.
Reproduce with `node experiments/issue-99/locals.mjs`. The
[replay](evidence/machine-locals-replay.gz) now links each declaration
to its first read or write with a mapped owner, resetting slots per routine.
A CIL declaration group links to five Perl rows. In JVM, WebAssembly and
LLVM, index and element definitions both link to the foreach header.
This covers the machine syntax emitted by these profiles. The results
include [82 JavaScript checks](evidence/machine-locals-all.gz),
[489 packaged fixture references](evidence/machine-pack.gz) and the
[shared parity inventory](evidence/machine-inv.gz). The paired tests are
in js/tests/definition-mapping.test.js and rust/tests/definition_mapping.rs.

### Random actions and pane alignment

For H6.1, the [first test](evidence/buttons-first.gz) and [before capture](buttons-before.png)
show that adding expressions moved Statement away from the end. The
[after capture](buttons-after.png) keeps the four choices in order with
Statement last. [57 tests](evidence/buttons-last.gz) passed for the example
parts and app. The [browser suite](https://github.com/link-foundation/universal-translator/actions/runs/52886158804/job/163726739798)
also exercised random examples, generalized and specialized Meta for both
editors, reversed editing and incomplete fragments. Its navigation and
appearance checks cover the Standards tab, skins, wrapping and Monaco.

For H12.1, compare the [two historical captures](../../../../../../docs/case-studies/issue-12/data)
where editor tops diverged and explanatory text occupied a column.
In Chromium at 1350×900, one and thirty lines of Python both gave
editor tops at 417.36 CSS pixels, heights of 250 and the explanation
below at 1164.75. The title and target picker remained at 21.34 and
244.58. The browser regression checks the tops, heights, controls and
explanation on both inputs.

### Task list synchronization

In [the first batch](evidence/163726724737.log.gz) at 0972a611b, line
466 confirms live membership of 1,794 titles. Lines 415 and
[331 in the second batch](evidence/163726724339.log.gz) still report
582 absent and 328 incomplete contracts. The [program check](evidence/163726724668.log.gz)
at line 316 reports zero failures across 84 programs and 139 profiles,
while line 2297 rejects ten open requirement groups. Two more historical
checks have evidence above.

The new draft also changed a derived input. The [Bun job](evidence/163729078509.log.gz)
failed at lines 10777–10784 because the Sørensen–Dice search fixture
omitted the last title. Run
`node --test --test-name-pattern='four sources for page 18182$' js/tests/rosetta-progress.test.js`.
Compare the [failure](evidence/bun-18182-before.gz) with the
[Node replay](evidence/bun-18182-after.gz) and [Bun replay](evidence/bun-18182-verify.gz).
Only titles.txt changed. The reference scores and ordering stayed the same.

## Cross-language checks on 4e46fd9a2

The [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/52887745655/job/163733352488)
passed the [suite checks](evidence/rust10-summary.gz) and the paired inputs.
The two Bun jobs passed. The machine translation checks cover additional
programs. [Countdown](evidence/163742377195.log.gz) passed at line 488.
These checks compare translations in both engines. They do not execute
every translation.

### Arguments beyond the register limit

The [file append job](evidence/163742377249.log.gz) at lines 477–481 rejects
the account function because the x86-64 call sites and prologues assumed
at most six parameters. ARM64 had the analogous limit at eight. Keep
the register assignments and put the remaining words in order on a
16-byte aligned stack. Validate the argument slots and restoration on
readback, including corruptions of the offsets.
Compare the [failures](evidence/args-before.gz) with the [tests](evidence/args-js.gz).
Run `node experiments/issue-99/assembly-arguments.mjs` for [native ARM64](evidence/args-native.gz)
on both file fixtures and nested calls with seven to eleven arguments.
With Unicorn installed, `python3 experiments/issue-99/assembly-arguments.py`
checks [both x86-64 syntaxes](evidence/args-emulator.gz) with a bounded stack
and instruction count. That test checks arithmetic and alignment at two
call sites. It does not execute x86-64 file operations. The ARM64 encoding
supports up to 255 parameters.

### Numerical integration

[Lines 463–480](evidence/163742377276.log.gz) show unsupported callbacks
in page 796. Named callback substitution only visited main. Calls from
ordinary helpers also have a statically known callback and can use the
same binding. Keep rejecting escaping callbacks and nested consumers.
Compare [before](evidence/named-before.gz) and [after](evidence/named-all.gz)
with `LLI=lli-18 node experiments/issue-99/named-actions.mjs fortran arm64 llvm`.
All 16 affected targets in the probe read back and those three executed.
[Focused tests](evidence/named-test.gz) also cover refusal cases. Bash and SQL remain open.

### Rocq and Lean

The [lucky numbers](evidence/163742377305.log.gz) line 481,
[Legendre](evidence/163742376871.log.gz) line 494 and
[neighboring primes](evidence/163742377164.log.gz) line 494 all need
a break in a counting loop. The runtime already stops on a return.
An iterator can consume a break at its own boundary and propagate
a function return. The [Mad Libs](evidence/163742376836.log.gz) line
471 and Word frequency line 477 failures came from a separate integer-only
check on a polymorphic list append. Match the element type instead.
Run `node experiments/issue-99/rocq-loops.mjs --execute` to compare the
[five errors](evidence/rocq-before.gz) with [five readbacks and three executions](evidence/rocq-after.gz).
The [Rocq tests](evidence/rocq-test.gz) reject removal of the exit handlers.

The [Stern–Brocot job](evidence/163742377263.log.gz) line 479
rejected appending an element calculated from the array itself. Lean's
Array.push returns the new array, so the append argument can read the
original owned binding. Run `node experiments/issue-99/lean-growth.mjs`
for the [original error](evidence/lean-before.gz) and [native result](evidence/lean-after.gz).
[Alias rejection](evidence/lean-tests.gz) still passes.

### Nested machine conditions

[Word search](evidence/163742377141.log.gz) at lines 489–495 showed the
same mismatch in seven machine targets. Expanding jumps in reverse order
could duplicate both the first test and the shared tail of
`(a || (b && c)) && d`. Combining adjacent tests with the same destination
and folding skips at their labels preserves the evaluation order.
The general jump reader remains available for other control flow.
Run `LLI=lli-18 node experiments/issue-99/machine-conditions.mjs arm64 llvm`.
The [original result](evidence/branches-before.gz) missed 54 of 224 groupings
of five operands and all seven Word search readbacks. The
[replay](evidence/branches-after.gz) passed all of them and the three
execution fixtures on each of ARM64 and LLVM. The [focused suite](evidence/branches-tests.gz)
also includes effectful operands. Penney's game has separate draw
ordering errors at [lines 474 and 476](evidence/163742377116.log.gz).

### Draws, local variables and array arguments

For Penney's game, moving a draw across an expression can change the number
or order of draws. Fortran now permits a single comparison to an attainable
literal and LLVM verifies a single immediate comparison and branch.
Run `LLI=lli-18 node experiments/issue-99/draw-branches.mjs`.
After the [readback errors](evidence/draw-before.gz), gfortran
[rejected the local text array](evidence/draw-compiler.gz) under
`-Werror`. Using the existing derived element type keeps variable lengths
and avoids the deferred-length array warning. The [native replay](evidence/draw-final.gz)
matched all 12 recorded cases. [Regression tests](evidence/draw-tests.gz)
also cover discarded and delayed draws.

The Elixir reader treated a name reused after a comprehension as a previous
binding. Compare the [original result](evidence/elixir-before.gz) with
`node experiments/issue-99/elixir-bindings.mjs` and
[its output](evidence/elixir-final.gz). Keeping loop variables local fixes
both [Singular value decomposition, line 488](evidence/163742377242.log.gz)
and [Welch's t-test, line 481](evidence/163742376999.log.gz).
These are [readback checks](evidence/elixir-tests.gz). Native Elixir was unavailable locally.

[Lucky and even lucky numbers, line 480](evidence/163742377305.log.gz)
[passed an Objpak collection](evidence/objc-before.gz) to a C function that
expects an array and a count. With text array parameters the writer now
registers the launch arguments and uses the common library's C buffer.
The parser still rejects an unrelated count. Python exposed an
[additional mismatch](evidence/arith-before.gz) when lowering floor division.
The generated arithmetic helper can be pure even when an operand has
effects. Check the operands recursively to keep such calls ordered.
Run `node experiments/issue-99/objc-argv.mjs` on Linux with Clang and the GCC
Objective-C headers. All four sources passed readback and 19 native runs
each under `-Werror`. See the [translation and results](evidence/objc-final.gz)
and [102 focused tests](evidence/arith-final.gz).

[Variadic function, lines 471–477](evidence/163742377235.log.gz)
[failed in all seven machine targets](evidence/last-before.gz) because the
ownership check recognized a final call only in a declaration. Trim the
buffer at its last call before handing it to the callee. Earlier transfers
and aliases remain [rejected](evidence/last-tests.gz).
Run `LLI=lli-18 WAT2WASM="$PWD/node_modules/.bin/wat2wasm" node experiments/issue-99/last-array-call.mjs arm64 llvm wat`
for [28 readbacks and 12 executions](evidence/last-after.gz).
The SQL limitation remains.

### Checks on 48b902ee8

The previous run passed [Long stairs](evidence/163742377371.log.gz)
and [Countdown](evidence/163742377195.log.gz) at line 488 of each job.
On 48b902ee8 the first [catalog job](evidence/163758498271.log.gz)
verified all 1,794 live memberships at line 460. Lines 409 and 321 of
the first and [second](evidence/163758498324.log.gz) jobs retain the 910
contract gaps. The [programs job](evidence/163758498317.log.gz) reported
zero failed translations at line 310 and ten open groups at line 2291.

[Clippy at line 15672](evidence/163763350966.log.gz) flagged indexing
NASM slots by a range. Iterating the parameter prefix and skipping register
arguments keeps the original stack indexes. The [second Bun partition](evidence/163763350991.log.gz)
at lines 13239–13266 flagged the two raw fixture lines starting with
`if` in machine-booleans.test.js as conditional test registration.
Quoting the lines separately preserves the input and the registration check.
The [targeted Bun run](evidence/registration-after.gz) passed all 1,127 tests.

### Library members, methods and concurrency

For H28.1, run `node experiments/issue-99/member-audit.mjs`. The
[member audit](evidence/hist28-audit.gz) checks 337 bindings in the 87-term
library hierarchy. Only the abstract C string group lacks an operation
of its own. It checks all 84 whole programs plus 37 inputs from nine
Rosetta tasks against the five priority languages, omitting identity
pairs. None of the 505 target adaptations reported an unknown member.
Inspecting raw syntax instead would flag five C++ examples incorrectly.
For instance, scoped search lowers `std::string::npos` before checking
target support. The per-profile checks under H29.1 separately verify
that refusals and emitted translations agree with the support registry.

The [33 value and library tests](evidence/hist28-suite.gz) check absolute
value, array length, scalar and UTF-16 length, shadowing and overloads.
The [three targeted ontology tests](evidence/hist28-refusals.gz) include
a diagnostic naming both `Math.max` and `someItems.unresolved` once
each and the fragment error naming `Math.max`. The [native comparison](evidence/hist28-native.gz)
passed in C and Python. This verifies the members the current readers
recognize. New library operations still need bindings and tests.

For H30.1, run
`node examples/programs/verify-native.mjs --jobs=1 --require-all --tasks=classes,polymorphism,concurrent-computing,sockets python c`.
All [eight comparisons](evidence/hist30-native.gz) passed, including the
loopback socket exchange. The [165 focused tests](evidence/hist30.gz)
in `object-targets`, `machine-system`, `natural-objects` and `member-calls`
cover method dispatch, thread and socket operations and target-specific
support. These are the four requested example programs. Coverage of
independent source fixtures in the full catalog remains a separate check.

### Nested layout and repeated operands

Run `node experiments/issue-99/nested-layout.mjs`. The [original display](evidence/nested-before.gz)
placed the same comment in an if branch and the parent function and
placed an opening C entry comment before main. Only top-level blocks
were handing their comments to layout. The [revised display](evidence/nested-clean.gz)
collects comments and gaps inside nested blocks first. An explicit
entry point owns its leading comment. Script headers remain at file level.

The unusual space in `a + a + a  + a` had three possible locations.
Count matching adjacent tokens within the current statement. Only the
exceptional space needs a link, with occurrence 3. The [31 tests](evidence/nested-tests.gz)
include a new statement that resets the count. The full CST and both
compact forms are checked separately.

### Bash array expansion

Run `node experiments/issue-99/lean-growth.mjs bash`. The
[original failure](evidence/bash-growth-before.gz) came from excluding
every append that read the array. Bash expands the element before
appending it. Keep the existing restrictions on aliasing and ownership
while permitting that read. [Stern–Brocot](evidence/bash-growth-after.gz)
passed readback and execution. The [135 tests](evidence/bash-growth-tests.gz)
include unsafe expansion and unknown binding refusals.

### Checks on d71f0b373

The two Bun partitions passed [4,148](evidence/163766890396.log.gz)
and [4,988](evidence/163766890405.log.gz) tests respectively with 170 skipped.
The [first inventory](evidence/163765652645.log.gz) at line 396 and
[second inventory](evidence/163765653016.log.gz) at line 335 retained 910
gaps. The first job received an HTTP 403 at line 447. The preceding live
verification is recorded above. The [programs job](evidence/163765652989.log.gz)
reported zero failed translations at line 308 and ten incomplete groups
at line 2289, before the member and object checks documented above.

### Diagnostic checks on d71f0b373

The [Rust test job](evidence/163766890420.log.gz) failed at lines
17166–17167. A duplicate LLVM terminator has no immediately following
target. Both readers validate branch layout before counting uses of the
draw. Run `node experiments/issue-99/draw-refusals.mjs` to see the
[two different errors](evidence/draw-refusals.gz). The revised test checks
the original rejection and inserts another use in a separate basic block
to exercise use counting on structurally valid branches.

The [matcher probe](evidence/throw-message.gz) in
`experiments/issue-99/exception-message.mjs` demonstrates why JavaScript
appeared to accept the expected message. See
[test-anywhere issue 152](https://github.com/link-foundation/test-anywhere/issues/152).
Using strict assertions for the style and random control tests also exposed
a [missing Rocq action terminator](evidence/throw-tests.gz) and a
[loop exit](evidence/throw-tests2.gz) that needed the same missing import
as the random draw. Complete the conditional action and isolate the draw
in the import test. All 20 tests passed in [Bun](evidence/throw-tests3.gz)
and [Node](evidence/throw-tests-node2.gz).

### Checks on 929834047

The [first inventory](evidence/163773118809.log.gz) confirmed all 1,794
catalog memberships at line 471. Line 420 and the
[second inventory](evidence/163773118932.log.gz) at line 331 still report
582 missing contracts and 328 partial contracts. The
[programs job](evidence/163773118806.log.gz) reported zero failed translations
at line 310 and ten incomplete groups at line 2291, including 43 historical
checks. Both Bun partitions passed with [4,148](evidence/163774374940.log.gz)
and [4,990](evidence/163774374924.log.gz) tests and 170 total skips.
[Rust lint](evidence/163774375035.log.gz) stopped at lines 15675–15684.
The layout routine moves its events into a new list. Its argument no
longer needs a mutable binding.

### Typed list growth and small reals in Agda

Run `UT_TRACE_AGDA=1 node experiments/issue-99/agda.mjs`. The
[original refusals](evidence/agda99.gz) came from the IO writer before
the generic capability diagnostic. It accepted integer appends only and
rejected decimal literals whose shortest spelling used a negative exponent.
Match text and real element types before emitting a polymorphic append,
retaining the integer helper for existing programs. Check helper presence
against application tokens, so a data string cannot require a library.
Expand the exponent by moving the decimal point without rounding.

Run `node experiments/issue-99/agda.mjs --type-check`. The
[first attempt](evidence/agda-stage-before.gz) exposed an incomplete
standard library copy. Since [stdlib 2.1](https://github.com/agda/agda-stdlib/blob/v2.1/src/IO/Primitive.agda)
the primitive module imports Core, which uses Level. Stage each source if
present. Using [Agda 2.9.0](https://github.com/agda/agda/releases/tag/v2.9.0)
and stdlib 2.1, all [ten programs](evidence/agda-final.gz) passed readback
and type checking, including Mad Libs, Word frequency, Inverted index,
Steffensen’s method, CORDIC and Singular value decomposition. Agda had a
300 MiB heap limit and 16 MiB stack limit. The [249 tests](evidence/agda-bun.gz)
include helper deletion, mixed append types and library staging.
These checks do not establish the runtime behavior of the compiled programs.

### Chronological order

Page 21766, revision 420800, lacked a contract. The [pinned task](evidence/Chronological-order.txt.gz)
includes two stretch tables. Use each as `table.txt`, with and without a
terminal newline. All three inputs matched the originals byte for byte.
The third title with digits needs a year parser that works backwards
from the era. Preserve the row while sorting on the signed year. The
[fixture](../../../../../../examples/rosetta/priority/chronological-order.mjs)
uses insertion, repeated minimum selection, rank and adjacent swaps.
The reference uses a regex and stable sort. Two more runs cover empty
input, CRLF, non-ASCII text, tabs and stable ordering within a year.

Run `node --test --test-name-pattern='four-language case once|four sources for page 21766$' js/tests/rosetta-progress.test.js`
for [the four references](evidence/test21766.gz) and
`node experiments/issue-99/independent.mjs 21766` for [123 input readbacks](evidence/replay21766.gz)
using the JavaScript engine. The [individual checks](evidence/inputs21766.gz)
include native Bash. The [typed candidate](evidence/native-typed21766.gz)
also ran in C, C++, Fortran and Java. The [native probes](evidence/native21766.gz)
cover Python, Go, C and Bash. The JavaScript writer
[translated to 130 profiles](evidence/probe21766-1.gz). SQLite's file
planner recognizes simple forward and reverse output, but cannot combine
the dynamic table with this key function and sort. The [inventory](evidence/inv21766.gz)
still fails. Eight textual inputs and two binary inputs are absent for
this page. Of 1,794 tasks, 884 have full input sets, 329 are partial
and 581 are absent.

### Six more machine input sets

The earlier machine list omitted pages 13808, 14397, 18171, 18429,
19517 and 21766. Their controlled recipes now render without changes to
the translators. All six passed the JavaScript reader and the native JVM,
CIL, LLVM and ARM64 runners. See [Juggler and Riordan](evidence/mach-short-native-b.gz),
[the three table and card problems](evidence/mach-short-native.gz) and
[Chronological order](evidence/mach21766a.gz). NASM and GAS used
[QEMU 7.2 and a separate x86-64 sysroot](evidence/mach-short-x86-final.gz).
The [two additional Bash inputs](evidence/add-bash.gz) passed too.
Run `node experiments/issue-89/priority-inputs.mjs jvm 13808 14397 18171 18429 19517 21766`
and substitute each native profile. See [toolchain setup](../../../../../../examples/rosetta/priority.md#controlled-input-checks).

Use the independent assemblers in `experiments/issue-89/build-wasm-inputs.mjs`
and `build-jvm-inputs.mjs`. The latter [ran 13 cases](evidence/mach-short-build.gz).
The [14 binary checks](evidence/mach-short-binary.gz) exercise both
manifests and all six new WebAssembly and class file inputs. The
[readbacks](evidence/mach-short-independent.gz) now cover 131 input profiles
on each of the first five pages and 130 on the last, where SQL remains
open. The [inventory](evidence/mach-short-inv.gz) counts 889 complete
input sets, 324 partial and 581 missing. These counts do not establish
recursive equivalence or native execution of every combination.

### Native Bun dispatch

The [first native run](https://github.com/link-foundation/universal-translator/actions/runs/52901970165/job/163779338414)
on f5e9c8af5 combined coverage and external toolchains. Lines 16292–16307
of the [job log](evidence/native-bun-163779338414.log.gz) show the missing
LLVM interpreter when running the disjoint Rust locals test, followed by
the 600 second budget at line 19921. The runner image lists Clang but
does not guarantee an unversioned interpreter. Set LLI to lli-18 and
install llvm-18 if needed. Use wat2wasm from the lockfile. Reproduce with
`LLI=lli-18 WAT2WASM="$PWD/node_modules/.bin/wat2wasm" bun test --test-name-pattern='keeps disjoint Rust locals' js/tests/lexical-counters.test.js`.
The [native comparison](evidence/llvm-bun.gz) passed.

Preserve the global, translation-only coverage job on dispatch and add
two separate timed partitions with execution enabled in native mode.
This keeps the coverage denominator and 600 second budget unchanged.
The [workflow checks](evidence/bun-native-workflow.gz) exercise push, PR
synchronization, ready for review and both manual cases. Native runtime
and budget still need a new dispatch.

### Function frequency and fourteen machine input sets

The [SQL survey](evidence/sql-survey-19.gz) separated generation from
reading. The [flow trace](evidence/sql-trace-19.gz) distinguishes a state
transition limit from text or vector storage and unstable bounds. For example,
run `UT_SQL_TRACE=1 UT_TRANSLATION_ONLY=1 bun experiments/issue-89/sql-survey.mjs 2401 7959 10060`.
Preserve the bounds. A recipe can parse and execute even when the original
JavaScript cannot be lowered to SQL. For page 8009, Function frequency,
`node experiments/issue-89/sql-survey.mjs 8009` passed
[SQLite and recovered JavaScript](evidence/sql-8009.gz). Its
[131 input readbacks](evidence/8009independent.gz) and
[SQLite batch](evidence/8009test.gz) passed. Translation to SQL still fails.

Check the remaining inputs with the commands below. The [six native
checks](evidence/mach-more.gz) used ARM64, LLVM, JVM, CIL, NASM and GAS.
The x86 checks used emulation. [Seven Bash checks](evidence/mach-more-bash.gz)
and [18 JVM observations](evidence/mach-more-build.gz) passed. Compare the
[30 binary tests](evidence/mach-more-binary.gz) with the [text input
readbacks](evidence/mach-more-independent.gz). All fourteen tasks have
130 working source profiles in the JavaScript engine. Each still needs
SQL. The [inventory](evidence/mach-more-inv.gz) now records 890 populated,
323 partial and 581 absent contracts out of 1,794.

```sh
pages="252 3859 7029 9242 10060 10067 10310 10577 11872 12373 13458 18416 18712 21012"
for lang in arm64 llvm jvm cil nasm gas; do
  node experiments/issue-89/priority-inputs.mjs "$lang" $pages
done
node experiments/issue-89/priority-inputs.mjs bash 10060 10067 10310 10577 11872 12373 18416
for page in 8009 $pages; do
  node experiments/issue-99/independent.mjs "$page"
done
```

### Native compiler budgets

For H34.1 the [slow run](https://github.com/link-foundation/universal-translator/actions/runs/46771432002/job/143085754166)
hit the 540 second bound at [line 2987](evidence/143085754166.log.gz).
The [comparison](https://github.com/link-foundation/universal-translator/actions/runs/46774891703/job/143097809749)
completed in 390 seconds at [line 3026](evidence/143097809749.log.gz).
GitHub's [first](evidence/native-46771432002.gz) and [second](evidence/native-46774891703.gz)
step records separate installation from the elapsed time in the translator.
The measurements in [decision 2](../../../../../../docs/case-studies/issue-18/ARCHITECTURE.md)
attribute much of the cost to starting a new compiler for every program.

Recheck the existing split with a [native dispatch](https://github.com/link-foundation/universal-translator/actions/runs/52901970165)
on f5e9c8af5. These are seconds for the complete native example step,
with a separate common library step. Each has a 540 second limit.

| Compiler group | Examples | Common library |
| --- | ---: | ---: |
| [Kotlin](evidence/163779463992.log.gz) | 150 | 197 |
| [Scala](evidence/163779464006.log.gz) | 93 | 121 |
| [Groovy, C# and Visual Basic](evidence/163779464030.log.gz) | 128 | 113 |

The [remaining targets](evidence/other-current.gz) completed the example
step in 239 seconds. The longest measured JVM or .NET group would take
about 290 seconds under the reported 47 percent slowdown. That projection
assumes uniform slowdown and does not predict future runner load.
Run `bun test js/tests/native-target-groups.test.js`. All [17 tests](evidence/native-groups.gz)
passed, including exact coverage across groups and workers in both modes,
explicit targets and propagation of compiler errors.

### Seeded simulations and integer searches

The machine survey found another 17 tasks where the existing integer
control flow expresses the independent solution. These include seeded
simulations with deterministic observations. They require no recorded
random draws. Replay the same six profiles as above with
`pages="1456 2501 2502 3967 7671 9167 9677 9679 9683 9685 9987 10475 12002 12513 12623 13947 14351"`.
The [ARM64 results](evidence/mach-draws.gz) and [five other native
profiles](evidence/mach-draws-rest.gz) verified all 102 inputs. Compare
[assembled classes](evidence/mach-draws-build.gz), [36 binary tests](evidence/mach-draws-binary.gz)
and [WAT and WebAssembly binary readback](evidence/mach-draws-stack.gz)
with `bun experiments/issue-89/wasm-stack-candidates.mjs $pages`.
These tasks still lack SQL, and some also lack Bash.

### Bounded draws in machine inputs

Repeat the native loop above with
`pages="2023 6102 6114 6715 7373 8934 8935 9651 10323 11500 11933"`.
The independent assembler treated the draw as a user function.
After adding the host mapping, [four LLVM inputs](evidence/draw-candidates.gz)
still delayed use of the result. A store immediately after each draw
preserves the evaluation order. Check the [readbacks](evidence/draw-fixed.gz)
and [focused tests](evidence/draw-machine-tests.gz) against the
[native runs](evidence/draw-verified.gz). The [shared build](evidence/managed21.gz)
keeps the .NET startup hook separate from the regular host.
[Repeat with page 252](evidence/draw-managed.gz) as a control. The 12
CIL checks took 2.5 seconds with the prebuilt drivers. Page 11500
exercises runs both with and without replay.

[All eleven classes executed in 43 runs](evidence/mach-games-build.gz).
[Binary readback](evidence/draw-binary-first.gz) rejected all eleven
classes and five WebAssembly modules. The JVM signature table lacked
the host method. The WebAssembly dispatcher misclassified draws within
expressions as writes. Keep these calls in operand order. Verify with
the [24 binary checks](evidence/mach-games-binary.gz), [stack
comparisons](evidence/mach-games-stack.gz) and the [negative check](evidence/draw-negative.gz)
for writes across live operands in `js/tests/wasm-binary.test.js`.
The [paired inventory](evidence/game-parity.gz) is current. The
[task inventory](evidence/game-inv.gz) counts 1,142 independent inputs
per machine profile and 904 tasks still missing one or more contracts.

### Separate declarations with similar spelling

In the original linear search replace `Wanted` with `My_Value` and
`Position` with `MyValue`. Both became [the same Perl variable](evidence/declaration-before.gz).
The [native result](evidence/decl-result-before.gz) was `Found -1 at position -1`.
Two independent normalizations were involved. The source reader skipped
the collision check for Pascal, Ada, Fortran and Visual Basic. Separately,
the line matcher ignored underscores when looking for the first use in
the same language. Use each reader's collision check and compare local
spellings with its own case rules, keeping the broader matching key
for the link between languages.

Run `node experiments/issue-99/declaration-spelling.mjs`. The [four Perl
programs](evidence/decl-native.gz) now print `Found 53 at position 4`.
Pascal declaration lines 7 and 8 and first assignments on 15 and 16 link
to Perl lines 7 and 8 respectively. See [77 focused tests](evidence/decl-focused.gz),
the paired regression in `rust/tests/definition_mapping.rs` and the
[structural inventory](evidence/decl-parity.gz).

### Mixed typed arrays in Bash

Removing the Bash exception from the [typed array test](evidence/typed-real-before.gz)
exposed a difference between [literal and named elements](evidence/bash-arrays-first.gz).
The bounds check saw no value for the name. Both engines now remember
previous numeric literals inside straight-line code and check the same
size, magnitude and exactness limits. They still emit the variable.
Assignments, inexact input and oversized elements have negative tests.

Run `node experiments/issue-99/bash-arrays.mjs` for [native output and
readback](evidence/bash-arrays-after.gz). See [the four array cases across
40 targets](evidence/typed-real-after.gz), [Bash tests](evidence/bash-real-new.gz)
and [inventory check](evidence/h22-parity.gz).

### Printing whole real literals

Pass `console.log(-40.0);` to the strict JavaScript to Bash translation.
The [old output](evidence/bash-whole.gz) printed the decimal point and
the [reader lost the real type](evidence/whole-real-before.gz) when
consuming the minus sign. The [new command](evidence/bash-whole-after.gz)
prints `-40` and keeps the type in the operand. Both engines accept the
format only for a single canonical whole real in the safe integer range.
Signed zero stays negative. [15 Bash checks](evidence/whole-real-after.gz)
include values that would round and arguments that would repeat the
conversion. See also the [inventory check](evidence/h22-print-parity.gz).

### Native callable and real programs

Run `node experiments/issue-99/typed-goldens.mjs`. All [240 outputs](evidence/typed-goldens.gz)
match the reference text and meaning. The [Rust run](evidence/163778576011.log.gz)
on f5e9c8af5 checks callable readback at line 16196 and every golden at
16592. In the [main native group](evidence/163779463951.log.gz) and
[Kotlin](evidence/163779463992.log.gz), [Scala](evidence/163779464006.log.gz)
and [Groovy and .NET](evidence/163779464030.log.gz), count the unique
targets of each source before the common library tests.

- H20.1 has 40 native passes each for higher-order-functions, function-composition,
  apply-a-callback-to-an-array and closures-value-capture. In
  `data/ontology/concepts.lino` see the function type, lambda and captures.
  Compare the C environment record and function pointers to the captured
  Rust closure in the translated closures-value-capture directory.
- H22.1 has 40 native passes each for real-array and temperature-conversion.
  Lines 4785–4829 and 4892–4901 of the main group include the printing
  forms and real machine operators on all seven machine targets and Rocq.
  [Ten local probes](evidence/h22-native.gz) repeat these two programs.
  Bash has explicit precision and bounds in `data/ontology/support.lino`.
  See the two Bash regressions above. The updated Rust tests still need CI.
- H97.1 stays open. Later steps of the same main group failed at lines
  7535 and 7615. Both engines need a real Swift 1 compiler to test the
  edition's distinct print and println conventions. The other editions
  passed. The current Linux runner lacks `swiftc-1`.

### Published package identity

- H2.1. [PR 3](https://github.com/link-foundation/universal-translator/pull/3#issuecomment-6903747179)
  reported that the requested unscoped package was unavailable. The
  maintainer then merged [PR 4](https://github.com/link-foundation/universal-translator/pull/4)
  after npm rejected the similar name. Its [decision](evidence/identity-pr.gz)
  keeps the command and filename and uses the organization scope for
  publication. The [dry run](evidence/identity-pack.gz) of
  `npm pack --ignore-scripts --dry-run --json` contains the executable.
  Searching tracked content for the original template package name
  returned only the archived requirements under docs/case-studies and
  dev/log. [23 checks](evidence/identity-tests.gz) passed in
  package-metadata, package-info and smoke-test-package.
- H2.2. The [registry timeline](evidence/identity-time.gz) starts with
  0.0.0-stage and 0.11.32 on November 19. At the time of the check
  `npm view @link-foundation/universal-translator version` returned
  [0.33.0](evidence/identity-version.gz). From a clean directory,
  `npm exec --yes --ignore-scripts --package=@link-foundation/universal-translator@0.33.0 -- universal-translator --version`
  returned [the same version](evidence/identity-installed.gz). The public
  [registry record](evidence/identity-registry.gz) identifies the GitHub
  trusted publisher. The [provenance statement](evidence/identity-attestation.gz)
  identifies .github/workflows/release.yml on main in this repository
  and [run 51038662202](https://github.com/link-foundation/universal-translator/actions/runs/51038662202).
  This verifies the earlier publication. The pending changeset remains
  unreleased.

### Screenshot and concrete syntax replay

- H79.2. Both downloads matched the archived [Python](../../../79/pulls/82/python.jpg)
  and [C++](../../../79/pulls/82/pointers.png) images byte for byte. Run
  `DEBUG=1 node experiments/issue-81/read-images.mjs "$modelDir"` with the
  demo's English 4.0.0_best_int model. The [word boxes](evidence/ocr-layout.gz)
  reproduce the indentation. The [preview](evidence/ocr-default-images.gz)
  kept the single equals and misspelled print in the original. Translating
  that preview produced the [expected comparison and calls](evidence/ocr-repaired.gz).
  A [different English model](evidence/ocr-images.gz) lost the comparison.
- Neither model recovered the repeated asterisks in the ten-pointer chain.
  Correct the editable preview using `experiments/issue-81/pointers.cpp`
  before translating. The [C++17 program](evidence/pointers-native.gz) and
  [translated JavaScript](evidence/pointers-js.gz) printed identical
  output, including four reads of 42849 through shared storage. OCR alone
  cannot establish that these two programs are equivalent.
- The [28 tests](evidence/img-checks.gz) in source-layout, context-fragments,
  code-image and pointer-examples passed. They read dictionary and sequence
  forms back for translation, reconstruct the original bytes including
  nested comments and check translation with and without concrete layout.

### Return statements in Elixir fragments

- Run `bun experiments/issue-99/demo-parts.mjs` to select every function,
  statement and expression from the 40 JavaScript programs plus each program
  itself. The [first sweep](evidence/parts5.gz) found [39 failures](evidence/parts5-errors.gz).
  Extracting statements dropped their function, so the Elixir guard correctly
  rejected each escaping return. [Five reduced examples](evidence/fragments-repro.gz)
  failed while the guard for a full program held.
- Both writers now provide a local try block and the same tagged handler used
  by functions. A plain value would lose the return on readback. Both readers
  require a matching handler, including the final end. The
  [repeat sweep](evidence/parts5-scoped.gz) wrote 40 programs, 18 functions,
  263 statements and 791 expressions to each of JavaScript, Python, Rust,
  Go and Elixir. Each source program reconstructed byte for byte. All 39
  affected statements translated back to their JavaScript forms.
- [Elixir 1.14](evidence/elixir-version.gz) evaluated [six examples](evidence/parts-native.gz)
  with `node experiments/issue-99/elixir-fragments.mjs`, including an early
  exit from a reduction. The [113 focused tests](evidence/parts-tests.gz)
  include the original main, malformed call, module and mutation examples.
  The [eight inventory tests](evidence/parts-pair-tests.gz) check the
  [split Elixir state module](evidence/parts-parity.gz). Rust compilation and
  the corresponding readback tests run only in CI. This is partial H79.1
  evidence while checking the other targets.

### Function returns in script targets

The wider demo sweep found the same 39 statements rejected by 16 other
profiles. The exception writer interpreted the temporary fragment wrapper
as the process entry point. Both engines now identify the wrapper explicitly.
Complete scripts still require valid process exit semantics.

- Run `node experiments/issue-99/return-fragments.mjs ruby lua lua@5.3 lua@5.1 php php@7 php@5 swift swift@2 swift@1 perl r groovy nim bash crystal`.
  All [48 readbacks](evidence/return16.gz) preserved bare, conditional and
  unconditional returns. [58 tests](evidence/local-return-tests.gz) cover
  fragments, exceptions and rejection of an invalid complete script.
- Using those targets with `bun experiments/issue-99/demo-parts.mjs` gave
  [4,208 translated statements](evidence/return16-sweep.gz) out of 4,208.
  Remaining [expression errors](evidence/return16-sweep-errors.gz) included
  123 Bash and three Lua cases. These counts measure successful writing.
  Reading back and native behavior require separate checks.

### Bash expression evaluation

For a JavaScript expression containing only `probe`, the [original writer](evidence/bash-eval-before.gz)
produced `probe` on its own line. Bash would run a command with that name.
Bash also routed text expressions through its arithmetic writer. The new
writers evaluate one quoted word using the colon builtin. Array elements
remain separate words. Calls keep their normal sequencing. Both readers
check the builtin spelling, arguments and shadowing before reconstructing
an expression.

Run `bun test js/tests/bash-real.test.js`. The [focused run](evidence/bash-eval-tests.gz)
includes a shell function named probe that would print if called. The
eleven fragments produced no output and read back correctly, including real
arithmetic, quoted text and arrays. A [second sweep](evidence/bash-parts.gz)
wrote 790 of the 791 expressions, up from 668. The remaining [filled-array case](evidence/bash-parts-errors.gz)
also fails on ten other profiles.

### Filled array expressions in the demo

Extract `new Array(values + 1).fill(7);` as an expression and translate
to ES5. The [original output](evidence/array-fragment-before.gz) lost
the seven. Java, C# and D also allocated an unfilled array. Eleven more
profiles refused a filled array outside a declaration. The existing fill
lowering needs a destination. For a single array with a numeric fill and
an arithmetic bound the fragment now supplies a binding that avoids names
from that bound. Ada also needs to emit its closing marker after its
declare block. The [68 tests](evidence/array-tests2.gz) include all 19
profiles, a name collision and the closing Ada statement. The corresponding
Rust tests require CI.

Run `bun experiments/issue-99/demo-parts.mjs` with the 59 text programming
and query profiles as arguments. The [write counts](evidence/parts-wide2.gz)
cover 40 programs, 18 functions, 791 expressions and 263 statements per
profile. 64,257 of 65,608 translations gave nonempty output without an
untranslated marker. The [1,351 errors](evidence/parts-wide2-errors.gz)
affect Agda (284) and SQL (1,067). A write alone cannot prove the output
reads back or executes with the same effects.

### SQL scalar fragments

The SQL reader and writer expected a complete query for a single projection
such as `limit + 1`. The [original regression](evidence/sql-f-before.gz)
failed with non-query-program. The fragment route now shares the SQL
expression grammar and quoting rules. It preserves the difference between a
value and a SELECT that prints a row. A surrounding query supplies the
columns. Real division needs a visibly real operand in SQLite. The demo's
fallback in SQL and Bash can now use an actual expression.

Run `node experiments/issue-99/sql-expressions.mjs` to reproduce the [16
SQLite comparisons](evidence/sql-f-native2.gz). Each translated projection
was read back into JavaScript and executed in one in-memory query. Run
`bun experiments/issue-99/demo-parts.mjs sql` for the [649 successful
expression round trips](evidence/sql-expr-back2.gz) and [remaining
errors](evidence/sql-expr-back2-errors.gz). The 142 unsupported expressions
include arrays, calls and interpolations. The [138 focused tests](evidence/sql-f-tests2.gz)
include invalid clauses and the four locked demo buttons. Rust checks run
on CI.

### Result variables in extracted statements

A function body loses its output binding when the demo selects just one
statement. In the [original failure](evidence/outvar-before.gz) a valued
Fortran return became a stop code and MATLAB read the value as an ordinary
assignment. The two writers now reserve a fresh result name and mark that
binding in a native comment. The readers restore function scope only for
that marker. Ordinary assignments followed by an empty return stay separate.

The palindrome example exposed a second issue. Fortran emits its Unicode
helpers after the main block. MATLAB's helper declarations had also been
mistaken for locals. The [2,224 demo translations](evidence/outvar-parts3.gz)
to both languages now include round trips of marked statements. Run
`node experiments/issue-99/result-bodies.mjs` for [six readbacks and four
compiled Fortran calls](evidence/outvar-native.gz), including both palindrome
outcomes. The [95 focused tests](evidence/outvar-tests.gz) passed and the
[structural inventory](evidence/outvar-parity.gz) is current. MATLAB native
execution and Rust tests need separate evidence.

### Agda expressions, continuations and free names

The [short reproducer](evidence/agda-fr-before.gz) translated a function
return as an unclosed application. The line holding the end comment also
contained the rest of its continuation. The [trace](evidence/agda-fr-trace.gz)
from `UT_TRACE_AGDA=1 node experiments/issue-99/return-fragments.mjs agda`
also shows the missing type of x after extraction from its function.

The writers now use the existing Agda IO grammar to produce whole terms or
mutual blocks. The readers check their arity and nesting, then run the
ordinary source rules for names, loops and mutability. The enclosing module
supplies the Agda runtime and free names. Without a declaration the fragment
writer assumes integer operands for arithmetic and display. Readback
preserves the expression but cannot prove that assumption for arbitrary
inputs. Whole programs retain the original type requirements.

Run `bun experiments/issue-99/demo-parts.mjs agda` for the [40 program
writes and 1,072 JavaScript round trips](evidence/agda-fr4.gz), including
the nested FizzBuzz branches. The [107 tests](evidence/agda-fr-tests.gz)
cover closed terms and malformed input. The [inventory](evidence/agda-fr-parity.gz)
is current. The paired Rust tests require CI.

For a native check, run `node experiments/issue-99/agda.mjs --fragment --type-check`
with Agda 2.9.0 and AGDA_STDLIB pointing at stdlib 2.1. The function,
returning branch and comparison were byte-identical to the terms in the
enclosing program. [Agda accepted the module](evidence/agda-fr-type.gz).

### JSON arrays in SQL projection fragments

Reproduce with `node experiments/issue-99/sql-expressions.mjs`. The [first
array projection](evidence/sqlarr-before.gz) fell through to whole-program
checks. SQLite already uses JSON arrays in programs. The fragment readers
and writers now apply the same representation to literals, indexing, array
length and numeric absolute values. For a free JavaScript or TypeScript
binding such as `numbers.length`, supply a JSON array column. Use integer
indices in range. A free variable alone cannot distinguish an array from
an object's length field.

The [49 tests](evidence/sqlarr-test.gz) include malformed paths and arities.
All [23 native SQLite observations](evidence/sqlarr-n2.gz) match and the
[structural inventory](evidence/sqlarr-parity.gz) is current. The
[59-profile demo sweep](evidence/parts-wide3.gz) recorded 65,221 successful
writes out of 65,608. The remaining [387 failures](evidence/parts-wide3-errors.gz)
are SQL functions (18), statements (258) and expressions (111). The sweep
also checks readback for SQL expressions, all Agda fragments and selected
function bodies. It does not establish native behavior for arbitrary free
bindings or every profile.

### Typed inputs for 17 further tasks

Run `bun experiments/issue-99/recipe-gaps.mjs` to group the missing
independent sources by the [first unsupported operation](evidence/recipe-gaps1.gz).
The [first native check](evidence/typed-native22.gz) caught a Java type
error on 7760 and 8170. Switching the whole program to narrow arithmetic
[changed the random distribution](evidence/typed-narrow22.gz). The
[regressions](evidence/wide22-before.gz) now check narrow bounds and
buffers with wide copies and intermediates. Three more programs mixed
Int Unicode lengths and comparisons with Long values. Both the [Kotlin
compiler](evidence/typed-kotlin22.gz) and [source check](evidence/typed-kotlin22-before.gz)
reproduced the mismatch.

Use the [typed input commands](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
for the 19 JavaScript readbacks per task. The [repaired pair](evidence/wide22-first-native.gz)
passed in C, C++, Java, Fortran, [Kotlin](evidence/wide22-kotlin.gz) and
[two C# editions](evidence/wide22-cs.gz). The other 15 passed C, Java,
Fortran, [C++](evidence/typed-cpp22.gz) and [Kotlin](evidence/typed-kotlin22b.gz),
including [readback after widening](evidence/typed-final22.gz).
The [33 tests](evidence/wide22-final2.gz) passed. The
[inventory](evidence/wide22-inv.gz) gained 306 sources, bringing each of
18 typed profiles to 1,175. The tasks already had Fortran inputs. This
leaves 38 missing typed sets and 904 tasks with incomplete contracts.

### Bash entry arguments and 18 verified inputs

Page 9984 passed a run-time text array to a function. The old encoder
[required constant text](evidence/recipe-gaps1.gz). Only for an unshared,
single entry call, the function can read the original arguments from the
common library snapshot. The [regressions](evidence/bash-test24.gz)
check empty arguments, whitespace and another caller. Run
`bun --smol experiments/issue-89/bash-probe.mjs 9984` to replay the
[19 observations](evidence/bash-local24.gz) in Bash and JavaScript, or
supply the IDs in the [first](evidence/bash-set23.gz) and
[second](evidence/bash-set24.gz) batches. All 18 passed, raising
[Bash coverage](evidence/bash-inv24.gz) to 1,110 inputs. Other profile
gaps still prevent completion of those contracts.

### Scoped typed input bindings

The [first test](evidence/scoped25-before.gz) showed that independent
locals sharing one private identifier could not have different types,
yet reassigning an integer to a string in the same binding went unchecked.
Reusing the Bash scope pass fixed those collisions. Inlined procedures
also need it before and after expansion. Otherwise the second loop on
10265 [used its own counter as a string](evidence/scoped25-java.gz)
and 1598 [wrote invalid bytes](evidence/scoped25-details.gz).
Reproduce with `bun experiments/issue-99/inspect-typed.mjs java 1035 1598 10265`.
The [first Java compiler run](evidence/scoped25-native.gz) caught a
mutable counter on 1035 that needed widening after initialization.

The [35 tests](evidence/scoped25-tests.gz), [wide counter](evidence/scoped25-wide.gz),
[two narrow cases](evidence/scoped25-narrow.gz) and [Kotlin batch](evidence/scoped25-kotlin.gz)
passed. The [documented commands](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
also verify native C, C++, Java and Fortran and JavaScript readbacks.
[Other candidates](evidence/scoped25-js.gz) failed, including the
[C ownership tests](evidence/scoped25-after.gz) on the [generated arrays](evidence/scoped25-c.gz).

The [manifest](evidence/scoped25-counts.gz) gained 234 sources across
13 pages, leaving 25 of 570 controlled pages without typed sets.
The container killed the combined inventory check under memory pressure.
Both manifest updates validated the typed hashes and a separate Node
process with a 320 MiB heap checked the supplemental hashes. Use CI for
the combined inventory.

### Borrowed C input arrays

The [failing test](evidence/borrow26-before.gz) showed that the C input
generator replaced a plain pointer without giving it ownership metadata.
It also measured a nested array call using the size of a result structure.
The C and Objective-C recipes now use the runtime's existing borrow operation
for a replaceable parameter alias, track its current length and evaluate
nested producers in temporaries. The [new tests](evidence/borrow26-test.gz)
exercise both readers. Run the typed commands with `--wide 12998 13007`
for [C, C++, Java and Fortran](evidence/borrow26-native.gz) and the Kotlin
batch with the same two IDs for [Kotlin](evidence/borrow26-kotlin.gz).
These add 36 inputs and leave 23 missing typed sets.

### Text array fills and computed lengths

The [renderer survey](evidence/scoped25-js.gz) rejected 2262 because
C++ required a simple vector length, and 12953 because renaming locals
discarded the symbol marking a text array's explicit fill. Moving the
scope pass earlier [changed a reviewed input](evidence/size27-add.gz).
Keep the order, carry the symbol through renaming and reuse the Fortran
arithmetic predicate for pure sizes. No existing hashes changed.
The [37 tests](evidence/size27-test2.gz) include both cases. Use
`--wide 2262 12953` with the four [native compilers](evidence/size27-native2.gz)
and both IDs for [Kotlin](evidence/size27-kotlin.gz). Each of the 18
profiles now has 549 of 570 controlled inputs and 1,192 sources in total.

### Counted array appends

Pages 1219, 7461 and 10451 [failed before translation](evidence/loop28-before.gz).
The straight-line planner rejected every loop. For a constant positive number
of writes per iteration, reserve exactly the final size and replace appends
with indexed writes. Check the counter step, bound and initialized prefix.
[The regression](evidence/loop28-after.gz) also rejects an uninitialized read
and a stalled counter. The [90 priority tests](evidence/loop28-suite.gz) pass.

Use the three IDs with the [typed checks](evidence/loop28-typed.gz) for C,
C++, Java and Fortran and [Kotlin](evidence/loop28-add.gz). All 18 typed
profiles now have 552 of 570 controlled inputs. The [machine readers](evidence/loop28-machine.gz),
[six native profiles](evidence/loop28-native.gz) and [WebAssembly](evidence/loop28-stack.gz)
passed. [SQLite](evidence/loop28-sql.gz) rejects the 2,048 slots on 10451
at its 1,024-element bound. The [independent checks](evidence/loop28-build.gz)
covered 131, 131 and 130 inputs. This leaves 321 partial and 581 absent
tasks if a SQL-only gap is counted once. The full CI gate remains open.

### Reproducing terminal fixtures

The [terminal CLI job](evidence/163792075621.log.gz) stopped at lines
2112–2162 on f5e9c8af5. The independent generator predated the Ada and
Zig escape fixes in 66c599a61 and 4623eefdc. Its [output](evidence/term30-before.gz)
still contained raw controls. Generate Ada Latin_1 names and Zig hexadecimal
escapes from the message bytes. The existing CI assertion in
`bun experiments/issue-57-session/build-terminal-programs.mjs --check`
now [reproduces all 17 files](evidence/term30-after.gz), including the bell
with no trailing text, the two Swift editions, SQLite and the JVM and Wasm bytes.

### Variable-length local arrays

For the remaining controlled append recipes the final length depends on
input or a condition. [The original failure](evidence/grow29-before.gz)
preceded translation. The [first attempt](evidence/grow29-v1.gz) exposed
a C copy helper limited to numeric result types. Use the independent C
and Objective-C growth macros with a temporary for the value. Other fixed
array dialects copy into a new array. This costs quadratic time over the
small fixture sequences. Reject aliases that can observe the old binding.
The [focused regressions](evidence/grow29-after.gz), [39 typed tests](evidence/grow29-suite.gz)
and [supplemental hashes](evidence/grow29-hashes.gz) passed.

Use the commands in [priority.md](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
for [all 323 readbacks](evidence/grow29-confirm.gz), including Fortran.
The [four native compilers](evidence/grow29-native2.gz) passed 16 pages,
including [the literal initializers](evidence/grow29-literals.gz).
On 11603 the unsigned input 0xffffffff overflowed a signed 32-bit integer.
Using 64-bit values exposed [an incompatible C pointer](evidence/grow29-wide2.gz)
and [an IntArray-only Kotlin writer](evidence/grow29-add.gz). Use the C
library's wide byte typedef for both directions. Validate the full value
before narrowing in Kotlin and C#. The [wide rerun](evidence/grow29-wide5.gz),
[both C# editions](evidence/grow29-csharp.gz) and [17 Kotlin fixtures](evidence/grow29-kotlin.gz)
passed. This adds 306 sources and leaves only 326 without a typed set in
the controlled subset. Other subsets and the full conformance gate remain open.

### Recursive directory walk

[Page 326](../../../../../../examples/rosetta/326.json) exposed a limit in
the typed examples. Inlining the call to visit a subdirectory led back to
the same procedure and [the generator stopped](evidence/walk31-before.gz).
Keep a nested self-call with matching arguments as a call and return
zero on completion. Retain the refusal for unconditional recursion.
Nim requires a caller to consume the result of a local function. Applying
that rule to library procedures too [changed unrelated source hashes](evidence/walk31-nim.gz).
After limiting it to local functions, [40 tests passed](evidence/walk31-suite.gz)
and every prior typed source digest matched.

The [commands](../../../../../../examples/rosetta/priority.md#additional-typed-inputs)
check [19 typed and Fortran inputs](evidence/walk31-recipes.gz), native
[C, C++, Java and Fortran](evidence/walk31-native.gz) and
[Kotlin](evidence/walk31-add.gz). [123 text inputs](evidence/walk31-independent.gz)
reproduce all five observations through JavaScript. This brings the 18
typed profiles to all 570 controlled recipes, or 1,213 tasks each including
the other subsets. SQL and machine inputs for this page remain open.

### SQLite text projections

The [reproducer](evidence/sqltext32-before.gz) rejected a scalar operation
when the SQL contained no surrounding query. Both fragment translators
now use the text subset of the existing stream operation registry and
the same interpolation helper as complete scripts. Exclude calls with
filesystem effects and typed arguments that would rely on SQLite coercion.
Free columns still depend on the types supplied by the enclosing query.

Run `node experiments/issue-99/sql-expressions.mjs` for [35 native
comparisons](evidence/sqltext32-native.gz) and
`bun test js/tests/{text-operations,fragments}.test.js` for [136
tests](evidence/sqltext32-suite.gz). The [paired sources](evidence/sqltext32-parity.gz)
have matching inventory entries. The Rust tests require CI.
In `bun experiments/issue-99/demo-parts.mjs sql`, [712 of 791 expressions](evidence/sqltext32-parts.gz)
round-trip. [Open failures](evidence/sqltext32-errors.gz) include calls,
collection operations, statements and functions.

### Function calls inside SQL expressions

The [initial test](evidence/sqlcall33-before.gz) shows that a free column
could be projected but a free function failed the complete-program gate.
SQLite identifiers ignore ASCII case, and a user function can have the
same name as a built-in. Use a literal name with a host-provided dispatcher
for fragments. [The binding example](../../../../../../examples/queries/sql-bindings.mjs)
registers an explicit set of functions in Node's SQLite library.
[Five cases passed](evidence/sqlcall33-native.gz), including two names
differing only in case. Unregistered names and wrong arity failed.
This requires the caller to bind the functions. It does not translate a
standalone function declaration.

The [101 tests](evidence/sqlcall33-suite.gz) cover fragments, SQL values and
query identifiers. The [inventory](evidence/sqlcall33-parity.gz) is current.
[757 expressions](evidence/sqlcall33-parts.gz) now round-trip in the SQL
demo replay. The [remaining cases](evidence/sqlcall33-errors.gz) include
26 collection calls, I/O and statement contexts. The native SQLite CI
step runs both new examples.

### Additional machine observations

Pages 7991, 8170, 10921, 12993 and 13005 already rendered but lacked
independent execution evidence. Run `node experiments/issue-89/priority-inputs.mjs`
with the target followed by these five IDs. [Native observations](evidence/m34-native.gz)
passed for NASM, GAS, ARM64, LLVM, JVM and CIL. [WebAssembly](evidence/m34-stack.gz)
and [compiled JVM](evidence/m34-build.gz) checks cover eight fixture runs.
The [12 binary and 90 priority tests](evidence/m34-test.gz) passed. The
five tasks still lack SQL inputs. The last two also lack Bash inputs.

Native conformance on f5e9c8af5 isolated missing Swift 1 support in
[shard 9](evidence/163797002869.log.gz) lines 2460–2463 and
[shard 22](evidence/163797002923.log.gz) lines 2456–2459. The 24 tasks
failed in independent execution and in both translation directions to
Swift 1. The compiler requirement described above remains in force.

### A guarded host operation

In [10265](evidence/m35-before.gz) a branch ends with `make_directory`
and a pop of its dummy result. Both lifters expected a second jump at the
join. The [minimal failure](evidence/m35-fail.gz) reproduces this without
the surrounding loop. Reproduce with
`bun test js/tests/machine-dialects.test.js -t 'discarded host effect|first arm returns'`.
Both [JavaScript checks](evidence/m35-guarded.gz) pass. An unrelated pop
still fails. [Six native checks](evidence/m35-guard-native.gz) confirm
the directory tree on three different initial filesystems. The paired
test awaits Rust CI. [Inventory validation](evidence/m35-parity.gz)
checks structural coverage only.

### Machine array growth and local slots

The [candidate screen](evidence/m35-screen.gz) exercises seven readers.
Use the private array growth helper and retry a binding conflict with
distinct slots for local declarations and counters. [Native execution](evidence/m35-native.gz)
and [10265](evidence/m35-guard-native.gz) cover 26 more tasks per machine
format. The [first WebAssembly check](evidence/m35-stack-before.gz)
found that 8047 kept a handle live during input. Evaluate the input before
pushing the handle and check [all six profiles again](evidence/m35-read-native.gz).
The [WebAssembly checks](evidence/m35-stack.gz) and [163 JVM observations](evidence/m35-build.gz)
passed. Each of the nine machine formats now has 1,176 inputs.

The [54 binary checks](evidence/m35-test.gz) passed. The same log records
a regression. A rejected counted loop could enter the copy fallback even
with an invalid index or a counter that never advanced. Keep the proof of
bounds and progress mandatory for a recognized counted loop. The
[focused reproducer](evidence/m35-guard-loop.gz) and [all 90 priority checks](evidence/m35-recheck.gz)
passed after the change. The recheck verifies the typed hashes and three
C readbacks. See also [239 translation tests](evidence/m35-suite.gz)
and [lint](evidence/m35-lint.gz).

The [earlier CI run](https://github.com/link-foundation/universal-translator/actions/runs/52901607265)
completed on f5e9c8af5. [Error summary](evidence/52901607265-err.gz).
Lines 194–195 of the combined log reject missing parity and conformance.
No Swift 1 check or Rosetta task was excluded.

### Further checks

[Follow-up experiments](follow-up.md) cover SQLite bindings, Agda
element types and subsequent branch checks.
