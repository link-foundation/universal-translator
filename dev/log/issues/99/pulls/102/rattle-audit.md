# H88.1 Rattle support audit

[Issue 88](https://github.com/link-foundation/universal-translator/issues/88)
has [no comments](../../../89/pulls/91/issues-88-comments.json).
[Konard included it in PR 91](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8163007538).
The [feedback](../../../89/pulls/91/rattle-feedback.jpg) described a browser
demo that treated Rattle as Rust and lacked a compiler, contracts,
invariants and AnTT proofs. The checks below establish support for specific
Rattle programs. Full production coverage requested in the issue remains open.

## Upstream grammar and translation

At `b73c8bc09`, I fetched the lexer and parser from
[ever-guild/rattle at b49407d](https://github.com/ever-guild/rattle/tree/b49407d26f132d3c2dc5433d9f2c59a73d01c19c/rattle/compiler/syntax/src).
Both SHA-256 hashes matched the
[dependency manifest](../../../../../../data/grammars/scalar/keyword-sources.json).
Running `compilerKeywords('rattle', lexer)` and `rattleClauses(parser, lexer)`
from [the importer](../../../../../../scripts/scalar-keywords.mjs)
reproduced [both files byte for byte](evidence/rattle-audit-grammar.gz).
The upstream tables supply the 310-byte keyword list and 167-byte clause
grammar. The [composition script](../../../../../../scripts/update-scalar-grammars.mjs)
combines them with local grammar rules and AnTT bindings. To recheck all
pinned keyword sources, run `node scripts/update-scalar-keywords.mjs --check`.

I ran `node --max-old-space-size=140 --test --test-concurrency=1 js/tests/rattle-*.test.js`.
[All 433 checks passed](evidence/rattle-audit-tests.gz), including contract
preservation, rejection of dropped obligations, ghost fields, nested
proof statements and project translation. The [browser comparison](../../../89/pulls/91/native-contracts.md#rattle)
shows the contract input and a diagnostic for lossy conversion to Rust.

## Native evidence

The following hosted runs predate this audit. They cover separate operations.

- [Compiler job 163726718420](evidence/163726718420.log.gz) at `0972a611b`
  verified the pinned compiler archive on line 280. It recorded 185 interface
  and MIR checks and ten matches against expected rejection diagnostics.
  Line 288 covers the Even invariant declaration. Its constructors still
  need proofs. Lines 647–655 show the nine translated libraries.
- Lines 284 and 306 report successful verification of claims and the API.
  The [compiler script](../../../../../../scripts/check-rattle-contracts.sh)
  passes identity and limit as dependencies of the API. The
  [earlier failures](README.md#signed-rattle-proofs) demonstrate rejection
  of invalid signed proof terms. Reproduce with
  `bash scripts/with-rattle.sh bash scripts/check-rattle-contracts.sh`.
  This command does not execute the translated programs.
- [Hosted job 161676507438](https://github.com/link-foundation/universal-translator/actions/runs/52275230852/job/161676507438)
  at `c9f804ef8` also provides [native execution results](evidence/rattle-audit-native.gz).
  Pages 955, 9350 and 12142 passed twice on lines 7750–7771 and 7786–7807.
  The [driver](../../../../../../experiments/issue-89/path-recipes.mjs)
  compares both original and emitted Rattle programs against expected behavior
  before printing each native success. The overall job failed elsewhere
  [on a Kova case](../../../89/pulls/91/native-follow-up.md#kova-arithmetic-and-discarded-counters).

The browser translates code without running the proof checker. The
[crate guide](../../../../../../examples/rattle/README.md) identifies
the remaining limits, including incomplete crates such as Stack and
proof-dependent control flow. Successful checks on these fixtures cannot
establish verification of arbitrary crates or automatic proof generation.
