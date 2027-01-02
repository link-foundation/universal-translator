# H88.1 review of Rattle proof obligations

[Issue 76](https://github.com/link-foundation/universal-translator/issues/76#issuecomment-7997872596)
requested Rattle as a language. [Issue 88](https://github.com/link-foundation/universal-translator/issues/88)
added full support and an upstream dependency. Its [archived thread](../history/threads.jsonl.gz)
has no follow-up comments. The [PR 91 request](https://github.com/link-foundation/universal-translator/pull/91#issuecomment-8163007538)
also incorporates issue 88. The [screenshot](../../../../89/pulls/91/rattle-feedback.jpg)
questions the Rust alias, compiler, contracts, invariants and AnTT proofs.

## Evidence by concern

- The [browser case study](../../../../89/pulls/91/native-contracts.md#rattle)
  shows a Rattle contract and a diagnostic on conversion to Rust.
  The [contract tests](../../../../../../../js/tests/rattle-contracts.test.js)
  also check editable terms and prevent loss on partial translations.
- The [dependency manifest](../../../../../../../data/grammars/scalar/keyword-sources.json)
  pins ever-guild/rattle at `b49407d26f132d3c2dc5433d9f2c59a73d01c19c`.
  I compared its revision and compiler, lexer and clause parser digests
  with the first five lines of [runtime.txt](runtime.txt). All four match.
  The [keyword and clause reproduction](../../../../99/pulls/102/evidence/rattle-audit-grammar.gz)
  covers the upstream-derived parts. Other grammar rules and AnTT bindings
  are maintained locally.
- [Reader CI](../../../../../../../.github/workflows/priority-inputs.yml)
  runs both translators on pinned sources. The [manual proof job](../../../../../../../.github/workflows/release.yml#L623-L633)
  invokes the upstream compiler. The [recorded results](hosted.txt)
  include verified claims, Even's invariant, API and labeled block.
  Five other programs passed interface and MIR checks with proofs unchecked.
- The [execution evidence](runtime.txt) records exits of 42 for both
  claims executables and 0 for both upstream `erased_runs` versions.
  These builds used `--unproved`. The [hosted proof control](https://github.com/link-foundation/universal-translator/actions/runs/53221777910)
  separately rejected the deliberately altered proof. See the
  [case study](README.md#runtime-and-proof-controls) for the setup.

## Missing diagnostic

The JavaScript reader accepted `ensures { /* no claim */ }`, a ghost
field containing only a comment and a `prove!` goal containing only
a line comment. Both readers checked whitespace alone. They now use
the existing Rattle comment tokenizer to reject these as empty AnTT
propositions. The paired regression tests cover a function and method,
a ghost invariant and a postcondition. A positive control keeps a real
proposition after a block comment containing a closing brace, including
a second translation of the result.

Run `bun --smol test js/tests/rattle-prover.test.js js/tests/rattle-contracts.test.js`
to repeat the [78 passing tests](obligations.txt). JavaScript lint and
formatting and Rust formatting passed. The [paired Rust test](../../../../../../../rust/tests/rattle/compiler.rs)
was added but has not been executed here. Compiler, proof and corpus
results above predate this change. This lexical check cannot establish
the truth or well-typedness of a proposition. Full corpus and proof
coverage remain open.
