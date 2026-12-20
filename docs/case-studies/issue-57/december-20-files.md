# File inclusion, addresses and text formats

## Assignments misread as imports

The [initial run](data/2026-12-20/batch89-expand-native.log.gz) failed
on all three translations from Go. A local declaration `use := 0` became
an import node. The same classification applied to subsequent writes,
including indexed writes. The statement emitter correctly refused an
import inside a function. Reproduce the [failure](data/2026-12-20/batch89-key-before.log.gz)
by running `bun test js/tests/identifiers.test.js -t 'keeps import words'`
with the parsers from 9dfb8c63.

The two parsers now let the assignment parser handle these forms.
They consult the same set of operators used to parse writes, including
the dialect's assignment operator. A Go import block can still start
with an opening parenthesis. The [45 tests](data/2026-12-20/batch89-key-after.log.gz)
cover identifier escaping and module resolution. The corresponding Rust
test in `rust/tests/identifiers.rs` needs hosted verification.
The [parity inventory](data/2026-12-20/batch89-key-parity.log.gz)
records 4,578 entries and 33 known gaps.

## Native observations

Run `bun experiments/issue-57-session/priority-probes.mjs - 10203 2051 20594 7194 13668`
with the JavaScript engine. Each row has 17 passing checks across
four native programs, all 12 directed translations and reference
reconstruction. The last column covers seven more translations from
JavaScript to C, C++, Java, Perl, Ruby, PHP and TypeScript.

| Page                                                   | Assumptions and distinguishing cases                                                                                                                                                                                                            | Further targets                                         |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| [10203](data/2026-12-20/batch89-address-native.log.gz) | Mark 38 street boundaries manually. A number after an attached rd or zw stays with the house number. Treat Laan ’40-’45 as a street without a number.                                                                                           | [7 passed](data/2026-12-20/batch89-address-more.log.gz) |
| [2051](data/2026-12-20/batch89-date-native.log.gz)     | Read EST as a fixed five hours behind UTC. Add twelve hours and check the UTC instant. Exercise all months, including February in 1900 and 2000.                                                                                                | [7 passed](data/2026-12-20/batch89-date-more.log.gz)    |
| [20594](data/2026-12-20/batch89-escape-native.log.gz)  | Check before and after files against JSON parsing with an explicit unpaired surrogate check. The input is a UTF-8 string body. A single FF byte distinguishes errors from valid empty and NUL text. Retest the shared encoder on 11603.         | [7 passed](data/2026-12-20/batch89-escape-more.log.gz)  |
| [7194](data/2026-12-20/batch89-include-native.log.gz)  | Link an adjacent module to copy empty, binary and emoji files. Compile both Go files as one package.                                                                                                                                            | [7 passed](data/2026-12-20/batch89-include-more.log.gz) |
| [13668](data/2026-12-20/batch89-expand-fixed.log.gz)   | Expand whole lines in one pass. Check both directives, repeated files, mixed line endings, missing final newline and literal nested directives. Only existing adjacent files named with a lowercase ASCII stem and .inc extension are in scope. | [7 passed](data/2026-12-20/batch89-expand-more.log.gz)  |

The [inventory](data/2026-12-20/batch89-inventory.log.gz) records 1,113
inputs per priority language. The five new contracts need the remaining
independent sources and both binary formats. There are 630 populated,
483 incomplete and 680 absent tasks.

## Earlier CI runs

[Run 50678332816](data/2026-12-20/manual-50678332816.log.gz) on 969a509c
reports C composition failures at lines 51,358–51,359 and incorrect
Wilson orders at 107,483–107,507. See the [reproductions and corrections](december-20-words.md#interpreters-utf-8-and-numeric-boundaries).
The 5,073 passing Bun tests at line 149,472 did not detect the native
failures. [Run 50686777868](data/2026-12-20/pipeline-50686777868.log.gz)
recorded 688 absent and 475 partial inputs on line 306. Cancellation
superseded that run before all checks finished.
