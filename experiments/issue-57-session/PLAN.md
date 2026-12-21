# Issue 57 continuation plan

Objective: implement and verify every issue 57 requirement in PR 58 on
`issue-57-e3577fb80f73`, with no reduction of the strict conformance gate.

## December 21 continuation

- [x] [Verify Pascal files, paths, arrays and Unicode scalar iteration](../../docs/case-studies/issue-57/december-21.md#pascal-paths-arrays-and-repeated-allocation). Both Ada and Pascal pass 494 of 511 partial tasks on JavaScript read-back.
- [x] [Verify Pascal growth, Cholesky and pivoted LU, C results and hosted Rust import ordering](../../docs/case-studies/issue-57/december-21.md#pascal-append-and-two-matrix-decompositions). Check the 29 stale Pascal integer searches.
- [x] [Verify Ada vector growth and Householder QR](../../docs/case-studies/issue-57/december-21.md#ada-vector-storage-and-householder-qr). Confirm the Pascal fixture repair and 1,146 inputs per priority profile in the hosted draft.
- [x] [Check SVD, Thiele interpolation, Ruby and PHP bindings and the file stream job](../../docs/case-studies/issue-57/december-21.md#singular-vectors-inverse-interpolation-and-cli-package-sources).
- [x] [Verify named scalar callbacks, fifth powers, decimal CORDIC and checked Java array fills](../../docs/case-studies/issue-57/december-21.md#scalar-callbacks-fifth-powers-and-checked-java-arrays). Check 518 round trips in C, C++, Java, Pascal and Ada. Page 1917 still fails for Pascal and Ada.
- [x] [Verify four random streams, BigInt counts, C result replacement and 522 round trips](../../docs/case-studies/issue-57/december-21.md#replacing-c-arrays-in-four-random-streams).
- [x] [Verify escaping immutable integer closures on Ada and Pascal and diagnose two native timeouts](../../docs/case-studies/issue-57/december-21.md#returning-a-composed-function-in-ada-and-pascal).
- [x] [Verify Bézier intersections, call order and the eight new callback reference programs](../../docs/case-studies/issue-57/december-21.md#four-bézier-intersections-and-call-evaluation-order).
- [x] [Verify four numerical tasks, copied Rust iterators and the eight parity entries](../../docs/case-studies/issue-57/december-21.md#apéry-and-meisselmertens-constants).
- [x] [Check D streams, files, arrays and delegate round trips](../../docs/case-studies/issue-57/december-21.md#d-standard-input-and-files) on all 528 partial cases in JavaScript and compile the affected programs with GDC.
- [x] [Verify floating point counters, callback inference, numerical integration and nested Go slice fills](../../docs/case-studies/issue-57/december-21.md#real-counters-and-callbacks). Reproduce the stale D assertion in both engines.
- [ ] Verify hosted Rust, both native runs, 631 missing contracts and 529 partial contracts.

- [x] [Verify Ada I/O, parameterless calls and Ada and Pascal base conversions](../../docs/case-studies/issue-57/december-21.md#ada-files-bare-calls-and-signed-radix-conversions) in focused tests and native probes.
- [ ] Verify hosted Rust, both native engines, draw ordering, array growth and function values on the remaining Ada cases.

- [x] [Verify three new tasks](../../docs/case-studies/issue-57/december-21.md#autograms-prime-pairs-and-lucky-numbers), both independent sieves and 1,144 inputs per priority language.
- [x] Recover Ada text arrays, controls, scalar sequences and arguments. Check GNAT memory reclamation, Ada and Pascal name preservation and all 511 Ada read-backs.
- [x] Reproduce the Scala launcher failure in the hosted job. Check both argument fixtures on Scala 3.3.4 and preserve Scala 2.9.
- [ ] Verify these changes on hosted Rust and both native matrices. Tackle the 84 outstanding Ada round trips and the 649 absent tasks.

- [x] [Compare five more tasks](../../docs/case-studies/issue-57/december-21.md) across the four priority languages and seven extra targets. Check all 400,000 Blum integers independently and reproduce the Rust overflow.
- [x] Reproduce the path and scope failures. Verify outer bindings and local filenames. Measure all twelve CI group sizes and test the complete partition.
- [x] Verify the Rust scope regression, ES5 output, task durations and two-engine execution on hosted runners.
- [x] Measure all 4,536 round trips on nine additional profiles. Compare the first failed stage and verify native stream boundaries on five profiles.
- [x] Correct the quoted expressions and multiline strings in Visual Basic and Swift. Recheck all affected pairs and compare native behavior.
- [x] Preserve case-distinct names and read generated callbacks in Swift and Visual Basic. Check read-back and native output separately.
- [x] Verify signed integer conversions through base 36 on eight profiles and execute boundary checks on Swift and Visual Basic.
- [ ] Verify case preservation in Ada and Pascal, native radix conversions on the other five installed CI targets and Rust equivalence on all eight.
- [x] [Verify argument handling and eleven path operations](../../docs/case-studies/issue-57/december-21.md#program-arguments-and-filesystem-operations). Compare 4,536 pairs, trace the .NET relative link failure and verify the bytes on five new native profiles.
- [ ] Verify linked file operations on Scala, Groovy and the Rust engine in CI. Find a period Swift 1 compiler.
- [x] [Verify JVM arguments and array ownership](../../docs/case-studies/issue-57/december-21.md#launcher-arguments-and-array-ownership). Check the shadowed Kotlin helper and the Groovy blank line. Recover 134 pairs and recheck all 4,536.
- [x] [Verify the remaining 20 radix and callback pairs](../../docs/case-studies/issue-57/december-21.md#radix-conversion-and-typed-callbacks) and compare all 4,536 pairs. Check C# and Kotlin natively.
- [ ] Verify the new radix, launcher, array and callback tests on hosted Rust and both native matrices.
- [x] [Compare every small raster and eleven leading powers](../../docs/case-studies/issue-57/december-21.md#thinning-typed-formatting-and-leading-powers). Reproduce the Go formatting failure and verify the imported single-argument conversion.
- [ ] Verify the formatting tests on hosted Rust and check all 1,139 inputs on hosted runners.
- [x] Compare Fibonacci matrix powers through 2^64 with independent high precision bounds and verify the four sources and seven additional native targets.
- [x] Reproduce the 49 file and directory failures in Python 2, verify text and path semantics on all four Python editions, and measure all 2,028 round trips again.
- [x] [Distinguish a consistent rename from an incorrect launcher argument](../../docs/case-studies/issue-57/december-21.md#fibonacci-powers-and-python-editions) and rerun the JavaScript test.
- [ ] Run the Python edition checks on hosted Rust and JavaScript. Keep the missing independent sources and tasks visible in the inventory.

## December 20 continuation

The [requirements and investigation](../../docs/case-studies/issue-57/december-20.md)
and [subsequent evidence](../../docs/case-studies/issue-57/december-20-arrays.md)
record each batch and the differences between input, execution and equivalence counts.

- [x] [Verify six direct translation cases](../../docs/case-studies/issue-57/december-20-words.md#array-lengths-subset-witnesses-and-independent-searches) and a 123-profile Collatz search. Check all seven self-contained numbers and three ten-term nonprime sequences independently.
- [x] Reproduce the Go length collision and stale Perl UTF-8 examples, then rerun the regression cases. Check 1,065 inputs per priority language.
- [x] Verify the hosted Rust build after the Perl golden update and recheck all six priority groups at 2eeadcae. Compare actual file changes and stream output.
- [x] Compare two complete number reversal games and early EOF. Check 1,066 inputs in each priority language.
- [x] Regenerate the parity inventory after correcting both Perl examples. Isolate byte I/O from pathlib and check import failure and recovery.
- [x] Verify file byte operations on hosted Python 2.7 at 2eeadcae.
- [x] Verify pancake distances, Rhonda numbers and primorial digit counts against independent computations. Recheck 1,069 inputs per priority language.
- [x] Preserve empty text annotations. [Reconstruct both complete annotation modules](../../docs/case-studies/issue-57/self-translation.md#numeric-annotations) and check 187 tests.
- [x] [Compare every day in three calendar intervals and all Easter years 400–2101](../../docs/case-studies/issue-57/december-20-words.md#calendar-conversions-and-c-decimal-formatting). Correct the July boundary. Check all four programs and 1,073 inputs per priority language.
- [x] Reproduce the C++ integer call mismatch. Check name, arity, return type and overloads in both readers and refresh parity.
- [x] Verify the Rust decimal regression on the hosted runner at ea507d36.
- [x] Verify the four new calendars on hosted priority runners at 91a06355.
- [x] [Check the millionth odd prime, five interactive and simulated games and named callbacks](../../docs/case-studies/issue-57/december-20-words.md#named-callbacks-sieves-and-games) and confirm 1,080 inputs per priority language.
- [x] Reproduce seven callback failures, test direct and nested calls, guard function captures and Java argument order. Refresh both module inventories.
- [x] Verify the Rust callback regression and the seven new fixtures on hosted runners at 91a06355.
- [x] [Check typed closures and procedures, ISIN, two games and pair ordering](../../docs/case-studies/issue-57/december-20-words.md#function-composition-checksums-and-interactive-ordering). Reproduce the standalone panic diagnostic. Compare 1,086 inputs per priority language.
- [x] [Extend callback readback to C++, Perl, PHP, Ruby and Java](../../docs/case-studies/issue-57/december-20-words.md#reading-closures-in-five-more-languages). Run 174 reader tests and 15 native probes with the JavaScript engine.
- [x] [Reproduce the Rust block and Java callback failures and the priority timeout](../../docs/case-studies/issue-57/december-20-words.md#distinguishing-blocks-callbacks-and-repeated-executions). Recheck the 57 local tests and all nine shard assignments.
- [ ] Verify both readers, the new priority tasks and the nine job durations in CI.
- [x] [Recover and render page 14374](../../docs/case-studies/issue-57/december-20-words.md#gaussian-primes-and-three-prime-searches). Verify all plotted points and both binary inputs. Test 51 observations for long primes, Ormiston pairs and Wilson orders. Verify 1,090 inputs per priority language.
- [ ] Verify hosted execution of the four new prime programs.
- [x] [Compare normal samples, decimal checksums, integer literals, radix conversions and signed arithmetic](../../docs/case-studies/issue-57/december-20-words.md#signed-arithmetic-integer-radices-and-decimal-checks). Compare 14,350 signed cases with BigInt. Verify 1,096 inputs in each priority language.
- [x] [Verify tape programs, P6 files and binary strings](../../docs/case-studies/issue-57/december-20-words.md#tape-programs-ppm-and-binary-strings). Reproduce unresolved growth in both readers and check 1,100 inputs per priority language.
- [x] Verify the Rust literal and radix checks in CI at 654e8781 (job 156408433015, lines 12037–12041).
- [x] [Check Rust vector copies and two station tasks](../../docs/case-studies/issue-57/december-20-words.md#vector-copies-and-station-measurements). Reproduce aliasing and missing Cargo registration. Verify all 71 suite paths. Replay all 5,471 records through four native sources and their translations with the JavaScript engine.
- [ ] Verify the Rust vector copy suite and station measurements on hosted runners.
- [x] [Verify SNUSP, HQ9+, UTF-8, radix operations, Wilson orders and growing arrays](../../docs/case-studies/issue-57/december-20-words.md#interpreters-utf-8-and-numeric-boundaries). Check 1,105 inputs in each priority language and 3,800 round trips.
- [x] [Fix C composition, check the timing of captured calls and restore lexical loop scope](../../docs/case-studies/issue-57/december-20-words.md#c-composition-word-search-and-bulls-and-cows). Check the full word search, Bulls and Cows and 1,108 inputs per priority language.
- [ ] Verify C composition and both loop readers on hosted runners.
- [x] [Verify file inclusion, address parsing, UTC arithmetic and JSON escapes](../../docs/case-studies/issue-57/december-20-files.md). Reproduce the import failure, check 45 tests and compare 1,113 inputs per language.
- [ ] Verify both import readers and the five new four-language cases on hosted runners.
- [x] [Compare cycle entry, checksum filters and UPC-A scans](../../docs/case-studies/issue-57/december-20-files.md#periods-decimal-checks-and-upc). Verify two 123-profile audits, 20 integer and 24 barcode comparisons. Confirm array growth and nested radix checks on hosted Rust.
- [x] [Compare mixed arrays, interactive text and decimal widths](../../docs/case-studies/issue-57/december-20-files.md#variable-widths-and-interactive-stories). Verify 1,119 priority inputs per language and rerun C and Java for the tape interpreter, station dates and PPM.
- [ ] Verify mixed C and Java array growth and the three new four-language programs with both hosted translators.
- [x] [Restore four C callback examples](../../docs/case-studies/issue-57/december-20-files.md#missing-c-examples-and-parity) and check 4,583 parity entries. Reproduce the PHP allocation failure and test the packed sieve, all seven new pages and 1,126 inputs per priority language.
- [ ] Verify the callback files, Wireworld, endpoints, GB example and prime counts with both hosted translators.
- [x] [Verify Legendre counts, Topswops, XML, arithmetic, compass headings and Brilliant numbers](../../docs/case-studies/issue-57/december-20-files.md#quotient-tables-expression-trees-and-sqlite-bounds). Check both SQLite instruction boundaries and 1,132 inputs per priority language.
- [ ] Verify the SQLite regression and six new tasks on hosted Rust.
- [ ] Address 504 partial and 656 absent task inputs. Keep the 123-profile gate and both binary checks active. Verify each input with both engines. Page 7215 remains blocked.

- [x] Reproduce the five argument failures in priority group 2 and the link
      regression. Record [targeted checks](../../docs/case-studies/issue-57/december-20-words.md).
- [x] Add three anagram problems and shortest word ladders. Verify 1,018 inputs per priority language in the inventory and exercise all four new pages against the full dictionary.
- [x] Reproduce the ES5 failures on pages 6102 and 6114 and the five missing argument examples. Check the regression cases locally.
- [x] Check the full word wheel and anadrome inputs. Reproduce the Java emitter state collision and isolate parser and emitter state by type.
- [x] Verify the Java golden outputs and mixed argument and closure regression on the hosted Rust build.
- [x] Test pages 9163, 10475, 11872 and 21269, including both dictionaries, historical Java output and a regression for self-addition. Check 1,024 inputs per priority language.
- [x] Verify the four menu and argument sources, C++ arithmetic interpolation and all 20 manually authored priority cases. Check 1,026 inputs in each of the four languages.
- [x] Replay 10,000 license events on page 1404 with four independent programs. Verify 1,027 inputs per priority language.
- [x] Reproduce the page 7581 formatting failure. Verify all 381 generated files under Bun and Node.
- [x] Verify the I/O module against the 16 actual rows in native Rust. Recheck all 469 modules.
- [x] Verify the actual Java 1.4 runtime and both Rust and JavaScript changes in CI.
- [x] Check the Rust and historical argument targets on the hosted runner at 3dafb9b8.

- [x] Recheck recovery, comments, CI timestamps, fixture roots and the two
      checkout tests. Archive the five initial failures and subsequent runs.
- [x] Expose progress by profile and direction even when the inventory fails.
      Distribute the additional checks across six shards. Keep the time budget.
- [x] Check the 1,004th priority input. Compare ordered output on all 25,104
      entries, with focused boundary cases and additional native targets.
- [x] Compare five more dictionary searches with all 25,104 entries. Check
      exact file edits, reverse display and suffix rules. These nine pages
      bring each of the four languages to 1,014 inputs at dd37716a.
- [x] Check the six shards in the hosted environment at 3dafb9b8. Inspect errors per engine
      and profile, reproduce each failure and add regressions to both implementations.
- [x] Verify four more file tasks, reproduce the append failure and check the Rust output natively. Recheck all 385 generated files and 1,031 inputs per priority language.
- [x] Check all six hosted priority groups at 65de3281. Diagnose the scalar timeout and verify the full dictionary partition.
- [x] Verify both dictionary jobs at 3dafb9b8, Rust append tests at 8af9db8c and Java 1.4 arithmetic on the hosted runner.
- [ ] Inspect all remaining translation jobs and record the logs.
- [x] Test append and seven filesystem tasks, including absolute paths under a disposable root. Check 1,039 inputs per priority language and all 25 I/O rows.
- [x] Check three sequence problems, 396 generated files and 1,042 inputs per priority language. Test all 38 public runtime names.
- [x] Check own keys in all frequency lookups. Reconstruct both complete frequency modules through identical Links.
- [x] Add nine sampling, binary and checksum tasks. Reproduce the Rust string method error and cover it in both engines. Check 405 generated cases and 1,051 inputs per priority language.
- [x] Verify directory operations against temporary trees and cover path resolution, links and Unicode names. Check 411 generated cases and 1,057 inputs per priority language.
- [ ] Verify the six new directory tasks in the Rust engine and expand all-profile coverage.
- [x] Count right triangles through 100 million and test the 1,058th priority input.
- [x] Reproduce the five filesystem group failures. Verify owned C results and file counts on seven cases. Split the stream checks after a 903-second package download.
- [ ] Verify Rust and legacy targets and both I/O groups on the updated branch.
- [ ] Extend the module audit beyond 33 of 471 units, preserving dependencies,
      exports and initialization order. Retest the whole source inventory.
- [ ] Confirm two-engine conformance for every profile, review all changes and
      check the review queue. Keep the PR in draft while acceptance is incomplete.

## December 18 continuation

- [x] Verify NASM macro names, section names and scaled operands against 22 cases and all 203 populated programs.
- [x] Verify all 203 SQL readings, query and shell boundaries, and 11 native SQLite probes.

- [x] Check issue, sub-issues, discussion, inline feedback and reviews.
      Retain R1–R8 and the December 16 requirements below. The
      [new request](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7825274938)
      adds one readable CLI bar and a CI summary showing delivered and missing tasks.
- [x] Compare all 14 recovery paths at 74b41e20 against f8b3240c.
      They match exactly. Keep the subsequent edits.
- [x] Fix formatting in the three files named by run 50037447869.
- [x] Test absent, stale, partial and populated contracts and publish the
      inventory details even when the gate fails.
- [x] Run R9 extraction on all 1,793 revisions, including the 19,003
      paired and 21,589 unpaired program blocks. Keep candidate evidence
      separate from the [contract inventory](../../docs/case-studies/issue-57/README.md).
- [x] Check ten further contracts through JavaScript in all textual
      profiles and both binary formats plus selected native probes.
      At e0cde064, 184 sets are populated and 1,609 are absent.
- [x] Verify six more contracts covering coins, arrays, combinations
      and divisor sums in JavaScript and six native textual profiles.
      The inventory has 190 populated sets and 1,603 absent.
- [x] Replay 192 Nim sources after repairing qualified commands. Check
      SQLite output and alternate branches with both published examples,
      and verify pages 11548 and 13667. The inventory has 1,601 gaps.
- [x] Translate a third pair including a verified re-export, execute both
      directions and audit all 457 files. 451 files remain blocked.
- [x] Check three positional contracts and replay all 195 fixtures through
      Kotlin. Compare PSI and 58 syntax cases and report upstream issue 336.
      Six grammar conversions and 1,598 fixture sets remain open.
- [x] Check pages 11740, 13512 and 18563 in JavaScript and six native
      textual profiles. Inventory reports 198 populated and 1,595 absent.
- [x] Compare 61 scanner cases against Swift and replay 198 programs.
      Correct the six terminal programs rejected by Swift. Verify seven
      native terminal probes. Five grammar conversions remain open.
- [x] Verify the stateful extras backport on Visual Basic directives,
      61 scanner cases and 198 programs. Four conversions remain open.
- [x] Compare Ruby syntax with Prism on 86 cases and 198 programs.
      Recheck sibling conditions at depth 57. Three conversions remain open.
- [x] Verify Bash syntax and spans on 88 cases and 198 programs.
      Reproduce tree-sitter-bash issue 351. Two conversions remain open.
- [x] Compare Perl syntax on 74 cases and 198 programs, trace attribute
      parsing and report meta-language issue 273. Scala remains open.
- [x] Verify Scala layout, comments and string boundaries with 72 cases,
      record the Scala 3 symbol-literal difference and replay 198 programs.
- [x] Reimport all 47 sources together. Replay pages 19 and 1122. Verify
      five puzzle contracts across all JavaScript profiles and six native
      probes. 203 sets are populated and 1,590 are absent.
- [ ] Automate remaining contracts and verify native behavior, recursive
      equivalence and both binary formats across every profile in both engines.
- [ ] Finish grammar conversion, substitutions, self-translation, licensing
      review, evidence collection, dependency checks and upstream reports.
- [ ] Check the branch diff, latest CI and review responses before readiness.

## December 16 working plan for PR 58

[Latest feedback](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7763469256)
adds the following requirements to R1–R8. Keep this checklist with the branch
and record evidence as work proceeds. The session has a 1.94 GiB shared limit.
Use sequential focused checks and hosted builds.

- [x] Read issue 57, 38 discussion entries, reviews, inline comments and
      sub-issues. There are no sub-issues, issue comments, reviews or inline
      comments. Keep the existing positive closing reference and draft status
      until all requirements pass.
- [x] R3/R7. Check the recovery delta against d9dc09da, preserve the current
      logs and diagnose each failed job from the matching SHA. Add regressions.
- [ ] R9. Automate bulk extraction and behavioral verification against the
      complete task inventory. Measure independent source, semantic and
      execution gaps by language and task. Do not count parsing as behavior.
- [ ] R10. Automate formal grammar conversions including PEG, ANTLR and
      Tree-sitter. Merge concrete syntax with provenance, preserve concrete
      details and verify translation between grammar and source in both
      directions. Require executable tests for every supported language.
- [ ] R11. Verify the project's own JavaScript to Rust and Rust to JavaScript
      through the shared meta language, including meaning and behavior.
- [ ] R12. Check meta-language and meta-ontology integration in both projects.
      Use the shared core where applicable and report reproduced upstream
      limitations with examples, workarounds and suggested changes.
- [x] Use up to two low-effort GPT Astra 6.3 agents for independent components
      as requested. Integrate their work into this same branch and session.
- [ ] R1–R8. Update the case study, parity and release data. Review the diff,
      run targeted checks, push only the prepared branch, verify the hosted
      matrix and review feedback, then check every criterion before readiness.

### December 16 grammar and licensing follow-up

[Review on grammar format and reuse](https://github.com/link-foundation/universal-translator/pull/58#issuecomment-7778637854)
adds the following checks to the same PR.

- [ ] R13. Inventory authorship and source licenses, preserve third-party
      notices, and use the repository Unlicense for original work. Verify
      the rights needed to distribute each conversion under the Unlicense.
- [x] R14. Use the same two-space indented meta language for grammar data
      in both engines. Check legacy input, exact round trips and execution
      after conversion of the pinned fixtures.
- [ ] R15. Apply explicit substitution rules to compose imported grammars.
      Check conflicts, source mappings, CST reconstruction and reverse
      conversion. Compare the default behavior in meta-language and report
      any reproducible gaps there.
- [x] Recover the Zig and GameMaker changes missing from the resumed tree.
      Test independent inputs, binary output and native execution. Recheck
      the latest runs and reviews after pushing each verified change.

- [x] R13. Verify 14 source attributions and ship 13 distinct MIT texts.
      Mark original grammar contributions Unlicense. Keep existing third-party
      terms where permission to remove them has not been established.
- [x] R14. Check 17 nested documents, the Rust Links formatter and the
      47-source conversion replay. Record the upstream loader failure in
      [meta-language 269](https://github.com/link-foundation/meta-language/issues/269).
- [x] R15. Exercise qualified substitutions through both workspace APIs,
      including mixed EBNF and BNF, rejected conflicts and source recovery.
      23 source conversions remain incomplete.
- [x] R10/R15. Compose WAT comments and strings and resolve ANTLR vocabulary.
      Replay 33 cases against ANTLR, with WABT for comments and strings.
      22 source conversions remain incomplete.
- [x] R1–R9. Include all 208 Rust test fixtures in the package. Verify 16
      more task contracts in JavaScript and eight native text profiles and
      both binaries. At b1186273 there are 104 populated contracts and
      1,689 missing tasks. Verify the remaining matrix before readiness.

- [x] R10/R15. Bind Rust, JavaScript and TypeScript scanners and verify
      keyword contexts, nested comments, raw delimiters and Links round trips.
      Reuse parser pairs across 330 inputs in three profiles. Of 47 sources,
      28 convert and 19 remain incomplete.
- [x] R1–R9. Add six independent search contracts and check the SQLite
      bounds and JVM threaded-loop regressions. At e18ef190 there are
      110 populated contracts and 1,683 missing. Regenerate the two stale
      ARM64 fixtures in 35ff4024 and run both native probes.
- [x] R10/R15. Compose Julia and D scanner overlays. Check 72 scanner cases,
      28 nested documents and 585 fixture programs across five profiles.
      The conversion inventory has 30 converted and 17 incomplete sources.
- [x] R1–R9. Exercise seven recurrence tasks in 123 profiles and both
      binaries with JavaScript and eight native text profiles. At fabde1f3
      there are 117 populated contracts and 1,676 missing.
- [x] R1–R10. Verify eight arithmetic contracts after correcting SQLite helper
      scope in both engines. At 8cbe9669 there are 125 populated contracts
      and 1,668 missing. Five grammar profiles pass 625 fixture checks.
- [x] R15. Report both D scanner issues with isolated reproducers and
      workarounds in [75](https://github.com/gdamore/tree-sitter-d/issues/75)
      and [76](https://github.com/gdamore/tree-sitter-d/issues/76).
- [x] R10/R15. Verify 79 Python scanner cases and 29 nested documents.
      Report Python [prefixes](https://github.com/tree-sitter/tree-sitter-python/issues/372)
      and [dedents](https://github.com/tree-sitter/tree-sitter-python/issues/373).
      Six profiles pass 750 fixture checks. Of 47 sources, 16 remain incomplete.
- [x] R1–R10. Exercise three prime digit searches in 123 profiles and both
      binary formats with JavaScript and eight native text profiles. At
      03469d0d there are 128 populated sets and 1,665 missing.
- [x] R10/R15. Verify R against 90 parse-only cases, replay all 128
      programs and report [the scanner limit](https://github.com/r-lib/tree-sitter-r/issues/212).
      Seven profiles pass 896 checks. Of 47 sources, 15 remain incomplete.
- [x] R1–R9. Reproduce excessive Russian inflection on 13722 and prune
      impossible template spans in both readers. All 155 JavaScript natural
      language tests pass. Verify the Rust regression in the hosted suite.
- [x] R11/R12. Check exported text functions through Links in both directions
      including source regeneration and execution. Four of 456 files pass.
      439 executable files and 13 declarations remain unverified.
- [x] R1–R10. Add four decimal and distinct-square searches, prove the
      stopping condition and check 924 programs through seven grammar
      profiles. At a81afb0c there are 132 populated sets and 1,661 missing.
      The full two-engine and native matrix remains mandatory.
- [x] R10/R15. Compare C# with 60 Roslyn cases. Of 47 sources, 14 remain incomplete.
- [x] R1–R9. Fix 143 reserved-name fixtures in 60 contracts. Verify the
      three compiler regressions and 1,056 programs across eight profiles.
- [ ] R1–R15. Verify the latest Rust and native jobs, continue the missing
      contracts, grammar conversions and self-translation checks. Keep the
      full hosted gate and the draft status until all requirements pass.

- [x] R9. Add 13787, 13854 including zero, 13952 and 14140. Check all
      profiles and both binaries with JavaScript, 32 grammar replays, eight
      native text profiles and the Visual Basic regression. The inventory
      still lacks 1,657 tasks. Verify the Bun runner and both remainder
      writers on the hosted matrix.
- [x] R10/R15. Check the pinned PHP scanner dependency, compose it with
      nested syntax, compare with the native PHP parser and replay fixtures.

- [x] R10/R15. Compose Jasmin and modern GML. Check the Fortran
      scanner on 79 samples and replay 156 programs. At 2d13b427 there
      are 37 converted grammars and 10 incomplete.
- [x] R1–R9. Exercise twelve sorting algorithms, check both control-flow
      regressions and replay 144 inputs. At 20cf37d5 the inventory has
      168 populated sets and 1,625 missing. See the [evidence](../../docs/case-studies/issue-57/december-16-late.md).
- [x] R10/R15. Compose MATLAB and ILAsm and check 102 and 109 samples.
      Replay 168 and 174 programs. Preserve both native comparisons and
      investigate disagreements. See [the analysis](../../docs/case-studies/issue-57/bulk-grammar-conversion.md#matlab).
- [x] R1–R9. Add six sorts, exercise all 18 on additional arrays and
      reproduce both ILAsm writer failures in the hosted logs. Check
      JavaScript against the assembler on the seven affected examples.
- [ ] R1–R9. Verify both CIL writers in hosted checks. Extend automation
      for the 1,619 missing contracts and preserve the full inventory gate.
- [ ] R10–R15. Complete the eight unbound grammars and verify semantics,
      provenance and translation in both directions across the codebase.

### December 16 verification record

See the [case study and archived evidence](../../docs/case-studies/issue-57/december-16.md)
for line numbers, reproduction and remaining requirements. The sections below
the inventory are a chronological record of earlier work.

- [x] Verify membership of 1,364 programming and 429 draft tasks. Check the
      downloaded SHA-1 for every revision. Scan 17,439 labeled examples.
- [x] Compare all 44 contracts through JavaScript across the 123 profiles
      and supplied binaries. The audit reports 107 failed round trips and 436
      missing independent textual fixtures. All supplied independent inputs
      passed the recovered JavaScript checks at `5ea05ded`.
- [x] Check 20 Swift 1 programs against their expected behavior through
      JavaScript. Keep the 1.x compiler requirement for native verification.
- [x] Generate nine independent integer searches for all 123 profiles and
      both binary formats. Test SQLite helper specialization and native
      execution in seven textual profiles and both binary formats.
- [x] Exercise CST replay, merged spans, project source inventory and pinned
      upstream arithmetic grammar. Record remaining lowering gaps.
- [x] Add fourteen prime and number theory tasks, complete Loops/Do-while,
      and recheck all 58 contracts through JavaScript. At `a63a100b`, 48
      sets have all fixture fields. There are 394 missing independent
      textual fixtures and 106 failing reference translations.
- [x] Add ten digit and factor searches and complete four partial fixture
      sets. Check all 68 contracts in JavaScript and probe native streams.
      At `1c5e6df1`, 80 round trips fail. Rechecking Repeat a string
      at `c4cb013a` removes one failure and one missing independent text.
      The combined reports leave 227 missing texts and 79 failed reads.
- [x] Complete Repeat a string, Sum of squares and Quarter square multiplication.
      At `3dffd5b2`, the audit finds 65 complete sets, 115 missing independent
      texts and 70 failed reference translations across the three partial sets.
      Check six machine targets with byte streams, both quarter-square binaries,
      and the project inventory of 439 files including 13 declarations. Two
      project modules currently round-trip. Record the native compiler and
      CI failures and rerun the affected checks.
- [x] Add eight library profiles, Python 2 scalar operations, ES5 input,
      Lean and Rocq host I/O. Run both independent line-input algorithms.
      Preserve integer comparison past 32 bits and isolate native runs
      while compiling the same bytes once. Verify the hosted Rust suite on
      `e23784f2` and keep monitoring all native groups.
- [x] Verify ten more divisibility searches. Fix nested SQLite calls,
      implicit branch locals and the JVM verifier failure on Coprimes.
      The 78-task audit at `bf398137` found 75 complete sets and 35 missing
      independent texts with 35 failed round trips on three partial sets.
- [x] Convert all six Lua long bracket tokens. Check 14 syntax samples
      against Lua 5.4 and regenerate all 47 grammars. At `9a3f6f4f` the
      catalog has 23 converted and 24 incomplete sources. The project
      audit now covers 443 files, with 428 unreadable source modules.
- [x] Add Dart string and comment rules and GNU assembly dialects. Replay
      3,576 programs on 88 pages. The catalog has 24 converted and 23
      incomplete grammars. Check ten additional prime searches in all
      profiles and both binaries with local native checks in ten profiles.
- [x] Add Fortran, Pascal, C, Objective-C and Ada line and byte bindings.
      Run native stream checks, compare both independent algorithms,
      verify the byte-copy programs and rerun the three-task audit.
      At `6d650a11` 20 independent texts and 20 round trips are missing.
- [x] Repair the portable Objective-C build and Python setup. Check R
      lines and Bash files and lines. At `ecad9d24` the three audits
      still lack 15 independent inputs and the same 15 round trips.
- [x] Add MATLAB, Zig, GML, SQL and Swift 1 I/O semantics and independent
      sources. At `90aac1b8`, all 88 contract sets contain the required
      fixtures. The JS audit passed on pages 16, 469 and 1541. Run native
      checks locally on Octave, Zig, OpenGML and SQLite and record the
      separate offline Rust SQL smoke test.
- [ ] R1, R6, R9. Supply 1,705 absent contracts and verify all native
      outcomes in both implementations. This requires
      genuine Swift 1 execution, the missing host capabilities and semantics.
- [ ] R5, R10–R12. Prove conversions with executable behavior, finish the
      unresolved reader and writer features in all project modules, and
      verify cross-engine parity on the final revision.

## Requirements inventory (issue body and all feedback read before assessment)

- R1. Support every programming and draft Rosetta Code task, in every supported
  language and edition, through both implementations and recursive ontology.
- R2. CI and releases must fail until the complete task matrix passes; retain
  all existing capabilities and leave this PR unmerged if acceptance is open.
- R3. Collect the issue, all comments/reviews, sub-issues, related data and logs
  in `docs/case-studies/issue-57`; reconstruct the timeline, root causes,
  candidate components, solution plan, and verification evidence.
- R4. Use targeted, default-off diagnostics when root causes lack evidence.
  Report reproducible upstream problems with suggestions and workarounds.
- R5. Bulk draft the complete solution before verification. Automate importing
  external grammars (including Tree-sitter/ANTLR where useful) to Links
  Notation / Meta Language, preserving enough information to transform,
  compose, parse and emit supported languages.
- R6. Apply corresponding code, data, types, docs, tests, release metadata and
  parity updates across JavaScript and Rust. Grammar acceptance must have
  semantic lowering and independently verified behavior before counting as
  task conformance.
- R7. Add small regression tests which fail before each bug fix; validate
  relevant changes locally within the 2.92 GiB container limit, with heavy
  verification delegated to existing hosted CI.
- R8. Preserve commit history, commit useful atomic work, merge main, push only
  the prepared branch, update PR title/body with positive `Fixes #57`, review
  the final diff, require clean status and all CI passing before readiness,
  then examine review-app findings for up to 15 minutes after pushes.

## Work and verification checklist

- [x] Confirm prepared branch and clean initial worktree; inspect contribution
      policy, existing case study, latest issue and all three PR feedback types.
- [x] Preserve latest feedback, sub-issues, timelines and failed current-SHA CI
      logs; identify actual failing dependencies and exclude stale status results.
- [x] Compare existing grammar import/composition/runtime and ontology APIs in
      both implementations, and recent related merged PRs / upstream components.
- [x] Draft automated bulk grammar import with pinned provenance and explicit
      loss / unsupported-feature reports, grammar composition, docs and tests.
- [ ] Reproduce and correct semantic gaps with corresponding tests and data
      updates; complete all task contracts and independent source coverage.
- [ ] Execute focused local regressions, parity and formatting checks; commit
      and push concrete implementation; examine hosted CI and new review findings.
- [ ] Run the complete native task matrix on the final commit, update the case
      study and PR with exact evidence, and mark ready only when acceptance passes.

## Initial observations

The existing branch already contains a complete task membership inventory,
three partial contracts, strict behavior checks and fixes from prior sessions.
This inventory is evidence of missing work, not a substitute for conformance.
The latest feedback asks for bulk grammar conversion. Existing code already
round-trips full Tree-sitter generator JSON for three languages and supports
multiple Meta Language interchange formats, transforms and merging. Extend
those paths rather than introduce a parallel parser framework.

## Current evidence

The [bulk conversion case study](../../docs/case-studies/issue-57/bulk-grammar-conversion.md)
maps each requirement to implementation and verification. The measured catalog
has 19 converted, 28 incomplete and zero failed sources, including six existing
native alternatives. Semantic lowering remains unverified for all 47. Thirty-six
focused grammar tests pass in Node and Bun. Shared scanner fixtures cover nine inputs
and preserve their original source. Rust formatting passes; the manual hosted
run on `35cdce1` passed 573 Rust tests, CLI parity and both native translation
jobs. The scanner regression passed the subsequent hosted run on `7d40e7f`.
The Unicode 16 simple-folding regression passes locally, and its complete
2,938-scalar table matches the Rust reference; the shared Rust fixture needs CI. Local
compilation was stopped near the shared memory limit. Three upstream defects have regression
tests and reports in Meta Language issues 260, 261 and 262. All 1,792 task contracts
remain incomplete. Preserve the failing gate and leave this PR draft.

Python text repetition also has a portable lowering in both engines. Six
behavioral regressions fail before the fix; all seven cases pass afterward in
Node and Bun, including the numeric control. The independent Python example
passes eight native pairs across JavaScript, Python, C and C++. The shared Rust
meaning regression requires hosted execution. See the
[semantic case study](../../docs/case-studies/issue-57/text-repetition.md).

CI on `31c1b0d` found three Bun and two corresponding Rust integration failures
in Meta snapshots and the independent example structure comparison. The
recovery restores the shared snapshots and uses separate checks for native
behavior and the independent program's own ontology. The focused result is
136 passing Bun tests and 53 passing Node tests. [Before and after logs](../../docs/case-studies/issue-57/data/2026-12-06-continuation)

The Perl and VB.NET inputs preserve both generated JSON documents. The pinned
ILAsm and Jasmin inputs preserve production rules, tokens, scanner sources and
references to embedded actions. The catalog reports 19 converted, 28 incomplete
and zero failed. All 47 sources still require semantic verification.
The catalog now pins a licensed GameMaker PEG.js source under `gml`. Its
133-rule draft passes five parse or reject checks and reconstructs source in the
JavaScript workspace. The shared case covers the same inputs in the hosted Rust
suite. The 82 embedded JavaScript code regions and the GameMaker runtime remain
open.
The `Repeat a string` contract adds runnable Python, Java, WebAssembly and JVM
inputs. The WebAssembly reader now accepts private integer globals.
The binary probes still need additional WebAssembly signatures and JVM methods. Both engines now read Java prefix and postfix updates in
expressions. The Java probe reaches the still-unmodeled `StringBuilder`
operations. The strict gate reports 1,787 missing contracts and five partial
contracts. [Fixture instructions](../../examples/rosetta/README.md#repeat-a-string-binary-fixtures)

The verifier now compares the two language listings including editions and
default markers. Regression coverage checks the original tabular CLI format,
the JSON listings, an edition missing from each engine and a default change.
Version-checked native adapters now cover four Python editions and Lua 5.1.
All five adapters pass two pinned tasks with the JavaScript engine. CI runs
the Hello world/Text probes for Python 3.12 and Lua 5.1 with both engines.
The ES5, PHP 5, C# 5 and Scala 2.9 adapters also pass both tasks with the
JavaScript engine. C# 5 additionally tests stdin, arguments and language-version
enforcement in the native compiler. The Java 1.4 adapter runs _Hello
world/Text_, _Empty program_ and _String length_ natively with both engines.
Its probe checks VM properties, class-file version, Java 5 syntax rejection,
I/O and supplementary Unicode. Swift 1 still needs native evidence, and
the full native matrix is incomplete.

The focused and complete CI checks use the same pinned runtime installer.
The installer provides the Python 2.7, 3.5 and 3.13 binaries and standard
libraries and edition-specific shared library dependencies. All three execute
both pinned Python probes. The installer checks OpenSSL hashing, SSL, curses,
readline, SQLite, ctypes and, on Python 3, the native decimal extension.
Native Bash, PHP, Java, C, C++, Go, Perl, R, Fortran, Swift and Kotlin also
pass a fixture with stdin, a single argument containing whitespace and
relative file input and output.
[Native IO experiment](native-runner-io.mjs)

The SQL runner observes native SQLite scripts. _Empty program_ passes in
the JavaScript engine with a comment-only SQL source. A separate native SQL
experiment checks query rows and fixture loading. The full SQL lowering and
task matrix remain unfinished. [SQLite observation experiment](native-sql.mjs)

Grouped probes pass in the JavaScript engine for sixteen additional
independently written base-language sources for each of _Empty program_ and
_Hello world/Text_. The new probes share the native and binary reference work
within each run. Both task contracts still lack complete target coverage.

The _File input/output_ contract verifies replacement of an existing output
file and creation of an empty file. The observer supplies the common-library
modules beside the source for JavaScript, TypeScript, Python, Ruby and Rust.
The textual paths pass ontology and native checks in the JavaScript engine.
Both bytecode fixtures pass native checks. Both JVM readers validate checked
exception declarations. Binary lifting still needs a WebAssembly host signature
and JVM reference-array allocation.
[File input/output experiment](verify-file-input-output.mjs)

The same file contract now has independent sources for Lua and Lua 5.1.
The experiment also exercises native Lua line input and line splitting with
the 5.3.6 and 5.1.5 interpreters. The JavaScript engine passes native execution
and ontology read-back for both editions, with hosted Rust coverage in the
same experiment. The contract still lacks 116 independent source variants.

Both readers now keep Unicode scalar values written as JavaScript or
TypeScript four-digit escapes, including paired surrogates. The native
Lua fixture checks the escaped accent and emoji, NUL before a digit and
the preserved backslash. Three newly supported Lua examples have shared
translation snapshots.

The LLVM reader accepts an independent entry function without a `printf`
declaration and lifts `puts` calls on private, immutable, NUL-terminated UTF-8
constants. The _Hello world/Text_ and _Empty program_ contracts exercise native
execution and ontology read-back. The separate `llvm-puts-unicode.ll` regression
checks the exact bytes at the first NUL and the printed newline.

The GNU assembly reader lifts the System V x86-64 calling sequence for `puts`
and rejects invalid UTF-8, unknown or writable data, and truncated function
metadata. The native regression checks the UTF-8 bytes before a NUL and the
newline, and both task contracts also include this target.

The WebAssembly text reader now lifts both independent task modules. It
resolves print imports by local name and reads initialized linear memory with
later data segments taking precedence. The UTF-8 regression covers an
overlapping segment and the embedded zero byte. Tests also reject invalid
data ranges, unsupported escapes and incomplete function declarations.

The pinned-source diagnostic checks strict translation and recursive read-back
of every bounded candidate in the historical extractor's known language
sections. Supply comma-separated page IDs or a shard such as `1/8`.
The initial 15-task sample found 27 language sections whose first equivalent
candidate came after an earlier candidate. Use the reports to prioritize
independent, runnable contracts and parser regressions.
[Diagnostic](rosetta-pinned-coverage.mjs)

All eight diagnostic shards completed. The archive covers the same 1,792 page
and revision pairs as the pinned catalog. Among 40,318 candidate blocks, 3,190
reached strict JavaScript translation and recursive read-back. The 603
task-and-language pairs where only a later block first passed help prioritize
which native programs to author and verify.
[Catalog report](../../docs/case-studies/issue-57/data/2026-12-06-continuation/pinned-source-catalog.jsonl.gz)

The Greatest common divisor contract verifies all nine cases through both
engines for 50 independent native programs, 71 controlled profiles and the two
binary inputs. The GameMaker regression exercises both remainder spellings and
grouping. The Rocq regression exercises a pure definition and a recursive
fixpoint with lazy branches. Swift 1 needs a runnable Xcode 6 toolchain.
[GameMaker and Rocq evidence](../../docs/case-studies/issue-57/data/2026-12-06-continuation/gcd-native-gml-rocq.log.gz)

Both engines read and write standalone SQLite integer output with safe
intermediate values, preserving expression trees. The native regression covers
signed remainder, grouping, zero and the highest safe integer. Both engines
lift and regenerate the independent recursive SQLite GCD query and compile the
JavaScript GCD contract to native SQLite. The recursive read-back checks the
generated transition program and detects a changed final selection. The
regression exercises lazy branches, unsafe arithmetic and nontermination.
[SQLite integer experiment](sqlite-integer-output.mjs) · [Recursive query experiment](sqlite-recursive-query.mjs)

The Loops/Foreach contract has native and recursive read-back observations
across 14 textual targets and both binary formats. A signed WebAssembly load
exposed missing widening support in both readers. The regression exercises
negative output, an empty stack and an incorrect `i64` operand.

Loops/While has verified fixtures for 71 controlled profiles, 50 formal target
IDs and two binary formats. The SQLite loop output and Swift 1 execution are
open. The conformance gate reports 1,792 incomplete contracts across 123 target
IDs, including 1,777 missing contracts.

The before-and-after Rocq regression checks whether the generated program
assigns the loop's returned scalar state. The updated independent Loops/While
example passes the native and recursive read-back probes in both engines.
See [bounded source reproduction](rocq-loop-result.v).

Native SQLite and both engines now agree on the positive Loops/While fixture,
a negative seed with repeated output and a seed producing no rows. The two
SQLite readers reject incorrect ordinal increments, a changed row selector,
ambiguous ordering, zero and real division, and unproven termination. The task
has verified fixtures for 122 textual targets. Only Swift 1 remains open for
this task. [Native regression](sqlite-while-output.mjs)

Loops/For has verified fixtures for 120 textual targets and both binary
formats. The controlled builder covers 71 profiles. Both Zig readers
recognize the independent nested range program while both writers still emit
counted while continuations. GML whole-line lowering, SQLite nested output,
and Swift 1 execution are open. [Fixture recipe](../../examples/rosetta/README.md#loopsfor)

GameMaker now has an independently authored Loops/For source. Its bounded
local buffer keeps output line endings and lifts back to nested loops in both
engines. This brings Loops/For to 121 verified textual targets.

The independent SQLite Loops/For query and both generated queries pass native
execution and recursive read-back. The focused cases cover empty outer ranges,
blank rows, quoted Unicode, duplicate rows and ordered output. Loops/For now
verifies 122 of 123 textual targets. The Swift 1 runtime remains unavailable.
Both engines also round-trip explicit Python signed literal ranges through
all seven machine dialects and verify their output natively. The writers
require local iteration bindings and the readers check both control slots.
[Machine range regression](machine-stepped-range.mjs)

Both WebAssembly binary readers now decode the writer's empty-stack
dispatchers and recover signed counting loops. The cross-engine probe
assembles each writer's text and checks native output and recursive read-back
into JavaScript, Python and TypeScript.
[Binary range regression](machine-stepped-range-binaries.mjs)

The JVM readers now accept version 46 Jasmin classes for straight-line long
output and pre-tested integer loops. They read long comparisons used by
branches. They accept known long values up to the portable integer limits,
reject arithmetic results that leave that range, and retain known long
locals with no writes inside a pre-tested loop. Private literal ranges with
either sign now match native outputs in both engines. Exact term bounds prove
addition in nested range bodies. The assembled example verifies native output
and recursive read-back from the class in all four writer-reader pairings.
The original Python's ontology still differs in names and temporary locals.
[Jasmin range probe](machine-stepped-jvm-binary.mjs)

Loops/For with a specified step has a partial contract. The two independent
binaries and seven textual targets pass native execution and recursive read-back
in both engines. The cases cross zero and reach an inclusive bound with strides
greater than one. [Fixture recipe](../../examples/rosetta/README.md#loopsfor-with-a-specified-step)

The inventory now has 1,776 missing contracts and 16 partial contracts.
Factorial and FizzBuzz verify all 71 controlled profiles in both engines.
Factorial has 82 textual targets and FizzBuzz has 94, each with both binary
formats. The dedicated arithmetic CI shard compares both engines.

Lua and Lua 5.1 now preserve signed literal integer strides in both
translators, bringing the stepped-loop contract to nine textual targets.
The native probe checks both signs, empty intervals and assignment to an
iteration variable. [Regression](lua-stepped-range.mjs)

The stepped-loop contract now verifies all 71 controlled profiles in both
engines, for 80 textual targets and both binary formats. Profiles without
their own stepped syntax use the local loop instruction and a quoted range
operation. The separate native Python experiment verifies 284 round trips
and checks evaluation order, empty intervals and a zero-step error.
The controlled loops CI job also runs the previously timed-out Loops/For
probe. [Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/controlled-stepped-range.log.gz)

Both engines pass the 100 doors contract with all 71 controlled fixtures and
both binary formats. The contract now has 84 textual targets. [Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/controlled-doors.log.gz)

The file I/O source and binary comparisons run in separate hosted jobs after
the combined job timed out in its supplemental binary cases. The focused
Python run verified byte-for-byte identical output for the combined invocation
and both phases. [Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/file-io-split.log.gz)

The stepped-loop contract now verifies 25 formal targets and 71 controlled
profiles, plus the two binary formats, in both engines. The candidate probe
records the remaining parser and writer gaps found during the expansion.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/stepped-formal-targets.log.gz)

An independent Fortran fixture now passes the stepped-loop contract, bringing
the total to 97 textual targets. The native regression checks signed steps,
empty ranges and the visible cursor after the loop.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fortran-stepped-do.log.gz)

An independent Julia fixture passes the stepped-loop contract in both engines,
bringing the total to 98 textual targets. The native regression compares
signed literal strides, empty ranges and a range near the safe-integer limit.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/julia-stepped-range.log.gz)

Kotlin now verifies the pinned stepped-loop task in both engines, bringing
the total to 99 textual targets. The native regression checks the positive
step magnitude of descending ranges, empty ranges and both Int endpoints.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/kotlin-stepped-range.log.gz)

Scala 3 and Scala 2.9 now verify the pinned stepped-loop task in both
engines, bringing the total to 101 textual targets. The native regression
covers both stride signs, empty ranges and Long expressions near the
safe-integer limit.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/scala-stepped-range.log.gz)

Swift now verifies the pinned stepped-loop task in both engines, bringing
the total to 102 textual targets. The native regression uses the qualified
standard-library stride and checks both signs, empty ranges and integer
controls near the portable limit. Swift 1 still needs native verification.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/swift-stepped-range.log.gz)

Ruby now verifies the pinned stepped-loop task in both engines, bringing
the total to 103 textual targets. The native regression uses both integer
step methods and covers inclusive, exclusive, signed and empty ranges.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/ruby-stepped-range.log.gz)

Rust now verifies both directions for literal integer ranges using `step_by`,
including `rev().step_by` and short ranges with i64 controls. The pinned task
verifies 104 of 123 textual targets and both native binaries.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/rust-stepped-range.log.gz)

MATLAB/Octave adds explicit signed colon strides for literal 32-bit integer
controls. Native Octave and Python agree on forward, descending and empty
ranges and endpoints at both integer limits. The pinned task verifies 105 of
123 textual targets and both binary formats. Dynamic controls and observable
loop variables after a MATLAB/Octave loop still need semantic evidence.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/matlab-stepped-range.log.gz)

R now verifies the pinned stepped-loop task in both engines, bringing the
contract to 106 of 123 textual targets and both binary formats. Native R and
Python agree on signed and empty ranges, including a three-term progression
across R's integer range. Dynamic sequences and the value of the iteration
variable after the loop still need semantic evidence.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/r-stepped-range.log.gz)

Assembly, LLVM IR, CIL and Jasmin progressions extend the pinned contract
to 112 of 123 textual targets and both binary formats. Both engines pass
recursive and native comparison. Both Jasmin readers now support loading the
integer to print directly from a local. Explicit stepped ontology ranges
still need machine lowering.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/machine-stepped-loop.log.gz)

Explicit scalar loops in Ada, GameMaker, Lean, Nim, Pascal, Perl, Rocq,
Visual Basic and Zig bring the stepped-loop contract to 121 of 123 textual
targets and both binaries. Both engines verified the independent sources in
their native runtimes. SQLite and Swift 1 remain.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/conventional-stepped-loops.log.gz)

Consecutive closed SQLite recurrences bring the pinned stepped-loop contract
to 122 textual targets and both binary formats. Both engines verify
query-local state, script order and native output. Swift 1 still needs native
verification.
[Evidence](../../docs/case-studies/issue-57/data/2026-12-07-continuation/sqlite-sequence.log.gz)

The pinned 100 doors contract runs 122 of 123 textual targets and both
binaries with JavaScript and Rust. Its additional targets have independent
sources and full round-trip evidence in the native loop shard. SQLite executes
the indexed array updates and recovers the simulation from the query. Swift 1
needs native execution.
The complete catalog gate still has 1,792 incomplete tasks.
[Formal targets](../../docs/case-studies/issue-57/data/2026-12-07-continuation/100-doors-formal-targets.log.gz) ·
[ECMAScript 5](../../docs/case-studies/issue-57/data/2026-12-07-continuation/es5-filled-arrays.log.gz) ·
[Machine and managed targets](../../docs/case-studies/issue-57/data/2026-12-07-continuation/100-doors-machine-targets.log.gz) ·
[SQLite](../../docs/case-studies/issue-57/data/2026-12-07-continuation/sqlite-indexed-array.log.gz)

The native _Factorial_ probe verifies 33 more independently authored or
edition-compatible sources in both directions and both engines. It now covers
115 textual identifiers and both binary formats. The independent SQLite query
passes its native and source-reader checks, and lowering the recursive reference
to SQL has a separate regression.
[Candidate builder](factorial-candidates/build.py)

The SQL recurrence plan now lowers the recursive product and a separate sum
with a nondefault base. Both engines pass the native sum regression and the
pinned SQLite Factorial probe. This brings Factorial to 116 targets and both
binaries. The six remaining machine targets pass generated native probes and
need their independent checks. [SQLite logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/sqlite-recursive-fold.log.gz)

Factorial now verifies 122 of 123 textual targets and both binaries. The
independently authored machine loops pass native comparison and recursive
read-back in both engines, along with generated machine code. Swift 1 still
needs a native toolchain. [Machine logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/factorial-machine-targets.log.gz)

FizzBuzz now verifies 116 of 123 textual targets and both binaries. Both
translators lower its counting loop to an ordered SQLite conditional query and
recover equivalent branch semantics on read-back. The six remaining machine
and managed targets need independent source checks. Swift 1 needs a native
toolchain. [Fixture recipe](../../examples/rosetta/README.md#fizzbuzz)

FizzBuzz now verifies 122 of 123 textual targets and both binaries. All six
independent machine sources pass native and recursive checks with JavaScript
and Rust. AArch64, NASM and GNU assembly readers support named strings in
read-only storage. Both AArch64 readers reject inconsistent relocations.
Swift 1 still needs native execution.
[Machine logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fizzbuzz-machine-targets.log.gz)

Fibonacci sequence verifies the JavaScript reference, 18 independent native
source targets, all 71 controlled profiles and both binary formats. The contract
checks seven terms through index 40. Both JVM readers reject the original
variable `long` addition probe. The checked Java fixture uses 32-bit integers
within the pinned range. [Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fibonacci.log.gz)

Both engines verify another 25 independent Fibonacci sources that advance two
terms per loop. This raises coverage to 115 textual IDs and both binaries.
Six machine and managed targets pass the generated stages and need independent
source checks. SQLite rejects the counted function and Swift 1 needs a native
toolchain. [Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fibonacci-two-step.log.gz)

Both engines now lower the closed Fibonacci counting loop to ordered SQLite
rows with bounded, scoped integer state. The independent SQLite countdown and
the generated query pass native execution and recursive read-back. The Rust
SQL suite passed in the focused build after the full Cargo build exhausted its
memory budget. [Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fibonacci-sqlite-counted.log.gz)

Six independent machine Fibonacci fixtures and both engines' generated
programs passed native execution and recursive read-back. The fixture
verification checks that the machine and SQLite source files match the pinned
contract. Fibonacci verifies 122 of 123 textual IDs and both binaries.
Swift 1 still needs native execution.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/fibonacci-machine-targets.log.gz)

Integer comparison verifies independently authored Python, TypeScript and Ruby
sources and both engines' generated programs. Six cases exercise actual
standard input, including explicit signs and adjacent safe integers. Both
engines emit a numeric Rust vector for the text digit table. The other targets
and both binary formats remain open. The inventory reports 1,774 missing and 18
partial contracts. [Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/integer-comparison.log.gz)

The pinned integer comparison reference uses scalar operations for the ASCII
digit table. Both engines verify the fourth independent source in Rust through
its direct common-library import. Generated programs also execute and read back
in all seven machine dialects. Independent machine sources and both binary
formats remain open, as does the general Rust text-array case.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/integer-comparison-scalars.log.gz)

Both engines verify Unicode scalar indexing and ordering in all seven machine
dialects. Both WebAssembly binary readers lift the host operations in `main`
and reject an integer where the scalar indexing import expects a text handle.
The binary dispatcher used by the generated palindrome function now supports
typed numeric returns. A counted loop with early and final returns passes
native execution and recursive verification with both writers and both binary
readers. Palindrome still needs text handle types for binary function
parameters. [Dispatcher logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/wasm-dispatch-returns.log.gz)
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/machine-text-scalars.log.gz)

The generated palindrome now passes native WebAssembly execution and recursive
read-back in all four writer–reader pairings. Both readers validate private
text signatures and reject paths that can read a text local before its first
write. [Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/wasm-text-signatures.log.gz)

The generated WebAssembly integer comparison passes all six stdin cases and
recursive read-back across both writers and readers. A forward jump that
skips an instruction is rejected. Independent binary sources remain open.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/integer-comparison-wasm.log.gz)

The independent WebAssembly integer comparison verifies text handle equality
and inequality inside structured control and checks all six stdin cases with
both readers. Mixed text and numeric operands and ordered handle comparisons
are rejected. The pinned contract still needs a JVM class.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/integer-comparison-independent-wasm.log.gz)

Palindrome detection checks eight stdin cases for exact Unicode scalar
comparison. A native Ruby method returned its final expression, which both
engines originally lowered to a discarded expression. Both readers now
preserve that return value. The pinned contract verifies independent Python,
Ruby and WebAssembly sources and its reproducible WebAssembly binary in both
engines. JVM class inputs and the optional inexact comparison are open. The
inventory reports 1,773 missing and 19 partial contracts.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/palindrome.log.gz)

Both JVM class readers now identify two-slot text handles, lift scalar
operations and read and write standard streams through MachineHostIO. The
standalone class passes four input/output cases on the JVM and in both lifted
programs. Two altered classes prove that numeric and text slots stay distinct.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/jvm-text-host.log.gz)

Hosted CI found stale machine goldens and a Ruby round-trip regression.
The regenerated goldens match their declared capabilities. Both Ruby writers
preserve discarded tail expressions, while the readers still lift independent
implicit returns, including expressions followed by comments. The focused Bun
suite passed all 269 tests.
[CI and local logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/47973780356-checks.log.gz)

Both readers now lift signed integer conversions from JVM class files when
the value is preserved. The independent JVM palindrome class passes all eight
native inputs and round trips through both engines. An altered class verifies
rejection when narrowing would wrap. Both binary forms are now pinned for
the exact comparison. Missing textual targets and inexact comparison still
need verification.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/jvm-palindrome.log.gz)

Both Jasmin text readers accept short long constants. The independent palindrome
source passes all eight native and recursive cases, and both JVM binary readers
pass the independent integer comparison with six pinned cases and two
additional negative-order cases. Other textual profiles remain open.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/jasmin-palindrome.log.gz)

The pinned Loops/Do-while contract tests the initially false condition in the
Rosetta Code statement. The two source readers exercise first-entry ordering,
private flag names and nested loops. Both binary readers verify the standalone
WebAssembly and JVM loop. An explicit integer comparison preserves the guard
in emitted WebAssembly text. The inventory reports 1,772 missing and 20 partial
contracts.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/do-while.log.gz)

The hosted Ruby string-length check treated a trailing `puts` as a value return.
Both engines now recover `puts` and `print` as output effects when Ruby would
return nil. The existing native and recursive string-length check and the focused
Ruby return regression pass in both engines.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/ruby-tail-output.log.gz)

The hosted controlled-language job reached Vietnam's GCD profile and ran out of
its 660-second budget. The string-length checks completed for all 71 profiles.
The workflow now runs the same length and GCD comparisons in separate jobs with
the existing deadline for each job.
[Hosted log](../../docs/case-studies/issue-57/data/2026-12-07-continuation/147178324522.log.gz)

The pinned Sum digits of an integer contract passes seven textual targets
and both binary formats in both engines for seven inputs. Ruby's native `div`
method required a floor-division ontology binding. Both WebAssembly readers
accepted the independently written loop with an entry test and a trailing
conditional branch. The baseline block exit remains a reader regression to
address. The inventory reports 1,771 missing and 21 partial contracts.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/sum-digits.log.gz)

The hosted machine dialect suite found a regression in the diagnostic for a
corrupt JVM conditional branch. Both readers now require a header stack map
when identifying a modern post-tested loop. The malformed branch again fails
with the out-of-region diagnostic. All 71 focused Rust machine dialect tests pass.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/jvm-backedge-frame.log.gz)

The original sum-of-digits WebAssembly now passes in both engines, in text
and binary form. The readers support a conditional exit to the surrounding
block when the loop ends in an unconditional backedge and the block ends
immediately after the loop. The regression checks named and numeric labels,
reassembles the pinned module byte for byte, and checks rejection when the
exit would skip an operation beyond the loop body.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/wasm-pretested-loop.log.gz)

The pinned Loops/Continue contract covers nine textual targets in both
engines. Both readers bind plain break and continue to the enclosing loop.
Ruby uses `next` for continue. The focused regression checks nested loops,
transfers outside a loop, and the requirement to execute a non-counting
for loop's update before restarting. The inventory reports 1,770 missing
and 22 partial contracts and still requires the binary fixtures for this task.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control.log.gz)

The Loops/Continue contract now verifies both binary formats. The JVM
compiler branches to the counter update and both readers recover the
equivalent conditional. The original independent WebAssembly binary
branches directly from the print arm to the header. Both WebAssembly
readers now recover this branch as continue through intervening if
frames. The regression exercises named and nested numeric branches and a
while loop whose continue deliberately skips the update. Native lowering
of continue for the machine dialects remains open.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/wasm-loop-continue.log.gz)

Both engines now lower loop transfers to the nearest machine loop. Counted
continues execute the update, while continues recheck the condition, and
machine read-back preserves the difference. Native comparisons cover all seven
machine dialects for a unit range, a stepped range, and a while that can skip
its tail update. Pinned Loops/Continue now covers ten textual profiles with the
original independent WAT as well as both binary formats.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-machine.log.gz)

The pinned Loops/Continue contract now verifies thirteen textual profiles
after adding Go, Kotlin, and Swift. The Go switch regression exercises a
continue to the enclosing loop, a break from an inner loop, and rejection
of a break targeting the switch. Both binary fixtures still pass.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-structured.log.gz)

Two optional Links productions now preserve both loop transfers throughout the
71 controlled profiles. The test exercises scope errors and nested transfers
in English, ASD-STE100, and Arabic. The full controlled shard verifies sources
and generated programs with both engines. The Loops/Continue contract covers
84 of 123 textual targets and both binary formats.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-controlled.log.gz)

Both implementations now read and write `continue` in Groovy, Julia, and
PHP and `next` in R. The pinned source checks cover those dialects and eight
edition targets. PHP rejects a numeric loop level until the ontology can
represent its target. The task now verifies 96 textual targets and both
binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-editions.log.gz)

D's pinned range preserves the exclusive upper bound and the separation
between a mutable per-iteration value and the private cursor. The Nim reader
recognizes the pinned qualified write command. Both engines pass those
sources and new Dart and Objective-C fixtures. Loops/Continue now verifies
100 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-four-dialects.log.gz)

The remaining six machine text profiles now have independent Loops/Continue
sources. The native and recursive checks pass in both engines, bringing the
task to 106 of 123 textual targets and both binary formats.
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-machine-sources.log.gz)

The hosted Bun job found stale matrix group assertions and dropped origins
in counted machine loops. Both readers now map range setup and advance
instructions to the loop header. The matrix budget tests include the two new
loop-control groups. Twenty-four JavaScript and eight Rust tests passed.
[Focused logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-source-mapping.log.gz)

The pinned Fortran and Pascal programs now pass native and recursive checks
in both implementations. The regression exercises the advance on a stepped
Fortran `cycle`, a separate restart in an inner loop, and local Pascal
procedures that share an intrinsic spelling. Loops/Continue now verifies
108 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-fortran-pascal.log.gz)

Hosted Rust caught a dependency from the natural readers to the formal
loop validator. Moving lexical validation to the shared ontology restores
the required dependency direction and preserves nested transfer checks.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-source-layout.log.gz)

The pinned Bash program and independent Perl and MATLAB or Octave programs
pass generated and independent native observations and recursive read-back
in both engines. The focused probe checks nearest-loop transfers and a Bash
function with the same name as a builtin. Loops/Continue now verifies 111
of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-script-dialects.log.gz)

The hosted Bun stall reproduced in the machine lifting test for nested
conditions and loops. Both lifters now preserve the compound guard and
enforce forward progress when reading a block. The focused Bun coverage and
Rust lifting tests pass across all seven machine targets. The pinned Bash
fixture also passes ShellCheck and the native matrix with its interpreter
declared.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-compound-machine-guard.log.gz)

Both engines pass the bounded Zig `while` update regression and the native
and recursive probes for the independent Zig integer range. The shared
update traversal also passes the existing Fortran and Pascal probes.
Loops/Continue covers 112 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-zig.log.gz)

The nested Visual Basic regression now reads and writes qualified transfers
in both engines. The independent `Continue For` example passes native and
recursive verification in both directions. Loops/Continue covers 113 of 123
textual targets and both binary formats. Qualifiers selecting an outer loop
or an unsupported `Do` loop remain outside the modeled subset.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-vb.log.gz)

Lua and Scala now lower conditional restarts to their pinned branch
structure under a scope-preservation check. The regression exercises nested
loops, multiple restarts, fallthrough at the end of the body and recursive
inequivalence with a loop exit. Both engines verified current Lua, Lua 5.1,
Scala 3 and Scala 2.9 with independent native sources. Loops/Continue covers
117 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/conditional-loop-restart.log.gz)

Ada now lowers bounded conditional restarts and reads unconditional exits
and `exit when` as transfers to the nearest loop. Lean reads and writes
both transfers in native `do` blocks. The unit-range and while-loop
regressions and both independent native sources pass recursive verification
in both engines. Loops/Continue covers 119 of 123 textual targets and two
binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loop-control-ada-lean.log.gz)

The GameMaker task and a second bounded output loop now pass natively and
recursively with both engines. The probes check the terminal flush, buffer
isolation, generated name collisions and native restart and exit. The
pinned OpenGML lexer rejects template strings, so the generated loop uses
explicit native string conversion. Loops/Continue covers 120 of 123 textual
targets and two binary formats. SQLite, Rocq and Swift 1 remain open for
this task. [OpenGML issue](https://github.com/maiple/opengml/issues/19)

Rocq now uses the shared conditional restart lowering. The independent
`for_range` fixture and nested restart pass in both engines, along with the
earlier stepped-range fixture. Loops/Continue covers 121 of 123 textual
targets and two binary formats. SQLite and Swift 1 remain open for this task.

Both engines verify SQLite's ordered grouping of complete counter lines and
reject alternate partitions, mismatched flush tests, incomplete output and
ranges that exceed the result budget. Loops/Continue covers 122 of 123 textual
targets and both binary formats. Swift 1 remains open for native execution.

Loops/Break now represents each bounded pseudorandom call in the recursive
ontology. Both engines preserve the draw and exit order in JavaScript,
TypeScript, Python and their supported editions, for eight textual
targets. Controlled profiles, other formal targets and both binaries
remain open for Loops/Break.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-random.log.gz)

All 71 controlled profiles pass both generated and independent read-back and
draw replay in both engines. Loops/Break covers 79 of 123 textual targets.
[Verification log](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-controlled.log.gz)

Both engines pass the two draw tapes with native Ruby, Lua 5.1 and Lua
5.3 and preserve unrelated calls when the random binding or range differs.
Loops/Break covers 82 of 123 textual targets.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-lua-ruby.log.gz)

The Loops/Break WAT and WebAssembly fixtures exercise the typed random
host import. Both engines preserve draw order in the emitted and independent
WebAssembly and translate the assembled modules back to JavaScript. The
task covers 83 of 123 textual targets and one of two binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-wasm.log.gz)

Jasmin and JVM classes now preserve a conditional loop exit through both
engines. The independent program and classes generated by both engines pass
native draw replay and recursive read-back. Loops/Break covers 84 of 123
textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-jvm.log.gz)

The native random ABI adds NASM, GNU x86-64, GNU AArch64 and LLVM IR.
Both engines pass independent and generated native executions with draw
replay, plus recursive read-back. The LLVM readers verify that each draw
stays in execution order before reconstructing it. Loops/Break covers 88
of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-native-machine.log.gz)

The CIL fixture uses a typed .NET host method. Both engines pass the
native replay and recursive read-back. The native driver rejects extra
or missing draws even when the program omits the host entirely.
Loops/Break covers 89 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-cil.log.gz)

Both engines pass native draws and recursive read-back for C, C++ and
Objective-C. The regression checks native defaults, tape validation in the
stock and ObjPak compilers, and reader rejection of a modified helper.
Loops/Break covers 92 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-c-family.log.gz)

Both PHP editions now pass native replay and recursive read-back with
both engines. A shutdown check detects unused draws even after an
explicit program exit.
Loops/Break covers 94 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-php.log.gz)

Both Java editions pass independent and generated execution with both
engines, plus recursive read-back. The replay verifier checks draw records
after exit because Kaffe 1.1.8 skips shutdown hooks when `main` returns.
Loops/Break covers 96 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-java.log.gz)

C#, C# 5 and Visual Basic pass native replay and recursive read-back in
both engines. A .NET startup hook supplies the replay source and checks
exact tape consumption, including on explicit exit without a draw. The
CIL verifier reuses the draw implementation. Loops/Break covers 99 of
123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-dotnet.log.gz)

Go passes independent and generated execution with both engines, plus
recursive read-back. The native verifier checks the draw tape after the
program exits. Loops/Break covers 100 of 123 textual targets and both
binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-go.log.gz)

Both engines pass Perl and R native replay and recursive read-back.
Perl now recovers boolean guard literals without changing numeric print
values. Both replay drivers check tape consumption after explicit exit.
Loops/Break covers 102 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-perl-r.log.gz)

Both engines pass Kotlin independent and generated replay and recursive
read-back. Kotlin shares the Java tape driver, including exact accounting
after explicit exit. Loops/Break covers 103 of 123 textual targets and both
binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-kotlin.log.gz)

The checks-only run on `17deee46` completed 22 jobs successfully.
Its combined loop-control comparison passed the post-test and loop-transfer
probes, then timed out in the pinned Loops/Continue matrix at log line 2178.
`rosetta-loop-continue` gives the same matrix its own 660-second budget and
per-target logs. A workflow regression checks that both phases still run.

Groovy already recognized a loop exit but both writers rejected its bounded
draw. Both engines now pass independent and generated Groovy replay and
recursive read-back. The Groovy launcher passes the original arguments to
the Java replay driver and the regression checks exact tape accounting.
Loops/Break covers 104 of 123 textual targets and both binary formats.

Both engines now write and read nearest-loop exits for Scala 3 and Scala 2.9.
The focused regression runs nested and counting loops in both compilers and
checks recursive read-back, binding collisions, cross-loop transfers, and
protected statements. This verifies Scala loop transfers independently of
the Loops/Break random-draw contract.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/scala-loop-exits.log.gz)

The Go native replay probe now rejects recovered invalid draws. The
regression first passed silently when the Go program recovered a wrong-bound
panic and then consumed the whole tape. The corrected driver also records
exhausted calls and serializes updates to the tape.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-go-recovered.log.gz)

Scala 3 and Scala 2.9 pass both native Loops/Break tapes and recursive
read-back in both engines. Scala's singleton object uses the JVM replay
driver shared with the Java, Kotlin and Groovy fixtures.
Loops/Break covers 106 of 123 textual targets and both binary formats.
[Native regression logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-scala.log.gz)

Java, Kotlin, Groovy and Scala source replay now share a dedicated
`rosetta-loop-break-jvm` comparison phase. The existing Loops/Break phase
runs the remaining language and binary fixtures under its existing budget.

Julia now passes both Loops/Break tapes and recursive read-back in both
engines. The Julia loader preserves the program path and arguments while
substituting the verified random binding. The native probe also checks
caught draw errors and default bounds. Loops/Break covers 107 of 123 textual
targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-julia.log.gz)

Dart now uses `Random.nextInt` and passes both Loops/Break tapes and recursive
read-back in both engines. The replay launcher checks caught draw errors,
asynchronous entry with original arguments, and the original script path.
Loops/Break covers 108 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-dart.log.gz)

Modern Swift passes both native tapes and recursive read-back in both
engines. The probe verifies default bounds, original arguments, and exact
tape consumption. Swift 1 still requires a native toolchain and a pre-4.2
random implementation. Loops/Break covers 109 of 123 textual targets and
both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-swift.log.gz)

An early `_Exit(0)` reproduced unused tape acceptance in the native C
replay driver. The launcher now verifies a draw log after process exit.
The focused checks pass in C, C++, Objective-C including ObjPak, NASM, GNU
assembly on x86-64 and AArch64, and LLVM IR.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-native-early.log.gz)

Nim and D pass native execution with both tapes and recursive read-back in
both engines. They reuse the compiled tape driver under a build flag. The
regression exercises endpoint bounds, early exit and modified helpers.
Loops/Break covers 111 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-nim-d.log.gz)

Bash passes both native tapes and recursive read-back in both engines.
The probe checks progress from subshells, early exit, bounds, original
arguments and eager evaluation of arithmetic short-circuit operands.
Loops/Break covers 112 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-bash.log.gz)

Rust independently executes both tapes and passes recursive read-back in
both engines. The stock generator and exact post-exit consumption checks
pass. Loops/Break covers 113 of 123 textual targets and both binary formats.

Fortran independently executes both tapes and passes recursive read-back in
both engines. A native conjunction still consumed its draw with GNU Fortran
when JavaScript would skip it. Both engines now reject embedded draws for
Fortran. Loops/Break covers 114 of 123 textual targets and both binaries.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-fortran.log.gz)

Free Pascal passes the independent and generated replays and recursive
read-back in both engines. The regression reproduces skipped C constructors
and eager Boolean evaluation under `{$B+}`. Loops/Break covers 115 of 123
textual targets and both binaries.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-pascal.log.gz)

Ada passes recursive read-back and both native tapes with both translators.
GNAT demonstrates distinct draw counts for eager and short-circuit
conjunctions, and evaluates the output-width argument. Both translators
reject draws in those positions. Loops/Break covers 116 of 123 textual
targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-ada.log.gz)

Zig passes recursive read-back and both native tapes with both translators.
The native probe checks the stock generator's bounds and exact draw counts
across short-circuit evaluation. Loops/Break covers 117 of 123 textual
targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-zig.log.gz)

The MATLAB-dialect task passes both native tapes in Octave and recursive
read-back in both translators. The probe checks the default generator,
short-circuit draws, and caught errors and early exit. Loops/Break covers
118 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-matlab.log.gz)

Lean passes both native tapes and recursive read-back in both translators.
The probe checks effectful loop conditions, both short-circuit outcomes and
exact tape consumption. Loops/Break covers 119 of 123 textual targets and
both binaries.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-lean.log.gz)

The pinned OpenGML headless runner passes both Loops/Break tapes and both
translators recover the verified helper. The native probe checks the largest
bound, rejected draws, and draw order in loop and short-circuit conditions.
Loops/Break covers 120 of 123 textual targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-gml.log.gz)

Rocq passes native replay and recursive read-back in both translators.
The regression checks ordered draws, short-circuit evaluation, state at
break and returns from nested loops. Loops/Break covers 121 of 123 textual
targets and both binary formats.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-rocq.log.gz)

Both translators pass the independent and generated SQLite queries on both
Loops/Break tapes. The SQLite extension validates literal bounds and draw
consumption. The regression checks altered phase, draw limits, exit predicate
and output ordering. Loops/Break covers 122 of 123 textual targets and both
binary formats. Swift 1 still requires a native runtime.
[Before and after logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/loops-break-sql.log.gz)

The hosted Rust suite caught a Loops/Break regression in the previously
verified indexed SQLite query. The two query flags and ordered-query
binding counter now share one parser state, which preserves the
single-query checks even when another query follows.
[Hosted regression log](../../docs/case-studies/issue-57/data/2026-12-07-continuation/48049891400-rust-parity.log.gz)

Loops/Downward for has a pinned contract and independent countdown sources.
The Ada, Free Pascal, Nim, Rust and Visual Basic range readers cover signed
and empty inputs. The regressions include Rust's default reverse step, Nim's
qualified countdown with a non-unit stride, and Visual Basic's inclusive
`For ... Step` with a `Long` counter.
[Fixture instructions](../../examples/rosetta/README.md#loopsdownward-for)

The Sum of first n cubes draft has an independent triangular-number solution
in 122 textual targets and both binary formats. Both translators agree with
the 50-term reference, which is checked against the closed form. The native
probes cover generated output and recursive read-back of independent sources.
[Fixture instructions](../../examples/rosetta/README.md#sum-of-first-n-cubes)

Hello world/Newline omission covers 122 textual targets and both binary
formats. Both engines match exact stdout, including Ada, OpenGML, SQLite,
the repaired assembly fixtures and all 71 controlled profiles. The inventory
still identifies Swift 1 native verification as missing from this contract.
[Fixture instructions](../../examples/rosetta/README.md#hello-worldnewline-omission) ·
[Verification logs](../../docs/case-studies/issue-57/data/2026-12-07-continuation/hello-no-newline.log.gz)

Hello world/Standard error now requires an empty stdout and exact stderr. Its
47 formal sources and editions pass native execution in both engines. All 71
controlled profiles have independent textual sources using their evaluation
phrase and both translators preserve the output channel. The independent
WebAssembly and JVM text and binary sources pass native and recursive
verification in both engines. Ada, Bash and MATLAB also pass mixed-stream
native execution with an unterminated stdout fragment and literal stderr text.
Fortran, Pascal, CIL, Lean, Zig, Perl, R, Swift, OpenGML, SQLite and Rocq pass the
pinned and mixed-stream probes. The gate identifies five missing textual fixtures.
The hosted controlled-loop comparisons
now split into two groups after the four tasks exceeded one job's time budget.
[Fixture instructions](../../examples/rosetta/README.md#hello-worldstandard-error)

Sum of squares now has 100 textual fixtures and two binary formats. The native
group checks 29 targets and the binaries. The controlled-language group checks
71 profiles. Keep the 23 missing textual targets in the inventory until each
has equivalent native and recursive verification in both engines.
[Fixture instructions](../../examples/rosetta/README.md#sum-of-squares)

D joins the Sum of squares contract after both translators preserved decimal
output and binary64 arithmetic. The independent program uses reverse traversal
and the portable formatter. The native probe verifies all five vectors and
both directions with both engines. The task has 101 textual fixtures and two
binary formats. [D binary64 evidence](../../docs/case-studies/issue-57/README.md#d-binary64-operands-and-decimal-output)

R joins the Sum of squares contract after both translators preserved shortest
decimal output and read-back through `cat`. The formatter matches JavaScript
on 866 binary64 samples. R and both binaries pass the native and recursive
probes in both engines, bringing the task to 102 textual fixtures.
[R binary64 evidence](../../docs/case-studies/issue-57/README.md#r-shortest-decimal-output)

The OpenGML installer now verifies that both zero-length constructors report
zero and can grow on assignment. Sum of squares still needs exact decimal
output before GML can count toward the contract.
[OpenGML evidence](../../docs/case-studies/issue-57/README.md#opengml-zero-length-arrays)

Both Visual Basic readers preserve typed array parameters and zero-length
allocations. Native .NET and recursive read-back passed all five vectors in
both engines, bringing Sum of squares to 103 textual targets.
[Visual Basic regression](../../docs/case-studies/issue-57/README.md#visual-basic-net-array-parameters)

The Ada writers now emit unconstrained array parameters alongside their type
declarations. Both readers preserve real and integer array parameters and
recover the indexed loop. The Ada native verification brings the task to 104
textual targets. [Ada regression](../../docs/case-studies/issue-57/array-parameters.md#ada)

Free Pascal now preserves read-only open numeric array parameters. The
standalone backward traversal and both emitted programs pass the five native
reference vectors. Both engines recover the array element type and recursive
loop. Sum of squares covers 105 textual targets and two binary formats.
[Free Pascal regression](../../docs/case-studies/issue-57/array-parameters.md#free-pascal)

Both Zig translators handle read-only numeric slices sourced from named
arrays or inline literals. The independent program sums the vectors in
reverse. Native execution and recursive read-back passed both directions
in both engines, bringing Sum of squares to 106 textual targets.
[Zig regression](../../docs/case-studies/issue-57/array-parameters.md#zig)

Both Octave translators preserve scalar traversal of a row or column
vector and emit shortest round-tripping decimal output. The 866-value
binary64 experiment and native verification pass. Sum of squares covers
107 textual targets and two binary formats.
[Octave regression](../../docs/case-studies/issue-57/array-parameters.md#gnu-octave)

The Perl writers pass array references and both readers recover the reference
operations and legacy lists. Perl passed the five native Sum of squares
vectors and recursive read-back in both engines, bringing the task to 108
textual targets and two binary formats.
[Perl regression](../../docs/case-studies/issue-57/array-parameters.md#perl)

C and Objective-C now write the shortest round-tripping real output through
an independent text buffer per format argument. Both engines preserve direct
output and stored interpolations on read-back. Native formatters match 32,000
binary64 samples per target. Both targets still require typed array parameters
for Sum of squares. [C and Objective-C evidence](../../docs/case-studies/issue-57/README.md#c-and-objective-c-shortest-decimal-output)

Both Ada engines preserve inline integer and real array arguments. The
native example covers zero-based indexing, iteration and a zero-length
aggregate with explicit bounds. GNAT and recursive equivalence passed for
both emitted programs. [Ada regressions](../../docs/case-studies/issue-57/array-parameters.md#ada)

The C and Objective-C readers now preserve numeric array declarators and
explicit counts. The independent program ran natively and after recursive
read-back in both engines with three different counts for the same array.
Both native writers now handle the explicit-count form. Implicit length
requires a native representation that carries the logical length.
[C and Objective-C regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both engines report the numeric array parameter restriction for machine
targets where no calling convention is available. WebAssembly preserves
the element type of empty literals passed to real array parameters and
round-trips the shared Ada regression program.
[Machine target regression](../../docs/case-studies/issue-57/array-parameters.md#machine-targets)

Both C-family writers now emit typed compound literals for inline numeric
array arguments. C and Objective-C native execution and recursive read-back
passed with both engines for the counted array example.
[Compound literal regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both C and Objective-C writers now pass companion lengths when functions
read the length of a numeric array parameter. The regression covers native
execution and read-back in both engines, forwarded lengths, element
mutation and validation failures for fabricated counts. The identifier
tests that failed in hosted CI pass locally. Named empty arrays still block
the full Sum of squares contract in these targets.
[Logical length regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Both C and Objective-C writers now preserve the logical length of a named
numeric array whose fill length is zero. GCC rejected the emitted `[0]`
bound in strict C11 mode. The translators reserve one storage element and
recover the logical bound during read-back. Native and recursive probes
passed for the two independent programs and both translators' output.
Sum of squares covers 110 textual targets and both binary formats.
[Named empty array regression](../../docs/case-studies/issue-57/array-parameters.md#c-and-objective-c)

Fortran now emits rank-one assumed-shape numeric array parameters and reads
their subscripts against declared bindings. The independent program traverses
the five vectors backwards. Sum of squares covers 111 textual targets and
both binary formats.
[Fortran evidence](../../docs/case-studies/issue-57/array-parameters.md#fortran)

LLVM now passes typed numeric arrays through the existing allocation header
convention. Both translators ran the five-vector independent LLVM program
and checked recursive read-back in each direction. Sum of squares covers
112 textual targets and both binary formats.
[LLVM evidence](../../docs/case-studies/issue-57/array-parameters.md#llvm)

CIL now passes typed numeric array parameters through existing managed
signatures. The translators and .NET passed the five independent vectors
and inline collection checks. Sum of squares covers 113 textual targets and
both binary formats.
[CIL evidence](../../docs/case-studies/issue-57/array-parameters.md#cil)

JVM assembly now computes local slots from the parameter descriptors and
reads packed locals in independent programs. The previous Rust reader
returned five zeros for the backward traversal that takes an array and a
count. Sum of squares covers 114 textual targets and both binary formats.
[JVM evidence](../../docs/case-studies/issue-57/array-parameters.md#jvm-assembly)

- [x] R10/R15. Check 95 PHP samples against PHP lint and replay 136
      programs with markup boundaries. Of 47 sources, 13 remain incomplete.
- [x] R1–R10. Exercise eight matrix programs, 72 grammar replays, 123
      text profiles and both binaries through JavaScript, and eight native
      profiles per task. At bc0f9013, 144 sets are populated and 1,649 absent.
- [x] R1–R10. Check five integer programs, including 45 grammar inputs,
      123 profiles and both binaries through JavaScript. At b0701042,
      149 sets are populated and 1,644 absent. Verify both engines in CI.
- [x] R1–R10. Verify the 10,001st prime in JavaScript, nine grammars
      and eight native profiles. Measure the recursive query before and
      after optimization. At 5e29f806, 150 sets are populated and 1,643 absent.
- [x] R1–R10. Verify the magic constant task including the stretch through
      10²⁰ in JavaScript, nine grammars and ten native profiles. At 1aabdc57
      151 sets are populated and 1,642 absent. Rust execution remains open.
- [x] R3/R7/R10/R15. Bind the JVM terminals, compare 117 cases with
      Jasmin, fix reserved local names in both writers and reproduce
      the two upstream scanner problems. All 151 JVM inputs round-trip
      at 20d54924. Twelve catalog entries remain incomplete.
- [x] R1–R10. Verify five list programs in 123 textual profiles and both
      binary formats via JavaScript, 40 native probes and 50 grammar
      replays. At 137fbdc9 there are 156 sets and 1,637 missing tasks.
      The two-engine native matrix still needs verification.
- [x] R3/R7/R10/R15. At b187c4cc compare 46 GameMaker syntax cases,
      replay 156 programs and report three upstream findings. The
      catalog has 36 converted entries and 11 incomplete. Keep AST
      verification separate from syntax.
