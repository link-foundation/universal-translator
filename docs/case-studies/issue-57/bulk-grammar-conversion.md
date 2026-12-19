# Bulk grammar conversion investigation

This continuation addresses the [December 5 review request](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7437656278)
to import external grammars in bulk. It does not complete issue 57. Every task
contract is still incomplete, and the conformance gate remains failing.

## Requirements and evidence

| Requirement                                                                | Implementation / evidence                                                                                                                                                                                                | Acceptance                                                                    |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Every programming and draft task, all languages and editions, both engines | The independent inventory reports 1,792 incomplete contracts across 123 target IDs. Five tasks have partial contracts.                                                                                                   | Unfinished                                                                    |
| Keep CI and releases failing until the full matrix passes                  | The inventory and aggregate jobs remain strict; no coverage exceptions were added                                                                                                                                        | Gate retained                                                                 |
| Read all issue and PR feedback and required sub-issues                     | Archived issue, comments, timeline, PR conversation, inline comments and reviews; the sub-issue API returned an empty list                                                                                               | Research complete for the captured snapshot                                   |
| Automate external grammar conversion to Meta Language Links                | `scripts/import-grammar-catalog.mjs`, pinned `data/grammars/catalog.json`, serial downloads, digest verification, original artifacts and per-source reports                                                              | Implemented infrastructure; full grammar coverage unfinished                  |
| Preserve, transform, merge, parse and emit in both engines                 | Native Links import/export in both workspaces; shared fixture retains concepts and source names; existing transform/merge/runtime APIs remain available                                                                  | Native Links and scanner fixtures passed hosted Rust; Unicode fixture pending |
| Preserve generator data and identify incomplete lowerings                  | Full Tree-sitter data Links round-trip plus upstream native conversion reports; original ANTLR source, combined lexer/parser parts and rule notes retained                                                               | Verified for the measured bulk run                                            |
| Diagnose and report upstream failures                                      | Multi-code-point case mappings generated invalid Links with an empty unsupported report; pinned simple-folding patch, reproducer and [upstream issue 260](https://github.com/link-foundation/meta-language/issues/260)   | Unicode 16 simple folding implemented; remaining pattern gaps documented      |
| Regression tests, release metadata and parity                              | Both workspace suites use `data/grammar-links.lino`; catalog tests mock downloads and exercise failure continuation, digests, cache reuse, scanner gaps and stale-output removal; patch changeset and regenerated parity | Focused checks passed; complete task matrix unfinished                        |
| Final PR readiness                                                         | No requirement is waived by grammar conversion; `Fixes #57` stays in the PR description                                                                                                                                  | PR remains draft and unmerged                                                 |

## Root causes and approach

The structural `tree-sitter-json` importer rejects full grammars referencing
external scanner tokens and lowers several features to captures. It is not the
native conversion API. The initial bulk experiment converted 16 of 38 sources
and rejected 22, mostly on external tokens such as Python's `_dedent`.

The same pinned Meta Language revision contains `importTreeSitterNative`,
`renderTreeSitterNative` and their keyword/token-conflict helpers. Materializing
these three additional files expands the verified dependency from 198 to 201
files. This reuses the upstream converter for patterns, named and dynamic
precedence, lexical precedence, aliases, fields, keywords and conflicts. The
converter reports unported scanners and approximations. A placeholder that
rejects input is an incomplete draft, not faithful grammar support.

The catalog curator reads a pinned nvim-treesitter registry and adds explicit
sources for Lean, Rocq, GML, WebAssembly text, VB.NET and CIL. Every downloaded
artifact has an exact revision URL and SHA-256. It never evaluates upstream
grammar JavaScript. Tree-sitter JSON and node types round-trip through the
existing data adapter; original source, scanners, notices and conversion
diagnostics are archived independently of the executable grammar.

The command combines explicitly listed ANTLR lexer/parser parts. For WAT this
changes the draft from 67 rules with unresolved lexer references to 172 rules
with no undefined references. Lexer commands, predicates, actions, modes and
import semantics still need reviewed native lowering, so ANTLR conversions
remain incomplete. Declared references alone do not verify behavior.

## Measured limits

The first 40-source run reports **13 converted, 24 incomplete and three failed**.
Adding six existing native ports gives **19 converted, 24 incomplete and three
failed across 46 sources**. All 46 have `semanticLowering: 'unverified'`. The report also retains five
unresolved catalog records rather than silently dropping them:

- Perl's pinned repository lacks generated `node-types.json`.
- The selected VB.NET repository lacks generated grammar and node-type JSON.
- CIL has no license artifact at the reviewed standard paths.
- No matching JVM assembly grammar was selected from the pinned registries.

On December 6, the Perl node types were recovered from the official v2.1.2
release archive and verified byte-for-byte against the pinned npm artifact.
The release tag points to the existing catalog revision, and the archive
has SHA-256 `dd9733b1c6345dcbc1f00d513667b6611ecf0ce48484c9d79135f66242abfb47`.
The generated grammar, node types and scanner for VB.NET are now from a
licensed WillBooster revision. Both inputs produce readable Links drafts
and preserve their original generator JSON and node types. Perl has 289
draft rules and 64 unported scanner tokens. VB.NET has 217 draft rules and
21 unported scanner tokens. The full catalog now reports **19 converted,
26 incomplete and one failed**, with semantic lowering unverified for
all 46. [Input digests and complete report](data/2026-12-06-continuation/grammar-catalog-perl-vb.tar.gz) · [Perl upstream release](https://github.com/tree-sitter-perl/tree-sitter-perl/releases/tag/v2.1.2) · [VB.NET source](https://github.com/WillBooster/tree-sitter-vbnet/tree/1bce7c41f2e147a4ad1a74d3178f181f3f5e7d23)

The catalog now pins the .NET runtime's MIT-licensed ILAsm Bison grammar and
Jasmin's BSD-style Java CUP grammar for JVM assembly. The importer writes
their productions, start rules, recursive alternatives, terminal declarations
and CUP symbol bindings as native Links. The original source, scanner and
keyword tables remain pinned. Diagnostics record the production and alternative
for each embedded action, with UTF-16 offsets into the decoded source. ILAsm
imports 185 rules, 288 external tokens and 786 action references. Jasmin imports
104 rules, 71 external tokens and 116 action references. Both have zero undefined
rules. The catalog reports **19 converted, 28 incomplete and zero failed
across 47 sources**, and every semantic lowering is unverified. Scanner
behavior, precedence, side effects and binary readers remain open.
[Input digests and complete report](data/2026-12-06-continuation/grammar-catalog-cil-jvm.tar.gz) · [ILAsm parser](https://github.com/dotnet/runtime/blob/6d574553e558082e62acb45eec182efb57f44762/src/coreclr/ilasm/asmparse.y) · [Jasmin parser](https://github.com/davidar/jasmin/blob/8c74d999dbbf0c064d13083beda09bd3eb4ec2d0/src/jasmin/parser.cup)

The previous `gml` entry referenced the ANTLR grammar for Graph Modelling
Language. Its generated parser accepted a graph document and rejected each of
the three GameMaker fixtures. The catalog now pins an MIT-licensed GameMaker
PEG.js grammar and converts its 133 productions into native Links. The PEG.js
import reads its grammar AST using Peggy, retains ordered choice, lookahead and
captures, and records the source offsets for all 82 embedded JavaScript code
regions without running them. The GameMaker fixture covers hexadecimal literals,
`repeat` and `with`, source reconstruction, and rejection of the old graph
syntax. The 47-source conversion summary remains 19 converted, 28 incomplete
and zero failed. The GameMaker entry remains incomplete pending AST actions,
Unicode edge cases, ontology lowering, modern syntax coverage and runtime tests.
[GameMaker grammar](https://github.com/ThomasHickman/gml-pegjs/tree/59278a5f4ead338506b91f209e8debd3c70b7ebb) · [Graph grammar](https://github.com/antlr/grammars-v4/blob/87a918f83e312505db4dd3576a0c1569537ab239/gml/gml.g4) · [Input digests and verification](data/2026-12-06-continuation/grammar-catalog-gamemaker.tar.gz)

Run the before and after probe with the catalog output directory and the
archived `before/graph.lino`. Omit the latter to verify the current fixture only.

```bash
node scripts/import-grammar-catalog.mjs data/grammars/catalog.json /tmp/ut-grammars
node experiments/issue-57-session/verify-gml-grammar.mjs /tmp/ut-grammars
```

Nim's native conversion initially failed because it emitted a singleton precedence
declaration rejected by the Links reader. A second digest-checked patch omits
empty and singleton orders, which impose no constraints, and retains orders
with two or more entries. The regression verifies both parsing and rejection;
the issue is reported as [upstream issue 261](https://github.com/link-foundation/meta-language/issues/261).
Nim now produces a readable draft with its scanner gaps reported. The remaining
failures are source/conversion gaps;
they do not establish that translation itself is blocked externally. Binary
container validation, language editions, scanner ports, semantic ontology
readers, task-specific effects and target emitters remain required work.

The converted group is C, Java, Groovy, Objective-C, Pascal, Ada, Zig, Lean,
Rocq, NASM, GNU assembly, ARM64 assembly and LLVM IR. This label means the
recorded grammar could be serialized and read back without a reported native
lowering gap. It does not assert dialect completeness, successful parsing of
all programs, or behavioral conformance.

The Unicode reproducer shows two failures before the changes: the workspace
rejects `format: 'links'`, and unpatched native conversion of the pattern `ß`
with flag `i` emits `(char SS)`. Afterward the workspace parses `hello мир`,
and the converter emits valid Links. The initial guard reported the missing
lowering. A subsequent fix implements Unicode 16 simple folding using 1,454
pinned equivalence groups, matching all 2,938 entries of the Rust reference
table. Fifteen acceptance/rejection cases cover scalar and class patterns,
ranges, properties and set operators. See the [Unicode investigation](unicode-case-folding.md)
for reproduction, licensing, version limits and the shared Rust fixtures.

Self-review also reproduced a cache invalidation defect: changing an artifact's
pinned digest retained its previous cached bytes and failed conversion without
requesting the new revision. Cached bytes are now reused only when their size
and digest match. Otherwise the importer fetches and verifies the replacement
before writing it. The mocked bulk regression fails before this fix and passes
afterward; unchanged artifacts still cause no requests, and a bad download
still fails verification.

A subsequent audit found that `grammar.reserved` and `RESERVED` expressions
were silently ignored by the native importer. A finite reproducer accepts
`if if` even though `if` is in the global reserved set. The [Tree-sitter DSL](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html)
defines contextual reserved-word overrides, which require explicit lowering.
The new reporting guard marks those declarations unsupported and uses a valid
failing draft for an unsupported context. It does not implement that missing
semantic behavior. Go moves from converted to incomplete. The before/after
observations and [upstream issue 262](https://github.com/link-foundation/meta-language/issues/262)
record the evidence and suggested implementation.

The source investigation also found existing native grammar ports for C, Go,
Java, JavaScript, TypeScript and Rust at the pinned Meta Language revision.
The catalog now retains those six alternatives with their original licenses
and source/patch/scanner provenance. The native ports can refer to different
upstream revisions from the raw generator entries, so their scanner declarations
are not attached to unrelated grammar versions. A nine-input bounded experiment
verifies semicolon insertion, template interpolation, mapped types, Rust raw
strings, nested comments and rejection of malformed input, with exact source
reconstruction. The shared `data/grammar-native-smoke.json` drives corresponding
JavaScript and Rust workspace regressions and the reusable
`examples/grammar/native-scanners.mjs` example. This verifies selected syntax;
it does not supply semantic ontology readers or task contracts.

## Verification and CI evidence

```sh
node --test --test-timeout=30000 js/tests/grammar-case-folding.test.js js/tests/grammar-catalog.test.js js/tests/grammar-workspace.test.js
bun test js/tests/grammar-case-folding.test.js js/tests/grammar-catalog.test.js js/tests/grammar-workspace.test.js
node experiments/issue-57-session/grammar-regression.mjs
node scripts/build-parity-inventory.mjs --check
cargo fmt --all -- --check
node scripts/import-grammar-catalog.mjs data/grammars/catalog.json .cache/grammar-catalog
node scripts/check-rosetta.mjs inventory
```

The focused Node and Bun runs each passed 36 tests. Parity checked 4,203 entries
with the same 27 previously recorded engine gaps. The bulk command and task
inventory exit 1 for the documented incomplete criteria. A serial Rust test
build used optimization level 0 for Meta Language, no debug information and no
incremental compilation. It was stopped when a compiler reached 2,234,568 KiB
RSS near the shared 2.92 GiB container limit. No Rust execution result is
claimed from that stopped build; the existing hosted Rust job provides that
verification.

Before this continuation, three Checks and release runs on
`1b8763bbd46b37de2b5de19971990dcf1c6e7b8c` failed with the same inventory
deficit. The newest run, [47491745322](https://github.com/link-foundation/universal-translator/actions/runs/47491745322),
was created at `2026-12-05T06:59:48Z`. Its full log identifies the actual failure
at line **507**: all 1,792 contracts incomplete across 123 IDs. Line **509**
records exit 1. Lines **28844–28847** show the dependent aggregate failure
`Failing jobs: rosetta-inventory`. The other checks in this run passed. The
non-passing rollup included duplicate checks from the three repeated runs;
the reported check count was not eight distinct implementation failures.

The first new-head run, [47521264865](https://github.com/link-foundation/universal-translator/actions/runs/47521264865),
tested `6f86cb9e69330e2d50a88843a01ab7e28f478658` after the push at
`2026-12-05T12:44:35Z`. It passed syntax, lint, formatting, documentation,
line limits and 2,709 Bun tests (two skips). Full-log lines **241–243** record
the unchanged inventory failure; line **254** verifies live membership of all
1,792 tasks. Lines **9689–9690** identify the inventory as the sole failing
aggregate dependency. Rust/native jobs were skipped on draft synchronization;
manual `checks` dispatch is required to exercise those jobs without marking
the incomplete PR ready.

The manual `checks` run [47522204173](https://github.com/link-foundation/universal-translator/actions/runs/47522204173)
tested `35cdce14c4b264b586ac1f53c0018f6b8386790e` and completed at
`2026-12-05T13:11:35Z`. It passed 573 Rust tests across 57 test-result summaries,
2,710 Bun tests (two skips), CLI parity and both native translation jobs. Its
full log records the native Links regression at line **14686**, the exchanged
CST check at **15440**, and the sole failing dependency at **27204**:
`rosetta-inventory`. Lines **230–232** retain the incomplete 1,792-task matrix
and exit 1. This run precedes the additional native-scanner fixture. The next manual run
[47524814635](https://github.com/link-foundation/universal-translator/actions/runs/47524814635)
on `7d40e7f` passed that fixture at full-log line **26028**, CLI parity, native
translation and 2,711 Bun tests. The inventory still failed at **228**; the live
membership request also received a Cloudflare challenge at **249**. The aggregate
reports `rosetta-inventory` as its sole failing job at **27252**.

The later text-repetition commit `31c1b0d` exposed integration regressions in
[47526373332](https://github.com/link-foundation/universal-translator/actions/runs/47526373332):
three Bun failures at **6933**, **7788** and **7803**, concerning an independent
example compared against a different algorithm and stale Meta-view expectations.
The manual hosted Rust job reproduced two corresponding failures. These are
implementation/test integration work to resolve; passing earlier runs do not
verify the later commit. The new Unicode fixture also requires hosted execution.

The final pre-recovery run, [47529250411](https://github.com/link-foundation/universal-translator/actions/runs/47529250411),
tested `31c1b0d7`. In its archived log, line **507** records the incomplete
inventory, lines **8567**, **9422** and **9437** show the three Bun failures,
and lines **20152** and **20160** show two Rust failures. At line **28168**
the aggregate identifies the failed test, conformance inventory and native
translation dependencies. The preceding run
[47526420942](https://github.com/link-foundation/universal-translator/actions/runs/47526420942)
on the same commit also failed. Internal addresses have been redacted while
preserving log line numbers. [Run 47529250411 log](data/2026-12-06-continuation/checks-47529250411.log.gz) · [Run 47526420942 log](data/2026-12-06-continuation/checks-47526420942.log.gz)

The December 6 recovery restores Unicode simple folding and the shared
recursive text-repetition snapshot. The independent Python input now
checks read-back against its own ontology and compares native observations
with the reference output. The recovered changes pass 136 focused Bun tests
and 53 focused Node tests. The three earlier Bun failures were reproduced before
applying the fixes. [Before log](data/2026-12-06-continuation/repetition-before-bun.log.gz) · [Bun results](data/2026-12-06-continuation/recovery-bun.log.gz) · [Node results](data/2026-12-06-continuation/recovery-node.log.gz)

The hosted draft run [47700354855](https://github.com/link-foundation/universal-translator/actions/runs/47700354855)
tested recovery commit `f8b3240c`. Lines **9486–9488** show 2,741 passing
Bun tests, two skips and zero failures. Line **241** retains the task inventory
failure and line **9789** identifies it as the sole failed dependency. The
draft run skipped the Rust and native jobs. [Hosted log](data/2026-12-06-continuation/checks-47700354855.log.gz)

The manual run [47701882487](https://github.com/link-foundation/universal-translator/actions/runs/47701882487)
on `cd78aed1` found a new layering violation in the shared binary
read-back change. The Bun log reports it at line **1039** and the Rust job's
requirements check at lines **8465–8466**. The ontology arithmetic modules
had imported the formal language version parser. Both translation and
read-back now resolve the edition in the outer layer. The requirements gate
reproduces the failure before the correction, and 66 focused Bun tests pass
afterward. [Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47701882487/job/146247843801) · [Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47701882487/job/146247843749) · [Local before and after logs](data/2026-12-06-continuation)

The full log of run 47701882487 records the Rust layering violation at
**14234** and the aggregate failure at **26028**. Both native translation
groups passed. [Archived run](data/2026-12-06-continuation/checks-47701882487.log.gz)

The verifier originally compared the two CLI listings after discarding all
edition suffixes. It now compares the editions and their default selections.
The inventory still reports 123 target IDs. A native Python 3.12 call
reproduced the missing-runner failure before the adapter correction.
_Hello world/Text_ and _Empty program_ now pass with Python 2.7.16, 3.5.3,
3.12.3, 3.13.5 and Lua 5.1.5 in the JavaScript probe. The workflow also
probes Python 3.12 and Lua 5.1 through Rust. [Before log](data/2026-12-06-continuation/native-edition-before.log.gz) · [Python 3.12 and Lua probes](data/2026-12-06-continuation/native-edition-probes.log.gz) · [Other Python probes and package hashes](data/2026-12-06-continuation/native-python-editions.log.gz) · [Lua source](https://www.lua.org/ftp/)

JavaScript ES5 and PHP 5 also lacked native runners. Node 0.10.48 and
PHP 5.6.33 each pass _Hello world/Text_ and _Empty program_ with the
JavaScript engine after adding version-checked adapters. [Before log](data/2026-12-06-continuation/es5-php5-before.log.gz) · [Probe results and package hashes](data/2026-12-06-continuation/es5-php5-after.log.gz) · [Node release files](https://nodejs.org/dist/v0.10.48/) · [Debian packages](https://archive.debian.org/debian/pool/main/p/php5/)

C# 5 uses the .NET SDK in C# 5 language mode and accepts both pinned task
probes with the JavaScript engine. The native regression passes standard
input and arguments through to the program and checks that the compiler
rejects C# 6 string interpolation. The runner retains the compiler's
stdout diagnostic when the CLI prints a failure summary to stderr. [Before log](data/2026-12-06-continuation/csharp5-before.log.gz) · [Probe results](data/2026-12-06-continuation/csharp5-after.log.gz) · [C# language version](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/configure-language-version)

Scala 2.9.3 reported missing `java.lang.Object` and `java.lang.String`
when run with Java 25. The version-checked adapter uses Scala 2.9.3 with
pinned OpenJDK 7u181. Both task probes pass with the JavaScript engine.
The remaining historical editions are Java 1.4 and Swift 1. Current ECJ
has a minimum source level of 1.8. An older ECJ can compile 1.4 source,
and the original Java 1.4 SDK download requires an Oracle account. Swift
1 requires the archived Xcode 6 toolchain and a compatible macOS host.
[Before log](data/2026-12-06-continuation/scala29-before.log.gz) · [Probe results and package hashes](data/2026-12-06-continuation/scala29-after.log.gz) · [Scala 2.9.3 release](https://www.scala-lang.org/download/2.9.3.html) · [Oracle Java 1.4 archive](https://www.oracle.com/java/technologies/java-archive-javase-v14-downloads.html) · [Xcode 6 release notes](https://developer.apple.com/library/archive/documentation/Xcode/Conceptual/RN-Xcode-Archive/Chapters/xc6_release_notes.html)

The archived Python packages initially failed to import the native SSL and
hashing modules. Python 2.7 also needed the older libffi ABI. Python 3.5
needed the matching mpdecimal, curses and readline libraries. The installer
now checks package hashes from the signed Ubuntu Disco, Ubuntu Zesty and
Debian Trixie package indexes. Each interpreter loads its own shared libraries.
The installer checks OpenSSL hashing, SSL, curses, readline, SQLite, ctypes
and native Python 3 decimal arithmetic without making network requests through
the interpreters. Both pinned task probes still pass for all three editions.
[Regression and installation log](data/2026-12-06-continuation/python-stdlib.log.gz)

The automatic inventory job on `54b12dab` failed the strict completeness
check at log lines 240–242. The independent live check recorded a Cloudflare
warning at line 253. [Hosted inventory job](https://github.com/link-foundation/universal-translator/actions/runs/47712968632/job/146282704899) · [Archived diagnostics](data/2026-12-06-continuation/job-146282704899-failure.log.gz)

Nested file inputs used to fail during setup with `ENOENT`. The contract
schema and execution helpers accept relative path segments, create parent
directories and compare output files inside the prepared workspace. The
regression copies a nested input to a nested output. Bun and Node each pass
49 focused conformance, workflow and requirements tests. [Before log](data/2026-12-06-continuation/nested-fixture-before.log.gz) · [Bun results](data/2026-12-06-continuation/nested-fixture-bun.log.gz) · [Node results](data/2026-12-06-continuation/nested-fixture-node.log.gz)

The manual workflow [47704128150](https://github.com/link-foundation/universal-translator/actions/runs/47704128150)
tested `32b6a9c4`. Its inventory job records 1,792 incomplete contracts at
**228**, exit 1 at **230** and successful live membership verification at
**241**. The Bun job records 2,748 passes, two skips and zero failures at
**3773–3775**. Rust and both native translation groups passed. The Rust
job records the parser-generator regression at **8985** and the Python
3.12 and Lua 5.1 probes at **9810–9811**. [Inventory job log](data/2026-12-06-continuation/job-146254665323.log.gz) · [Bun job log](data/2026-12-06-continuation/job-146254932591.log.gz) · [Rust job log](data/2026-12-06-continuation/job-146254932663.log.gz)

One manual checks-only run on the pull-request branch received a Cloudflare
challenge at **250–260**, while the later pull-request event classified the
same response as a warning at **253**. The manual feature-branch checks now
use the pull-request exception for a confirmed challenge. Main, tag and
release checks retain the administrator instructions. The pinned completeness
gate always runs. [Manual inventory log](data/2026-12-06-continuation/job-146259568844.log.gz) · [Pull-request inventory log](data/2026-12-06-continuation/job-146262348388.log.gz) · [Regression reproduction](data/2026-12-06-continuation/manual-catalog-challenge-before.log.gz)

Recent probes reproduce the missing GML runtime adapter, the SQL
selection-only limit, and the WebAssembly, JVM and Python failures for
_100 doors_. [Target probes](data/2026-12-06-continuation/remaining-target-probes.log.gz) · [100 doors probe](data/2026-12-06-continuation/remaining-100-doors.log.gz)

Native Perl, R, Fortran, Swift and Kotlin also dropped arguments, standard
input and the contract working directory. Running the observation experiment
against the prior runners reproduced missing fixture files with each tool.
The same program now observes one argument containing a space, standard
input, and exact file bytes with all five. The experiment also covers Bash,
PHP, Java, C, C++ and Go. The hosted jobs run each example with its native
toolchain. [Before and after](data/2026-12-06-continuation/native-runner-five.log.gz)

The SQL probe for _Empty program_ previously reached native observation and
failed because the verifier had no SQL runner. SQLite now executes scripts
against a fresh in-memory database with deterministic list output. The same
probe passes with an independent comment-only SQL source. A native query
experiment verifies result rows, fixture loading and errors. The ontology's
SQL lowering still cannot express imperative programs such as _100 doors_.
[SQL observation evidence](data/2026-12-06-continuation/native-sql.log.gz)

_Hello world/Text_ and _Empty program_ each add sixteen independently
written programs for base language identifiers. The JavaScript probe checks
native references, generated native output, and ontology read-back for all
sixteen. The probes now accept a comma-separated target list, so reference
and binary observations run once per group. The hosted native jobs exercise
both tasks. [Grouped probe results](data/2026-12-06-continuation/rosetta-grouped-probes.log.gz)

The checks-only workflow on `df495055` passed the Rust suite and both native
groups. The Rust log at **9865–9872** verifies the default Python, Python
3.12, Lua 5.1, JavaScript ES5, PHP 5, C# 5 and Scala 2.9 probes in both
engines. The inventory logs for `35548c58` report the strict completeness
failure at **241–243** and successful live membership at **254**.
[Hosted Rust job](https://github.com/link-foundation/universal-translator/actions/runs/47707231635/job/146265401625) · [Inventory job log](data/2026-12-06-continuation/job-146272092541.log.gz)

The automatic run on `0ec3cfa1` also verified live membership and failed the
strict inventory. Its Bun job had one additional failure at **3059–3066**.
The native workflow test expected exactly two uses of the matrix variable,
and the grouped Rosetta probe added a third use. The test now checks the
matrix binding and command in each of the two full-matrix steps. A local
mutation that binds one step to `other` for all workers still fails. Four
separate lightweight subprocess fixtures exercise both execution modes,
compiler failure and debug timing within the existing per-test limit. The
focused suites pass 68 tests each in Bun and Node.
[Hosted Bun log](data/2026-12-06-continuation/job-146274679843.log.gz) · [Inventory log](data/2026-12-06-continuation/job-146273678363.log.gz) · [Reproduction and verification](data/2026-12-06-continuation/native-target-groups.log.gz)

Both WebAssembly readers previously rejected the globals section before
reading its declarations. Both now validate private `i32` and `i64`
globals with integer initializers and lift a read of an immutable `i64`
global to its initialized value. The regression uses a module accepted by
the native WebAssembly engine, including a separate unused mutable global.
It also verifies diagnostics for a mutable read and an invalid global
index. The _100 doors_ and _Repeat a string_ binary probes advance to the
unsupported function signatures once the readers accept section 6.
[WebAssembly globals section](https://webassembly.github.io/spec/core/binary/modules.html#global-section) · [Binary reader regressions and probes](data/2026-12-06-continuation/wasm-globals.log.gz)

### Lua file input and output

The strict translator originally rejected file I/O for Lua before emission.
Both engines now recognize the Lua common-library binding and lower file and
standard input operations to it. Native Lua 5.3.6 and 5.1.5 runs cover replacing
a file containing BOM, CRLF and NUL bytes, creating an empty file, reading
blank lines and handling EOF. Bun and Node both pass the JavaScript engine
round-trip and native experiment. The Rust execution is included in hosted
verification. The strict file task still reports the WebAssembly host
signature and JVM reference-array instruction, and lacks 116 independent
source variants. [Lua releases](https://www.lua.org/ftp/) · [Before and after logs](data/2026-12-06-continuation/lua-fileio.log.gz)

Lua 5.1's built-in `print` truncated the line at its first NUL byte.
Both writers now spell Lua 5.1 line output as `io.write` with an explicit
newline. Both readers and writers preserve NUL in Lua source using the
three-digit decimal escape. The native regression checks a NUL immediately
before a digit and a literal backslash, in addition to NUL from stdin and
files. The focused suites pass 186 tests each in Bun and Node.
[Byte-level comparison and runtime logs](data/2026-12-06-continuation/lua51-print.log.gz)

The source-literal case also exposed missing four-digit Unicode escapes in
the JavaScript and TypeScript readers. The native Lua output reproduced
`u00E9` and `uD83CuDF0D` in place of `é` and `🌍`. Both readers now decode
the tested BMP scalar and surrogate pair, including when a NUL and a digit
appear between them. The case also checks a literal backslash before `u00E9`.
The shared Lua translations for line input, file lines and file writes were
missing after Lua I/O became available. Regenerating the three examples lets
both grammar suites check the new outputs. The local Rust compilation hit its
address-space limit in the Meta Language dependency. An isolated run of the
production Rust decoder passed, and the complete Rust check runs on GitHub.
[Regression and hosted inventory logs](data/2026-12-06-continuation/unicode-escape-regression.log.gz)

The independent WebAssembly text module ran natively but failed translation
with “no main function.” It exports an unnamed function and gives the host
imports local names. Its output also depends on applying two overlapping
segments in order. Both readers now resolve these imports and reconstruct the
requested ranges of initialized memory. The text regression checks the UTF-8
bytes and embedded zero against WABT and Node. The two task contracts verify
real execution and ontology read-back. The preceding GNU assembly commit's
hosted inventory check reports 1,792 incomplete tasks and records the
Cloudflare response from live membership verification.
[WAT regression](data/2026-12-06-continuation/wat-static-memory.log.gz) · [Hosted inventory log](data/2026-12-06-continuation/job-146305136525.log.gz)

### Fixed Rust arrays in 100 doors

The independent Rust program printed the ten squares in the native run.
The prior reader rejected the semicolon in `[0; 101]` on line 2. Both
readers now lower numeric repeat initializers with nonnegative literal
lengths to the existing filled-array ontology. The regression exercises
multiline input, length zero, array lists and dynamic vectors. Fixed
arrays retain their distinction from growable vectors.

The focused experiment checks the JavaScript reference and independent
Rust source natively, both translation directions and recursive read-back.
The JavaScript engine passes under Bun and Node. The checks-only workflow
also runs it with the Rust executable. The full task probe reaches the
unsupported WebAssembly `i32` host signature and JVM `StackMapTable`.
The pinned inventory still reports all 1,792 contracts incomplete.
[Regression experiment](../../../experiments/issue-57-session/100-doors-array-initializers.mjs) · [Local evidence](data/2026-12-06-continuation/rust-array-repeat.log.gz) · [Hosted WAT inventory](data/2026-12-06-continuation/job-146310717085.log.gz)

### Implicit zero initialization in C arrays

The independent C program for 100 doors printed the ten squares. The previous
JavaScript translation of `int opened[101] = {0}` initialized a single element
and printed nothing. Both readers now retain the literal bound and lower a
partial brace initializer to a zero-filled array followed by stores for the
explicit elements that need them. This preserves the sign of an explicitly
initialized negative zero in a real array. [C11 draft, §6.7.9](https://port70.net/~nsz/c/c11/n1570.html#6.7.9p21)

The focused checks pass all 175 tests each under Bun and Node. The experiment
runs the C and Rust programs natively and verifies both translation directions
and ontology read-back through the JavaScript engine. The remaining WebAssembly
and JVM errors still fail the full task probe. The pinned inventory reports 119
missing non-reference identifiers for 100 doors and 1,792 incomplete contracts
overall. The preceding hosted inventory check recorded the same incomplete task
count and a Cloudflare challenge to live membership verification.
[Regression experiment](../../../experiments/issue-57-session/100-doors-array-initializers.mjs) · [Local evidence](data/2026-12-06-continuation/c-array-initializer.log.gz) · [Hosted Rust array inventory](data/2026-12-06-continuation/job-146314429819.log.gz)

### Prefix updates in C-style `for` statements

Native C ran `++i` and `--i` in loop updates and printed the expected ascending
and descending sequences. Both readers previously expected a variable name
before the operator in that position. The result of the update expression is
unused, so the existing lowering for `i++` and `i--` also applies to the prefix
forms. The regression checks both the counting-loop and while-loop lowerings.
The independent 100 doors program uses `++pass` and `++door` in its loop headers.

The focused checks pass all 187 tests each under Bun and Node, including native
execution and ontology read-back through the JavaScript engine. The preceding
C array commit's hosted inventory reports 1,792 incomplete contracts across
123 targets and records the Cloudflare challenge to live membership verification.
[Native regression](../../../experiments/issue-57-session/for-prefix-updates.c) · [Local evidence](data/2026-12-06-continuation/for-prefix-updates.log.gz) · [Hosted C array inventory](data/2026-12-06-continuation/job-146318142405.log.gz)

### Independent NASM programs

NASM and a C linker ran the independent greeting and empty programs. The prior
readers reported that the programs had no entry point. Both readers now accept a
plain System V `main`, and lift a RIP-relative address passed to `puts` through
the ELF procedure linkage table. The focused Unicode regression uses quoted
strings and individual `db` byte values in `.rodata`, and verifies that output
stops at the first NUL and ends with a newline. Generated NASM fixtures continue
to pass. [NASM initialized data](https://www.nasm.us/doc/nasm03.html) · [NASM ELF relocations](https://www.nasm.us/doc/nasm09.html)

The focused checks pass all 183 tests each under Bun and Node. Both runtimes
pass native execution and ontology read-back for the greeting, empty program and
Unicode regression through the JavaScript engine. An isolated build of the
production Rust readers passes eight focused cases. The greeting and empty task
contracts still lack 92 and 91 non-reference sources, respectively. The hosted
inventory for the preceding prefix update verified all 1,792 live task entries
at line 253 and reported 1,792 incomplete contracts at line 240.
[Native regression](../../../experiments/issue-57-session/nasm-puts.mjs) · [Local evidence](data/2026-12-06-continuation/nasm-puts-regression.log.gz) · [Hosted prefix inventory](data/2026-12-06-continuation/job-146319307768.log.gz)

### Full conformance scheduling

Each of the 64 CI shards visits every 64th task in pinned page ID order, from
its own starting offset. With 1,792 tasks, that assigns 28 tasks to each shard.
Each shard runs the global inventory check before it starts a native tool or
engine. CI builds the Rust executable once from the workflow revision, uploads
it, and shares it with the shards. Both release jobs require the entire matrix
to pass. The unsharded local command still runs the complete task list.
[GitHub Actions matrix syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstrategymatrix)

Focused tests under Node and Bun verify that seven or 64 shards cover the full
catalog exactly once, reject invalid shard arguments and keep the release gate
closed if a shard fails or is skipped. A local `verify` call with shard `64/64`
still reports 1,792 incomplete contracts across 123 targets before the Rust
binary would be invoked. The hosted shard jobs require the complete inventory
and have yet to run. [Local evidence](data/2026-12-06-continuation/rosetta-verification-shards.log.gz)

### Independent Jasmin classes

Jasmin 2.5.0 assembled the independently written greeting, empty program and
Unicode fixture. The previous native adapter always launched `Program`, and
both source readers rejected the `getstatic` and `println(String)` sequence.
The adapter now launches the class named in the `.class` directive. Both
readers lift `println(String)` as a text write followed by a newline, support
`ldc_w` string constants and decode uppercase hexadecimal Unicode escapes. A
truncated method now reports the missing `.end method` delimiter.

Native probes and ontology read-back pass for the greeting, empty program and
Unicode fixture through the JavaScript engine under Node and Bun. The focused
suites pass 193 tests each, and an isolated build of the production Rust
readers passes nine cases. The greeting and empty task contracts still lack
91 and 90 non-reference sources, respectively. All 1,792 contracts remain
incomplete across the full target list. [Native regression](../../../experiments/issue-57-session/jasmin-println.mjs) · [Local evidence](data/2026-12-06-continuation/jasmin-println.log.gz)

### Independent AArch64 assembly programs

Clang assembled the greeting, empty program and a two-line UTF-8 test. All
three ran under QEMU. The previous AArch64 readers required a stack allocation
after saving the frame pointer and link register. They also rejected a leaf
entry point without a frame. Both readers now recognize these entry points and
lift the standard libc `puts` call when `adrp` and `:lo12:` name the same
read-only UTF-8 string. They reject mismatched relocations, writable storage
and an incomplete return sequence. [Arm calling convention](https://github.com/ARM-software/abi-aa/blob/main/aapcs64/aapcs64.rst#the-frame-pointer) · [Arm ELF relocations](https://github.com/ARM-software/abi-aa/blob/main/aaelf64/aaelf64.rst#relocation)

The JavaScript engine passes native execution and ontology read-back under Node
and Bun for all three inputs. Both runtimes pass 163 focused tests. An isolated
build of the production Rust assembly reader passes its valid and invalid
input cases. The full hosted inventory check on the preceding Jasmin commit
verified all 1,792 live task entries and found all 1,792 contracts incomplete.
[Fixture recipes](../../../examples/rosetta/README.md#independent-aarch64-assembly-fixtures) · [Local evidence](data/2026-12-06-continuation/arm64-puts.log.gz) · [Hosted inventory evidence](data/2026-12-06-continuation/job-146327282196.log.gz)

### JVM stack map frames

The JVM verifies and executes a Java 8 fixture with seven stack map frames
covering full and compressed forms. The previous binary readers rejected the
`StackMapTable` attribute. Both readers now check frame offsets, constant-pool
references, double-width values, slot limits and the types at each instruction
in the existing straight-line subset. The tests corrupt the table to exercise
those checks and verify that a dropped local cannot be read.
[JVM specification §4.7.4](https://docs.oracle.com/javase/specs/jvms/se8/html/jvms-4.html#jvms-4.7.4)

The JavaScript engine passes native execution and ontology read-back in Node
and Bun. Both runtimes pass 198 focused tests, including the native workflow
regressions. An isolated build of the production Rust readers passes 12 cases.
The original **100 doors** class prints the ten squares in the JVM. The
translator now reaches opcode `0xbc` (`newarray`), which still blocks binary
translation of that class.
[Reproduction](../../../experiments/issue-57-session/jvm-stack-maps.mjs) · [Local evidence](data/2026-12-06-continuation/jvm-stack-maps.log.gz)

The preceding hosted inventory job verified all 1,792 live task entries on
line 254 and reported 1,792 incomplete contracts across 123 targets on line 241. Its Bun run also exposed three failures on lines 520, 1156 and 2757.
The native setup test now follows the calls in the shared action, the Deno lock
includes the direct Peggy dependency, and the shard download opts out of the
same specific Node deprecation warning as the release artifact download. The
shard planner now uses a quoted heredoc, and the hosted actionlint image passes
locally with ShellCheck enabled.
[Hosted inventory log](data/2026-12-06-continuation/job-146331309496.log.gz) · [Hosted Bun job](https://github.com/link-foundation/universal-translator/actions/runs/47728200344/job/146332310349) · [Hosted workflow lint](https://github.com/link-foundation/universal-translator/actions/runs/47728200324/job/146331433296)

### WebAssembly text handles and file I/O

The original **File input/output** WebAssembly binaries run natively. Both
binary readers previously rejected the `(i32, i32) -> i64` import signature
for `env.text_value`. Both readers now resolve static UTF-8 data, track text
handles through the operand stack and locals, and lift supported host calls
for text, stdin and files. A separate WABT fixture observes the zero return
from `write_file` and reads the overwritten file back. The two task cases
and the extra fixture compare native output and file bytes with the
JavaScript engine's output and check ontology read-back in Node and Bun.
The bounds and type regressions reject invalid addresses and attempts to
exchange integer operands and text handles.
[WebAssembly execution rules](https://webassembly.github.io/spec/core/exec/instructions.html#variable-instructions) · [Fixture recipes](../../../examples/rosetta/README.md#file-inputoutput) · [Local evidence](data/2026-12-06-continuation/wasm-host-io.log.gz)

The full task probe still rejects the JVM instruction `anewarray` and the
inventory reports 116 missing independent source fixtures for this task.
The preceding hosted job verified membership of all 1,792 tasks on line 253
and reported all 1,792 contracts incomplete on line 240.
[Hosted inventory log](data/2026-12-06-continuation/job-146335664297.log.gz)

### Independent CIL, Lean and Lua programs

ILAsm assembles and .NET runs both CIL fixtures. The existing readers initially
rejected the CIL greeting's `Console.WriteLine(string)` overload. Both readers
now lift its text and trailing newline, including UTF-16 byte array literals.
Lean evaluates the single-action greeting and empty program directly. Both
Lean readers now accept inline `IO.print`, `IO.println` and `pure ()` in
`IO Unit` definitions alongside the existing `do` syntax.
[Console.WriteLine documentation](<https://learn.microsoft.com/en-us/dotnet/api/system.console.writeline?view=net-8.0#system-console-writeline(system-string)>) · [Lean reference on streams](https://lean-lang.org/doc/reference/latest/IO/Files___-File-Handles___-and-Streams/)

With the default Lua examples included, the two task probes pass native
execution and ontology read-back through the JavaScript engine in Node and
Bun. Both focused suites pass 244 tests and 15 isolated Rust machine reader
checks pass. The full Rust translation tests, including the Lean
regressions, run in hosted CI. The inventory still reports all 1,792
contracts incomplete. **Hello world/Text** lacks 87 independent source
fixtures and **Empty program** lacks 86.
[Reproduction](../../../examples/rosetta/README.md#independent-cil-lean-and-lua-fixtures) · [Local evidence](data/2026-12-06-continuation/cil-lean-lua.log.gz)

### Go reserved words in Links

Both the raw Tree-sitter conversion and the pinned native Go artifact now
exclude the 25 Go keywords from identifier tokens. The predicate tests the
complete token, so `if0` and `ifα` remain valid and a rejected keyword cannot
backtrack to an identifier prefix. The prebuilt import retains its concept
annotations and checks that its identifier production still matches the pinned
Tree-sitter source before applying the correction. Both imports retain all 117
rules and use `source_file` as their entry point. Grammars with contextual
reserved-word overrides still report an incomplete conversion.
[Tree-sitter grammar DSL](https://tree-sitter.github.io/tree-sitter/creating-parsers/2-the-grammar-dsl.html) · [Go keyword specification](https://go.dev/ref/spec#Keywords) · [Meta Language issue](https://github.com/link-foundation/meta-language/issues/262)

The original prebuilt grammar accepts five invalid programs that both
`gofmt` and the native Tree-sitter Go parser reject. The corrected imports
agree with both native tools on those five and three valid programs, then
reconstruct each original input byte for byte. The shared fixtures also test
the Rust and JavaScript Links workspaces. The focused run passes 111 tests
each in Bun and Node. Full Rust checks run in hosted CI. The bulk command now
reports 20 conversions, 27 incomplete sources and zero failed downloads.
[Local evidence](data/2026-12-06-continuation/go-reserved-words.log.gz)

To repeat the comparison, run the bulk importer into `.cache/grammar-catalog`.
Build the oracle with the Tree-sitter runtime at `v0.25.10` and the Go parser
at `2346a3ab1bb3857b48b29d779a1ef9799a248cd7`, with their source directories
available as shown below. The comparator accepts the oracle executable, the
old native artifact, and both corrected Links files.

```bash
cc -std=c11 -O0 -D_DEFAULT_SOURCE \
  -I .cache/tree-sitter/lib/include -I .cache/tree-sitter/lib/src \
  -o .cache/go-tree-sitter-oracle .cache/tree-sitter/lib/src/lib.c \
  .cache/tree-sitter-go/src/parser.c experiments/issue-57-session/tree-sitter-oracle.c
node experiments/issue-57-session/go-reserved-words.mjs \
  .cache/go-tree-sitter-oracle .cache/grammar-catalog/native-go/grammar.lino \
  .cache/grammar-catalog/go/executable.lino data/grammars/go/grammar.lino
```

### C++ raw strings in Links

The pinned Tree-sitter C++ grammar uses an external scanner to capture raw
string delimiters and match them again at the end of each literal. The Links
conversion now stores the opening delimiter in a rule action and uses a
predicate to check each candidate closing suffix. It preserves delimiter and
payload tokens and matches comment markers and whitespace literally inside
the payload. It also distinguishes a malformed raw string prefix from the
valid case of a separate macro followed by an ordinary string literal.
[C++ string grammar](https://eel.is/c++draft/lex.string) · [C++ basic character set](https://eel.is/c++draft/lex.charset)

Clang 21 in C++26 mode and the corrected Links grammar agree on eight valid
and five invalid files. The original Links import loses the raw payloads and
accepts all five invalid inputs. The pinned upstream scanner rejects the
valid 16-character boundary and accepts two invalid delimiter characters.
The tested scanner patch agrees with Clang on all 13 files. The workspace
regressions share those fixtures and check the reconstructed source bytes,
the named payload tokens, and normalized Links export in both engines.
[Tree-sitter delimiter length issue](https://github.com/tree-sitter/tree-sitter-cpp/issues/371) · [Tree-sitter delimiter character issue](https://github.com/tree-sitter/tree-sitter-cpp/issues/390) · [Local evidence](data/2026-12-06-continuation/cpp-raw-string-grammar.log.gz)

The bulk importer converts the C++ `translation_unit` grammar with 331
rules. The catalog now reports 21 converted sources, 26 incomplete sources
and zero failed downloads. C++ semantic lowering remains unverified.

To reproduce the differential check, build the oracle with Tree-sitter
`v0.25.10` and the C++ parser at
`c009222808634c1014f82438d4883753516a2c24`. Build a second oracle using a
copy of `scanner.c` with the ordering and character changes in the issue.
Run the bulk importer into `.cache/grammar-catalog` to fetch the pinned
grammar JSON. The experiment defaults to `clang++` and accepts a path to a
C++26-capable Clang as its optional fourth argument.

```bash
for scanner in scanner scanner-proposal; do
  cc -std=c11 -O0 -D_DEFAULT_SOURCE -DTREE_SITTER_LANGUAGE=tree_sitter_cpp \
    -I .cache/tree-sitter/lib/include -I .cache/tree-sitter/lib/src \
    -o ".cache/cpp-$scanner" .cache/tree-sitter/lib/src/lib.c \
    .cache/tree-sitter-cpp/src/parser.c ".cache/tree-sitter-cpp/src/$scanner.c" \
    experiments/issue-57-session/tree-sitter-oracle.c
done
node --max-old-space-size=256 experiments/issue-57-session/cpp-raw-string-grammar.mjs \
  .cache/grammar-catalog/cpp/grammar.json .cache/cpp-scanner .cache/cpp-scanner-proposal
```

### PostgreSQL dollar quoting in Links

The SQL conversion lowers the dollar-quote scanner for string literals and
routine bodies. Rule actions capture the case-sensitive opening tag and match
the first equal closing tag, including when a payload dollar sign overlaps it.
The routine body parser stays within the closing boundary even when parsing
nested strings or comments. SQL identifiers still accept embedded dollar signs,
and the body scanner preserves its leading newline and other trivia.
[PostgreSQL lexical syntax](https://www.postgresql.org/docs/17/sql-syntax-lexical.html#SQL-SYNTAX-DOLLAR-QUOTING) · [Routine body issue](https://github.com/derekstride/tree-sitter-sql/issues/409)

PostgreSQL 17.7 and the corrected Links grammar agree on 13 valid and six
invalid inputs. The valid inputs also agree on the precise payload bytes. The
original Links grammar rejects every fixture that has a valid dollar-quoted
body. Native Tree-sitter disagrees with PostgreSQL on nine of the 19 fixtures.
The overlap and invalid tag character defects were reproduced independently
against the native parser and reported upstream. Shared JavaScript and Rust
regressions check normalized Links export, reconstructed source and named
payload ranges.
[Overlapping closing tags](https://github.com/derekstride/tree-sitter-sql/issues/434) · [Invalid tag characters](https://github.com/derekstride/tree-sitter-sql/issues/435) · [Local evidence](data/2026-12-06-continuation/sql-dollar-quoting.log.gz)

The importer reports 22 converted sources, 25 incomplete sources and zero
failed downloads. The SQL `program` grammar contains 699 rules and declares
the closing-boundary scanner in Links. SQL semantic lowering and execution
coverage remain unverified.

The upstream parser and the earlier Links port rejected `RETURN;` inside a
dollar-quoted PL/pgSQL block because they required a return expression. The
Links port now accepts it in a procedure, a void function, a function with
output parameters and a set-returning function. PostgreSQL 17.7 produces a
return node with no expression on all four inputs. The SQL-standard `RETURN`
body and `BEGIN ATOMIC` block still require an expression. All ten return
fixtures match the native PostgreSQL parser and preserve their source bytes.
A separate probe found that both grammars still require a `RETURNS` clause
when declaring a function with `OUT` parameters. PostgreSQL also accepts a
signature that omits that clause.
[PostgreSQL return statements](https://www.postgresql.org/docs/17/plpgsql-control-structures.html#PLPGSQL-STATEMENTS-RETURNING-PROCEDURE) · [Upstream bare return report](https://github.com/derekstride/tree-sitter-sql/issues/436) · [Local evidence](data/2026-12-06-continuation/sql-bare-return.log.gz)

Run the bulk importer into `.cache/grammar-catalog`, then compare the pinned
grammar with PostgreSQL and the corresponding native Tree-sitter release.

```bash
python -m venv .cache/sql-oracles
.cache/sql-oracles/bin/python -m pip install pglast==7.25 tree-sitter==0.27.0 tree-sitter-sql==0.3.13
.cache/sql-oracles/bin/python experiments/issue-57-session/sql-dollar-quote-oracles.py
node --max-old-space-size=256 experiments/issue-57-session/sql-dollar-quotes.mjs \
  .cache/grammar-catalog/sql/grammar.json
```

The data directory `data/2026-12-05-continuation` preserves feedback snapshots,
registry research, complete compressed CI logs, focused logs, the before/after
observation, the bulk report and compressed conversion artifacts. The original
complete task inventory remains in `data/task-catalog.jsonl`.

## WAT vocabulary and substitutions

Run the catalog importer, then use the ANTLR 4.13.2 complete JAR
(SHA-256 `eae2dfa119a64327444672aff63e9ec35a20180dc5b8090b7a6ab85125df4d76`)
and WABT 1.0.39 for the native comparison.

```bash
node experiments/issue-57-session/wat-antlr.mjs \
  .cache/grammar-catalog/wat /path/to/antlr-4.13.2-complete.jar wat2wasm
```

The input vocabulary requires an explicit module start rule. The converter
recognizes lexer references and skip commands. It reports unsupported
semantic actions, predicates and lexer modes. The composition in
`data/grammars/wat/substitutions.lino` replaces comment and string rules
while retaining the imported numeric aliases. Raw non-ASCII strings and
malformed escapes are covered by [ANTLR issue 5292](https://github.com/antlr/grammars-v4/issues/5292).
The [text grammar](https://github.com/WebAssembly/spec/blob/main/specification/wasm-3.0/6.1-text.values.spectec#L88-L105)
uses hexadecimal numbers in Unicode escapes. WABT 1.0.39 rejects digit
separators there. [The later WABT lexer](https://github.com/WebAssembly/wabt/blob/4fdb5de2550cb2816fbeb2c84de5d7b55d469257/src/wast-lexer.cc#L416-L449)
accepts them. The replay records this version difference separately from
the expected Links behavior.

## Rust and ECMAScript scanners

The pinned Rust external scanner counts the delimiter hashes in a byte.
At the boundary it can accept an opener with 256 hashes and a closing
quote with no hashes. The native Links scanner at meta-language revision
`bf0b8463` accepts a matched pair of 256. The Rust compiler rejects both.
See [tree-sitter-rust 325](https://github.com/tree-sitter/tree-sitter-rust/issues/325)
and [meta-language 270](https://github.com/link-foundation/meta-language/issues/270).
The import now binds the 11 external tokens to native declarations and
uses a qualified rule replacement for `raw_string_literal` on both paths.
The replacement in `data/grammars/rust` records zero through 255 opener
hashes and compares the closing count. Doc comment markers also have to
consume the right number of UTF-8 bytes.

Run `node experiments/issue-57-session/rust-scanner.mjs CACHE/rust/grammar.json`
with the catalog cache and rustc. The [27 cases](data/2026-12-16-continuation/rust4-native.log.gz)
include 17 failures before composition. The [independent parser](data/2026-12-16-continuation/rust3-oracle.log.gz)
runs via `rust-scanner-oracle.py` with tree-sitter 0.27.0 and
tree-sitter-rust 0.24.2. The [Rust Links check](data/2026-12-16-continuation/rust5-rust.log.gz)
re-emits the overlay and both executable grammars exactly.

The ECMAScript imports bind templates, automatic semicolons and JSX
through the same native scanner loader. The TypeScript scanner also
includes a shared header, now pinned in the catalog. A reserved word can
be a literal property name, while shorthand and computed properties
require valid expressions. Giving the unrestricted spelling a second
lexical token disabled the keyword guard. The import now separates
the lexical helper from guarded identifiers. It applies the JavaScript
reserved-word table to TypeScript and both native entries. The
[upstream replay](data/2026-12-16-continuation/es4-upstream.log.gz)
shows the three false acceptances reported in
[meta-language 271](https://github.com/link-foundation/meta-language/issues/271).

Run `node experiments/issue-57-session/ecmascript-scanners.mjs CACHE`.
The [31 checks](data/2026-12-16-continuation/es4-native.log.gz) exercise
15 JavaScript and 16 TypeScript cases against original, composed and
Links-restored grammars. Node parses the non-JSX witnesses. The JSX
cases have explicit expectations. The [Rust round trip](data/2026-12-16-continuation/es5-rust.log.gz)
covers the four exported documents. The [conversion report](data/2026-12-16-continuation/es6-catalog-report.json.gz)
has 28 converted sources, 19 incomplete and zero import failures.
The remaining work includes 16 external scanner sets and actions in
the GameMaker, CIL and JVM sources.

## Julia and D scanner composition

The raw Julia import [disagreed on 19 of 29 inputs](data/2026-12-16-continuation/julia4-native.jsonl.gz).
The missing context includes zero-width adjacency checks, nested comments,
command interpolation and the closing delimiter of a triple-quoted literal.
A single mutable delimiter width cannot represent a literal within an
interpolation. The adapter splits the end token at each use by the width of
the corresponding opener. Explicit [substitutions](../../../data/grammars/julia/substitutions.lino)
stop an incomplete long opener falling back to a short one. For example,
an unterminated `#=` block must not become a line comment. The
[reference parser](data/2026-12-16-continuation/julia2-oracle.log.gz) checks
acceptance and named spans. The [Rust formatter](data/2026-12-16-continuation/julia3-rust.log.gz)
round-trips the scanner, guarded openers and assembled grammar.

The [D comparison](data/2026-12-16-continuation/d7-native.jsonl.gz) has
28 mismatches in the raw import and zero in the assembled import across
43 tests. Of eight external tokens, seven read input. The eighth is a flag
for parser recovery. The importer refuses changes to its position or use.
The rules preserve string delimiters in parser state, check the boundary
after `!is` and `!in` and handle nested comments by recursion. In
`bool b = a !isfoo;` the expression is a template instance. The identity
operator does not match the prefix of `isfoo`. The tests compare exact
source bytes and selected named spans with the authored expectations.

[Eight isolated calls](data/2026-12-16-continuation/d8-oracle.log.gz)
to the pinned [D scanner](https://github.com/gdamore/tree-sitter-d/blob/64f27931b4e6fdd75af1102c79bacbca68a8dacc/src/scanner.c)
show two differences. The digit branch at lines 341–351 allows 2 through
9 in binary constants via the general decimal path. The `!first` guard
in `match_delimited_string` requires content before a closer, so `q"()"`
is rejected. The Links scanner excludes those digits and allows zero
characters between a pair. This comparator isolates scanner behavior.
It cannot establish agreement with a complete compiler.
See the [reproduction commands](../../../data/grammars/README.md#d-lexical-rules).
The [Rust formatter](data/2026-12-16-continuation/d5-rust.log.gz)
round-trips all 415 assembled statements plus the two input documents.

The [catalog replay](data/2026-12-16-continuation/d5-catalog-report.json.gz)
reports 30 converted, 17 incomplete and no import failures. Python, Ruby,
PHP, C#, Kotlin, Swift, Perl, Scala, R, Nim, Fortran, VB, Bash and MATLAB
still have scanner gaps. The remaining three sources need action support.
The [focused tests](data/2026-12-16-continuation/d7-tests.log.gz)
cover import, composition and reconstruction. These counts do not measure
the accuracy of lowering every source construct to the recursive ontology.

At 20:19 UTC on December 16, the scanner on the upstream default branch
still matched the pinned blob `50024dbdb3cbbe5bccdad470ac5a0e80dd6d9ab8`.
[Binary digits](https://github.com/gdamore/tree-sitter-d/issues/75) and
[empty delimited strings](https://github.com/gdamore/tree-sitter-d/issues/76)
have separate upstream reports. Each contains the minimal scanner call,
a workaround and a proposed code change. The D lexical specification
defines [binary digits](https://github.com/dlang/dmd/blob/368ebc98de32c15620be5c548862c5e802dc096e/spec/lex.dd#L733-L753)
and [optional contents](https://github.com/dlang/dmd/blob/368ebc98de32c15620be5c548862c5e802dc096e/spec/lex.dd#L387-L393).
Archived reports cover [digits](data/2026-12-16-continuation/d-bin.md.gz)
and [delimiters](data/2026-12-16-continuation/d-empty.md.gz).

## Python layout and strings

At `ff4878e6` the importer composes the pinned rules with a nested scanner
and [named substitutions](../../../data/grammars/python/substitutions.lino).
A newline can end a statement while leaving a comment available for source
reconstruction. The scanner tracks block levels in two columns, expanding
a tab to the next multiple of eight in one and counting it as one in the
other. A stack tracks quote delimiters and raw, byte and interpolation
modes. This permits an expression inside an interpolated string to open
another string and resume the enclosing string.

The [first layout run](data/2026-12-16-continuation/python2-native.jsonl.gz)
accepted a missing indent and a dedent between block levels. The inline
suite consumed a newline as trivia and siblings could start on the wrong
level. Require an inline suite to start on the same line and block siblings
to match their level. Keep recovery rules available in the original import
but require nonempty blocks for a complete program. Further probes isolated
[repeated and incompatible prefixes](data/2026-12-16-continuation/python4-native.jsonl.gz)
and [ambiguous tab mixtures](data/2026-12-16-continuation/python7-native.jsonl.gz).

Follow the [reproduction instructions](../../../data/grammars/README.md#python-layout-and-strings).
Of [79 cases](data/2026-12-16-continuation/python8-native.jsonl.gz), 54
are positive and 25 negative. The blank input alone passed the unbound
grammar. [CPython 3.15.2](data/2026-12-16-continuation/python8-oracle.jsonl.gz)
agrees except for legacy Python 2 backticks. Template strings require
Python 3.14 or later. [Tree-sitter](data/2026-12-16-continuation/python8-compare.jsonl.gz)
agrees on 61 cases including selected spans. It accepts 17 invalid inputs
(two prefix cases and 15 layout cases) and rejects one valid continuation
([upstream 370](https://github.com/tree-sitter/tree-sitter-python/issues/370)).
The [minimal examples](data/2026-12-16-continuation/python9-repro.log.gz)
accompany [prefix report 372](https://github.com/tree-sitter/tree-sitter-python/issues/372)
and [layout report 373](https://github.com/tree-sitter/tree-sitter-python/issues/373).
Pinned revision `293fdc02` and upstream `26855eab` both use scanner blob
`1fc77cdb`. The [catalog](data/2026-12-16-continuation/python9-catalog-report.json.gz)
now converts 31 sources with 16 still incomplete.

## R layout and strings

At `3ef27bf8` the importer composes the pinned R grammar with
[nested scanner operations](../../../data/grammars/r/scanner.lino) and
[rule substitutions](../../../data/grammars/r/substitutions.lino).
The original rules contain an editor recovery marker. They need a statement
separator for complete documents. The composition preserves extra semicolons
in braces and suppresses newlines in parentheses and subscript brackets.
The scope also controls whether a newline may precede `else`.

The [first comparison](data/2026-12-16-continuation/r1-oracle.jsonl.gz)
found a difference in the oracle itself. Parsing strings using `text` loses
the file reader's newline handling. Parsing bytes through a raw connection
retains CRLF input. The [next scanner run](data/2026-12-16-continuation/r2-native.jsonl.gz)
missed eleven cases, including comments before `else`, separators in blocks,
split subscript closers and vertical bars in raw strings. R accepts spaces,
comments and newlines between the closing brackets. Compare the upstream
[split bracket discussion](https://github.com/r-lib/tree-sitter-r/issues/211),
[earlier example](https://github.com/r-lib/tree-sitter-r/issues/78) and
[vertical bar report](https://github.com/r-lib/tree-sitter-r/issues/207).

The [reference scanner probe](../../../experiments/issue-57-session/r-scanner-reference.c)
also isolates a one-byte limit on the opening dash count at
`58a22794466c0fc15b0d3b40531db751593721e8`. The [C scanner](data/2026-12-16-continuation/r5-probe.log.gz)
accepts 255 and rejects 256. [R 4.6.2](data/2026-12-16-continuation/r6-width.log.gz)
reads the same value at both lengths. The Links scanner keeps the complete
delimiter and requires its exact closing match. See [upstream issue 212](https://github.com/r-lib/tree-sitter-r/issues/212)
and the [archived reproducer](data/2026-12-16-continuation/r-width.md.gz).

All 60 accepted and 30 rejected inputs now agree between
[Links](data/2026-12-16-continuation/r5-native.jsonl.gz)
and [R in parse-only mode](data/2026-12-16-continuation/r5-oracle.jsonl.gz).
The formatter reads all 73 executable statements and four scanner statements.
The [conversion report](data/2026-12-16-continuation/r5-catalog-report.json.gz)
has 32 converted sources and 15 incomplete. These counts describe the
importer. They do not establish full language or semantic coverage.

## C# strings and declarations

At `8173cb9f`, [grammar conversion](data/2026-12-16-continuation/cs4-catalog-report.json.gz)
reaches 33 of 47 sources. The pinned C# grammar depended on 14 external
symbols, including a zero-width semicolon and the opening token of
implicitly typed lambdas with modifiers. Without those tokens even an
empty class failed. The importer can defer a decision until a complete
production matches. It requires a hard modifier for that lambda
alternative and checks an else branch after its conditional directive.
Nested [scanner operations](../../../data/grammars/csharp/scanner.lino)
retain brace and quote counts across literal text and expressions.
[Substitution](../../../data/grammars/csharp/substitutions.lino) supplies
a comment rule that respects Unicode line endings.

[Reproduce](../../../data/grammars/README.md#c-strings-and-declarations)
the [60 scanner comparisons](data/2026-12-16-continuation/cs7-native.jsonl.gz)
and [Roslyn parse results](data/2026-12-16-continuation/cs7-oracle.jsonl.gz).
Before composition six valid examples parsed. After composition all 40
valid programs parse and 20 invalid examples are rejected. The
[54 grammar tests](data/2026-12-16-continuation/cs4-tests.log.gz) also
check byte spans, reproduction and the pinned license. Roslyn checks
syntax only. A matching decision on these examples cannot establish
complete C# syntax or successful name binding.

## PHP boundaries and interpolation

The pinned scanner entry point includes a second file. We now pin
`common/scanner.h` too. A direct grammar import allowed markup to
consume malformed PHP. All 23 invalid samples passed that import. The
composed grammar stops markup before the opening tag and leaves the
closing tag available to the automatic semicolon rule. It binds separate
word contexts and compares closing heredoc and nowdoc labels to the
innermost opening label.

[Reproduce](../../../data/grammars/README.md#php-boundaries-and-interpolation)
the [95 comparisons](data/2026-12-16-continuation/php8-native.jsonl.gz)
with [PHP lint](data/2026-12-16-continuation/php8-oracle.jsonl.gz).
The 72 positive and 23 negative decisions agree. The
[55 tests](data/2026-12-16-continuation/php7-tests.log.gz) also check
concrete spans and the license. PHP lint checks some compile-time
constraints beyond parsing. These cases do not establish completeness.

### PHP comparison with the released parser

The [oracle](../../../experiments/issue-57-session/php-tree-sitter-oracle.py)
uses tree-sitter 0.27.0 and tree-sitter-php 0.25.2. The PHP tag for
that release and the pinned grammar both resolve to c1e13490bd65.
[Eight decisions](data/2026-12-16-continuation/php9-upstream.jsonl.gz)
differ from PHP lint. Five concern [heredoc delimiters](https://github.com/tree-sitter/tree-sitter-php/issues/316).
The scanner tests a possible end label after a variable even when the
cursor is in the middle of a line. The start token also allows a leading
digit and the two optional quotes can be chosen independently. The
composed rules check the initial column, the first character and the
pairing of quotes. Choosing a unique closing label works around the
valid input rejected by the released parser.

Two decisions concern [subscripts and dynamic variables](https://github.com/tree-sitter/tree-sitter-php/issues/317).
The remaining [property name case](https://github.com/tree-sitter/tree-sitter-php/issues/315)
already has a report. A simple key in an interpolated string can be a
keyword. Using braces and a quoted key is a portable workaround.
The expression inside a dynamic variable outside a string needs the
ordinary keyword context. The scanner samples check both directions.

### Jasmin assembly and reserved words

The pinned [Java CUP grammar](https://github.com/davidar/jasmin/blob/8c74d999dbbf0c064d13083beda09bd3eb4ec2d0/src/jasmin/parser.cup)
depends on the order in which the scanner classifies words. A spelling
like `offset` becomes a keyword before the parser can consume a local
variable name. The two writers missed 30 spellings from the keyword
and instruction tables. In particular, `.var 1 is offset J` caused
assembly failures on [469](data/2026-12-16-continuation/jvm3-469.log.gz),
[1305](data/2026-12-16-continuation/jvm3-1305.log.gz) and
[1541](data/2026-12-16-continuation/jvm3-1541.log.gz). Reproduce with
`bun test js/tests/machine-dialects.test.js -t 'escapes Jasmin'`.
Compare the [failure](data/2026-12-16-continuation/jvm4-red.log.gz)
and [new output](data/2026-12-16-continuation/jvm4-green.log.gz).
The generators now escape those names. The JavaScript
[audit](data/2026-12-16-continuation/jvm4-audit.jsonl.gz) also checks
the recovered programs, including 313 executions across those tasks.

[Reproduce the conversion](../../../data/grammars/README.md#jasmin-assembly)
by composing the 104 productions with a scanner for 71 terminals.
The conversion keeps action locations separate from syntax. An
[initial replay](data/2026-12-16-continuation/jvm0-replay.jsonl.gz)
accepted no programs. After substitution the
[first three errors](data/2026-12-16-continuation/jvm2-replay.jsonl.gz)
exposed the same reserved name as the assembler. The
[final replay](data/2026-12-16-continuation/jvm9-replay.jsonl.gz)
preserves all 68,757 concrete fragments in 151 independent sources.
The original parser actions still need separate semantic validation.

Of [117 comparisons](data/2026-12-16-continuation/jvm9-oracle.jsonl.gz)
with [Jasmin](data/2026-12-16-continuation/jvm9-oracle.log.gz), 64
succeeded and 53 were rejected by both parsers. The assembler
[checks](data/2026-12-16-continuation/jvm6-limits.log.gz) the unsigned
16-bit bounds on stack and local counts. It also rejects
[a reference to a defined integer](https://github.com/davidar/jasmin/issues/7).
The parser puts the reduced `any_item` into the scanner dictionary
and the scanner returns it where the parser expects a terminal.
[Inlining the integer](data/2026-12-16-continuation/jvm12-set.log.gz)
works. Keeping the original token kind would distinguish quoted
strings from words. A [bare dollar sign](https://github.com/davidar/jasmin/issues/8)
leaves an empty string after removing the prefix. The scanner can
check its length before indexing. [Quoting the name](data/2026-12-16-continuation/jvm12-cli.log.gz)
preserves it. The comparison suite tracks both rejections.

### GameMaker functions, arrays and interpolation

The [replay before composition](data/2026-12-16-continuation/gml0-replay.jsonl.gz)
stopped at ten named functions, three arrays and a template string.
The 2016 grammar recognizes array access but lacks array constructors.
It parses `function` as an identifier and treats a dollar sign as the
start of a hexadecimal number. [The upstream report](https://github.com/ThomasHickman/gml-pegjs/issues/1)
gives an example of each. The [newer syntax](../../../data/grammars/gml/modern.lino)
imports expression, block, identifier and trivia rules by substitution.
The [new replay](data/2026-12-16-continuation/gml4-replay.jsonl.gz)
preserves all 133,361 fragments on 156 programs.

[Run the comparison](../../../data/grammars/README.md#gamemaker-syntax)
to check the original productions against Peggy without the constructor
actions. The [46 cases](data/2026-12-16-continuation/gml7-oracle.jsonl.gz)
agree with Peggy before adding the newer dialect. The extension adds
13 accepted programs and rejects one declaration that uses the new
keyword as a variable. The [round trips](data/2026-12-16-continuation/gml7-verify.jsonl.gz)
also preserve rejected input, including a supplementary character in
an incomplete comment. AST construction still needs verification.

The headless OpenGML AST reader differs from the extended grammar on
ten inputs. Four are [interpolated strings](https://github.com/maiple/opengml/issues/19).
Its default lexer also reads a hex literal with a dollar prefix, rejects
`0XFF` and accepts an identifier outside the PEG grammar's BMP ranges.
It allows a trailing comma in a parameter list and accepted a malformed
template. We also [reproduced](data/2026-12-16-continuation/gml7-cli.log.gz)
two missing diagnostics. The [array reader](https://github.com/maiple/opengml/issues/25)
falls through to the next expression when neither comma nor closing
bracket is present. The [comment reader](https://github.com/maiple/opengml/issues/26)
returns a normal token on EOF even without a closing delimiter. The
tests require both delimiters.

## Free-form Fortran

The [initial replay](data/2026-12-16-continuation/f0-replay.jsonl.gz)
lost the line break after PROGRAM on all 156 inputs. The upstream whitespace
rule consumed newlines before the end-of-statement token could see them.
The [adapter](../../../scripts/fortran-tree-sitter-grammar.mjs) restricts
implicit trivia to horizontal spaces and escaped newlines. It pairs a
labelled DO with its matching termination rule. The [scanner](../../../data/grammars/fortran/scanner.lino)
tracks shared labels and lets one labelled statement terminate nested loops.
[All 156 sources](data/2026-12-16-continuation/f6-replay.jsonl.gz)
retained their 106,324 fragments. The [catalog](data/2026-12-16-continuation/f6-catalog-report.json.gz)
now has 37 converted and 10 incomplete sources.

The [79 samples](data/2026-12-16-continuation/f10-fortran.jsonl.gz)
exercise line boundaries, comments, quote doubling, numeric delimiters,
radices and DO statements. See [reproduction commands](../../../data/grammars/README.md#free-form-fortran).
[GNU Fortran 13.3](data/2026-12-16-continuation/f10-native.jsonl.gz)
differs on four samples. It rejects two suffix BOZ examples by default,
allows a missing leading ampersand in a continued string and accepts a
Hollerith value padded past the physical line. The Links grammar requires
the ampersand and all counted characters. It accepts both suffix forms.

The [Python wheel](data/2026-12-16-continuation/f10-ts.jsonl.gz)
disagrees on 16 examples. A [direct C probe](data/2026-12-16-continuation/f9-reference.log.gz)
isolated two scanner bugs. The [BOZ scanner](https://github.com/stadelmanma/tree-sitter-fortran/issues/208)
accepts digits outside the selected radix and marks the token end before
a suffix letter. The [exponent scanner](https://github.com/stadelmanma/tree-sitter-fortran/issues/209)
marks a trailing sign before checking for digits. The grammar rejects
`B'2'`, `O'8'` and `2e+` and preserves the complete `'11'B` span.
These comparisons cover free-form syntax. Fixed-form columns and full
semantic lowering still need separate verification.

### MATLAB

On December 16, [the first probes](data/2026-12-16-continuation/ml2-matlab.log.gz)
lost assignments, functions and formatting. The
[single-letter control](data/2026-12-16-continuation/ml2-tr-alpha.log.gz)
accepted just a, e, g, m, p and s. A prediction based on literal prefixes
had excluded identifier starts. Giving identifiers an explicit lexical
rule restored all letters. In `'%d'` the comment scanner ate the rest of the
line. [The nested grammar](../../../data/grammars/matlab) disables comment
trivia while inside quotes and distinguishes transpose from a quote
using the preceding token and any space. At 0c93ec02 all
[102 cases](data/2026-12-16-continuation/ml6-matlab.jsonl.gz) meet their
expectations. [Span checks](data/2026-12-16-continuation/ml7-matlab.log.gz)
include command arguments and signed columns in arrays.

[Page 780](data/2026-12-16-continuation/ml5-replay.jsonl.gz) exceeded
200,000 memo cells. A [bounded retry](data/2026-12-16-continuation/ml6-replay.log.gz)
at 350,000 cells exhausted a 208 MiB JavaScript heap. Grouping operators
with the same precedence and operands reduces 14 recursive alternatives
to five in both expression and indexing contexts. The default memo budget
then sufficed. The page exceeded the [default step budget](data/2026-12-16-continuation/ml8-replay.jsonl.gz).
With a four million step ceiling, [all 168 programs](data/2026-12-16-continuation/ml9-replay.jsonl.gz)
round-tripped 103,676 fragments. The [catalog](data/2026-12-16-continuation/ml9-catalog-report.json.gz)
reached 38 conversions.

[Tree-sitter MATLAB 1.3.4](data/2026-12-16-continuation/ml11-ts.jsonl.gz)
agreed on 100 cases. [Controls](data/2026-12-16-continuation/ml12-controls.log.gz)
separate a continued command from a continued addition.
[Issue 180](https://github.com/acristoffers/tree-sitter-matlab/issues/180)
shows how the scanner classifies a command head as an identifier when it
sees `...` before the filename. Inspect the first argument after the
continuation, or keep the command on one line.
[Issue 181](https://github.com/acristoffers/tree-sitter-matlab/issues/181)
shows an unterminated block comment recognized at EOF. Require the
nesting depth to return to zero. See the [replay commands](../../../data/grammars/README.md#matlab).

### ILAsm

At 2b79245b the [importer](../../../scripts/cil-grammar.mjs) binds the
pinned Bison grammar using the keyword and opcode definitions. It groups
294 OPDEF entries and 12 aliases by operand kind and reads 260 keywords.
The combined grammar has 489 rules and no unbound terminals. The
[regression](../../../js/tests/grammar-catalog.test.js) checks the source
hashes, the shared vocabulary, 786 embedded action locations, a grammar
export and the lossless parse. Embedded C++ actions are retained for
inspection. Parsing alone cannot validate a method stack, resolve
metadata or perform preprocessing.

[Two early failures](data/2026-12-16-continuation/cil2-cil.jsonl.gz)
showed that an alias captured leading space. The scanner now records the
name alone and restores the intervening stack entries after a lookup.
All [109 syntax cases](data/2026-12-16-continuation/cil14-cil.jsonl.gz)
and [174 programs](data/2026-12-16-continuation/cil13-replay.jsonl.gz)
passed, preserving 96,273 program fragments. The
[59 tests](data/2026-12-16-continuation/cil14-tests.log.gz) passed.
The [catalog](data/2026-12-16-continuation/cil13-catalog-report.json.gz)
has 39 converted sources. Bash, Kotlin, Nim, Perl, Ruby, Scala, Swift
and Visual Basic remain incomplete. Semantic equivalence requires
separate verification.

[ILAsm 8.0.0](data/2026-12-16-continuation/cil14-native.jsonl.gz)
disagreed on four cases. A zero-byte file fails to open, although the
grammar permits an empty document. ILAsm also accepts `0x` with no digits
and 2⁶⁴ in decimal or hexadecimal. [Direct byte inspection](data/2026-12-16-continuation/cil15-literals.jsonl.gz)
shows zero in all three immediates, and one for 2⁶⁴ + 1. The
[scanner](https://github.com/dotnet/runtime/blob/6d574553e558082e62acb45eec182efb57f44762/src/coreclr/ilasm/grammar_after.cpp#L365-L385)
accumulates modulo 2⁶⁴, and the prefix check at lines 1237–1249 accepts
an empty digit span. Our lexical rules require digits and compare
magnitudes before conversion. See the [reproduction](../../../data/grammars/README.md#common-intermediate-language).

## Nim command calls and indentation

The [first replay](data/2026-12-18/nim-before.jsonl.gz) at 800,000 steps
accepted 138 programs. Another 53 reached the bound. Page 1185 stopped
at the first argument of `stdout.write i, ", "` because the left-recursive
basic expression had already consumed the member access. In all four
command productions, try the qualified callee before the general one.
[Page 1185 and 48 scanner samples](data/2026-12-18/nim-checks.log.gz)
passed at the original bound. The samples include a receiver returned
by a function, a missing member and a keyword used as an identifier.

The [bounded catalog replay](data/2026-12-18/nim-replay.jsonl.gz) used
the existing four-million-step option and left production limits intact.
All 192 Nim sources preserved 60,375 fragments and their meaning after
translation to JavaScript. This checks grammar and ontology recovery.
Native execution and the reverse direction are separate checks.
Nim brings the conversion count to 40 of 47 catalog sources.
Bash, Kotlin, Perl, Ruby, Scala, Swift and Visual Basic remain incomplete.

To reproduce, use the [catalog importer](../../../scripts/import-grammar-catalog.mjs)
with the pinned Nim entry, then run the replay on its output directory.

```sh
bun test js/tests/grammar-catalog.test.js -t 'Nim indentation'
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/nim-replay --steps=800000 1185
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/nim-replay --steps=4000000
```

## Kotlin statements, nested comments and interpolation

The December 18 replay used the four Kotlin artifacts recorded in the
[December 5 archive](data/2026-12-05-continuation/grammar-catalog-artifacts.tar.gz).
Their SHA-256 digests match the catalog, including the MIT notice.
The original native importer had no Kotlin scanner. Its
[comparison against the composed grammar](data/2026-12-18/kotlin-scanner.jsonl.gz)
shows 42 disagreements with the 58 expected cases before the conversion.
The composed grammar matches all 58.

The external comment scanner and the fallback token both define
`multiline_comment`. Keeping both causes a runtime name collision.
The scanner counts nested openers and closers. The grammar uses the
external scanner and keeps the original unmodified generator rules in
the data document. String delimiters and interpolation widths have
separate stacks, including inside nested expressions. A dollar sign
before an emoji stays literal. Scanner hints used as Tree-sitter parser
state have no text. Contexts such as delegation and trailing lambdas still
need broader differential coverage.

The [Kotlin PSI comparison](data/2026-12-18/kotlin-oracles.log.gz)
uses Kotlin 2.5.0 without code generation. It parses all 195 independent
Kotlin sources and agrees with 57 of the 58 scanner expectations.
For `/* /* */` PSI accepts an unclosed outer comment. The Links scanner
and released Tree-sitter parser reject it. The sample records the
difference explicitly. The Kotlin GitHub repository has issues disabled.

The [upstream report](https://github.com/fwcd/tree-sitter-kotlin/issues/336)
and [spread reproducer](data/2026-12-18/kotlin-spread.md) compare a
standalone spread, a spread argument and an operator on a new line.
The Tree-sitter 0.3.8 WebAssembly release accepts all three.
The Links implementation follows PSI and accepts only the argument.
It checks for a line break before the arithmetic operator and confines
the spread to the argument rule.

The [replay](data/2026-12-18/kotlin-replay.jsonl.gz) checks 70,265
concrete fragments and JavaScript meaning recovery across all 195
Kotlin sources. The catalog now has 41 conversions. Bash, Perl, Ruby,
Scala, Swift and Visual Basic remain incomplete. The replay does not
establish complete Kotlin semantics or native execution.

Use the Kotlin entry alone with the catalog importer, then run

```sh
bun test js/tests/grammar-catalog.test.js -t 'Kotlin comments'
node experiments/issue-57-session/kotlin-syntax.mjs "$KOTLIN_HOME"
node experiments/issue-57-session/verify-scanner.mjs kotlin .cache/kotlin-replay/kotlin/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/kotlin-replay --steps=4000000
gh release download 0.3.8 --repo fwcd/tree-sitter-kotlin --pattern tree-sitter-kotlin.wasm --dir .cache/kotlin-replay
node experiments/issue-57-session/kotlin-spread.mjs .cache/kotlin-replay/tree-sitter-kotlin.wasm
```

## Swift operators and raw strings

The Swift entry at `a8bf5cf4` has 34 external tokens. Keep the original
generator data and MIT license alongside the Links operations. Fixed
spellings can be ordinary rules. A stack tracks opening hash counts and
quote widths through nested interpolations. The scanner counts nested
comments. Exclude comment starts from both custom operators and division.
Otherwise an unclosed comment such as `/* open` parses as division and
multiplication. Exclude unescaped controls and newlines from single-line
strings and prevent trivia from consuming them between string fragments.

The [61 syntax cases](data/2026-12-18/swift-scanner.jsonl.gz) exposed 48
disagreements in the direct import without the scanner. All 61 match
[Swift 6.4.3](data/2026-12-18/swift-oracles.log.gz) after composition.
The first native parse also revealed [invalid terminal literals](README.md#december-18-swift-terminal-controls).
After correcting the literals, all 198 independent sources parse in Swift
and preserve 66,671 concrete fragments and JavaScript meaning in the
[replay](data/2026-12-18/swift-replay.jsonl.gz). These checks leave
operator precedence outside the examples and general semantic lowering
unverified. Of the 47 grammar sources, 42 have conversions. Bash, Perl,
Ruby, Scala and Visual Basic remain incomplete.

Use the Swift entry alone with the catalog importer, then run

```sh
bun test js/tests/grammar-catalog.test.js -t 'Swift operators'
node experiments/issue-57-session/swift-syntax.mjs
node experiments/issue-57-session/verify-scanner.mjs swift .cache/swift-replay/swift/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/swift-replay --steps=4000000
```

## Visual Basic directives and scanner state

The grammar at `1bce7c41` needs case-insensitive keyword boundaries,
line continuations, generic arguments, interpolation and XML literals.
Keep the MIT notice and generator data with the Links scanner operations.
The direct import disagreed with [45 of 61 cases](data/2026-12-18/vb-scanner.jsonl.gz).
Four cases still failed after composing the scanner. In particular,
`#If False Then` failed to suppress invalid syntax on the next line.

The pinned meta-language executor selected the longest trivia match
and discarded its scanner state. The [minimal example](../../../experiments/issue-57-session/scanner-extra.mjs)
pushes a flag on `a` and requires it at `b`. Explicitly parsing `a`
accepted `axb`. Treating the same token as trivia [failed at byte two](data/2026-12-18/scanner-extra-before.jsonl.gz).
Backport the [upstream fix](https://github.com/link-foundation/meta-language/commit/98b6ce0a533773a1d04e209daada318167a19946)
to the pinned executor. Preserve the state after each chosen leaf so
a later token can reclaim a trivia prefix. Both forms [now accept](data/2026-12-18/scanner-extra-after.jsonl.gz)
`axb` and reject `xb`. The materializer verifies both digests.

All 61 cases match [Roslyn](data/2026-12-18/vb-roslyn.jsonl.gz), including
nested inactive branches. All 198 programs parse in Roslyn and [preserve](data/2026-12-18/vb-replay.jsonl.gz)
192,621 concrete fragments and JavaScript meaning. This tests literal
false and zero conditions, without evaluating arbitrary compilation
constants. Of 47 sources, 43 now have conversions. Bash, Perl, Ruby and
Scala remain incomplete.

```sh
node experiments/issue-57-session/scanner-extra.mjs
bash experiments/issue-57-session/csharp-scanner-oracle.sh vb
bun test js/tests/grammar-catalog.test.js -t 'Visual Basic statements'
node experiments/issue-57-session/verify-scanner.mjs vb .cache/vb-replay/vb/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/vb-replay --steps=4000000
```

## Ruby operators and heredocs

At `ad907a69`, the unchanged generator data without scanner bindings
disagreed with [51 of 86 syntax cases](data/2026-12-18/ruby-scanner.jsonl.gz).
Keep delimiter pairs on a stack. The current pair governs escapes,
interpolation and nesting. Take heredoc bodies in declaration order on
the first line break. Letting them float as trivia caused a subtle
failure. The parser accepted a squiggly heredoc, but parsed the first
word as a statement and the interpolation as a comment. Check the
concrete spans as well as acceptance. Include single-quoted markers,
tab and space indentation, a pair of documents and reversed terminators.

Of 198 independent programs, the [first replay](data/2026-12-18/ruby-first.jsonl.gz)
rejected 87. In command arguments, a slash or percent followed by a
space could start a literal and consume the next division or remainder.
After excluding these openers, [nine programs](data/2026-12-18/ruby-operators.jsonl.gz)
still exceeded 256 nested rule calls. The call stack on page 11653
showed a new `if` inside the preceding body at offsets 43, 92, 141 and 190. Restrict command arguments and postfix modifiers to the current
line and exclude standalone `end` from statement starts. Leave `x.end`
and `ending` available. The same program now reaches depth 57.

[Ruby 4.0.10 Prism](data/2026-12-18/ruby-prism.jsonl.gz) agreed on all
86 cases and parsed all 198 programs. The [Links replay](data/2026-12-18/ruby-replay.jsonl.gz)
preserves 95,726 fragments and JavaScript meaning. The inputs do not
establish complete Ruby semantics or scope-dependent disambiguation
of shifts from command arguments. Of 47 sources, 44 have conversions.
Bash, Perl and Scala remain incomplete.

```sh
ruby experiments/issue-57-session/ruby-syntax.rb
node experiments/issue-57-session/trace-ruby.mjs 11653
bun test js/tests/grammar-catalog.test.js -t 'Ruby delimiters'
node experiments/issue-57-session/verify-scanner.mjs ruby .cache/ruby-replay/ruby/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/ruby-replay --steps=4000000
```

## Bash assignments and expansions

The [initial replay](data/2026-12-18/bash-first.jsonl.gz) rejected five
of 198 programs. Pages 469 and 1541 use a base prefix followed by an
unbraced expansion. Both the grammar and scanner in tree-sitter-bash
0.25.1 match the catalog by SHA-256. Its [WebAssembly parser](data/2026-12-18/bash-radix.log.gz)
reports an error for `x=$((10#$1))` but accepts `x=$((10#${n}))`.
This reproduces [upstream issue 351](https://github.com/tree-sitter/tree-sitter-bash/issues/351).
Allow simple expansions in the same position as braced ones.

Pages 9502 and 11653 exceeded the nesting limit and page 13787 exhausted
the step budget. A command could absorb the next line, including a sibling
condition or assignment. Keep command arguments on the current line,
require adjacent assignment values and reserve file descriptors before
redirects. Check [scanner results](data/2026-12-18/bash-scanner.jsonl.gz)
and concrete spans including the empty assignment before a newline.

[Bash syntax checks](data/2026-12-18/bash-syntax.jsonl.gz) agree on 88
cases and accept all 198 programs. Treat heredoc warnings as failures.
The [Links replay](data/2026-12-18/bash-replay.jsonl.gz) preserved 109,104
fragments and JavaScript meaning under the original step and depth limits.
This does not verify general shell expansion or execution. Of 47 sources,
45 have conversions. Perl and Scala remain open.

```sh
node experiments/issue-57-session/bash-syntax.mjs
node experiments/issue-57-session/bash-radix.mjs .cache/bash-oracle/package/tree-sitter-bash.wasm
bun test js/tests/grammar-catalog.test.js -t 'Bash assignments'
node experiments/issue-57-session/verify-scanner.mjs bash .cache/bash-replay/bash/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/bash-replay --steps=4000000
```

## Perl quote operators and attribute scanning

All four artifacts match the catalog at b5093852. In the
[first replay](data/2026-12-18/perl-first.jsonl.gz) even a one-line
comment followed by LF failed. The shared [Unicode property correction](README.md#december-18-native-grammar-whitespace)
fixed the line boundaries. The [next replay](data/2026-12-18/perl-whitespace.jsonl.gz)
still exceeded 200,000 memo cells on 36 programs.

Tracing the executor on page 560 showed that a semicolon after `use strict`
triggered attribute scanning. The recursive attribute rule returned 1,688
possible ends in a single call. Restrict attribute and format content to
positions following their openers. Check [the resulting trace](data/2026-12-18/perl-trace.log.gz)
and retain the page as a test under the same memory limit.

Distinguish a prototype from an attribute argument, a file glob from a
readline handle and a heredoc argument from a shift. Check nested delimiters,
interpolation, replacements, comments, data sections, keywords used as
variable names and the source order of queued heredocs. Editor recovery
markers cannot satisfy missing delimiters. [Perl 5.44.0](data/2026-12-18/perl-syntax.jsonl.gz)
agrees on all 74 [scanner cases](data/2026-12-18/perl-scanner.jsonl.gz)
and accepts all 198 reviewed programs. Use only reviewed inputs for
`perl -c`, since compile-time blocks can execute. The [Links replay](data/2026-12-18/perl-replay.jsonl.gz)
preserves 134,463 fragments and JavaScript meaning. This leaves general
context-sensitive Perl parsing and semantic lowering unverified. Of the
47 sources, 46 have conversions. Scala remains open.

```sh
node experiments/issue-57-session/perl-syntax.mjs
ROSETTA_VERBOSE=1 node experiments/issue-57-session/trace-perl.mjs 560 9691
bun test js/tests/grammar-catalog.test.js -t 'Perl heredocs'
node experiments/issue-57-session/verify-scanner.mjs perl .cache/perl-replay/perl/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/perl-replay --steps=4000000
```

## Scala strings and indentation

The four Scala artifacts match revision 5bcbc364. The first conversion
stopped at the end of `"hello"`. The external scanner returns the last text
segment with the closing delimiter. Supply that segment for plain, raw and
interpolated strings. Keep the two comment openers distinct from division.
Use explicit spacing inside directive comments because an extra cannot
consume another extra as ordinary whitespace.

Six of the [first 58 programs](data/2026-12-18/scala-first.jsonl.gz)
failed. Returning a nested conditional stopped at the end of its alternative
on page 469. The precedence of the return forced early reduction. Read the
whole expression instead. On page 13343 the same braced template reached
infix parsing with both an empty stack and an indentation of two. Each
reading explored twenty operator branches. Prefer the ordinary braced
reading only if it reaches the matching brace. The [trace](data/2026-12-18/scala-trace.log.gz)
and regression test use the original four million step limit.

All 72 [syntax cases](data/2026-12-18/scala-scanner.jsonl.gz) meet their
Links expectations. [Scala 3.3.4](data/2026-12-18/scala-syntax.jsonl.gz)
agrees on 71. It rejects the legacy symbol literal `'x` by default,
while the shared grammar accepts it through the quote production.
Record the two expectations separately. The compiler parsed all 198
reviewed programs. The [replay](data/2026-12-18/scala-replay.jsonl.gz)
preserved 192,466 fragments and their JavaScript meaning. This completes
the last individual conversion in the 47-source catalog. The scanner
tests do not establish equivalence for all Scala syntax or semantic
lowering across editions.

```sh
node experiments/issue-57-session/scala-syntax.mjs .cache/scala3-3.3.4/bin/scalac
ROSETTA_VERBOSE=1 node experiments/issue-57-session/trace-scala.mjs 13343
bun test js/tests/grammar-catalog.test.js -t 'Scala indentation'
node experiments/issue-57-session/verify-scanner.mjs scala .cache/scala-replay/scala/grammar.json
node --max-old-space-size=192 experiments/issue-57-session/replay-catalog.mjs .cache/scala-replay --steps=4000000
```

The [checks-only run](data/2026-12-18/ci-50205190451.log.gz) at 15a684a8
finished with 1,595 absent contracts at line 124504. Line 271 identifies
the inventory as the only failed dependency. The [Perl run](data/2026-12-18/ci-50210555909.log.gz)
at b4bb221c reports the same gap at lines 231 and 12969. No task was
credited for passing syntax tests alone.
